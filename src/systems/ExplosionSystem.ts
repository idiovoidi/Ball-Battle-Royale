import * as BABYLON from 'babylonjs';
import { GameConfig } from '../config/GameConfig';

export class ExplosionSystem {
    scene: BABYLON.Scene;
    particleTexture: BABYLON.Texture;

    constructor(scene: BABYLON.Scene) {
        this.scene = scene;

        // Create a base64 particle texture (a simple white dot with soft edges)
        const particleTextureBase64 = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAABHNCSVQICAgIfAhkiAAAAAlwSFlzAAAOxAAADsQBlSsOGwAAABl0RVh0U29mdHdhcmUAd3d3Lmlua3NjYXBlLm9yZ5vuPBoAAAQkSURBVFiFrZdbbBRVGIC/mdnZdndr2+0l0BYsaEJ4ABGkUhHjlT6oT7QRbcHaqGkhvFB9QB4aE2L0yQRBkxpNiJhIjEYeaGhUQFAbqGKxPtAHE6GNJGgJ0VK6BWnv7M7M58O2W9rtLlv4k5PZ2XPOf77/zDlnzgi6wRcVX74pVs2bCnG/gkwFmQIyuaNKCuQUSDvIQ8LmkFVsf7Ehf/jvWNgBgfhiQyB+EFReAMYNNRqkKIXPrNrQcnZwwwECNwNxL8hXgMf+n/EA44Qm9gdiq/wDGgwQiO8D3gEE3UIVVBFEFKQEKQApQYBQBaJ7XwgWB2Kv9rPr0xCIvwk8P0AQUoKsOYw8fQJ5/ixy4jgkm0A1QcpOY0WBqgIzBXPnIebVIu5ZjqhZ0NVWAr8JxDfYtvWiJ5DuBF8E+QjQ+xrLi2eQx48Q+XQPRjyGbEsNiK0IgTthEn4vKB4v+rz5eNZsxqhb3l3dBB60E7GdnmS6CfjiB4BNvQa1LeTJb4l+tAtx9QoAanIyRl09qsfbz1gGg2jHDiMvnEOqqpDVNRiLluDduBXhdgOowHrLTmzsBOhMPB/k/b7GMnqN6IHdyAtnURQFY8kKPKvWI1wupGEgbRspJdI0kZYFgOJ2ozidKKqKiMeIHT6AbGnBs3YzqqL0RLHZl4iX6EjAFz8CrOxNXvmHyO7tKNevYc6uw7thC8Ltxo7HsZqbseNxpGEgLQs7kUAkEtiGgbRthMuF4nIhFIXUt4exL/1O4LmXcPi8nVGcsGpDy/MAGkAgvgpY1Zc8+dVBtBNHMWvmEHhuG8LpxI7HsVpbsPtMXWHYiQR2LNY3IUVB8XhQ3W5kPEbiwFeYdfMxp83oNF9n1YaWowKgA3n7OtFP9iCFIPDkVoTTiR2LYf57tV/ydDSGlUx2lKSFTKWQUtIXQlFQvV5UpxOZTBD7/COkZaEHQp3mDwpNrAFQfVGxFpjSn/zwXuS1qxhz5qH5A9jxOHZrC1JK7FgM2dLS7S0lMhbDTiRQXC4UrxcpJamfjmE1nsfhD6J6O1ZY4BEBzAEIxEPAxoHIE18cwGr8HWP+QlSfDzuRwG5tRRoGVjyOTCWRhoGdTGInEkjDQHG7O0rS1ET8i/0IhwPfIxvp2D2WSiEeEp0JrB6IPPXDUeS/15EuF3YigUylkDJ9WUnTRJomdiqFTKWQUtKfXEqJOXEKDn8Qq/Ec8vKfneQAqwRQNRh58uQJpGEgLQvF40FxOlFcLhSXC8XtRnW7uzYcxeVCcTjSW67Hg+Lz4fAHsK9fQ547PYhLmgKDPIYyHu8yEm43QlXTO6CqIoRACAGKgqKq6RNQVYWiqghFQQiBUIGKqt4RuQBQhvSPqBNSIi9fxL54HvvGdWRzM7ItiUylkGZ6Q5KWhTQMZCIBbe3gdILXh1I5HjFtBmLWXMTkaV1m/wFOn8oBWVKZeQAAAABJRU5ErkJggg==";
        this.particleTexture = new BABYLON.Texture(particleTextureBase64, scene);
    }

