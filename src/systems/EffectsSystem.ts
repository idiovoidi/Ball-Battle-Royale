import * as BABYLON from 'babylonjs';
import { GameConfig } from '../config/GameConfig';

export class EffectsSystem {
    scene: BABYLON.Scene;
    decals: BABYLON.Mesh[];
    corpses: BABYLON.Mesh[];
    bloodMaterial: BABYLON.StandardMaterial;
    corpseMaterial: BABYLON.StandardMaterial;

    constructor(scene: BABYLON.Scene) {
        this.scene = scene;
        this.decals = [];
        this.corpses = [];

        // Create materials
        this.bloodMaterial = new BABYLON.StandardMaterial("bloodMaterial", scene);
        this.bloodMaterial.diffuseColor = new BABYLON.Color3(0.5, 0, 0);
        this.bloodMaterial.emissiveColor = new BABYLON.Color3(0.3, 0, 0);
        this.bloodMaterial.alpha = GameConfig.EffectsConfig.decals.alpha;

        this.corpseMaterial = new BABYLON.StandardMaterial("corpseMaterial", scene);
        this.corpseMaterial.diffuseColor = new BABYLON.Color3(0.2, 0.2, 0.2);
        this.corpseMaterial.alpha = GameConfig.EffectsConfig.corpses.fadeStep;
    }

    createBloodDecal(position: BABYLON.Vector3, normal: BABYLON.Vector3): BABYLON.Mesh {
        const config = GameConfig.EffectsConfig.decals;

        const ground = this.scene.getMeshByName("ground");
        if (!ground) {
            console.warn("Ground mesh not found for decal creation");
            return new BABYLON.Mesh("dummy", this.scene);
        }

        // Create a decal at the collision point
        const decal = BABYLON.MeshBuilder.CreateDecal("bloodDecal", ground as BABYLON.AbstractMesh, {
            position: position,
            normal: normal || new BABYLON.Vector3(0, 1, 0),
            size: new BABYLON.Vector3(config.defaultSize, config.defaultSize, config.defaultSize),
            angle: Math.random() * Math.PI * 2
        });

        // Apply blood material
        decal.material = this.bloodMaterial.clone("bloodMaterial_" + this.decals.length);
        decal.material.alpha = config.alpha;

        // Add some random rotation and scaling for variety
        decal.rotation.z = Math.random() * Math.PI;
        const scale = config.defaultSize - (Math.random() * config.sizeVariation);
        decal.scaling = new BABYLON.Vector3(scale, scale, scale);

        this.decals.push(decal);

        // Limit the number of decals
        if (this.decals.length > config.maxCount) {
            const oldestDecal = this.decals.shift();
            if (oldestDecal) oldestDecal.dispose();
        }

        return decal;
    }

    createCorpse(deadBall: BABYLON.AbstractMesh): BABYLON.Mesh {
        const config = GameConfig.EffectsConfig.corpses;

        // Create a flattened sphere to represent the corpse
        const corpse = BABYLON.MeshBuilder.CreateSphere("corpse", {
            diameter: 1,
            segments: 16
        }, this.scene);

        // Position the corpse slightly above the ground to prevent z-fighting
        corpse.position = new BABYLON.Vector3(
            deadBall.position.x,
            0.05,
            deadBall.position.z
        );

        // Flatten the sphere to make it look like a squished ball
        corpse.scaling = new BABYLON.Vector3(
            config.scale.x,
            config.scale.y,
            config.scale.z
        );

        // Apply the corpse material
        const material = this.corpseMaterial.clone("corpseMaterial_" + this.corpses.length);
        material.alpha = 0.8;
        corpse.material = material;

        // Add some random rotation for variety
        corpse.rotation.y = Math.random() * Math.PI * 2;

        // Create a small pool of "blood" underneath
        this.createBloodDecal(corpse.position, new BABYLON.Vector3(0, 1, 0));

        this.corpses.push(corpse);

        // Limit the number of corpses
        if (this.corpses.length > config.maxCount) {
            const oldestCorpse = this.corpses.shift();
            if (oldestCorpse) oldestCorpse.dispose();
        }

        // Fade out the corpse over time
        let alpha = 0.8;
        const fadeInterval = setInterval(() => {
            alpha -= config.fadeStep;
            if (alpha <= 0) {
                clearInterval(fadeInterval);
                corpse.dispose();
                const index = this.corpses.indexOf(corpse);
                if (index > -1) {
                    this.corpses.splice(index, 1);
                }
            } else {
                if (corpse.material) {
                    corpse.material.alpha = alpha;
                }
            }
        }, config.fadeTime);

        return corpse;
    }

    createCollisionEffect(position: BABYLON.Vector3, normal: BABYLON.Vector3, _intensity: number) {
        // Create both a blood decal and particle effect
        this.createBloodDecal(position, normal);

        // Create blood splash particles
        const splash = new BABYLON.ParticleSystem("splash", 50, this.scene);
        splash.particleTexture = new BABYLON.Texture("data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==", this.scene);
        splash.emitter = position;
        splash.minEmitBox = new BABYLON.Vector3(-0.1, 0, -0.1);
        splash.maxEmitBox = new BABYLON.Vector3(0.1, 0, 0.1);

        // Red blood color
        splash.color1 = new BABYLON.Color4(0.5, 0, 0, 1.0);
        splash.color2 = new BABYLON.Color4(0.3, 0, 0, 1.0);
        splash.colorDead = new BABYLON.Color4(0.1, 0, 0, 0);

        splash.minSize = 0.1;
        splash.maxSize = 0.3;
        splash.minLifeTime = 0.3;
        splash.maxLifeTime = 0.5;
        splash.emitRate = 100;
        splash.gravity = new BABYLON.Vector3(0, -9.81, 0);
        splash.direction1 = new BABYLON.Vector3(-1, 2, -1);
        splash.direction2 = new BABYLON.Vector3(1, 2, 1);
        splash.minEmitPower = 1;
        splash.maxEmitPower = 2;
        splash.updateSpeed = 0.01;

        splash.start();
        setTimeout(() => {
            splash.dispose();
        }, 500);
    }
} 