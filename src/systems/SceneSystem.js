import * as BABYLON from 'babylonjs';
import * as CANNON from 'cannon-es';

export class SceneSystem {
    constructor(engine) {
        this.engine = engine;
        this.scene = this.createScene();
        this.setupPhysics();
        this.setupGround();
        this.setupLighting();
    }

    createScene() {
        const scene = new BABYLON.Scene(this.engine);
        scene.clearColor = new BABYLON.Color3(0.1, 0.1, 0.2); // Dark blue-ish background
        return scene;
    }

    setupPhysics() {
        const gravityVector = new BABYLON.Vector3(0, -9.81, 0);
        const physicsPlugin = new BABYLON.CannonJSPlugin(true, 10, CANNON);
        this.scene.enablePhysics(gravityVector, physicsPlugin);
        
        // Enable collision detection
        this.scene.collisionsEnabled = true;
        
        // Configure physics engine
        const physicsEngine = this.scene.getPhysicsEngine();
        physicsEngine.setTimeStep(1/60);
        
        // Enable debug mode in development
        if (process.env.NODE_ENV === 'development') {
            this.scene.debugLayer.show();
        }
    }

    setupGround() {
        // Create arena ground
        const ground = BABYLON.MeshBuilder.CreateGround('ground', {
            width: 20,
            height: 20,
            subdivisions: 1
        }, this.scene);
        
        // Add material to ground
        const groundMaterial = new BABYLON.StandardMaterial('groundMat', this.scene);
        groundMaterial.diffuseColor = new BABYLON.Color3(0.2, 0.2, 0.2);
        ground.material = groundMaterial;
        
        ground.physicsImpostor = new BABYLON.PhysicsImpostor(
            ground,
            BABYLON.PhysicsImpostor.BoxImpostor,
            { mass: 0, restitution: 0.9, friction: 0.5 }
        );

        return ground;
    }

    setupLighting() {
        const light = new BABYLON.HemisphericLight(
            'light',
            new BABYLON.Vector3(0, 1, 0),
            this.scene
        );
        light.intensity = 0.7;
        return light;
    }

    startRenderLoop() {
        this.engine.runRenderLoop(() => {
            this.scene.render();
        });
    }

    handleResize() {
        this.engine.resize();
    }

    showInspector() {
        if (process.env.NODE_ENV === 'development') {
            import('babylonjs-inspector').then(({ Inspector }) => {
                Inspector.Show(this.scene, {});
            });
        }
    }

    getScene() {
        return this.scene;
    }
} 