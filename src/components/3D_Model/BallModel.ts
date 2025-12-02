import * as BABYLON from 'babylonjs';
import { DeathEffects } from './DeathEffects';
import { withErrorHandling, withEntityValidation, withSceneValidation, withSafeDisposal, withResourceTracking } from '../../utils/Decorators';
import { TrackedEntity } from '../../systems/EntityTrackerSystem';

export class BallModel {
    scene: BABYLON.Scene;
    emotions: string[];
    deathEffects: DeathEffects;
    activeEntities: Set<number>;
    disposables: Set<BABYLON.Nullable<BABYLON.IDisposable>>;

    constructor(scene: BABYLON.Scene) {
        this.scene = scene;
        this.emotions = ['happy', 'sad', 'surprised', 'neutral'];
        this.deathEffects = new DeathEffects(scene);
        this.activeEntities = new Set();
        this.disposables = new Set();

        // Bind methods and wrap them with higher-order functions
        this._handleSceneDispose = withSafeDisposal(
            withErrorHandling(this._handleSceneDispose.bind(this), '_handleSceneDispose'),
            '_handleSceneDispose'
        );

        this.createEye = withResourceTracking(
            withSceneValidation(this.createEye.bind(this), 'createEye'),
            'createEye'
        );

        this.createMouth = withResourceTracking(
            withSceneValidation(this.createMouth.bind(this), 'createMouth'),
            'createMouth'
        );

        this.applyVisuals = withErrorHandling(
            withSceneValidation(this.applyVisuals.bind(this), 'applyVisuals'),
            'applyVisuals'
        );

        this.changeEmotion = withErrorHandling(
            withEntityValidation(this.changeEmotion.bind(this), 'changeEmotion'),
            'changeEmotion'
        );

        this.cleanup = withErrorHandling(
            withEntityValidation(this.cleanup.bind(this), 'cleanup'),
            'cleanup'
        );

        this.dispose = withSafeDisposal(this.dispose.bind(this), 'dispose');

        // Add scene observer for cleanup
        this.scene.onDisposeObservable.add(this._handleSceneDispose);
    }

    createEye(parent: BABYLON.TransformNode, offsetX: number, offsetZ: number) {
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

    createMouth(parent: BABYLON.TransformNode, emotion: string) {
        const mouthMaterial = new BABYLON.StandardMaterial('mouthMat', this.scene);
        mouthMaterial.diffuseColor = new BABYLON.Color3(0, 0, 0);

        let mouth: BABYLON.Mesh;
        switch (emotion) {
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

    applyVisuals(ball: BABYLON.Mesh & { id: number }) {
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

    changeEmotion(entity: TrackedEntity, newEmotion: string) {
        if (!this.emotions.includes(newEmotion)) return;

        // Remove old mouth
        if ((entity as any).mouth) {
            (entity as any).mouth.dispose();
        }

        // Create new mouth with new emotion
        const newMouth = this.createMouth(entity.mesh as BABYLON.Mesh, newEmotion);

        return {
            mouth: newMouth,
            emotion: newEmotion
        };
    }

    _handleSceneDispose() {
        // Clean up all active entities first
        const activeEntitiesCopy = [...this.activeEntities];
        for (const entityId of activeEntitiesCopy) {
            try {
                this.cleanup({ id: entityId } as any, false);
            } catch (error) {
                console.warn(`Failed to cleanup entity ${entityId}:`, error);
            }
        }

        // Dispose of all tracked disposables
        const disposablesCopy = [...this.disposables];
        for (const disposable of disposablesCopy) {
            try {
                if (disposable && !(disposable as any).isDisposed()) { // Cast to any to access isDisposed if not on interface
                    // Check if it's a mesh with physics
                    if ((disposable as any).physicsImpostor) {
                        const impostor = (disposable as any).physicsImpostor;
                        (disposable as any).physicsImpostor = null;
                        impostor.dispose();
                    }
                    disposable.dispose();
                }
            } catch (error) {
                console.warn('Failed to dispose resource:', error);
            }
        }

        // Clear collections
        this.activeEntities.clear();
        this.disposables.clear();

        // Clean up death effects
        if (this.deathEffects) {
            try {
                this.deathEffects.cleanup();
            } catch (error) {
                console.warn('Failed to cleanup death effects:', error);
            }
        }

        // Remove scene observer
        if (this.scene) {
            try {
                this.scene.onDisposeObservable.removeCallback(this._handleSceneDispose);
            } catch (error) {
                console.warn('Failed to remove scene observer:', error);
            }
        }
    }

    dispose() {
        try {
            this._handleSceneDispose();
        } catch (error) {
            console.warn('Error during disposal:', error);
        } finally {
            // Ensure these are always nullified
            // @ts-ignore
            this.scene = null;
            // @ts-ignore
            this.deathEffects = null;
            // @ts-ignore
            this.activeEntities = null;
            // @ts-ignore
            this.disposables = null;
        }
    }

    cleanup(entity: TrackedEntity, shouldShatter = false) {
        if (!entity) return;

        try {
            if (shouldShatter && this.deathEffects) {
                this.deathEffects.createShatterEffect(entity);
            } else {
                const entityAny = entity as any;
                if (entityAny.eyes) {
                    entityAny.eyes.forEach((eye: any) => {
                        try {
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

                            // Dispose materials
                            if (eye.eyeWhite && eye.eyeWhite.material) {
                                eye.eyeWhite.material.dispose();
                            }
                            if (eye.pupil && eye.pupil.material) {
                                eye.pupil.material.dispose();
                            }

                            // Now dispose of the meshes
                            if (eye.eyeWhite) eye.eyeWhite.dispose();
                            if (eye.pupil) eye.pupil.dispose();
                        } catch (error) {
                            console.warn('Failed to cleanup eye:', error);
                        }
                    });
                }

                if (entityAny.mouth) {
                    try {
                        if (entityAny.mouth.material) {
                            entityAny.mouth.material.dispose();
                        }
                        entityAny.mouth.dispose();
                    } catch (error) {
                        console.warn('Failed to cleanup mouth:', error);
                    }
                }

                if (entity.mesh) {
                    try {
                        if (entity.mesh.physicsImpostor) {
                            const impostor = entity.mesh.physicsImpostor;
                            entity.mesh.physicsImpostor = null;
                            impostor.dispose();
                        }
                        if (entity.mesh.material) {
                            entity.mesh.material.dispose();
                        }
                        entity.mesh.dispose();
                    } catch (error) {
                        console.warn('Failed to cleanup mesh:', error);
                    }
                }
            }

            // Remove from active entities
            if (entity.id) {
                this.activeEntities.delete(entity.id);
            }
        } catch (error) {
            console.warn('Error during cleanup:', error);
        }
    }
} 