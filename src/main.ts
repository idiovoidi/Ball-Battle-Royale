import * as BABYLON from 'babylonjs';
import 'babylonjs-loaders';
import * as GUI from 'babylonjs-gui';
import { Inspector } from 'babylonjs-inspector';
import * as CANNON from 'cannon-es';
import { WallSystem } from './components/walls';
import { RollingBallSystem } from './components/rollingBall';
import { SceneSystem } from './systems/SceneSystem';
import { CameraSystem } from './systems/CameraSystem';
import { EntityTrackerSystem } from './systems/EntityTrackerSystem';
import { HealthSystem } from './systems/HealthSystem';
import { CollisionSystem } from './systems/CollisionSystem';
import { EffectsSystem } from './systems/EffectsSystem';
import { ExplosionSystem } from './systems/ExplosionSystem';
import { GameConfig } from './config/GameConfig';
import { StadiumLights } from './components/lighting/StadiumLights';
import { MatchSystemIntegration } from './systems/MatchSystemIntegration';

const canvas = document.getElementById('renderCanvas') as HTMLCanvasElement;
const engine = new BABYLON.Engine(canvas, true);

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