import * as BABYLON from 'babylonjs';

export class StadiumLights {
    constructor(scene) {
        this.scene = scene;
    }

    createLights() {
        const lightCount = 16;
        const radius = 45;
        const height = 25;

        for (let i = 0; i < lightCount; i++) {
            const angle = (i / lightCount) * Math.PI;
            const x = Math.cos(angle) * radius;
            const z = Math.sin(angle) * radius;
            const y = height + Math.sin(angle * 2) * 3; // Varying height

            const light = new BABYLON.PointLight(
                `stadiumLight_${i}`,
                new BABYLON.Vector3(x, y, z),
                this.scene
            );
            light.intensity = 2.5;
            light.range = 60;
            light.falloffType = BABYLON.Light.FALLOFF_PHYSICAL;
            light.diffuse = new BABYLON.Color3(1, 0.86, 0.6); // Warm white color

            const lightSphere = BABYLON.MeshBuilder.CreateSphere(`lightSphere_${i}`, { diameter: 0.6 }, this.scene);
            lightSphere.position = light.position;
            lightSphere.material = new BABYLON.StandardMaterial(`lightMaterial_${i}`, this.scene);
            lightSphere.material.emissiveColor = new BABYLON.Color3(1, 0.86, 0.6);
        }

        // Add subtle fill lights
        for (let i = 0; i < 4; i++) {
            const fillLight = new BABYLON.PointLight(
                `fillLight_${i}`,
                new BABYLON.Vector3(
                    (Math.random() - 0.5) * 40,
                    35,
                    (Math.random() - 0.5) * 40
                ),
                this.scene
            );
            fillLight.intensity = 0.5;
            fillLight.range = 100;
            fillLight.diffuse = new BABYLON.Color3(0.26, 0.53, 1.0); // Blueish color
        }
    }
} 