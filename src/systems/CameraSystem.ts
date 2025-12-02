import * as BABYLON from 'babylonjs';

export class CameraSystem {
    scene: BABYLON.Scene;
    camera: BABYLON.ArcRotateCamera;

    constructor(scene: BABYLON.Scene) {
        this.scene = scene;
        this.camera = this.createCamera();
        this.setupCamera();
    }

    createCamera(): BABYLON.ArcRotateCamera {
        return new BABYLON.ArcRotateCamera(
            'mainCamera',
            0,
            Math.PI / 3,
            20,
            new BABYLON.Vector3(0, 0, 0),
            this.scene
        );
    }

    setupCamera(): BABYLON.ArcRotateCamera {
        // Attach camera controls
        this.camera.attachControl(true);

        // Set initial position
        this.camera.setPosition(new BABYLON.Vector3(0, 15, -20));

        // Set camera limits
        this.camera.lowerRadiusLimit = 10;
        this.camera.upperRadiusLimit = 30;
        this.camera.lowerBetaLimit = 0.1;
        this.camera.upperBetaLimit = Math.PI / 2;

        // Adjust camera speed
        this.camera.wheelPrecision = 50;
        this.camera.pinchPrecision = 50;

        // Enable camera collisions
        this.camera.checkCollisions = true;

        return this.camera;
    }

    getCamera(): BABYLON.ArcRotateCamera {
        return this.camera;
    }

    setTarget(target: BABYLON.AbstractMesh | BABYLON.Vector3): void {
        this.camera.setTarget(target);
    }

    setPosition(position: BABYLON.Vector3): void {
        this.camera.setPosition(position);
    }

    // Add smooth follow functionality
    followTarget(target: BABYLON.AbstractMesh, speed: number = 0.05): void {
        this.scene.registerBeforeRender(() => {
            if (!target || target.isDisposed()) return;

            const targetPosition = target.getAbsolutePosition();
            const currentTarget = this.camera.target;

            // Smoothly interpolate camera target position
            const newTarget = BABYLON.Vector3.Lerp(
                currentTarget,
                targetPosition,
                speed
            );

            this.camera.setTarget(newTarget);
        });
    }

    // Add camera shake effect
    shake(duration: number = 1000, intensity: number = 0.5): void {
        let startTime = Date.now();
        let originalPosition = this.camera.position.clone();

        const observer = this.scene.onBeforeRenderObservable.add(() => {
            const currentTime = Date.now();
            const elapsedTime = currentTime - startTime;

            if (elapsedTime < duration) {
                const offsetX = (Math.random() - 0.5) * intensity;
                const offsetY = (Math.random() - 0.5) * intensity;
                const offsetZ = (Math.random() - 0.5) * intensity;

                this.camera.position = originalPosition.add(
                    new BABYLON.Vector3(offsetX, offsetY, offsetZ)
                );
            } else {
                this.camera.position = originalPosition;
                this.scene.onBeforeRenderObservable.remove(observer);
            }
        });
    }
} 