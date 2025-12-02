import * as BABYLON from 'babylonjs';
import { GameConfig } from '../config/GameConfig.js';
import { BallModel } from './3D_Model/BallModel.js';
import { BallBehavior } from './BallBehavior.js';

export class RollingBallSystem {
    constructor(scene, entityTracker) {
        this.scene = scene;
        this.entityTracker = entityTracker;
        this.config = GameConfig.BallConfig;
        this.visualSystem = new BallModel(scene);
        this.behaviorSystem = new BallBehavior(this.config);
        this.updateInterval = null;
    }

    createRollingBall(position, behavior = null) {
        // Create main ball body
        const ball = BABYLON.MeshBuilder.CreateSphere('ball', {
            diameter: this.config.physics.diameter,
            segments: 16
        }, this.scene);
        ball.position = position;

        // Enable collisions for the ball
        ball.checkCollisions = true;

        // Add physics to the ball with proper collision settings
        ball.physicsImpostor = new BABYLON.PhysicsImpostor(
            ball,
            BABYLON.PhysicsImpostor.SphereImpostor,
            { 
                mass: this.config.physics.mass, 
                restitution: this.config.physics.restitution, 
                friction: this.config.physics.friction,
                ignoreParent: true
            }
        );

        // Ensure the ball's name is set for collision detection
        ball.name = 'ball';

        // Apply visuals using the visual system
        const visuals = this.visualSystem.applyVisuals(ball);

        // Assign random behavior if none specified
        const ballBehavior = behavior || this.behaviorSystem.getRandomBehavior();

        // Create entity with components and AI behavior
        const entity = {
            id: Math.random().toString(36).substr(2, 9),
            mesh: ball,
            behavior: ballBehavior,
            ...visuals,
            velocity: new BABYLON.Vector3(0, 0, 0),
            target: null,
            state: {
                lastBehaviorUpdate: 0,
                behaviorUpdateInterval: 500, // ms
                wanderAngle: Math.random() * Math.PI * 2,
                isAvoiding: false,
                followTarget: null
            },
            addImpulse: (impulse) => {
                if (ball.physicsImpostor) {
                    ball.physicsImpostor.applyImpulse(
                        impulse,
                        ball.getAbsolutePosition()
                    );
                }
            },
            cleanup: (shouldShatter = false) => {
                if (ball.physicsImpostor) {
                    ball.physicsImpostor.dispose();
                }
                this.visualSystem.cleanup(entity, shouldShatter);
            }
        };

        // Register with entity tracker and add to behavior group
        return this.entityTracker.registerEntity(entity, ['balls', `emotion_${visuals.emotion}`, `behavior_${ballBehavior}`]);
    }

    createInitialBalls(count = this.config.initial.count) {
        for (let i = 0; i < count; i++) {
            const x = (Math.random() - 0.5) * this.config.initial.spawnAreaSize;
            const z = (Math.random() - 0.5) * this.config.initial.spawnAreaSize;
            this.createRollingBall(new BABYLON.Vector3(x, this.config.initial.spawnHeight, z));
        }
    }

    startBehaviorSystem() {
        // Clear any existing interval
        if (this.updateInterval) {
            clearInterval(this.updateInterval);
        }

        // Start the behavior update loop
        this.updateInterval = setInterval(() => {
            const balls = this.entityTracker.getEntitiesByGroup('balls');
            balls.forEach(ball => this.behaviorSystem.updateBallBehavior(ball, this.entityTracker));
        }, 100); // Update every 100ms
    }

    stopBehaviorSystem() {
        if (this.updateInterval) {
            clearInterval(this.updateInterval);
            this.updateInterval = null;
        }
    }

    changeEmotion(entityId, newEmotion) {
        const entity = this.entityTracker.getEntityById(entityId);
        if (entity) {
            const newVisuals = this.visualSystem.changeEmotion(entity, newEmotion);
            if (newVisuals) {
                this.entityTracker.updateEntity(entityId, newVisuals);
            }
        }
    }

    getEmotionStats() {
        return this.visualSystem.emotions.reduce((stats, emotion) => {
            stats[emotion] = this.entityTracker.getEntitiesByGroup(`emotion_${emotion}`).length;
            return stats;
        }, {});
    }

    dispose() {
        this.stopBehaviorSystem();
        const balls = this.entityTracker.getEntitiesByGroup('balls');
        balls.forEach(ball => ball.cleanup());
    }
} 