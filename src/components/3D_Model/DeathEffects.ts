import * as BABYLON from 'babylonjs';
import { TrackedEntity } from '../../systems/EntityTrackerSystem';

export class DeathEffects {
    scene: BABYLON.Scene;
    fragments: BABYLON.Mesh[];

    constructor(scene: BABYLON.Scene) {
        this.scene = scene;
        this.fragments = [];
    }

    createShatterEffect(entity: TrackedEntity) {
        const { mesh, eyes, mouth } = entity as any; // Casting to any for now as TrackedEntity might not have eyes/mouth yet
        if (!mesh || mesh.isDisposed()) return;

        const position = mesh.position.clone();
        const color = mesh.material instanceof BABYLON.StandardMaterial ? mesh.material.diffuseColor.clone() : new BABYLON.Color3(1, 1, 1);

        // Create fragments first
        const fragmentPromises: Promise<BABYLON.Mesh | null>[] = [];
        for (let i = 0; i < 8; i++) {
            fragmentPromises.push(this.createFragment(position, color));
        }

        // Handle eye debris
        const eyePromises: Promise<any>[] = [];
        if (eyes) {
            eyes.forEach((eye: any) => {
                if (eye && eye.eyeWhite && !eye.eyeWhite.isDisposed()) {
                    eyePromises.push(this.createEyeDebris(eye));
                }
            });
        }

        // Wait for all physics to be initialized before cleanup
        Promise.all([...fragmentPromises, ...eyePromises]).then(() => {
            // Cleanup original parts in correct order
            if (mouth && !mouth.isDisposed()) {
                mouth.dispose();
            }

            // Safely dispose of physics first
            if (mesh && !mesh.isDisposed() && mesh.physicsImpostor) {
                const impostor = mesh.physicsImpostor;
                mesh.physicsImpostor = null;
                impostor.dispose();
            }

            // Then dispose of the mesh
            if (mesh && !mesh.isDisposed()) {
                mesh.dispose();
            }
        });
    }

    createFragment(position: BABYLON.Vector3, color: BABYLON.Color3, scale: number = 1): Promise<BABYLON.Mesh | null> {
        return new Promise((resolve) => {
            const fragment = BABYLON.MeshBuilder.CreatePolyhedron('fragment', {
                type: Math.floor(Math.random() * 4),
                size: 0.2 * scale
            }, this.scene);

            fragment.position = position.clone();

            fragment.rotation = new BABYLON.Vector3(
                Math.random() * Math.PI * 2,
                Math.random() * Math.PI * 2,
                Math.random() * Math.PI * 2
            );

            const material = new BABYLON.StandardMaterial('fragmentMat', this.scene);
            material.diffuseColor = color;
            fragment.material = material;

            this.fragments.push(fragment);

            const impulseDir = new BABYLON.Vector3(
                (Math.random() - 0.5) * 2,
                Math.random() * 2,
                (Math.random() - 0.5) * 2
            ).scale(2);

            // Initialize physics
            if (fragment && !fragment.isDisposed()) {
                fragment.physicsImpostor = new BABYLON.PhysicsImpostor(
                    fragment,
                    BABYLON.PhysicsImpostor.ConvexHullImpostor,
                    {
                        mass: 0.1,
                        friction: 0.5,
                        restitution: 0.6
                    }
                );

                // Apply impulse after physics is ready
                this.scene.executeWhenReady(() => {
                    if (fragment && !fragment.isDisposed() && fragment.physicsImpostor) {
                        try {
                            fragment.physicsImpostor.applyImpulse(impulseDir, fragment.position);
                        } catch (error) {
                            console.warn('Failed to apply impulse to fragment:', error);
                        }
                    }
                    resolve(fragment);
                });
            } else {
                resolve(null);
            }

            // Remove fragment after delay
            setTimeout(() => {
                if (fragment && !fragment.isDisposed()) {
                    if (fragment.physicsImpostor) {
                        const impostor = fragment.physicsImpostor;
                        fragment.physicsImpostor = null;
                        impostor.dispose();
                    }
                    fragment.dispose();
                    const index = this.fragments.indexOf(fragment);
                    if (index > -1) {
                        this.fragments.splice(index, 1);
                    }
                }
            }, 5000);
        });
    }

