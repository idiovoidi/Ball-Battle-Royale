import * as BABYLON from 'babylonjs';

export class WallSystem {
    constructor(scene) {
        this.scene = scene;
        this.wallHeight = 5; // Increased height from 2 to 5
        this.wallMaterial = this.createWallMaterial();
    }

    createWallMaterial() {
        const wallMaterial = new BABYLON.StandardMaterial('wallMat', this.scene);
        wallMaterial.diffuseColor = new BABYLON.Color3(0.5, 0.5, 0.5);
        wallMaterial.alpha = 0.3;
        return wallMaterial;
    }

    createWall(position, rotation) {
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
            new BABYLON.Vector3(0, Math.PI/2, 0)
        );
        this.createWall(
            new BABYLON.Vector3(-10, wallY, 0),
            new BABYLON.Vector3(0, Math.PI/2, 0)
        );
    }
} 