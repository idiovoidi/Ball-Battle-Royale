import * as BABYLON from 'babylonjs';

export class RollingBallSystem {
    constructor(scene) {
        this.scene = scene;
        this.entities = [];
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

    createRollingBall(position) {
        // Create main ball body
        const ball = BABYLON.MeshBuilder.CreateSphere('ball', {
            diameter: 1,
            segments: 16
        }, this.scene);
        ball.position = position;

        // Add random color to the ball
        const material = new BABYLON.StandardMaterial('ballMat', this.scene);
        material.diffuseColor = new BABYLON.Color3(
            Math.random() * 0.5 + 0.5, // Brighter colors (0.5 - 1.0)
            Math.random() * 0.5 + 0.5,
            Math.random() * 0.5 + 0.5
        );
        ball.material = material;

        // Add physics to the ball
        ball.physicsImpostor = new BABYLON.PhysicsImpostor(
            ball,
            BABYLON.PhysicsImpostor.SphereImpostor,
            { mass: 1, restitution: 0.9, friction: 0.5 }
        );

        // Add googly eyes
        const leftEye = this.createEye(ball, -0.2, 0.3);
        const rightEye = this.createEye(ball, 0.2, 0.3);

        // Create entity with components
        const entity = {
            mesh: ball,
            eyes: [leftEye, rightEye],
            addRandomImpulse: () => {
                if (ball.physicsImpostor) {
                    const impulse = new BABYLON.Vector3(
                        (Math.random() - 0.5) * 5,
                        0,
                        (Math.random() - 0.5) * 5
                    );
                    ball.physicsImpostor.applyImpulse(
                        impulse,
                        ball.getAbsolutePosition()
                    );
                }
            }
        };

        this.entities.push(entity);
        return entity;
    }

    createInitialBalls(count = 10) {
        for (let i = 0; i < count; i++) {
            const x = (Math.random() - 0.5) * 15;
            const z = (Math.random() - 0.5) * 15;
            this.createRollingBall(new BABYLON.Vector3(x, 5, z));
        }
    }

    addRandomImpulses() {
        this.entities.forEach(entity => {
            entity.addRandomImpulse();
        });
    }

    startRandomImpulses(interval = 3000) {
        setInterval(() => this.addRandomImpulses(), interval);
    }
} 