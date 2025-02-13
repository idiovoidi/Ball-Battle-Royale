import * as BABYLON from 'babylonjs';
import 'babylonjs-loaders';
import { Inspector } from 'babylonjs-inspector';
import * as CANNON from 'cannon-es';
import { WallSystem } from './components/walls.js';
import { RollingBallSystem } from './components/rollingBall.js';

const canvas = document.getElementById('renderCanvas');
const engine = new BABYLON.Engine(canvas);

// ECS Components
class PhysicsComponent {
    constructor(mass, radius) {
        this.mass = mass;
        this.radius = radius;
        this.body = null;
    }
}

class RenderComponent {
    constructor(mesh) {
        this.mesh = mesh;
    }
}

class Entity {
    constructor() {
        this.components = new Map();
    }

    addComponent(componentName, component) {
        this.components.set(componentName, component);
    }

    getComponent(componentName) {
        return this.components.get(componentName);
    }
}

const createScene = async function() {
    const scene = new BABYLON.Scene(engine);
    
    // Camera setup
    const camera = new BABYLON.ArcRotateCamera('camera', 0, Math.PI/3, 20, new BABYLON.Vector3(0, 0, 0), scene);
    camera.attachControl(true);
    camera.setPosition(new BABYLON.Vector3(0, 15, -20));

    // Lighting
    const light = new BABYLON.HemisphericLight('light', new BABYLON.Vector3(0, 1, 0), scene);
    light.intensity = 0.7;

    // Enable physics with Cannon.js
    const gravityVector = new BABYLON.Vector3(0, -9.81, 0);
    const physicsPlugin = new BABYLON.CannonJSPlugin(true, 10, CANNON);
    scene.enablePhysics(gravityVector, physicsPlugin);

    // Create arena ground
    const ground = BABYLON.MeshBuilder.CreateGround('ground', {
        width: 20,
        height: 20,
        subdivisions: 1
    }, scene);
    
    // Add material to ground
    const groundMaterial = new BABYLON.StandardMaterial('groundMat', scene);
    groundMaterial.diffuseColor = new BABYLON.Color3(0.2, 0.2, 0.2);
    ground.material = groundMaterial;
    
    ground.physicsImpostor = new BABYLON.PhysicsImpostor(
        ground,
        BABYLON.PhysicsImpostor.BoxImpostor,
        { mass: 0, restitution: 0.9, friction: 0.5 }
    );

    // Create arena walls using the WallSystem
    const wallSystem = new WallSystem(scene);
    wallSystem.createArenaWalls();

    // Create rolling balls with googly eyes
    const ballSystem = new RollingBallSystem(scene);
    ballSystem.createInitialBalls(10);
    ballSystem.startRandomImpulses(3000);

    // Show inspector
    Inspector.Show(scene, {});

    return scene;
};

// Create and run the scene
createScene().then(scene => {
    engine.runRenderLoop(() => {
        scene.render();
    });
});

// Handle window resize
window.addEventListener('resize', () => {
    engine.resize();
});