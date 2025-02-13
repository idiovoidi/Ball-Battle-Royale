import * as BABYLON from 'babylonjs';

export class ExplosionSystem {
    constructor(scene) {
        this.scene = scene;
        
        // Create a base64 particle texture (a simple white dot with soft edges)
        const particleTextureBase64 = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAABHNCSVQICAgIfAhkiAAAAAlwSFlzAAAOxAAADsQBlSsOGwAAABl0RVh0U29mdHdhcmUAd3d3Lmlua3NjYXBlLm9yZ5vuPBoAAAQkSURBVFiFrZdbbBRVGIC/mdnZdndr2+0l0BYsaEJ4ABGkUhHjlT6oT7QRbcHaqGkhvFB9QB4aE2L0yQRBkxpNiJhIjEYeaGhUQFAbqGKxPtAHE6GNJGgJ0VK6BWnv7M7M58O2W9rtLlv4k5PZ2XPOf77/zDlnzgi6wRcVX74pVs2bCnG/gkwFmQIyuaNKCuQUSDvIQ8LmkFVsf7Ehf/jvWNgBgfhiQyB+EFReAMYNNRqkKIXPrNrQcnZwwwECNwNxL8hXgMf+n/EA44Qm9gdiq/wDGgwQiO8D3gEE3UIVVBFEFKQEKQApQYBQBaJ7XwgWB2Kv9rPr0xCIvwk8P0AQUoKsOYw8fQJ5/ixy4jgkm0A1QcpOY0WBqgIzBXPnIebVIu5ZjqhZ0NVWAr8JxDfYtvWiJ5DuBF8E+QjQ+xrLi2eQx48Q+XQPRjyGbEsNiK0IgTthEn4vKB4v+rz5eNZsxqhb3l3dBB60E7GdnmS6CfjiB4BNvQa1LeTJb4l+tAtx9QoAanIyRl09qsfbz1gGg2jHDiMvnEOqqpDVNRiLluDduBXhdgOowHrLTmzsBOhMPB/k/b7GMnqN6IHdyAtnURQFY8kKPKvWI1wupGEgbRspJdI0kZYFgOJ2ozidKKqKiMeIHT6AbGnBs3YzqqL0RLHZl4iX6EjAFz8CrOxNXvmHyO7tKNevYc6uw7thC8Ltxo7HsZqbseNxpGEgLQs7kUAkEtiGgbRthMuF4nIhFIXUt4exL/1O4LmXcPi8nVGcsGpDy/MAGkAgvgpY1Zc8+dVBtBNHMWvmEHhuG8LpxI7HsVpbsPtMXWHYiQR2LNY3IUVB8XhQ3W5kPEbiwFeYdfMxp83oNF9n1YaWowKgA3n7OtFP9iCFIPDkVoTTiR2LYf57tV/ydDSGlUx2lKSFTKWQUtIXQlFQvV5UpxOZTBD7/COkZaEHQp3mDwpNrAFQfVGxFpjSn/zwXuS1qxhz5qH5A9jxOHZrC1JK7FgM2dLS7S0lMhbDTiRQXC4UrxcpJamfjmE1nsfhD6J6O1ZY4BEBzAEIxEPAxoHIE18cwGr8HWP+QlSfDzuRwG5tRRoGVjyOTCWRhoGdTGInEkjDQHG7O0rS1ET8i/0IhwPfIxvp2D2WSiEeEp0JrB6IPPXDUeS/15EuF3YigUylkDJ9WUnTRJomdiqFTKWQUtKfXEqJOXEKDn8Qq/Ec8vKfneQAqwRQNRh58uQJpGEgLQvF40FxOlFcLhSXC8XtRnW7uzYcxeVCcTjSW67Hg+Lz4fAHsK9fQ547PYhLmgKDPIYyHu8yEm43QlXTO6CqIoRACAGKgqKq6RNQVYWiqghFQQiBUIGKqt4RuQBQhvSPqBNSIi9fxL54HvvGdWRzM7ItiUylkGZ6Q5KWhTQMZCIBbe3gdILXh1I5HjFtBmLWXMTkaV1m/wFOn8oBWVKZeQAAAABJRU5ErkJggg==";
        this.particleTexture = new BABYLON.Texture(particleTextureBase64, scene);
    }

