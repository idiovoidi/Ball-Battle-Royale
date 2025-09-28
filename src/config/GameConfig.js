export const GameConfig = {
    // Ball Entity Configuration
    BallConfig: {
        initial: {
            count: 20,
            spawnHeight: 4,
            spawnAreaSize: 15, // Size of the square area where balls can spawn
        },
        physics: {
            mass: 2,
            restitution: 0.9,
            friction: 0.5,
            diameter: 1,
        },
        health: {
            min: 200,
            max: 800,
            criticalThreshold: 0.3,  // 30% health is critical (red)
            warningThreshold: 0.6,   // 60% health is warning (yellow)
        },
        movement: {
            impulseInterval: 3000,   // ms between random impulses
            impulseStrength: 20,     // Maximum force of random impulses
        }
    },

    // Collision System Configuration
    CollisionConfig: {
        damageMultiplier: 10,
        minimumDamage: 5,
        minimumImpactSpeed: 0.1,
        randomDamageRange: {
            min: 0.8,
            max: 1.2
        }
    },

    // Explosion Effect Configuration
    ExplosionConfig: {
        core: {
            particleCount: 2000,
            emitRate: 2000,
            lifetime: {
                min: 0.3,
                max: 1.5
            },
            size: {
                min: 0.1,
                max: 0.5
            },
            power: {
                min: 1,
                max: 3
            },
            colors: {
                start: { r: 1, g: 0.5, b: 0, a: 1.0 },
                mid: { r: 1, g: 0.2, b: 0, a: 1.0 },
                end: { r: 0, g: 0, b: 0, a: 0.0 }
            }
        },
        blastWave: {
            particleCount: 100,
            emitRate: 500,
            lifetime: {
                min: 0.2,
                max: 0.4
            },
            size: {
                min: 0.3,
                max: 0.8
            },
            power: {
                min: 5,
                max: 8
            },
            colors: {
                start: { r: 1, g: 0.7, b: 0, a: 1.0 },
                mid: { r: 1, g: 0.5, b: 0, a: 1.0 },
                end: { r: 0, g: 0, b: 0, a: 0.0 }
            }
        },
        light: {
            intensity: 2,
            fadeFrames: 30,
            color: { r: 1, g: 0.7, b: 0 }
        }
    },

    // Visual Effects Configuration
    EffectsConfig: {
        decals: {
            maxCount: 50,
            defaultSize: 1,
            sizeVariation: 0.5,
            alpha: 0.7
        },
        corpses: {
            maxCount: 20,
            fadeTime: 50,    // ms between fade steps
            fadeStep: 0.001, // amount to fade per step
            scale: {
                x: 1.2,
                y: 0.2,
                z: 1.2
            }
        }
    },

    // UI Configuration
    UIConfig: {
        healthDisplay: {
            height: 40,
            width: 60,
            yOffset: -50,
            fontSize: {
                id: 12,
                health: 14
            },
            colors: {
                normal: "white",
                warning: "yellow",
                critical: "red"
            }
        }
    },

    // Arena Configuration
    ArenaConfig: {
        size: {
            width: 20,
            height: 20
        },
        walls: {
            height: 5,
            thickness: 1
        }
    },

    // Match System Configuration
    MatchConfig: {
        entities: {
            count: 20,
            spawnPattern: 'random', // 'random', 'circle', 'grid'
            healthRange: { min: 200, max: 800 }
        },
        arena: {
            type: 'circular', // 'circular', 'polygonal', 'irregular'
            size: 20,
            obstacles: []
        },
        rules: {
            timeLimit: 300000, // 5 minutes in ms
            eliminationMode: 'health', // 'health', 'boundary', 'hybrid'
            winCondition: 'last_standing' // 'last_standing', 'time_limit'
        },
        spectator: {
            defaultCamera: 'overview',
            replayBuffer: 30000, // 30 seconds
            highlightThreshold: 50 // damage threshold for highlights
        },
        phases: {
            spawningTimeout: 10000, // 10 seconds max for spawning phase
            endgameThreshold: 0.1, // 10% of entities remaining triggers endgame
            combatMinDuration: 30000 // minimum 30 seconds in combat before endgame
        }
    }
}; 