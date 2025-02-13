import * as BABYLON from 'babylonjs';
import 'babylonjs-loaders';
import { Inspector } from 'babylonjs-inspector';
import * as CANNON from 'cannon-es';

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

    // Add arena walls
    const wallMaterial = new BABYLON.StandardMaterial('wallMat', scene);
    wallMaterial.diffuseColor = new BABYLON.Color3(0.5, 0.5, 0.5);
    wallMaterial.alpha = 0.3;

    const createWall = (position, rotation) => {
        const wall = BABYLON.MeshBuilder.CreateBox('wall', {
            width: 20,
            height: 2,
            depth: 0.3
        }, scene);
        wall.position = position;
        wall.rotation = rotation;
        wall.material = wallMaterial;
        wall.physicsImpostor = new BABYLON.PhysicsImpostor(
            wall,
            BABYLON.PhysicsImpostor.BoxImpostor,
            { mass: 0, restitution: 0.9, friction: 0.5 }
        );
    };

    // Create four walls
    createWall(new BABYLON.Vector3(0, 1, 10), BABYLON.Vector3.Zero());
    createWall(new BABYLON.Vector3(0, 1, -10), BABYLON.Vector3.Zero());
    createWall(new BABYLON.Vector3(10, 1, 0), new BABYLON.Vector3(0, Math.PI/2, 0));
    createWall(new BABYLON.Vector3(-10, 1, 0), new BABYLON.Vector3(0, Math.PI/2, 0));

    // Entity creation function
    const createRollingEntity = (position) => {
        const entity = new Entity();
        
        // Create sphere mesh
        const sphere = BABYLON.MeshBuilder.CreateSphere('sphere', {
            diameter: 1,
            segments: 16
        }, scene);
        sphere.position = position;

        // Add random color
        const material = new BABYLON.StandardMaterial('sphereMat', scene);
        material.diffuseColor = new BABYLON.Color3(
            Math.random(),
            Math.random(),
            Math.random()
        );
        sphere.material = material;

        // Add physics
        sphere.physicsImpostor = new BABYLON.PhysicsImpostor(
            sphere,
            BABYLON.PhysicsImpostor.SphereImpostor,
            { mass: 1, restitution: 0.9, friction: 0.5 }
        );

        // Add components
        entity.addComponent('physics', new PhysicsComponent(1, 0.5));
        entity.addComponent('render', new RenderComponent(sphere));

        return entity;
    };

    // Create initial entities
    const entities = [];
    for (let i = 0; i < 10; i++) {
        const x = (Math.random() - 0.5) * 15;
        const z = (Math.random() - 0.5) * 15;
        const entity = createRollingEntity(new BABYLON.Vector3(x, 5, z));
        entities.push(entity);
    }

    // Add random impulses periodically
    setInterval(() => {
        entities.forEach(entity => {
            const renderComp = entity.getComponent('render');
            if (renderComp && renderComp.mesh.physicsImpostor) {
                const impulse = new BABYLON.Vector3(
                    (Math.random() - 0.5) * 5,
                    0,
                    (Math.random() - 0.5) * 5
                );
                renderComp.mesh.physicsImpostor.applyImpulse(
                    impulse,
                    renderComp.mesh.getAbsolutePosition()
                );
            }
        });
    }, 3000);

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