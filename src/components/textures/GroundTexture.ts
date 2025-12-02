import * as BABYLON from 'babylonjs';

export class GroundTexture {
    proceduralTexture: BABYLON.ProceduralTexture;

    constructor(scene: BABYLON.Scene) {
        // Create a procedural texture with 512x512 resolution for more detail
        this.proceduralTexture = new BABYLON.ProceduralTexture(
            "groundTexture",
            512,
            "groundShader",
            scene
        );

        // Define the shader for our ground texture
        BABYLON.Effect.ShadersStore["groundShaderPixelShader"] = `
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
            
            // Wood ring pattern
            float woodRing(vec2 st, float frequency) {
                float angle = atan(st.y, st.x);
                float radius = length(st) * frequency;
                return fract(radius + noise(st * 2.0) * 0.15);
            }
            
            void main() {
                // Center and scale UVs
                vec2 centeredUV = vUV * 2.0 - 1.0;
                
                // Create wood grain effect with increased intensity
                float grain = noise(centeredUV * 40.0); // Fine grain detail
                
                // Create wood rings with more contrast
                float rings = woodRing(centeredUV, 6.0);
                rings = smoothstep(0.3, 0.7, rings); // More defined rings
                
                // Add plank pattern with more defined gaps
                vec2 plankUV = vUV * vec2(4.0, 4.0);
                vec2 plankGrid = fract(plankUV);
                float plankPattern = step(0.9, plankGrid.x) + step(0.9, plankGrid.y);
                
                // Mix patterns with higher contrast
                float pattern = mix(rings, grain, 0.5) + plankPattern * 0.3;
                pattern = smoothstep(0.2, 0.8, pattern); // Increase contrast
                
                // Much lighter wood colors
                vec3 darkWood = vec3(0.45, 0.30, 0.18); // Much lighter dark brown
                vec3 lightWood = vec3(0.65, 0.45, 0.25); // Much lighter brown
                vec3 color = mix(darkWood, lightWood, pattern);
                
                // Add stronger grain variation
                color += (grain - 0.5) * 0.15; // More pronounced grain
                
                // Lighter vignette
                float vignette = 1.0 - smoothstep(0.6, 0.9, length(centeredUV));
                color *= 0.95 + vignette * 0.15; // Very subtle vignette
                
                gl_FragColor = vec4(color, 1.0);
            }
        `;

        // Set uniforms with much lighter brown base color
        this.proceduralTexture.setFloat("time", 0);
        this.proceduralTexture.setColor3("baseColor", new BABYLON.Color3(0.55, 0.35, 0.2));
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