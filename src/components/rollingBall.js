import * as BABYLON from 'babylonjs';
import { GameConfig } from '../config/GameConfig.js';

export class RollingBallSystem {
    constructor(scene, entityTracker) {
        this.scene = scene;
        this.entityTracker = entityTracker;
        this.emotions = ['happy', 'sad', 'surprised', 'neutral'];
        this.config = GameConfig.BallConfig;
    }

    createEye(parent, offsetX, offsetZ) {
        // Create eye white
        const eyeWhite = BABYLON.MeshBuilder.CreateSphere('eyeWhite', {
            diameter: 0.3,
            segments: 16
        }, this.scene);

        // Create pupil (black part)
        const pupil = BABYLON.MeshBuilder.CreateSphere('pupil', {
            diameter: 0.15,
            segments: 16
        }, this.scene);

        // Materials
        const whiteMaterial = new BABYLON.StandardMaterial('whiteMat', this.scene);
        whiteMaterial.diffuseColor = new BABYLON.Color3(1, 1, 1);
        eyeWhite.material = whiteMaterial;

        const blackMaterial = new BABYLON.StandardMaterial('blackMat', this.scene);
        blackMaterial.diffuseColor = new BABYLON.Color3(0, 0, 0);
        pupil.material = blackMaterial;

        // Parent eye white to the ball
        eyeWhite.parent = parent;
        pupil.parent = eyeWhite;

        // Position the eye on the ball's surface
        eyeWhite.position = new BABYLON.Vector3(offsetX, 0.3, offsetZ);
        pupil.position = new BABYLON.Vector3(0, 0.1, 0);

        // Add physics to make the pupil wobble
        pupil.physicsImpostor = new BABYLON.PhysicsImpostor(
            pupil,
            BABYLON.PhysicsImpostor.SphereImpostor,
            { mass: 0.1, friction: 0.5, restitution: 0.5 }
        );

        // Add a joint to keep the pupil within the eye white
        new BABYLON.PhysicsJoint(
            BABYLON.PhysicsJoint.BallAndSocketJoint, {
                mainPivot: new BABYLON.Vector3(0, 0, 0),
                connectedPivot: new BABYLON.Vector3(0, 0, 0),
                mainAxis: new BABYLON.Vector3(0, 1, 0),
                connectedAxis: new BABYLON.Vector3(0, 1, 0),
                nativeParams: {
                    maxDistance: 0.1  // Limit how far the pupil can move
                }
            }
        );

        return { eyeWhite, pupil };
    }

    createMouth(parent, emotion) {
        const mouthMaterial = new BABYLON.StandardMaterial('mouthMat', this.scene);
        mouthMaterial.diffuseColor = new BABYLON.Color3(0, 0, 0);
        
        let mouth;
        switch(emotion) {
            case 'happy':
                // Create a curved happy mouth using a torus
                mouth = BABYLON.MeshBuilder.CreateTorus('mouth', {
                    diameter: 0.4,
                    thickness: 0.08,
                    tessellation: 32
                }, this.scene);
                mouth.rotation.x = Math.PI;
                mouth.scaling.y = 0.5;
                break;
                
            case 'sad':
                // Create a curved sad mouth using a torus
                mouth = BABYLON.MeshBuilder.CreateTorus('mouth', {
                    diameter: 0.4,
                    thickness: 0.08,
                    tessellation: 32
                }, this.scene);
                mouth.scaling.y = 0.5;
                break;
                
            case 'surprised':
                // Create a circular surprised mouth
                mouth = BABYLON.MeshBuilder.CreateDisc('mouth', {
                    radius: 0.15
                }, this.scene);
                break;
                
            case 'neutral':
            default:
                // Create a straight line for neutral expression
                mouth = BABYLON.MeshBuilder.CreateBox('mouth', {
                    height: 0.08,
                    width: 0.4,
                    depth: 0.08
                }, this.scene);
                break;
        }

        mouth.material = mouthMaterial;
        mouth.parent = parent;
        
        // Position the mouth below the eyes
        mouth.position = new BABYLON.Vector3(0, 0, 0.35);
        
        return mouth;
    }

    createRollingBall(position) {
        // Create main ball body
        const ball = BABYLON.MeshBuilder.CreateSphere('ball', {
            diameter: this.config.physics.diameter,
            segments: 16
        }, this.scene);
        ball.position = position;

        // Add random color to the ball
        const material = new BABYLON.StandardMaterial('ballMat', this.scene);
        material.diffuseColor = new BABYLON.Color3(
            Math.random() * 0.5 + 0.5,
            Math.random() * 0.5 + 0.5,
            Math.random() * 0.5 + 0.5
        );
        ball.material = material;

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

        // Add googly eyes
        const leftEye = this.createEye(ball, -0.2, 0.3);
        const rightEye = this.createEye(ball, 0.2, 0.3);

        // Add random emotion mouth
        const randomEmotion = this.emotions[Math.floor(Math.random() * this.emotions.length)];
        const mouth = this.createMouth(ball, randomEmotion);

        // Create entity with components
        const entity = {
            mesh: ball,
            eyes: [leftEye, rightEye],
            mouth: mouth,
            emotion: randomEmotion,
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
            cleanup: () => {
                // Cleanup function for proper resource disposal
                if (ball.physicsImpostor) {
                    ball.physicsImpostor.dispose();
                }
                ball.dispose();
                leftEye.eyeWhite.dispose();
                leftEye.pupil.dispose();
                rightEye.eyeWhite.dispose();
                rightEye.pupil.dispose();
                mouth.dispose();
            }
        };

        // Register with entity tracker and add to emotion group
        return this.entityTracker.registerEntity(entity, ['balls', `emotion_${randomEmotion}`]);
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
        if (!this.emotions.includes(newEmotion)) return;

        const entity = this.entityTracker.getEntityById(entityId);
        if (entity) {
            // Remove from old emotion group
            this.entityTracker.entities.get(entityId).cleanup();
            
            // Create new mouth with new emotion
            const newMouth = this.createMouth(entity.mesh, newEmotion);
            
            // Update entity
            this.entityTracker.updateEntity(entityId, {
                mouth: newMouth,
                emotion: newEmotion
            });
        }
    }

    getEmotionStats() {
        return this.emotions.reduce((stats, emotion) => {
            stats[emotion] = this.entityTracker.getEntitiesByGroup(`emotion_${emotion}`).length;
            return stats;
        }, {});
    }
} 