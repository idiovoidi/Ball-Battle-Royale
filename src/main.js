import * as BABYLON from 'babylonjs';
import 'babylonjs-loaders';
import { Inspector } from 'babylonjs-inspector';
import * as CANNON from 'cannon-es';
import { WallSystem } from './components/walls.js';
import { RollingBallSystem } from './components/rollingBall.js';
import { SceneSystem } from './systems/SceneSystem.js';
import { CameraSystem } from './systems/CameraSystem.js';
import { EntityTrackerSystem } from './systems/EntityTrackerSystem.js';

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

const initGame = async function() {
    // Initialize core systems
    const sceneSystem = new SceneSystem(engine);
    const scene = sceneSystem.getScene();
    
    // Initialize camera
    const cameraSystem = new CameraSystem(scene);
    
    // Initialize entity tracker
    const entityTracker = new EntityTrackerSystem();
    
    // Create arena walls
    const wallSystem = new WallSystem(scene);
    wallSystem.createArenaWalls();

    // Create rolling balls with googly eyes
    const ballSystem = new RollingBallSystem(scene, entityTracker);
    ballSystem.createInitialBalls(10);
    ballSystem.startRandomImpulses(3000);

    // Add some camera effects when balls collide
    scene.onPhysicsCollide = (collider, collidedWith) => {
        if (collider.object.name === 'ball' && collidedWith.object.name === 'wall') {
            cameraSystem.shake(200, 0.2); // Subtle shake on wall collision
        }
    };

    // Show inspector in development
    sceneSystem.showInspector();

    // Start render loop
    sceneSystem.startRenderLoop();

    // Handle window resize
    window.addEventListener('resize', () => {
        sceneSystem.handleResize();
    });

    // For debugging - attach systems to window
    window.entityTracker = entityTracker;
    window.ballSystem = ballSystem;
};

// Initialize the game
initGame().catch(console.error);