    createEyeDebris(eye: any): Promise<any> {
        return new Promise((resolve) => {
            const { eyeWhite, pupil } = eye;
            if (!eyeWhite || !pupil || eyeWhite.isDisposed() || pupil.isDisposed()) {
                resolve(null);
                return;
            }

            const eyeWhitePos = eyeWhite.getAbsolutePosition();
            const pupilPos = pupil.getAbsolutePosition();

            if (pupil.physicsImpostor) {
                const impostor = pupil.physicsImpostor;
                pupil.physicsImpostor = null;
                impostor.dispose();
            }

            eyeWhite.parent = null;
            pupil.parent = null;

            eyeWhite.position = eyeWhitePos;
            pupil.position = pupilPos;

            this.fragments.push(eyeWhite, pupil);

            const impulseDir = new BABYLON.Vector3(
                (Math.random() - 0.5) * 2,
                Math.random() * 3,
                (Math.random() - 0.5) * 2
            );

            // Initialize physics
            if (eyeWhite && !eyeWhite.isDisposed()) {
                eyeWhite.physicsImpostor = new BABYLON.PhysicsImpostor(
                    eyeWhite,
                    BABYLON.PhysicsImpostor.SphereImpostor,
                    {
                        mass: 0.2,
                        friction: 0.5,
                        restitution: 0.8
                    }
                );
            }

            if (pupil && !pupil.isDisposed()) {
                pupil.physicsImpostor = new BABYLON.PhysicsImpostor(
                    pupil,
                    BABYLON.PhysicsImpostor.SphereImpostor,
                    {
                        mass: 0.1,
                        friction: 0.5,
                        restitution: 0.8
                    }
                );
            }

            // Apply impulses after physics is ready
            this.scene.executeWhenReady(() => {
                try {
                    if (eyeWhite && !eyeWhite.isDisposed() && eyeWhite.physicsImpostor) {
                        eyeWhite.physicsImpostor.applyImpulse(impulseDir.scale(2), eyeWhite.position);
                    }
                    if (pupil && !pupil.isDisposed() && pupil.physicsImpostor) {
                        pupil.physicsImpostor.applyImpulse(impulseDir.scale(1.5), pupil.position);
                    }
                } catch (error) {
                    console.warn('Failed to apply impulse to eye debris:', error);
                }
                resolve({ eyeWhite, pupil });
            });

            // Remove after delay
            setTimeout(() => {
                if (eyeWhite && !eyeWhite.isDisposed()) {
                    if (eyeWhite.physicsImpostor) {
                        const impostor = eyeWhite.physicsImpostor;
                        eyeWhite.physicsImpostor = null;
                        impostor.dispose();
                    }
                    eyeWhite.dispose();
                }
                if (pupil && !pupil.isDisposed()) {
                    if (pupil.physicsImpostor) {
                        const impostor = pupil.physicsImpostor;
                        pupil.physicsImpostor = null;
                        impostor.dispose();
                    }
                    pupil.dispose();
                }

                const index1 = this.fragments.indexOf(eyeWhite);
                const index2 = this.fragments.indexOf(pupil);
                if (index1 > -1) this.fragments.splice(index1, 1);
                if (index2 > -1) this.fragments.splice(index2, 1);
            }, 5000);
        });
    }

    cleanup() {
        // Clean up any remaining fragments
        this.fragments.forEach(fragment => {
            if (fragment && !fragment.isDisposed()) {
                if (fragment.physicsImpostor) {
                    const impostor = fragment.physicsImpostor;
                    fragment.physicsImpostor = null;
                    impostor.dispose();
                }
                fragment.dispose();
            }
        });
        this.fragments = [];
    }
}