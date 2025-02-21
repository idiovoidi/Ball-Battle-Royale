import * as BABYLON from 'babylonjs';
import { DeathEffects } from './DeathEffects.js';

export class BallModel {
    constructor(scene) {
        this.scene = scene;
        this.emotions = ['happy', 'sad', 'surprised', 'neutral'];
        this.deathEffects = new DeathEffects(scene);
        this.activeEntities = new Set();
        this.disposables = new Set();

        // Bind the cleanup method to use in observers
        this._handleSceneDispose = this._handleSceneDispose.bind(this);

        // Add scene observer for cleanup
        this.scene.onDisposeObservable.add(this._handleSceneDispose);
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

        // Add physics to eye white and pupil
        eyeWhite.physicsImpostor = new BABYLON.PhysicsImpostor(
            eyeWhite,
            BABYLON.PhysicsImpostor.SphereImpostor,
            { mass: 0, friction: 0.5, restitution: 0.5 }
        );

        pupil.physicsImpostor = new BABYLON.PhysicsImpostor(
            pupil,
            BABYLON.PhysicsImpostor.SphereImpostor,
            { mass: 0.1, friction: 0.5, restitution: 0.5 }
        );

        // Add a joint to keep the pupil within the eye white
        const joint = new BABYLON.PhysicsJoint(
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

        // Connect the joint between the two physics impostors
        eyeWhite.physicsImpostor.addJoint(pupil.physicsImpostor, joint);

        // Track disposables
        this.disposables.add(whiteMaterial);
        this.disposables.add(blackMaterial);
        this.disposables.add(eyeWhite);
        this.disposables.add(pupil);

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

    applyVisuals(ball) {
        // Add random color to the ball
        const material = new BABYLON.StandardMaterial('ballMat', this.scene);
        material.diffuseColor = new BABYLON.Color3(
            Math.random() * 0.5 + 0.5,
            Math.random() * 0.5 + 0.5,
            Math.random() * 0.5 + 0.5
        );
        ball.material = material;

        // Add googly eyes
        const leftEye = this.createEye(ball, -0.2, 0.3);
        const rightEye = this.createEye(ball, 0.2, 0.3);

        // Add random emotion mouth
        const randomEmotion = this.emotions[Math.floor(Math.random() * this.emotions.length)];
        const mouth = this.createMouth(ball, randomEmotion);

        // Track the entity
        this.activeEntities.add(ball.id);
        this.disposables.add(material);

        return {
            eyes: [leftEye, rightEye],
            mouth,
            emotion: randomEmotion
        };
    }

    changeEmotion(entity, newEmotion) {
        if (!this.emotions.includes(newEmotion)) return;

        // Remove old mouth
        if (entity.mouth) {
            entity.mouth.dispose();
        }

        // Create new mouth with new emotion
        const newMouth = this.createMouth(entity.mesh, newEmotion);

        return {
            mouth: newMouth,
            emotion: newEmotion
        };
    }

    cleanup(entity, shouldShatter = false) {
        if (shouldShatter) {
            this.deathEffects.createShatterEffect(entity);
        } else {
            if (entity.eyes) {
                entity.eyes.forEach(eye => {
                    // Clean up physics impostor before disposing meshes
                    if (eye.pupil && eye.pupil.physicsImpostor) {
                        const impostor = eye.pupil.physicsImpostor;
                        eye.pupil.physicsImpostor = null;
                        impostor.dispose();
                    }
                    if (eye.eyeWhite && eye.eyeWhite.physicsImpostor) {
                        const impostor = eye.eyeWhite.physicsImpostor;
                        eye.eyeWhite.physicsImpostor = null;
                        impostor.dispose();
                    }
                    // Now dispose of the meshes
                    if (eye.eyeWhite) eye.eyeWhite.dispose();
                    if (eye.pupil) eye.pupil.dispose();
                });
            }
            if (entity.mouth) {
                entity.mouth.dispose();
            }
            if (entity.mesh) {
                if (entity.mesh.physicsImpostor) {
                    const impostor = entity.mesh.physicsImpostor;
                    entity.mesh.physicsImpostor = null;
                    impostor.dispose();
                }
                if (entity.mesh.material) {
                    entity.mesh.material.dispose();
                }
                entity.mesh.dispose();
            }
        }

        // Remove from active entities
        if (entity.id) {
            this.activeEntities.delete(entity.id);
        }
    }

    _handleSceneDispose() {
        // Clean up all active entities
        for (const entityId of this.activeEntities) {
            this.cleanup({ id: entityId }, false);
        }

        // Dispose of all tracked disposables
        for (const disposable of this.disposables) {
            if (disposable && !disposable.isDisposed()) {
                disposable.dispose();
            }
        }

        // Clear collections
        this.activeEntities.clear();
        this.disposables.clear();

        // Clean up death effects
        if (this.deathEffects) {
            this.deathEffects.cleanup();
        }

        // Remove scene observer
        if (this.scene) {
            this.scene.onDisposeObservable.removeCallback(this._handleSceneDispose);
        }
    }

    dispose() {
        this._handleSceneDispose();
        this.scene = null;
        this.deathEffects = null;
    }
} 