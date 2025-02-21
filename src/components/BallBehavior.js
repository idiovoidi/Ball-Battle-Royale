import * as BABYLON from 'babylonjs';

export class BallBehavior {
    constructor(config) {
        this.config = config;
        this.behaviors = ['seeker', 'wanderer', 'avoider', 'follower'];
    }

    updateBallBehavior(entity, entityTracker) {
        const now = Date.now();
        if (now - entity.state.lastBehaviorUpdate < entity.state.behaviorUpdateInterval) {
            return;
        }
        entity.state.lastBehaviorUpdate = now;

        const position = entity.mesh.position;
        let impulse = new BABYLON.Vector3(0, 0, 0);

        switch (entity.behavior) {
            case 'seeker':
                // Seeks the center of the arena
                const centerDir = new BABYLON.Vector3(0, 0, 0).subtract(position).normalize();
                impulse = centerDir.scale(this.config.movement.impulseStrength * 0.5);
                break;

            case 'wanderer':
                // Random wandering behavior with smooth transitions
                entity.state.wanderAngle += (Math.random() - 0.5) * 0.5;
                impulse = new BABYLON.Vector3(
                    Math.cos(entity.state.wanderAngle),
                    0,
                    Math.sin(entity.state.wanderAngle)
                ).scale(this.config.movement.impulseStrength * 0.3);
                break;

            case 'avoider':
                // Avoids other balls
                const nearbyBalls = entityTracker.getEntitiesByGroup('balls').filter(other => 
                    other.id !== entity.id && 
                    BABYLON.Vector3.Distance(other.mesh.position, position) < 3
                );
                
                if (nearbyBalls.length > 0) {
                    const avoidDir = new BABYLON.Vector3(0, 0, 0);
                    nearbyBalls.forEach(other => {
                        const away = position.subtract(other.mesh.position).normalize();
                        avoidDir.addInPlace(away);
                    });
                    impulse = avoidDir.normalize().scale(this.config.movement.impulseStrength * 0.7);
                    entity.state.isAvoiding = true;
                } else if (entity.state.isAvoiding) {
                    // Return to random movement when not avoiding
                    entity.state.isAvoiding = false;
                    impulse = new BABYLON.Vector3(
                        Math.random() - 0.5,
                        0,
                        Math.random() - 0.5
                    ).normalize().scale(this.config.movement.impulseStrength * 0.3);
                }
                break;

            case 'follower':
                // Follows another random ball
                if (!entity.state.followTarget) {
                    const possibleTargets = entityTracker.getEntitiesByGroup('balls')
                        .filter(other => other.id !== entity.id);
                    if (possibleTargets.length > 0) {
                        entity.state.followTarget = possibleTargets[
                            Math.floor(Math.random() * possibleTargets.length)
                        ];
                    }
                }
                
                if (entity.state.followTarget) {
                    const targetPos = entity.state.followTarget.mesh.position;
                    const distance = BABYLON.Vector3.Distance(targetPos, position);
                    
                    if (distance > 2) {
                        const followDir = targetPos.subtract(position).normalize();
                        impulse = followDir.scale(this.config.movement.impulseStrength * 0.4);
                    } else {
                        // Switch targets occasionally when close
                        if (Math.random() < 0.1) {
                            entity.state.followTarget = null;
                        }
                    }
                }
                break;
        }

        // Apply the calculated impulse
        if (impulse.length() > 0) {
            entity.addImpulse(impulse);
        }
    }

    getRandomBehavior() {
        return this.behaviors[Math.floor(Math.random() * this.behaviors.length)];
    }
} 