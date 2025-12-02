import * as BABYLON from 'babylonjs';
import 'babylonjs-procedural-textures';

export class ProceduralTextureManager {
    scene: BABYLON.Scene;

    constructor(scene: BABYLON.Scene) {
        this.scene = scene;
    }

    createGlassTexture(): BABYLON.Texture {
        const texture = new BABYLON.NoiseProceduralTexture("glassTexture", 512, this.scene);
        texture.octaves = 3;
        texture.persistence = 0.8;
        texture.animationSpeedFactor = 0.2;
        return texture;
    }

    createMarbleTexture(): BABYLON.ProceduralTexture {
        // Use casting to any to bypass TS check if declaration merging doesn't work as expected in this environment
        // or if the library isn't fully typed.
        const MarbleTextureClass = (BABYLON as any).MarbleProceduralTexture;
        if (MarbleTextureClass) {
            const texture = new MarbleTextureClass("marbleTexture", 512, this.scene);
            texture.numberOfTilesHeight = 3;
            texture.numberOfTilesWidth = 3;
            texture.jointColor = new BABYLON.Color3(0.7, 0.7, 0.7);
            texture.marbleColor = new BABYLON.Color3(0.9, 0.9, 0.9);
            return texture;
        } else {
            console.warn("MarbleProceduralTexture not found, using Noise");
            return this.createNoiseTexture();
        }
    }

    createWoodTexture(): BABYLON.ProceduralTexture {
        const WoodTextureClass = (BABYLON as any).WoodProceduralTexture;
        if (WoodTextureClass) {
            const texture = new WoodTextureClass("woodTexture", 512, this.scene);
            texture.ampScale = 50.0;
            texture.woodColor = new BABYLON.Color3(0.32, 0.17, 0.09);
            return texture;
        } else {
            console.warn("WoodProceduralTexture not found, using Noise");
            return this.createNoiseTexture();
        }
    }

    createNoiseTexture(): BABYLON.ProceduralTexture {
        const texture = new BABYLON.NoiseProceduralTexture("noiseTexture", 512, this.scene);
        texture.brightness = 0.5;
        texture.octaves = 3;
        texture.persistence = 0.8;
        texture.animationSpeedFactor = 0;
        return texture;
    }

    createGroundMaterial(): BABYLON.PBRMaterial {
        const pbr = new BABYLON.PBRMaterial('groundMat', this.scene);

        const woodTexture = this.createWoodTexture();

        pbr.albedoTexture = woodTexture;
        pbr.metallic = 0.1;
        pbr.roughness = 0.8;
        pbr.useRoughnessFromMetallicTextureAlpha = true;
        pbr.useMetallnessFromMetallicTextureBlue = true;
        pbr.useAmbientOcclusionFromMetallicTextureRed = true;

        const microSurfaceTexture = this.createNoiseTexture() as BABYLON.NoiseProceduralTexture;
        microSurfaceTexture.octaves = 4;
        microSurfaceTexture.persistence = 0.7;
        pbr.microSurfaceTexture = microSurfaceTexture;

        return pbr;
    }

    createWallMaterial(): BABYLON.PBRMaterial {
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