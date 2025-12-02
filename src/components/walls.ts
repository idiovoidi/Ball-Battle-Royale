import * as BABYLON from 'babylonjs';
import { WallTexture } from './textures/WallTexture';

export class WallSystem {
    scene: BABYLON.Scene;
    wallHeight: number;
    wallTexture: WallTexture;
    wallMaterial: BABYLON.StandardMaterial;

    constructor(scene: BABYLON.Scene) {
        this.scene = scene;
        this.wallHeight = 35; // Increased height from 2 to 5
        this.wallTexture = new WallTexture(scene);
        this.wallMaterial = this.createWallMaterial();
    }

    createWallMaterial(): BABYLON.StandardMaterial {
        const wallMaterial = new BABYLON.StandardMaterial('wallMat', this.scene);
        wallMaterial.diffuseTexture = this.wallTexture.getProceduralTexture();
        wallMaterial.alpha = 0.3;
        // Enable some nice effects
        wallMaterial.specularColor = new BABYLON.Color3(0.2, 0.2, 0.2);
        wallMaterial.emissiveColor = new BABYLON.Color3(0.1, 0.1, 0.1);
        // Use the procedural texture for some bump effect
        if (wallMaterial.diffuseTexture) {
            wallMaterial.bumpTexture = wallMaterial.diffuseTexture;
            wallMaterial.bumpTexture.level = 0.4;
        }
        return wallMaterial;
    }

    createWall(position: BABYLON.Vector3, rotation: BABYLON.Vector3): BABYLON.Mesh {
        const wall = BABYLON.MeshBuilder.CreateBox('wall', {
            width: 20,
            height: this.wallHeight,
            depth: 0.3
        }, this.scene);

        wall.position = position;
        wall.rotation = rotation;
        wall.material = this.wallMaterial;

        // Add physics
        wall.physicsImpostor = new BABYLON.PhysicsImpostor(
            wall,
            BABYLON.PhysicsImpostor.BoxImpostor,
            { mass: 0, restitution: 0.9, friction: 0.5 }
        );

        return wall;
    }

    createArenaWalls() {
        // Adjust Y position to half the wall height to align with ground
        const wallY = this.wallHeight / 2;

        // Create four walls
        this.createWall(
            new BABYLON.Vector3(0, wallY, 10),
            BABYLON.Vector3.Zero()
        );
        this.createWall(
            new BABYLON.Vector3(0, wallY, -10),
            BABYLON.Vector3.Zero()
        );
        this.createWall(
            new BABYLON.Vector3(10, wallY, 0),
            new BABYLON.Vector3(0, Math.PI / 2, 0)
        );
        this.createWall(
            new BABYLON.Vector3(-10, wallY, 0),
            new BABYLON.Vector3(0, Math.PI / 2, 0)
        );
    }

    dispose() {
        if (this.wallTexture) {
            this.wallTexture.dispose();
        }
    }
} 