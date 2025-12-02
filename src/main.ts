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
import { MatchSystemIntegration } from './systems/MatchSystemIntegration.js';

const canvas = document.getElementById('renderCanvas');
const engine = new BABYLON.Engine(canvas);

const initGame = async function () {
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

    // Create rolling balls system
    const ballSystem = new RollingBallSystem(scene, entityTracker);

    // Initialize Match Integration
    const matchIntegration = new MatchSystemIntegration(
        scene,
        entityTracker,
        healthSystem,
        collisionSystem,
        ballSystem,
        cameraSystem
    );

    // Start the AI behavior system
    ballSystem.startBehaviorSystem();

    // Show inspector in development
    // sceneSystem.showInspector();

    // Start render loop
    engine.runRenderLoop(() => {
        scene.render();
        matchIntegration.update();
    });

    // Handle window resize
    window.addEventListener('resize', () => {
        sceneSystem.handleResize();
    });

    return {
        sceneSystem,
        ballSystem,
        wallSystem,
        healthSystem,
        collisionSystem,
        effectsSystem,
        explosionSystem,
        matchIntegration
    };
};

// Initialize the game
initGame().catch(console.error);