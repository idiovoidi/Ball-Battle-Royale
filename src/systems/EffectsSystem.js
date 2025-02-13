import * as BABYLON from 'babylonjs';

export class EffectsSystem {
    constructor(scene) {
        this.scene = scene;
        this.decals = [];
        this.corpses = [];
        
        // Create materials with different shades of blood
        this.bloodMaterials = [
            this.createBloodMaterial("darkBlood", 0.4, 0, 0, 0.8),
            this.createBloodMaterial("brightBlood", 0.7, 0, 0, 0.6),
            this.createBloodMaterial("mainBlood", 0.5, 0, 0, 0.7)
        ];

        this.corpseMaterial = new BABYLON.StandardMaterial("corpseMaterial", scene);
        this.corpseMaterial.diffuseColor = new BABYLON.Color3(0.2, 0.2, 0.2);
        this.corpseMaterial.alpha = 0.8;
    }

    createBloodMaterial(name, r, g, b, alpha) {
        const material = new BABYLON.StandardMaterial(name, this.scene);
        material.diffuseColor = new BABYLON.Color3(r, g, b);
        material.emissiveColor = new BABYLON.Color3(r * 0.3, g * 0.3, b * 0.3);
        material.alpha = alpha;
        material.specularColor = new BABYLON.Color3(0.1, 0.1, 0.1);
        return material;
    }

    createBloodDecal(position, normal) {
        const ground = this.scene.getMeshByName("ground");
        if (!ground) return;

        // Create multiple decals for a more complex splatter effect
        const createSplatterPart = (size, rotation, offset, materialIndex) => {
            const decalSize = new BABYLON.Vector3(size.x, size.y, size.z);
            const decalPos = position.add(new BABYLON.Vector3(
                (Math.random() - 0.5) * offset.x,
                0.01, // Slight offset to prevent z-fighting
                (Math.random() - 0.5) * offset.z
            ));

            const decal = BABYLON.MeshBuilder.CreateDecal("bloodDecal", ground, {
                position: decalPos,
                normal: normal || new BABYLON.Vector3(0, 1, 0),
                size: decalSize,
                angle: rotation + (Math.random() - 0.5) * Math.PI * 0.5
            });

            // Clone and apply blood material
            const material = this.bloodMaterials[materialIndex].clone("bloodMaterial_" + this.decals.length);
            material.alpha *= 0.8 + Math.random() * 0.4; // Random transparency variation
            decal.material = material;

            return decal;
        };

        // Create main large splatter
        const mainDecal = createSplatterPart(
            new BABYLON.Vector3(1.2, 1.2, 1.2),
            Math.random() * Math.PI * 2,
            new BABYLON.Vector3(0, 0, 0),
            2
        );

        // Create smaller surrounding splatters
        const numSplatters = 3 + Math.floor(Math.random() * 3);
        const splatters = [];
        
        for (let i = 0; i < numSplatters; i++) {
            const size = 0.3 + Math.random() * 0.4;
            const splatter = createSplatterPart(
                new BABYLON.Vector3(size, size, size),
                Math.random() * Math.PI * 2,
                new BABYLON.Vector3(0.8, 0, 0.8),
                Math.floor(Math.random() * this.bloodMaterials.length)
            );
            splatters.push(splatter);
        }

        // Create directional streaks based on normal
        const numStreaks = 2 + Math.floor(Math.random() * 2);
        for (let i = 0; i < numStreaks; i++) {
            const streakLength = 0.6 + Math.random() * 0.8;
            const streakWidth = 0.1 + Math.random() * 0.2;
            const streak = createSplatterPart(
                new BABYLON.Vector3(streakLength, streakWidth, streakWidth),
                Math.atan2(normal.z, normal.x),
                new BABYLON.Vector3(0.3, 0, 0.3),
                0
            );
            splatters.push(streak);
        }

        // Add all decals to tracking array
        this.decals.push(mainDecal, ...splatters);

        // Limit the number of decals
        while (this.decals.length > 100) {
            const oldestDecal = this.decals.shift();
            oldestDecal.dispose();
        }

        return mainDecal;
    }

    createCorpse(deadBall) {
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
        corpse.scaling = new BABYLON.Vector3(1.2, 0.2, 1.2);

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
        if (this.corpses.length > 20) {
            const oldestCorpse = this.corpses.shift();
            oldestCorpse.dispose();
        }

        // Fade out the corpse over time
        let alpha = 0.8;
        const fadeInterval = setInterval(() => {
            alpha -= 0.001;
            if (alpha <= 0) {
                clearInterval(fadeInterval);
                corpse.dispose();
                const index = this.corpses.indexOf(corpse);
                if (index > -1) {
                    this.corpses.splice(index, 1);
                }
            } else {
                corpse.material.alpha = alpha;
            }
        }, 50);

        return corpse;
    }

    createCollisionEffect(position, normal, intensity) {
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