/**
 * MatchSystem - Core infrastructure for battle royale match management
 * 
 * Handles match lifecycle, state management, phase transitions, and win conditions
 * for autonomous ball battle royale matches.
 */

import { EntityTrackerSystem, TrackedEntity } from './EntityTrackerSystem';
import { HealthSystem } from './HealthSystem';

export interface MatchStatistics {
    totalDamage: number;
    collisions: number;
    eliminations: number;
    longestSurvival: number;
    matchDuration: number;
}

export interface MatchState {
    phase: 'waiting' | 'spawning' | 'combat' | 'endgame' | 'finished';
    startTime: number | null;
    endTime: number | null;
    pausedTime: number | null;
    totalPausedDuration: number;
    participants: any[];
    eliminated: any[];
    winner: any | null;
    isPaused: boolean;
    statistics: MatchStatistics;
}

export interface MatchConfig {
    entities: {
        count: number;
        spawnPattern: string;
        healthRange: { min: number; max: number };
    };
    arena: {
        type: string;
        size: number;
        obstacles: any[];
    };
    rules: {
        timeLimit: number;
        eliminationMode: string;
        winCondition: string;
    };
    spectator: {
        defaultCamera: string;
        replayBuffer: number;
        highlightThreshold: number;
    };
}

export class MatchSystem {
    entityTracker: EntityTrackerSystem;
    healthSystem: HealthSystem;
    state: MatchState;
    config: MatchConfig;
    eventListeners: Map<string, Function[]>;
    phaseHandlers: { [key: string]: () => void };

    constructor(entityTracker: EntityTrackerSystem, healthSystem: HealthSystem) {
        this.entityTracker = entityTracker;
        this.healthSystem = healthSystem;

        // Match state
        this.state = {
            phase: 'waiting', // 'waiting', 'spawning', 'combat', 'endgame', 'finished'
            startTime: null,
            endTime: null,
            pausedTime: null,
            totalPausedDuration: 0,
            participants: [],
            eliminated: [],
            winner: null,
            isPaused: false,
            statistics: {
                totalDamage: 0,
                collisions: 0,
                eliminations: 0,
                longestSurvival: 0,
                matchDuration: 0
            }
        };

        // Match configuration with defaults
        this.config = {
            entities: {
                count: 20,
                spawnPattern: 'random',
                healthRange: { min: 200, max: 800 }
            },
            arena: {
                type: 'circular',
                size: 20,
                obstacles: []
            },
            rules: {
                timeLimit: 300000, // 5 minutes in ms
                eliminationMode: 'health',
                winCondition: 'last_standing'
            },
            spectator: {
                defaultCamera: 'overview',
                replayBuffer: 30000,
                highlightThreshold: 50
            }
        };

        // Event listeners
        this.eventListeners = new Map();

        // Phase transition handlers
        this.phaseHandlers = {
            'waiting': this._handleWaitingPhase.bind(this),
            'spawning': this._handleSpawningPhase.bind(this),
            'combat': this._handleCombatPhase.bind(this),
            'endgame': this._handleEndgamePhase.bind(this),
            'finished': this._handleFinishedPhase.bind(this)
        };

        // Bind methods to preserve context
        this.update = this.update.bind(this);
    }

    /**
     * Start a new match with the given configuration
     * @param {Object} matchConfig - Match configuration object
     * @returns {boolean} - Success status
     */
    startMatch(matchConfig: Partial<MatchConfig> = {}): boolean {
        try {
            // Validate and merge configuration
            const validatedConfig = this._validateAndMergeConfig(matchConfig);
            if (!validatedConfig.isValid) {
                throw new Error(`Invalid match configuration: ${validatedConfig.errors.join(', ')}`);
            }

            // Reset match state
            this._resetMatchState();

            // Apply configuration
            this.config = { ...this.config, ...matchConfig };

            // Initialize match
            this.state.phase = 'spawning';
            this.state.startTime = Date.now();

            // Emit match started event
            this._emitEvent('matchStarted', { config: this.config });

            return true;
        } catch (error: any) {
            console.error('Failed to start match:', error);
            this._emitEvent('matchError', { error: error.message });
            return false;
        }
    }

