import * as BABYLON from 'babylonjs';
import 'babylonjs-loaders';
import * as GUI from 'babylonjs-gui';
import { Inspector } from 'babylonjs-inspector';
import * as CANNON from 'cannon-es';
import { WallSystem } from './components/walls.js';
import { RollingBallSystem } from './components/rollingBall.js';
import { SceneSystem } from './systems/SceneSystem.js';
import { CameraSystem } from './systems/CameraSystem.js';
import { EntityTrackerSystem } from './systems/EntityTrackerSystem.js';
import { HealthSystem } from './systems/HealthSystem.js';
import { CollisionSystem } from './systems/CollisionSystem.js';
import { EffectsSystem } from './systems/EffectsSystem.js';
import { ExplosionSystem } from './systems/ExplosionSystem.js';
import { GameConfig } from './config/GameConfig.js';
import { StadiumLights } from './components/lighting/StadiumLights.js';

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
    
    // Initialize lighting
    const lights = new StadiumLights(scene);
    lights.createLights();

    // Initialize camera
    const cameraSystem = new CameraSystem(scene);
    
    // Initialize entity tracker
    const entityTracker = new EntityTrackerSystem();
    
    // Initialize effects systems
    const effectsSystem = new EffectsSystem(scene);
    const explosionSystem = new ExplosionSystem(scene);

    // Initialize health system
    const healthSystem = new HealthSystem(scene, entityTracker, explosionSystem);

    // Initialize collision system
    const collisionSystem = new CollisionSystem(scene, entityTracker, healthSystem, effectsSystem);
    
    // Create arena walls
    const wallSystem = new WallSystem(scene);
    wallSystem.createArenaWalls();

    // Create rolling balls with googly eyes
    const ballSystem = new RollingBallSystem(scene, entityTracker);
    
    // Create initial balls and add health components
    const config = GameConfig.BallConfig;
    for (let i = 0; i < config.initial.count; i++) {
        const x = (Math.random() - 0.5) * config.initial.spawnAreaSize;
        const z = (Math.random() - 0.5) * config.initial.spawnAreaSize;
        const ball = ballSystem.createRollingBall(new BABYLON.Vector3(x, config.initial.spawnHeight, z));
        // Give each ball random initial health between min and max
        const health = Math.floor(Math.random() * (config.health.max - config.health.min)) + config.health.min;
        healthSystem.addHealthComponent(ball, health);
    }
    
    // Start the AI behavior system
    ballSystem.startBehaviorSystem();

    // Show inspector in development
    sceneSystem.showInspector();

    // Start render loop
    sceneSystem.startRenderLoop();

    // Handle window resize
    window.addEventListener('resize', () => {
        sceneSystem.handleResize();
    });

    // Return systems for cleanup
    return {
        sceneSystem,
        ballSystem,
        wallSystem,
        healthSystem,
        collisionSystem,
        effectsSystem,
        explosionSystem
    };
};

// Initialize the game
initGame().catch(console.error);