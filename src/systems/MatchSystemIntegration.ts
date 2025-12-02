/**
 * MatchSystemIntegration - Integration of MatchSystem with game systems
 */

import { MatchSystem } from './MatchSystem';
import { GameConfig } from '../config/GameConfig';
import { PlayerController } from '../components/PlayerController';
import { GameUI } from '../components/GameUI';
import * as BABYLON from 'babylonjs';
import { EntityTrackerSystem } from './EntityTrackerSystem';
import { HealthSystem } from './HealthSystem';
import { CollisionSystem } from './CollisionSystem';
import { RollingBallSystem } from '../components/rollingBall';
import { CameraSystem } from './CameraSystem';

export class MatchSystemIntegration {
    scene: BABYLON.Scene;
    entityTracker: EntityTrackerSystem;
    healthSystem: HealthSystem;
    collisionSystem: CollisionSystem;
    ballSystem: RollingBallSystem;
    cameraSystem: CameraSystem;
    ui: GameUI;
    matchSystem: MatchSystem;
    isMatchActive: boolean;
    playerController: PlayerController | null;
    playerId: string | null;

    constructor(
        scene: BABYLON.Scene,
        entityTracker: EntityTrackerSystem,
        healthSystem: HealthSystem,
        collisionSystem: CollisionSystem,
        ballSystem: RollingBallSystem,
        cameraSystem: CameraSystem
    ) {
        this.scene = scene;
        this.entityTracker = entityTracker;
        this.healthSystem = healthSystem;
        this.collisionSystem = collisionSystem;
        this.ballSystem = ballSystem;
        this.cameraSystem = cameraSystem;

        // Initialize UI
        this.ui = new GameUI(scene);
        this.ui.onStartGame = () => this.startBattleRoyaleMatch();
        this.ui.onRestartGame = () => this.startBattleRoyaleMatch();

        // Initialize MatchSystem with default configuration
        this.matchSystem = new MatchSystem(entityTracker, healthSystem);
        this.matchSystem.setMatchConfig(GameConfig.MatchConfig);

        // Bind event handlers
        this.setupEventHandlers();

        // Track match state
        this.isMatchActive = false;
        this.playerController = null;
        this.playerId = null;
    }

    /**
     * Setup event handlers for match system integration
     */
    setupEventHandlers() {
        // Listen for entity eliminations from health system
        if (this.healthSystem.addEventListener) {
            this.healthSystem.addEventListener('entityDeath', (data: any) => {
                if (this.isMatchActive) {
                    this.matchSystem.eliminateEntity(data.entityId);
                }
            });
        }

        // Listen for collision events to update match statistics
        if (this.collisionSystem.addEventListener) {
            this.collisionSystem.addEventListener('collision', (data: any) => {
                if (this.isMatchActive) {
                    this.matchSystem.state.statistics.collisions++;
                    this.matchSystem.state.statistics.totalDamage += data.damage || 0;
                }
            });
        }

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

                // Switch UI to HUD
                this.ui.showScreen('hud');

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

            // Update HUD
            const stats = this.matchSystem.getMatchStats();
            this.ui.updateHUD(stats.activeEntities, stats.matchDuration);

            // Check if player fell off
            if (this.playerId) {
                const playerEntity = this.entityTracker.getEntityById(this.playerId);
                if (playerEntity && playerEntity.mesh && playerEntity.mesh.position.y < -10) {
                    // Kill player if they fall
                    this.healthSystem.applyDamage(playerEntity, 9999);
                }
            }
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

        if (this.playerController) {
            this.playerController.dispose();
            this.playerController = null;
        }
        this.playerId = null;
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

        // Spawn Player
        const playerPos = new BABYLON.Vector3(0, 4, 0); // Center spawn for player
        const playerBall = this.ballSystem.createRollingBall(playerPos, 'player'); // Special behavior tag
        this.healthSystem.addHealthComponent(playerBall, 1000); // Player gets good health
        this.playerId = playerBall.id;

        // Setup Player Controller
        // Assuming CameraSystem has a camera we can use
        // We might need to access the camera from the scene if CameraSystem doesn't expose it easily
        const camera = this.scene.activeCamera;
        this.playerController = new PlayerController(this.scene, playerBall, camera);

        // Make camera follow player
        if (camera) {
            camera.lockedTarget = playerBall.mesh;
        }

        this.matchSystem.state.participants.push({
            id: playerBall.id,
            spawnedAt: Date.now(),
            initialHealth: 1000
        });

        // Spawn AI
        for (let i = 1; i < spawnCount; i++) {
            let position = this.calculateSpawnPosition(i, spawnCount, spawnPattern);
            // Ensure not too close to player
            while (BABYLON.Vector3.Distance(position, playerPos) < 5) {
                position = this.calculateSpawnPosition(i + Math.floor(Math.random() * 10), spawnCount, spawnPattern);
            }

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

        console.log(`Spawned ${spawnCount} entities (1 Player + ${spawnCount - 1} AI)`);
    }

    /**
     * Calculate spawn position based on pattern
     * @private
     * @param {number} index - Entity index
     * @param {number} total - Total entities
     * @param {string} pattern - Spawn pattern
     * @returns {BABYLON.Vector3} - Spawn position
     */
    calculateSpawnPosition(index: number, total: number, pattern: string) {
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
        const eliminatedIds = new Set(this.matchSystem.state.eliminated.map((e: any) => e.id));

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
    onMatchStarted(data: any) {
        console.log('Match started:', data);
    }

    /**
     * Handle match ended event
     * @private
     */
    onMatchEnded(data: any) {
        console.log('Match ended:', data);
        this.isMatchActive = false;

        const isVictory = data.winner && data.winner.id === this.playerId;
        this.ui.showGameOver(isVictory);

        if (this.playerController) {
            // Disable player control? Or leave it for fun.
            // this.playerController.dispose();
        }
    }

    /**
     * Handle phase transition event
     * @private
     */
    onPhaseTransition(data: any) {
        console.log(`Phase transition: ${data.from} -> ${data.to}`);
    }

    /**
     * Handle entity elimination event
     * @private
     */
    onEntityEliminated(data: any) {
        console.log(`Entity ${data.id} eliminated`);

        if (data.id === this.playerId) {
            // Player died
            // Wait for match end or trigger it if we want instant game over?
            // MatchSystem will handle end game if only 1 left.
            // But if player dies early, we might want to spectate.
            // For now, let's just let the match continue until end.
        }
    }
}