    createDeathExplosion(position: BABYLON.Vector3) {
        const config = GameConfig.ExplosionConfig;

        // Create explosion particle system
        const explosion = new BABYLON.ParticleSystem(
            "explosion",
            config.core.particleCount,
            this.scene
        );
        explosion.particleTexture = this.particleTexture;
        explosion.emitter = position;

        // Set emission box for initial particle positions
        explosion.minEmitBox = new BABYLON.Vector3(-0.5, -0.5, -0.5);
        explosion.maxEmitBox = new BABYLON.Vector3(0.5, 0.5, 0.5);

        // Set particle colors
        explosion.color1 = new BABYLON.Color4(
            config.core.colors.start.r,
            config.core.colors.start.g,
            config.core.colors.start.b,
            config.core.colors.start.a
        );
        explosion.color2 = new BABYLON.Color4(
            config.core.colors.mid.r,
            config.core.colors.mid.g,
            config.core.colors.mid.b,
            config.core.colors.mid.a
        );
        explosion.colorDead = new BABYLON.Color4(
            config.core.colors.end.r,
            config.core.colors.end.g,
            config.core.colors.end.b,
            config.core.colors.end.a
        );

        // Configure particle properties
        explosion.minSize = config.core.size.min;
        explosion.maxSize = config.core.size.max;
        explosion.minLifeTime = config.core.lifetime.min;
        explosion.maxLifeTime = config.core.lifetime.max;
        explosion.emitRate = config.core.emitRate;
        explosion.minEmitPower = config.core.power.min;
        explosion.maxEmitPower = config.core.power.max;

        // Physics properties
        explosion.gravity = new BABYLON.Vector3(0, -9.81, 0);
        explosion.direction1 = new BABYLON.Vector3(-1, 1, -1);
        explosion.direction2 = new BABYLON.Vector3(1, 1, 1);
        explosion.updateSpeed = 0.01;
        explosion.minAngularSpeed = -Math.PI;
        explosion.maxAngularSpeed = Math.PI;

        // Create blast wave
        const blastWave = new BABYLON.ParticleSystem(
            "blastWave",
            config.blastWave.particleCount,
            this.scene
        );
        blastWave.particleTexture = this.particleTexture;
        blastWave.emitter = position;
        blastWave.minEmitBox = new BABYLON.Vector3(-0.2, -0.2, -0.2);
        blastWave.maxEmitBox = new BABYLON.Vector3(0.2, 0.2, 0.2);

        // Set blast wave colors
        blastWave.color1 = new BABYLON.Color4(
            config.blastWave.colors.start.r,
            config.blastWave.colors.start.g,
            config.blastWave.colors.start.b,
            config.blastWave.colors.start.a
        );
        blastWave.color2 = new BABYLON.Color4(
            config.blastWave.colors.mid.r,
            config.blastWave.colors.mid.g,
            config.blastWave.colors.mid.b,
            config.blastWave.colors.mid.a
        );
        blastWave.colorDead = new BABYLON.Color4(
            config.blastWave.colors.end.r,
            config.blastWave.colors.end.g,
            config.blastWave.colors.end.b,
            config.blastWave.colors.end.a
        );

        // Configure blast wave properties
        blastWave.minSize = config.blastWave.size.min;
        blastWave.maxSize = config.blastWave.size.max;
        blastWave.minLifeTime = config.blastWave.lifetime.min;
        blastWave.maxLifeTime = config.blastWave.lifetime.max;
        blastWave.emitRate = config.blastWave.emitRate;
        blastWave.minEmitPower = config.blastWave.power.min;
        blastWave.maxEmitPower = config.blastWave.power.max;
        blastWave.gravity = new BABYLON.Vector3(0, 0, 0);
        blastWave.direction1 = new BABYLON.Vector3(-1, 0, -1);
        blastWave.direction2 = new BABYLON.Vector3(1, 0, 1);

        // Add a flash of light
        const light = new BABYLON.PointLight("explosionLight", position, this.scene);
        light.intensity = config.light.intensity;
        light.diffuse = new BABYLON.Color3(
            config.light.color.r,
            config.light.color.g,
            config.light.color.b
        );
        light.specular = light.diffuse.clone();

        // Start effects
        explosion.start();
        blastWave.start();

        // Animate light intensity
        let lightAnimation = new BABYLON.Animation(
            "lightAnimation",
            "intensity",
            60,
            BABYLON.Animation.ANIMATIONTYPE_FLOAT,
            BABYLON.Animation.ANIMATIONLOOPMODE_CYCLE
        );

        let lightKeys = [
            { frame: 0, value: config.light.intensity },
            { frame: config.light.fadeFrames / 2, value: config.light.intensity / 4 },
            { frame: config.light.fadeFrames, value: 0 }
        ];

        lightAnimation.setKeys(lightKeys);
        light.animations.push(lightAnimation);
        this.scene.beginAnimation(light, 0, config.light.fadeFrames, false, 1, () => {
            light.dispose();
        });

        // Clean up after animation
        setTimeout(() => {
            explosion.dispose();
            blastWave.dispose();
        }, 2000);
    }
} 