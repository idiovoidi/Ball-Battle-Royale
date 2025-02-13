import * as BABYLON from 'babylonjs';
import { GameConfig } from '../config/GameConfig.js';
import { BallModel } from './3D_Model/BallModel.js';

export class RollingBallSystem {
    constructor(scene, entityTracker) {
        this.scene = scene;
        this.entityTracker = entityTracker;
        this.config = GameConfig.BallConfig;
        this.visualSystem = new BallModel(scene);
        this.behaviors = ['seeker', 'wanderer', 'avoider', 'follower'];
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
        const ballBehavior = behavior || this.behaviors[Math.floor(Math.random() * this.behaviors.length)];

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

    updateBallBehavior(entity) {
        const now = Date.now();
        if (now - entity.state.lastBehaviorUpdate < entity.state.behaviorUpdateInterval) {
            return;
        }
        entity.state.lastBehaviorUpdate = now;

        const position = entity.mesh.position;
        let impulse = new BABYLON.Vector3(0, 0, 0);

        switch (entity.behavior) {
            case 'seeker':
                // Seeks the center of the arena
                const centerDir = new BABYLON.Vector3(0, 0, 0).subtract(position).normalize();
                impulse = centerDir.scale(this.config.movement.impulseStrength * 0.5);
                break;

            case 'wanderer':
                // Random wandering behavior with smooth transitions
                entity.state.wanderAngle += (Math.random() - 0.5) * 0.5;
                impulse = new BABYLON.Vector3(
                    Math.cos(entity.state.wanderAngle),
                    0,
                    Math.sin(entity.state.wanderAngle)
                ).scale(this.config.movement.impulseStrength * 0.3);
                break;

            case 'avoider':
                // Avoids other balls
                const nearbyBalls = this.entityTracker.getEntitiesByGroup('balls').filter(other => 
                    other.id !== entity.id && 
                    BABYLON.Vector3.Distance(other.mesh.position, position) < 3
                );
                
                if (nearbyBalls.length > 0) {
                    const avoidDir = new BABYLON.Vector3(0, 0, 0);
                    nearbyBalls.forEach(other => {
                        const away = position.subtract(other.mesh.position).normalize();
                        avoidDir.addInPlace(away);
                    });
                    impulse = avoidDir.normalize().scale(this.config.movement.impulseStrength * 0.7);
                    entity.state.isAvoiding = true;
                } else if (entity.state.isAvoiding) {
                    // Return to random movement when not avoiding
                    entity.state.isAvoiding = false;
                    impulse = new BABYLON.Vector3(
                        Math.random() - 0.5,
                        0,
                        Math.random() - 0.5
                    ).normalize().scale(this.config.movement.impulseStrength * 0.3);
                }
                break;

            case 'follower':
                // Follows another random ball
                if (!entity.state.followTarget) {
                    const possibleTargets = this.entityTracker.getEntitiesByGroup('balls')
                        .filter(other => other.id !== entity.id);
                    if (possibleTargets.length > 0) {
                        entity.state.followTarget = possibleTargets[
                            Math.floor(Math.random() * possibleTargets.length)
                        ];
                    }
                }
                
                if (entity.state.followTarget) {
                    const targetPos = entity.state.followTarget.mesh.position;
                    const distance = BABYLON.Vector3.Distance(targetPos, position);
                    
                    if (distance > 2) {
                        const followDir = targetPos.subtract(position).normalize();
                        impulse = followDir.scale(this.config.movement.impulseStrength * 0.4);
                    } else {
                        // Switch targets occasionally when close
                        if (Math.random() < 0.1) {
                            entity.state.followTarget = null;
                        }
                    }
                }
                break;
        }

        // Apply the calculated impulse
        if (impulse.length() > 0) {
            entity.addImpulse(impulse);
        }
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
            balls.forEach(ball => this.updateBallBehavior(ball));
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