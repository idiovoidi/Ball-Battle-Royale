import * as BABYLON from 'babylonjs';
import 'babylonjs-procedural-textures';

// Add this line after the imports to force registration
BABYLON.ProceduralTextureManager = BABYLON.ProceduralTextureManager || {};

export class ProceduralTextureManager {
    constructor(scene) {
        this.scene = scene;

        this.createGlassTexture();
        this.createMarbleTexture();
        this.createWoodTexture();
        this.createNoiseTexture();
    }

    createGlassTexture() {
        const texture = new BABYLON.CustomProceduralTexture("glassTexture", "glass", 512, this.scene, {
            baseColor: new BABYLON.Color3(0.8, 0.8, 1.0),
            tintColor: new BABYLON.Color3(0.5, 0.5, 0.5),
            opacity: 0.3,
            distortion: 0.2
        });
        return texture;
    }

    createMarbleTexture() {
        const texture = new BABYLON.ProceduralTexture("marbleTexture", 512, "marbleProceduralTexture", this.scene);
        texture.setFloat("numberOfTilesHeight", 3);
        texture.setFloat("numberOfTilesWidth", 3);
        texture.setColor3("jointColor", new BABYLON.Color3(0.7, 0.7, 0.7));
        texture.setColor3("marbleColor", new BABYLON.Color3(0.9, 0.9, 0.9));
        return texture;
    }

    createWoodTexture() {
        const texture = new BABYLON.ProceduralTexture("woodTexture", 512, "woodProceduralTexture", this.scene);
        texture.setFloat("ampScale", 50.0);
        texture.setColor3("woodColor", new BABYLON.Color3(0.32, 0.17, 0.09));
        return texture;
    }

    createNoiseTexture() {
        const texture = new BABYLON.ProceduralTexture("noiseTexture", 512, "noiseProceduralTexture", this.scene);
        texture.setFloat("brightness", 0.5);
        texture.setFloat("octaves", 3);
        texture.setFloat("persistence", 0.8);
        texture.setFloat("animationSpeedFactor", 0);
        return texture;
    }

    createGroundMaterial() {
        const pbr = new BABYLON.PBRMaterial('groundMat', this.scene);
        
        // Create and configure wood texture for ground
        const woodTexture = this.createWoodTexture();
        
        // Apply textures and configure PBR properties
        pbr.albedoTexture = woodTexture;
        pbr.metallic = 0.1;
        pbr.roughness = 0.8;
        pbr.useRoughnessFromMetallicTextureAlpha = true;
        pbr.useMetallnessFromMetallicTextureBlue = true;
        pbr.useAmbientOcclusionFromMetallicTextureGreen = true;
        
        // Add some micro-surface to make it more realistic
        const microSurfaceTexture = this.createNoiseTexture();
        microSurfaceTexture.setFloat("octaves", 4);
        microSurfaceTexture.setFloat("persistence", 0.7);
        pbr.microSurfaceTexture = microSurfaceTexture;
        
        return pbr;
    }

    createWallMaterial() {
        const pbr = new BABYLON.PBRMaterial('wallMat', this.scene);
        const noiseTexture = this.createNoiseTexture();
        
        pbr.albedoTexture = noiseTexture;
        pbr.metallic = 0.0;
        pbr.roughness = 0.4;
        pbr.alpha = 0.3;
        pbr.transparencyMode = BABYLON.Material.MATERIAL_ALPHABLEND;
        pbr.backFaceCulling = false;
        pbr.emissiveColor = new BABYLON.Color3(0.1, 0.1, 0.15);
        
        return pbr;
    }
} 