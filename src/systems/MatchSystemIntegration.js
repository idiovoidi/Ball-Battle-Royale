/**
 * MatchSystemIntegration - Example integration of MatchSystem with existing game systems
 * 
 * This file demonstrates how to integrate the MatchSystem with the existing
 * EntityTrackerSystem, HealthSystem, and other game systems for battle royale functionality.
 */

import { MatchSystem } from './MatchSystem.js';
import { GameConfig } from '../config/GameConfig.js';

export class MatchSystemIntegration {
    constructor(entityTracker, healthSystem, collisionSystem, ballSystem) {
        this.entityTracker = entityTracker;
        this.healthSystem = healthSystem;
        this.collisionSystem = collisionSystem;
        this.ballSystem = ballSystem;
        
        // Initialize MatchSystem with default configuration
        this.matchSystem = new MatchSystem(entityTracker, healthSystem);
        this.matchSystem.setMatchConfig(GameConfig.MatchConfig);
        
        // Bind event handlers
        this.setupEventHandlers();
        
        // Track match state
        this.isMatchActive = false;
    }

    /**
     * Setup event handlers for match system integration
     */
    setupEventHandlers() {
        // Listen for entity eliminations from health system
        this.healthSystem.addEventListener?.('entityDeath', (data) => {
            if (this.isMatchActive) {
                this.matchSystem.eliminateEntity(data.entityId);
            }
        });

        // Listen for collision events to update match statistics
        this.collisionSystem.addEventListener?.('collision', (data) => {
            if (this.isMatchActive) {
                this.matchSystem.state.statistics.collisions++;
                this.matchSystem.state.statistics.totalDamage += data.damage || 0;
            }
        });

        // Listen for match events
        this.matchSystem.addEventListener('matchStarted', this.onMatchStarted.bind(this));
        this.matchSystem.addEventListener('matchEnded', this.onMatchEnded.bind(this));
        this.matchSystem.addEventListener('phaseTransition', this.onPhaseTransition.bind(this));
        this.matchSystem.addEventListener('entityEliminated', this.onEntityEliminated.bind(this));
    }

    /**
     * Start a new battle royale match
     * @param {Object} customConfig - Optional custom match configuration
     * @returns {boolean} - Success status
     */
    startBattleRoyaleMatch(customConfig = {}) {
        try {
            // Merge custom config with defaults
            const matchConfig = { ...GameConfig.MatchConfig, ...customConfig };
            
            // Clear existing entities if any
            this.clearExistingEntities();
            
            // Start the match
            const success = this.matchSystem.startMatch(matchConfig);
            if (success) {
                this.isMatchActive = true;
                
                // Spawn entities for the match
                this.spawnMatchEntities();
                
                console.log('Battle Royale match started with', matchConfig.entities.count, 'entities');
            }
            
            return success;
        } catch (error) {
            console.error('Failed to start battle royale match:', error);
            return false;
        }
    }

    /**
     * End the current match
     * @returns {boolean} - Success status
     */
    endCurrentMatch() {
        if (!this.isMatchActive) {
            return false;
        }

        const activeEntities = this.getActiveEntities();
        const winner = activeEntities.length === 1 ? activeEntities[0] : null;
        
        const success = this.matchSystem.endMatch(winner);
        if (success) {
            this.isMatchActive = false;
        }
        
        return success;
    }

    /**
     * Update match system (call this in your main game loop)
     */
    update() {
        if (this.isMatchActive) {
            this.matchSystem.update();
        }
    }

    /**
     * Get current match statistics
     * @returns {Object} - Match statistics
     */
    getMatchStatistics() {
        return this.matchSystem.getMatchStats();
    }

    /**
     * Pause/Resume match
     */
    pauseMatch() {
        return this.matchSystem.pauseMatch();
    }

    resumeMatch() {
        return this.matchSystem.resumeMatch();
    }

    /**
     * Check if match is currently active
     * @returns {boolean}
     */
    isMatchRunning() {
        return this.isMatchActive && this.matchSystem.getCurrentPhase() !== 'finished';
    }

    // Private methods

    /**
     * Clear existing entities from the scene
     * @private
     */
    clearExistingEntities() {
        const allEntities = this.entityTracker.getAllEntities();
        allEntities.forEach(entity => {
            if (entity.cleanup) {
                entity.cleanup();
            }
            this.entityTracker.removeEntity(entity.id);
        });
    }