    /**
     * End the current match
     * @param {Object} winner - The winning entity (optional)
     * @returns {boolean} - Success status
     */
    endMatch(winner: any = null): boolean {
        try {
            if (this.state.phase === 'finished') {
                return false; // Match already ended
            }

            this.state.phase = 'finished';
            this.state.endTime = Date.now();
            this.state.winner = winner;

            // Calculate final statistics
            this._calculateFinalStatistics();

            // Emit match ended event
            this._emitEvent('matchEnded', {
                winner: this.state.winner,
                statistics: this.state.statistics,
                duration: this.getMatchDuration()
            });

            return true;
        } catch (error: any) {
            console.error('Failed to end match:', error);
            this._emitEvent('matchError', { error: error.message });
            return false;
        }
    }

    /**
     * Pause the current match
     * @returns {boolean} - Success status
     */
    pauseMatch(): boolean {
        try {
            if (this.state.isPaused || this.state.phase === 'finished' || this.state.phase === 'waiting') {
                return false;
            }

            this.state.isPaused = true;
            this.state.pausedTime = Date.now();

            this._emitEvent('matchPaused', { pausedAt: this.state.pausedTime });

            return true;
        } catch (error) {
            console.error('Failed to pause match:', error);
            return false;
        }
    }

    /**
     * Resume the paused match
     * @returns {boolean} - Success status
     */
    resumeMatch(): boolean {
        try {
            if (!this.state.isPaused || !this.state.pausedTime) {
                return false;
            }

            const pauseDuration = Date.now() - this.state.pausedTime;
            this.state.totalPausedDuration += pauseDuration;
            this.state.isPaused = false;
            this.state.pausedTime = null;

            this._emitEvent('matchResumed', { pauseDuration });

            return true;
        } catch (error) {
            console.error('Failed to resume match:', error);
            return false;
        }
    }

    /**
     * Reset match to initial state
     */
    resetMatch(): void {
        this._resetMatchState();
        this._emitEvent('matchReset');
    }

    /**
     * Get current match phase
     * @returns {string} - Current phase
     */
    getCurrentPhase(): string {
        return this.state.phase;
    }

    /**
     * Transition to a new phase
     * @param {string} newPhase - Target phase
     * @returns {boolean} - Success status
     */
    transitionToPhase(newPhase: MatchState['phase']): boolean {
        try {
            if (!this._isValidPhaseTransition(this.state.phase, newPhase)) {
                throw new Error(`Invalid phase transition from ${this.state.phase} to ${newPhase}`);
            }

            const oldPhase = this.state.phase;
            this.state.phase = newPhase;

            this._emitEvent('phaseTransition', { from: oldPhase, to: newPhase });

            return true;
        } catch (error) {
            console.error('Failed to transition phase:', error);
            return false;
        }
    }

    /**
     * Check win conditions and determine if match should end
     * @returns {Object} - Win condition result
     */
    checkWinConditions(): { shouldEnd: boolean; winner: any; reason: string | null } {
        const activeEntities = this._getActiveEntities();
        const result = {
            shouldEnd: false,
            winner: null as any,
            reason: null as string | null
        };

        // Check last standing condition
        if (this.config.rules.winCondition === 'last_standing' && activeEntities.length <= 1) {
            result.shouldEnd = true;
            result.winner = activeEntities.length === 1 ? activeEntities[0] : null;
            result.reason = 'last_standing';
        }

        // Check time limit condition
        if (this.config.rules.timeLimit && this.getMatchDuration() >= this.config.rules.timeLimit) {
            result.shouldEnd = true;
            result.reason = 'time_limit';

            // Winner is entity with highest health
            if (activeEntities.length > 0) {
                result.winner = activeEntities.reduce((highest, entity) =>
                    (entity.health || 0) > (highest.health || 0) ? entity : highest
                );
            }
        }

        return result;
    }

