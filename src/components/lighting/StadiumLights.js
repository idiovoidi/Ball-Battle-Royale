import * as BABYLON from 'babylonjs';

export class StadiumLights {
    constructor(scene) {
        this.scene = scene;
        this.lights = [];
        this.fixtures = [];
        this.createStadiumLights();
    }

    createLightFixture(position) {
        // Create light fixture (pole and housing)
        const pole = BABYLON.MeshBuilder.CreateCylinder('lightPole', {
            height: 8,
            diameter: 0.3
        }, this.scene);
        
        const housing = BABYLON.MeshBuilder.CreateBox('lightHousing', {
            width: 1.2,
            height: 0.8,
            depth: 0.8
        }, this.scene);

        // Position the housing at the top of the pole
        housing.position = position.clone();
        pole.position = position.clone();
        pole.position.y -= 4; // Move pole down so housing sits on top

        // Create materials
        const poleMaterial = new BABYLON.StandardMaterial('poleMat', this.scene);
        poleMaterial.diffuseColor = new BABYLON.Color3(0.4, 0.4, 0.4);
        poleMaterial.specularColor = new BABYLON.Color3(0.2, 0.2, 0.2);
        pole.material = poleMaterial;

        const housingMaterial = new BABYLON.StandardMaterial('housingMat', this.scene);
        housingMaterial.diffuseColor = new BABYLON.Color3(0.2, 0.2, 0.2);
        housingMaterial.emissiveColor = new BABYLON.Color3(0.1, 0.1, 0.1);
        housing.material = housingMaterial;

        // Create the spotlight
        const spotlight = new BABYLON.SpotLight(
            'spotlight',
            position,
            new BABYLON.Vector3(0, -1, 0), // Points downward
            Math.PI / 3, // Angle of the light cone
            2, // Light falloff
            this.scene
        );

        // Set light properties
        spotlight.intensity = 0.8;
        spotlight.diffuse = new BABYLON.Color3(1, 0.95, 0.8); // Slightly warm light
        spotlight.specular = new BABYLON.Color3(1, 0.95, 0.8);

        // Add volumetric light cone effect
        const lightCone = BABYLON.MeshBuilder.CreateCylinder('lightCone', {
            height: 10,
            diameterTop: 0.1,
            diameterBottom: 8,
            tessellation: 24,
            subdivisions: 1
        }, this.scene);

        // Create semi-transparent material for light cone
        const lightConeMaterial = new BABYLON.StandardMaterial('lightConeMat', this.scene);
        lightConeMaterial.diffuseColor = new BABYLON.Color3(1, 0.95, 0.8);
        lightConeMaterial.emissiveColor = new BABYLON.Color3(0.2, 0.2, 0.1);
        lightConeMaterial.alpha = 0.1;
        lightConeMaterial.disableLighting = true;
        lightCone.material = lightConeMaterial;

        // Position and rotate light cone
        lightCone.position = position.clone();
        lightCone.rotation.x = Math.PI; // Point downward

        // Store references
        this.lights.push(spotlight);
        this.fixtures.push({ pole, housing, lightCone });

        return { spotlight, pole, housing, lightCone };
    }

    createStadiumLights() {
        // Arena corners (assuming 20x20 arena from walls.js)
        const corners = [
            new BABYLON.Vector3(9, 8, 9),   // Front right
            new BABYLON.Vector3(-9, 8, 9),  // Front left
            new BABYLON.Vector3(9, 8, -9),  // Back right
            new BABYLON.Vector3(-9, 8, -9)  // Back left
        ];

        // Create lights at each corner
        corners.forEach((corner, index) => {
            const fixture = this.createLightFixture(corner);
            
            // Angle each light toward the center
            const direction = BABYLON.Vector3.Zero().subtract(corner).normalize();
            direction.y = -0.5; // Angle slightly downward
            fixture.spotlight.direction = direction;
            fixture.lightCone.lookAt(new BABYLON.Vector3(0, 0, 0));
        });
    }

    dispose() {
        // Clean up resources
        this.lights.forEach(light => light.dispose());
        this.fixtures.forEach(fixture => {
            fixture.pole.dispose();
            fixture.housing.dispose();
            fixture.lightCone.dispose();
        });
    }
} 