import * as BABYLON from 'babylonjs';
import 'babylonjs-procedural-textures';
import { ProceduralTextureManager } from '../materials/ProceduralTextures';

export class GroundSystem {
    constructor(scene) {
        this.scene = scene;
        this.textureManager = new ProceduralTextureManager(scene);
        this.ground = this.createGround();
    }

    createGround() {
        // Create arena ground
        const ground = BABYLON.MeshBuilder.CreateGround('ground', {
            width: 20,
            height: 20,
            subdivisions: 1
        }, this.scene);
        
        // Apply material from texture manager
        ground.material = this.textureManager.createGroundMaterial();
        
        // Add physics
        ground.physicsImpostor = new BABYLON.PhysicsImpostor(
            ground,
            BABYLON.PhysicsImpostor.BoxImpostor,
            { mass: 0, restitution: 0.9, friction: 0.5 }
        );

        return ground;
    }

    getGround() {
        return this.ground;
    }
} 