    /**
     * Eliminate an entity from the match
     * @param {number} entityId - ID of entity to eliminate
     * @returns {boolean} - Success status
     */
    eliminateEntity(entityId: number): boolean {
        try {
            const entity = this.entityTracker.getEntityById(entityId);
            if (!entity) {
                return false;
            }

            // Add to eliminated list if not already there
            if (!this.state.eliminated.find(e => e.id === entityId)) {
                const eliminationData = {
                    id: entityId,
                    eliminatedAt: Date.now(),
                    survivalTime: Date.now() - (this.state.startTime || 0) - this.state.totalPausedDuration,
                    finalHealth: entity.health || 0
                };

                this.state.eliminated.push(eliminationData);
                this.state.statistics.eliminations++;

                // Update longest survival time
                if (eliminationData.survivalTime > this.state.statistics.longestSurvival) {
                    this.state.statistics.longestSurvival = eliminationData.survivalTime;
                }

                this._emitEvent('entityEliminated', eliminationData);
            }

            return true;
        } catch (error) {
            console.error('Failed to eliminate entity:', error);
            return false;
        }
    }

    /**
     * Set match configuration
     * @param {Object} config - New configuration
     * @returns {boolean} - Success status
     */
    setMatchConfig(config: Partial<MatchConfig>): boolean {
        try {
            const validatedConfig = this._validateAndMergeConfig(config);
            if (!validatedConfig.isValid) {
                throw new Error(`Invalid configuration: ${validatedConfig.errors.join(', ')}`);
            }

            this.config = { ...this.config, ...config };
            this._emitEvent('configUpdated', { config: this.config });

            return true;
        } catch (error) {
            console.error('Failed to set match config:', error);
            return false;
        }
    }

    /**
     * Get current match statistics
     * @returns {Object} - Match statistics
     */
    getMatchStats() {
        return {
            ...this.state.statistics,
            matchDuration: this.getMatchDuration(),
            activeEntities: this._getActiveEntities().length,
            eliminatedEntities: this.state.eliminated.length,
            phase: this.state.phase,
            isPaused: this.state.isPaused
        };
    }

    /**
     * Get match duration in milliseconds
     * @returns {number} - Duration in ms
     */
    getMatchDuration(): number {
        if (!this.state.startTime) return 0;

        const endTime = this.state.endTime || Date.now();
        const pausedDuration = this.state.isPaused && this.state.pausedTime
            ? this.state.totalPausedDuration + (Date.now() - this.state.pausedTime)
            : this.state.totalPausedDuration;

        return endTime - this.state.startTime - pausedDuration;
    }

    /**
     * Update match state (called each frame)
     */
    update(): void {
        if (this.state.isPaused || this.state.phase === 'finished' || this.state.phase === 'waiting') {
            return;
        }

        // Handle current phase
        const phaseHandler = this.phaseHandlers[this.state.phase];
        if (phaseHandler) {
            phaseHandler();
        }

        // Check win conditions
        const winCondition = this.checkWinConditions();
        if (winCondition.shouldEnd) {
            this.endMatch(winCondition.winner);
        }
    }

    /**
     * Add event listener
     * @param {string} event - Event name
     * @param {Function} callback - Callback function
     */
    addEventListener(event: string, callback: Function): void {
        if (!this.eventListeners.has(event)) {
            this.eventListeners.set(event, []);
        }
        this.eventListeners.get(event)!.push(callback);
    }

    /**
     * Remove event listener
     * @param {string} event - Event name
     * @param {Function} callback - Callback function
     */
    removeEventListener(event: string, callback: Function): void {
        const listeners = this.eventListeners.get(event);
        if (listeners) {
            const index = listeners.indexOf(callback);
            if (index > -1) {
                listeners.splice(index, 1);
            }
        }
    }

    // Private methods

    /**
     * Reset match state to initial values
     * @private
     */
    _resetMatchState(): void {
        this.state = {
            phase: 'waiting',
            startTime: null,
            endTime: null,
            pausedTime: null,
            totalPausedDuration: 0,
            participants: [],
            eliminated: [],
            winner: null,
            isPaused: false,
            statistics: {
                totalDamage: 0,
                collisions: 0,
                eliminations: 0,
                longestSurvival: 0,
                matchDuration: 0
            }
        };
    }