    /**
     * Spawn entities for the match based on configuration
     * @private
     */
    spawnMatchEntities() {
        const config = this.matchSystem.config;
        const spawnCount = config.entities.count;
        const spawnPattern = config.entities.spawnPattern;
        const healthRange = config.entities.healthRange || { min: 200, max: 800 };

        for (let i = 0; i < spawnCount; i++) {
            const position = this.calculateSpawnPosition(i, spawnCount, spawnPattern);
            const ball = this.ballSystem.createRollingBall(position);
            
            // Set random health within range
            const health = Math.floor(
                Math.random() * (healthRange.max - healthRange.min) + healthRange.min
            );
            this.healthSystem.addHealthComponent(ball, health);
            
            // Add to match participants
            this.matchSystem.state.participants.push({
                id: ball.id,
                spawnedAt: Date.now(),
                initialHealth: health
            });
        }

        console.log(`Spawned ${spawnCount} entities for battle royale match`);
    }

    /**
     * Calculate spawn position based on pattern
     * @private
     * @param {number} index - Entity index
     * @param {number} total - Total entities
     * @param {string} pattern - Spawn pattern
     * @returns {BABYLON.Vector3} - Spawn position
     */
    calculateSpawnPosition(index, total, pattern) {
        const spawnAreaSize = 15; // Default from GameConfig
        const spawnHeight = 4; // Default from GameConfig

        switch (pattern) {
            case 'circle':
                const angle = (index / total) * Math.PI * 2;
                const radius = spawnAreaSize * 0.4;
                return new BABYLON.Vector3(
                    Math.cos(angle) * radius,
                    spawnHeight,
                    Math.sin(angle) * radius
                );
                
            case 'grid':
                const gridSize = Math.ceil(Math.sqrt(total));
                const spacing = spawnAreaSize / gridSize;
                const x = (index % gridSize) * spacing - spawnAreaSize / 2;
                const z = Math.floor(index / gridSize) * spacing - spawnAreaSize / 2;
                return new BABYLON.Vector3(x, spawnHeight, z);
                
            case 'random':
            default:
                return new BABYLON.Vector3(
                    (Math.random() - 0.5) * spawnAreaSize,
                    spawnHeight,
                    (Math.random() - 0.5) * spawnAreaSize
                );
        }
    }

    /**
     * Get active (non-eliminated) entities
     * @private
     * @returns {Array} - Active entities
     */
    getActiveEntities() {
        const allEntities = this.entityTracker.getAllEntities();
        const eliminatedIds = new Set(this.matchSystem.state.eliminated.map(e => e.id));
        
        return allEntities.filter(entity => 
            !eliminatedIds.has(entity.id) && 
            entity.health > 0
        );
    }

    // Event handlers

    /**
     * Handle match started event
     * @private
     */
    onMatchStarted(data) {
        console.log('Match started:', data);
        // You can add UI updates, sound effects, etc. here
    }

    /**
     * Handle match ended event
     * @private
     */
    onMatchEnded(data) {
        console.log('Match ended:', data);
        this.isMatchActive = false;
        
        // Display results, play victory effects, etc.
        if (data.winner) {
            console.log(`Winner: Entity ${data.winner.id}`);
        } else {
            console.log('No winner - all entities eliminated');
        }
        
        console.log('Match statistics:', data.statistics);
    }

    /**
     * Handle phase transition event
     * @private
     */
    onPhaseTransition(data) {
        console.log(`Phase transition: ${data.from} -> ${data.to}`);
        
        // Handle phase-specific logic
        switch (data.to) {
            case 'combat':
                console.log('Combat phase started - let the battle begin!');
                break;
            case 'endgame':
                console.log('Endgame phase - final showdown!');
                break;
            case 'finished':
                console.log('Match finished');
                break;
        }
    }

    /**
     * Handle entity elimination event
     * @private
     */
    onEntityEliminated(data) {
        console.log(`Entity ${data.id} eliminated after ${data.survivalTime}ms`);
        
        // You can add elimination effects, UI updates, etc. here
        const remainingCount = this.getActiveEntities().length;
        console.log(`${remainingCount} entities remaining`);
    }
}

// Example usage:
/*
// In your main.js or game initialization:

const matchIntegration = new MatchSystemIntegration(
    entityTracker,
    healthSystem,
    collisionSystem,
    ballSystem
);

// Start a battle royale match
matchIntegration.startBattleRoyaleMatch({
    entities: { count: 15 },
    rules: { timeLimit: 180000 } // 3 minutes
});

// In your render loop:
function renderLoop() {
    matchIntegration.update();
    // ... other game updates
}

// To check match status:
if (matchIntegration.isMatchRunning()) {
    const stats = matchIntegration.getMatchStatistics();
    console.log('Active entities:', stats.activeEntities);
    console.log('Match duration:', stats.matchDuration);
}
*/