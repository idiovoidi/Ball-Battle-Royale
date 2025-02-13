import * as BABYLON from 'babylonjs';
import { GameConfig } from '../config/GameConfig.js';
import { BallModel } from './3D_Model/BallModel.js';

export class RollingBallSystem {
    constructor(scene, entityTracker) {
        this.scene = scene;
        this.entityTracker = entityTracker;
        this.config = GameConfig.BallConfig;
        this.visualSystem = new BallModel(scene);
    }

    createRollingBall(position) {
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

        // Create entity with components
        const entity = {
            mesh: ball,
            ...visuals,
            addRandomImpulse: () => {
                if (ball.physicsImpostor) {
                    const impulse = new BABYLON.Vector3(
                        (Math.random() - 0.5) * this.config.movement.impulseStrength,
                        0,
                        (Math.random() - 0.5) * this.config.movement.impulseStrength
                    );
                    ball.physicsImpostor.applyImpulse(
                        impulse,
                        ball.getAbsolutePosition()
                    );
                }
            },
            cleanup: (shouldShatter = false) => {
                // Cleanup function for proper resource disposal
                if (ball.physicsImpostor) {
                    ball.physicsImpostor.dispose();
                }
                this.visualSystem.cleanup(entity, shouldShatter);
            }
        };

        // Register with entity tracker and add to emotion group
        return this.entityTracker.registerEntity(entity, ['balls', `emotion_${visuals.emotion}`]);
    }

    createInitialBalls(count = this.config.initial.count) {
        for (let i = 0; i < count; i++) {
            const x = (Math.random() - 0.5) * this.config.initial.spawnAreaSize;
            const z = (Math.random() - 0.5) * this.config.initial.spawnAreaSize;
            this.createRollingBall(new BABYLON.Vector3(x, this.config.initial.spawnHeight, z));
        }
    }

    addRandomImpulses() {
        this.entityTracker.getEntitiesByGroup('balls').forEach(entity => {
            entity.addRandomImpulse();
        });
    }

    startRandomImpulses(interval = this.config.movement.impulseInterval) {
        setInterval(() => this.addRandomImpulses(), interval);
    }

    changeEmotion(entityId, newEmotion) {
        const entity = this.entityTracker.getEntityById(entityId);
        if (entity) {
            const newVisuals = this.visualSystem.changeEmotion(entity, newEmotion);
            if (newVisuals) {
                // Update entity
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
} 