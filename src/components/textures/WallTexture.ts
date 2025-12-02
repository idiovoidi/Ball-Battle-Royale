import * as BABYLON from 'babylonjs';

export class WallTexture {
    proceduralTexture: BABYLON.ProceduralTexture;

    constructor(scene: BABYLON.Scene) {
        // Create a procedural texture with 256x256 resolution
        this.proceduralTexture = new BABYLON.ProceduralTexture(
            "wallTexture",
            256,
            "wallShader",
            scene
        );

        // Define the shader for our wall texture
        BABYLON.Effect.ShadersStore["wallShaderPixelShader"] = `
            precision highp float;
            
            // Input
            varying vec2 vUV;
            
            // Uniforms
            uniform float time;
            uniform vec3 baseColor;
            
            // Noise function
            float random(vec2 st) {
                return fract(sin(dot(st.xy, vec2(12.9898,78.233))) * 43758.5453123);
            }
            
            // 2D noise
            float noise(vec2 st) {
                vec2 i = floor(st);
                vec2 f = fract(st);
                
                float a = random(i);
                float b = random(i + vec2(1.0, 0.0));
                float c = random(i + vec2(0.0, 1.0));
                float d = random(i + vec2(1.0, 1.0));
                
                vec2 u = f * f * (3.0 - 2.0 * f);
                return mix(a, b, u.x) + (c - a)* u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
            }
            
            void main() {
                // Scale UVs for more detail
                vec2 scaledUV = vUV * 8.0;
                
                // Create multiple layers of noise
                float n = noise(scaledUV);
                n += noise(scaledUV * 2.0) * 0.5;
                n += noise(scaledUV * 4.0) * 0.25;
                
                // Normalize the noise
                n = n / (1.0 + 0.5 + 0.25);
                
                // Mix with base color
                vec3 color = mix(baseColor * 0.8, baseColor * 1.2, n);
                
                // Add some variation based on Y coordinate for a subtle gradient
                color *= 1.0 - (vUV.y * 0.1);
                
                gl_FragColor = vec4(color, 0.3); // Keep alpha at 0.3 for transparency
            }
        `;

        // Set uniforms
        this.proceduralTexture.setFloat("time", 0);
        this.proceduralTexture.setColor3("baseColor", new BABYLON.Color3(0.5, 0.5, 0.5));
    }

    getProceduralTexture() {
        return this.proceduralTexture;
    }

    dispose() {
        if (this.proceduralTexture) {
            this.proceduralTexture.dispose();
        }
    }
}