    createDeathExplosion(position) {
        // Create explosion particle system
        const explosion = new BABYLON.ParticleSystem("explosion", 2000, this.scene);
        explosion.particleTexture = this.particleTexture;
        explosion.emitter = position;
        
        // Set emission box for initial particle positions
        explosion.minEmitBox = new BABYLON.Vector3(-0.5, -0.5, -0.5);
        explosion.maxEmitBox = new BABYLON.Vector3(0.5, 0.5, 0.5);
        
        // Set particle colors
        explosion.color1 = new BABYLON.Color4(1, 0.5, 0, 1.0);  // Orange
        explosion.color2 = new BABYLON.Color4(1, 0.2, 0, 1.0);  // Deep orange
        explosion.colorDead = new BABYLON.Color4(0, 0, 0, 0.0); // Fade to transparent

        // Configure particle sizes
        explosion.minSize = 0.1;
        explosion.maxSize = 0.5;
        
        // Set particle lifetimes
        explosion.minLifeTime = 0.3;
        explosion.maxLifeTime = 1.5;
        
        // Configure emission properties
        explosion.emitRate = 2000;
        explosion.gravity = new BABYLON.Vector3(0, -9.81, 0);
        explosion.direction1 = new BABYLON.Vector3(-1, 1, -1);
        explosion.direction2 = new BABYLON.Vector3(1, 1, 1);
        explosion.minEmitPower = 1;
        explosion.maxEmitPower = 3;
        explosion.updateSpeed = 0.01;

        // Add some randomization to particle movement
        explosion.minAngularSpeed = -Math.PI;
        explosion.maxAngularSpeed = Math.PI;

        // Add a blasting wave effect
        const blastWave = new BABYLON.ParticleSystem("blastWave", 100, this.scene);
        blastWave.particleTexture = this.particleTexture;
        blastWave.emitter = position;
        blastWave.minEmitBox = new BABYLON.Vector3(-0.2, -0.2, -0.2);
        blastWave.maxEmitBox = new BABYLON.Vector3(0.2, 0.2, 0.2);
        blastWave.color1 = new BABYLON.Color4(1, 0.7, 0, 1.0);
        blastWave.color2 = new BABYLON.Color4(1, 0.5, 0, 1.0);
        blastWave.colorDead = new BABYLON.Color4(0, 0, 0, 0.0);
        blastWave.minSize = 0.3;
        blastWave.maxSize = 0.8;
        blastWave.minLifeTime = 0.2;
        blastWave.maxLifeTime = 0.4;
        blastWave.emitRate = 500;
        blastWave.minEmitPower = 5;
        blastWave.maxEmitPower = 8;
        blastWave.gravity = new BABYLON.Vector3(0, 0, 0);
        blastWave.direction1 = new BABYLON.Vector3(-1, 0, -1);
        blastWave.direction2 = new BABYLON.Vector3(1, 0, 1);

        // Add a flash of light at explosion point
        const light = new BABYLON.PointLight("explosionLight", position, this.scene);
        light.intensity = 2;
        light.diffuse = new BABYLON.Color3(1, 0.7, 0);
        light.specular = new BABYLON.Color3(1, 0.7, 0);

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
            { frame: 0, value: 2 },
            { frame: 15, value: 0.5 },
            { frame: 30, value: 0 }
        ];

        lightAnimation.setKeys(lightKeys);
        light.animations.push(lightAnimation);
        this.scene.beginAnimation(light, 0, 30, false, 1, () => {
            light.dispose();
        });

        // Clean up after animation
        setTimeout(() => {
            explosion.dispose();
            blastWave.dispose();
        }, 2000);
    }
} 