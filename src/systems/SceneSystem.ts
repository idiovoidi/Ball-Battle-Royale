import * as BABYLON from 'babylonjs';
import * as CANNON from 'cannon-es';
import { GroundTexture } from '../components/textures/GroundTexture';
import { StadiumLights } from '../components/lighting/StadiumLights';

export class SceneSystem {
    engine: BABYLON.Engine;
    scene: BABYLON.Scene;
    groundTexture: GroundTexture;
    stadiumLights: StadiumLights;

    constructor(engine: BABYLON.Engine) {
        this.engine = engine;
        this.scene = this.createScene();
        this.setupPhysics();
        this.groundTexture = new GroundTexture(this.scene);
        this.setupGround();
        this.setupLighting();
        this.stadiumLights = new StadiumLights(this.scene);
    }

    createScene() {
        const scene = new BABYLON.Scene(this.engine);
        scene.clearColor = new BABYLON.Color4(0.1, 0.1, 0.2, 1); // Dark blue-ish background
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
        if (physicsEngine) {
            physicsEngine.setTimeStep(1 / 60);
        }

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
            subdivisions: 20  // Increased for better texture detail
        }, this.scene);

        // Create and configure ground material
        const groundMaterial = new BABYLON.StandardMaterial('groundMat', this.scene);
        groundMaterial.diffuseTexture = this.groundTexture.getProceduralTexture();
        groundMaterial.bumpTexture = this.groundTexture.getProceduralTexture();
        if (groundMaterial.bumpTexture) {
            groundMaterial.bumpTexture.level = 0.4; // Increased bump for wood grain
        }
        groundMaterial.specularColor = new BABYLON.Color3(0.05, 0.05, 0.05); // Less specular for wood
        groundMaterial.specularPower = 64; // Sharper specular highlights
        groundMaterial.emissiveColor = new BABYLON.Color3(0.02, 0.01, 0); // Subtle warm glow
        ground.material = groundMaterial;

        // Add physics
        ground.physicsImpostor = new BABYLON.PhysicsImpostor(
            ground,
            BABYLON.PhysicsImpostor.BoxImpostor,
            { mass: 0, restitution: 0.9, friction: 0.5 }
        );

        return ground;
    }

    setupLighting() {
        // Reduce main light intensity since we have stadium lights
        const light = new BABYLON.HemisphericLight(
            'light',
            new BABYLON.Vector3(0, 1, 0),
            this.scene
        );
        light.intensity = 0.4; // Reduced from 0.7
        light.groundColor = new BABYLON.Color3(0.2, 0.2, 0.3); // Add some blue-ish bounce light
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

    dispose() {
        if (this.groundTexture) {
            this.groundTexture.dispose();
        }
        if (this.stadiumLights) {
            this.stadiumLights.dispose();
        }
    }
}