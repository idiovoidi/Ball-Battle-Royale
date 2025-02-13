import * as BABYLON from 'babylonjs';

export class DeathEffects {
    constructor(scene) {
        this.scene = scene;
        this.fragments = [];
    }

    createShatterEffect(entity) {
        const { mesh, eyes, mouth } = entity;
        const position = mesh.position.clone();
        const color = mesh.material.diffuseColor;

        // Create fragments in next frame to ensure physics is ready
        setTimeout(() => {
            // Create fragments
            for (let i = 0; i < 8; i++) {
                this.createFragment(position, color);
            }

            // Turn eyes into physics debris
            if (eyes) {
                eyes.forEach(eye => this.createEyeDebris(eye));
            }

            // Cleanup original parts in correct order
            if (mouth) {
                mouth.dispose();
            }

            // Safely dispose of physics first
            if (mesh && mesh.physicsImpostor) {
                const impostor = mesh.physicsImpostor;
                mesh.physicsImpostor = null; // Remove reference before disposal
                impostor.dispose();
            }

            // Then dispose of the mesh
            if (mesh) {
                mesh.dispose();
            }
        }, 0);
    }

    createFragment(position, color, scale = 1) {
        const fragment = BABYLON.MeshBuilder.CreatePolyhedron('fragment', {
            type: Math.floor(Math.random() * 4), // Random polyhedron type
            size: 0.2 * scale
        }, this.scene);

        fragment.position = position.clone();
        
        // Add random rotation
        fragment.rotation = new BABYLON.Vector3(
            Math.random() * Math.PI * 2,
            Math.random() * Math.PI * 2,
            Math.random() * Math.PI * 2
        );

        // Apply material with the ball's color
        const material = new BABYLON.StandardMaterial('fragmentMat', this.scene);
        material.diffuseColor = color;
        fragment.material = material;

        // Store fragment for cleanup
        this.fragments.push(fragment);

        // Prepare impulse direction
        const impulseDir = new BABYLON.Vector3(
            (Math.random() - 0.5) * 2,
            Math.random() * 2,
            (Math.random() - 0.5) * 2
        ).scale(2);

        // Add physics with a promise to ensure proper initialization
        const initPhysics = () => {
            return new Promise((resolve) => {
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
                    // Wait for physics to be ready
                    this.scene.executeWhenReady(() => {
                        resolve();
                    });
                }
            });
        };

        // Initialize physics and apply impulse
        setTimeout(async () => {
            await initPhysics();
            setTimeout(() => {
                if (fragment && !fragment.isDisposed() && fragment.physicsImpostor) {
                    try {
                        fragment.physicsImpostor.applyImpulse(impulseDir, fragment.position);
                    } catch (error) {
                        console.warn('Failed to apply impulse to fragment:', error);
                    }
                }
            }, 100); // Additional delay for physics stability
        }, 0);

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

        return fragment;
    }

    createEyeDebris(eye) {
        const { eyeWhite, pupil } = eye;
        
        if (!eyeWhite || !pupil) return;

        // Get current positions before disposing
        const eyeWhitePos = eyeWhite.getAbsolutePosition();
        const pupilPos = pupil.getAbsolutePosition();
        
        // Remove physics and parenting in correct order
        if (pupil.physicsImpostor) {
            const impostor = pupil.physicsImpostor;
            pupil.physicsImpostor = null;
            impostor.dispose();
        }
        
        eyeWhite.parent = null;
        pupil.parent = null;

        // Set positions
        eyeWhite.position = eyeWhitePos;
        pupil.position = pupilPos;

        // Store for cleanup
        this.fragments.push(eyeWhite, pupil);

        // Prepare impulse direction
        const impulseDir = new BABYLON.Vector3(
            (Math.random() - 0.5) * 2,
            Math.random() * 3,
            (Math.random() - 0.5) * 2
        );

        // Initialize physics with promises
        const initEyePhysics = () => {
            return new Promise((resolve) => {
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
                this.scene.executeWhenReady(() => {
                    resolve();
                });
            });
        };

        // Initialize physics and apply impulses
        setTimeout(async () => {
            await initEyePhysics();
            setTimeout(() => {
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
            }, 100); // Additional delay for physics stability
        }, 0);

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