    /**
     * Validate and merge configuration
     * @private
     * @param {Object} config - Configuration to validate
     * @returns {Object} - Validation result
     */
    _validateAndMergeConfig(config: any): { isValid: boolean; errors: string[] } {
        const errors: string[] = [];

        // Validate entity configuration
        if (config.entities) {
            if (config.entities.count && (config.entities.count < 2 || config.entities.count > 100)) {
                errors.push('Entity count must be between 2 and 100');
            }
            if (config.entities.healthRange) {
                const { min, max } = config.entities.healthRange;
                if (min && max && min >= max) {
                    errors.push('Health range minimum must be less than maximum');
                }
                if (min && min < 1) {
                    errors.push('Health range minimum must be at least 1');
                }
            }
        }

        // Validate arena configuration
        if (config.arena) {
            if (config.arena.size && config.arena.size < 5) {
                errors.push('Arena size must be at least 5');
            }
            if (config.arena.type && !['circular', 'polygonal', 'irregular'].includes(config.arena.type)) {
                errors.push('Arena type must be circular, polygonal, or irregular');
            }
        }

        // Validate rules configuration
        if (config.rules) {
            if (config.rules.timeLimit && config.rules.timeLimit < 10000) {
                errors.push('Time limit must be at least 10 seconds');
            }
            if (config.rules.winCondition && !['last_standing', 'time_limit'].includes(config.rules.winCondition)) {
                errors.push('Win condition must be last_standing or time_limit');
            }
        }

        return {
            isValid: errors.length === 0,
            errors
        };
    }

    /**
     * Check if phase transition is valid
     * @private
     * @param {string} from - Current phase
     * @param {string} to - Target phase
     * @returns {boolean} - Is valid transition
     */
    _isValidPhaseTransition(from: string, to: string): boolean {
        const validTransitions: { [key: string]: string[] } = {
            'waiting': ['spawning'],
            'spawning': ['combat'],
            'combat': ['endgame', 'finished'],
            'endgame': ['finished'],
            'finished': ['waiting'] // Allow reset
        };

        return validTransitions[from]?.includes(to) || false;
    }

    /**
     * Get active (non-eliminated) entities
     * @private
     * @returns {Array} - Active entities
     */
    _getActiveEntities(): TrackedEntity[] {
        const allEntities = this.entityTracker.getAllEntities();
        const eliminatedIds = new Set(this.state.eliminated.map(e => e.id));

        return allEntities.filter(entity =>
            !eliminatedIds.has(entity.id) &&
            (entity.health || 0) > 0
        );
    }

    /**
     * Calculate final match statistics
     * @private
     */
    _calculateFinalStatistics(): void {
        this.state.statistics.matchDuration = this.getMatchDuration();

        // Update longest survival if match ended naturally
        if (this.state.eliminated.length > 0) {
            const longestSurvival = Math.max(...this.state.eliminated.map(e => e.survivalTime));
            this.state.statistics.longestSurvival = Math.max(
                this.state.statistics.longestSurvival,
                longestSurvival
            );
        }
    }

    /**
     * Emit event to listeners
     * @private
     * @param {string} event - Event name
     * @param {Object} data - Event data
     */
    _emitEvent(event: string, data: any = {}): void {
        const listeners = this.eventListeners.get(event);
        if (listeners) {
            listeners.forEach(callback => {
                try {
                    callback(data);
                } catch (error) {
                    console.error(`Error in event listener for ${event}:`, error);
                }
            });
        }
    }

    // Phase handlers

    /**
     * Handle waiting phase
     * @private
     */
    _handleWaitingPhase(): void {
        // Waiting phase - no automatic transitions
    }

    /**
     * Handle spawning phase
     * @private
     */
    _handleSpawningPhase(): void {
        // Transition to combat after entities are spawned
        const activeEntities = this._getActiveEntities();
        if (activeEntities.length >= this.config.entities.count) {
            this.transitionToPhase('combat');
        }
    }

    /**
     * Handle combat phase
     * @private
     */
    _handleCombatPhase(): void {
        const activeEntities = this._getActiveEntities();

        // Transition to endgame when few entities remain
        if (activeEntities.length <= Math.max(2, Math.floor(this.config.entities.count * 0.1))) {
            this.transitionToPhase('endgame');
        }
    }

    /**
     * Handle endgame phase
     * @private
     */
    _handleEndgamePhase(): void {
        // Endgame phase - win conditions will be checked in update loop
    }

    /**
     * Handle finished phase
     * @private
     */
    _handleFinishedPhase(): void {
        // Match is finished - no further processing
    }
}