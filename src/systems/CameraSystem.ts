import * as BABYLON from 'babylonjs';

export class CameraSystem {
    constructor(scene) {
        this.scene = scene;
        this.camera = this.createCamera();
        this.setupCamera();
    }

    createCamera() {
        return new BABYLON.ArcRotateCamera(
            'mainCamera',
            0,
            Math.PI/3,
            20,
            new BABYLON.Vector3(0, 0, 0),
            this.scene
        );
    }

    setupCamera() {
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

    getCamera() {
        return this.camera;
    }

    setTarget(target) {
        this.camera.setTarget(target);
    }

    setPosition(position) {
        this.camera.setPosition(position);
    }

    // Add smooth follow functionality
    followTarget(target, speed = 0.05) {
        this.scene.registerBeforeRender(() => {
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
    shake(duration = 1000, intensity = 0.5) {
        let startTime = Date.now();
        let originalPosition = this.camera.position.clone();
        
        this.scene.registerBeforeRender(() => {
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
                this.scene.unregisterBeforeRender(this);
            }
        });
    }
} 