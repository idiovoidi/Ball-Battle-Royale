import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import * as THREE from 'three';

export function StadiumLights() {
    const lights = useRef([]);
    
    // Create curved arrangement with height variation
    const lightCount = 16;
    const radius = 45;
    const height = 25;

    return (
        <group position={[0, 20, 0]}>
            {Array.from({ length: lightCount }).map((_, i) => {
                const angle = (i / lightCount) * Math.PI;
                const x = Math.cos(angle) * radius;
                const z = Math.sin(angle) * radius;
                const y = height + Math.sin(angle * 2) * 3; // Varying height
                
                return (
                    <pointLight
                        key={i}
                        ref={(el) => (lights.current[i] = el)}
                        position={[x, y, z]}
                        intensity={2.5}
                        distance={60}
                        decay={1.5}
                        color={new THREE.Color(0xffdd99)} // Warm white color
                        castShadow
                        shadow-mapSize-width={1024}
                        shadow-mapSize-height={1024}
                    >
                        <meshPhysicalMaterial
                            emissive={0xffdd99}
                            emissiveIntensity={3}
                            toneMapped={false}
                        />
                        <sphereGeometry args={[0.3, 16, 16]} />
                    </pointLight>
                );
            })}
            
            {/* Add subtle light flicker */}
            <group>
                {Array.from({ length: 4 }).map((_, i) => (
                    <pointLight
                        key={`fill-${i}`}
                        position={[
                            (Math.random() - 0.5) * 40,
                            35,
                            (Math.random() - 0.5) * 40
                        ]}
                        intensity={0.5}
                        distance={100}
                        decay={2}
                        color={0x4488ff}
                    />
                ))}
            </group>
        </group>
    );
} 