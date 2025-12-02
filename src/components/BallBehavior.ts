import * as BABYLON from 'babylonjs';
import { withErrorHandling, withEntityValidation } from '../utils/Decorators';
import { EntityTrackerSystem, TrackedEntity } from '../systems/EntityTrackerSystem';

// Fuzzy set membership functions
class FuzzySet {
    static distance(value: number) {
        return {
            close: Math.max(0, 1 - value / 3),
            medium: Math.max(0, 1 - Math.abs(value - 3) / 2),
            far: Math.max(0, (value - 4) / 3)
        };
    }

    static health(value: number) {
        return {
            critical: Math.max(0, 1 - value / 20),  // Critical health below 20%
            low: Math.max(0, 1 - value / 40),
            medium: Math.max(0, 1 - Math.abs(value - 50) / 30),
            high: Math.max(0, (value - 60) / 40)
        };
    }

    static speed(value: number) {
        return {
            slow: Math.max(0, 1 - value / 2),
            medium: Math.max(0, 1 - Math.abs(value - 2) / 1),
            fast: Math.max(0, (value - 3) / 2)
        };
    }

    static momentum(value: number) {
        return {
            low: Math.max(0, 1 - value / 1),
            medium: Math.max(0, 1 - Math.abs(value - 2) / 1),
            high: Math.max(0, (value - 3) / 2)
        };
    }
}

// GOAP Action class
class Action {
    name: string;
    cost: number;
    preconditions: { [key: string]: any };
    effects: { [key: string]: any };
    execute: (entity: TrackedEntity, target: TrackedEntity, entityTracker: EntityTrackerSystem) => BABYLON.Vector3;

    constructor(name: string, cost: number, preconditions: { [key: string]: any }, effects: { [key: string]: any }, execute: (entity: TrackedEntity, target: TrackedEntity, entityTracker: EntityTrackerSystem) => BABYLON.Vector3) {
        this.name = name;
        this.cost = cost;
        this.preconditions = preconditions;
        this.effects = effects;
        this.execute = execute;
    }

    isValid(state: { [key: string]: any }) {
        return Object.entries(this.preconditions).every(([key, value]) => state[key] === value);
    }

    calculateDynamicCost(state: any, entity: TrackedEntity) {
        let costMultiplier = 1;

        const healthState = FuzzySet.health(state.health);
        const distanceToTarget = state.distanceToTarget ? FuzzySet.distance(state.distanceToTarget) : { close: 0, medium: 0, far: 0 };
        const momentum = entity.velocity ? FuzzySet.momentum(entity.velocity.length()) : { low: 1, medium: 0, high: 0 };

        // Global health-based modifiers
        if (healthState.critical > 0) {
            // Make all aggressive actions much more expensive when health is critical
            if (['attack', 'charge', 'flank'].includes(this.name)) {
                costMultiplier += 2 * healthState.critical;
            }
        }

        switch (this.name) {
            case 'attack':
                // Heavily discourage attacking at low health
                costMultiplier += 1.5 * (healthState.low + healthState.critical);
                // Only slightly prefer attacking when health is high and target is close
                costMultiplier -= 0.3 * healthState.high * distanceToTarget.close;
                // Prefer attacking when already moving fast
                costMultiplier -= 0.3 * momentum.high;
                break;

            case 'charge':
                // Extremely discourage charging at low health
                costMultiplier += 2.0 * (healthState.low + healthState.critical);
                // Only charge when health is high and at medium range
                costMultiplier -= 0.4 * healthState.high * distanceToTarget.medium;
                // Higher cost when already moving fast
                costMultiplier += 0.4 * momentum.high;
                break;

            case 'retreat':
                // Strongly prefer retreating at low health
                costMultiplier -= 1.5 * (healthState.low + healthState.critical);
                // Even more if enemy is close
                costMultiplier -= 1.0 * distanceToTarget.close * (healthState.low + healthState.critical);
                // Less urgent when health is high
                costMultiplier += 1.0 * healthState.high;
                // Easier to retreat when momentum is low
                costMultiplier -= 0.3 * momentum.low;
                break;

            case 'flank':
                // Discourage flanking at low health
                costMultiplier += 1.0 * (healthState.low + healthState.critical);
                // Prefer flanking at medium distance with medium health
                costMultiplier -= 0.5 * healthState.medium * distanceToTarget.medium;
                // Higher cost when too close or too far
                costMultiplier += 0.4 * (distanceToTarget.close + distanceToTarget.far);
                break;
        }

        return this.cost * Math.max(0.1, costMultiplier);
    }
}

export class BallBehavior {
    config: any;
    behaviors: string[];
    activeEntities: Set<number>;
    observers: { observer: BABYLON.Observer<any>, entityId?: number }[];
    actions: { [key: string]: Action } | null;

    constructor(config: any) {
        this.config = config;
        this.behaviors = ['tactical', 'aggressive', 'defensive', 'opportunist'];
        this.activeEntities = new Set();
        this.observers = [];

        // Bind methods and wrap them with higher-order functions
        this.initializeActions = withErrorHandling(
            this.initializeActions.bind(this),
            'initializeActions'
        );

        this.evaluateState = withErrorHandling(
            withEntityValidation(this.evaluateState.bind(this), 'evaluateState'),
            'evaluateState'
        );

        this.findNearestTarget = withErrorHandling(
            this.findNearestTarget.bind(this),
            'findNearestTarget'
        );

        this.planActions = withErrorHandling(
            this.planActions.bind(this),
            'planActions'
        );

        this.updateBallBehavior = withErrorHandling(
            withEntityValidation(this.updateBallBehavior.bind(this), 'updateBallBehavior'),
            'updateBallBehavior'
        );

        this.cleanupEntity = withErrorHandling(
            this.cleanupEntity.bind(this),
            'cleanupEntity'
        );

        this.dispose = withErrorHandling(
            this.dispose.bind(this),
            'dispose'
        );

        this.addObserver = withErrorHandling(
            this.addObserver.bind(this),
            'addObserver'
        );

        this.isValidEntity = withErrorHandling(
            this.isValidEntity.bind(this),
            'isValidEntity'
        );

        this.getRandomBehavior = withErrorHandling(
            this.getRandomBehavior.bind(this),
            'getRandomBehavior'
        );

        // Initialize actions
        this.actions = this.initializeActions();
    }

    initializeActions() {
        return {
            attack: new Action(
                'attack',
                1,
                { canAttack: true },
                { hasAttacked: true },
                (entity, target, _entityTracker) => {
                    if (!target.mesh || !entity.mesh) return new BABYLON.Vector3(0, 0, 0);
                    const direction = target.mesh.position.subtract(entity.mesh.position).normalize();
                    return direction.scale(this.config.movement.impulseStrength * 0.7);
                }
            ),
            charge: new Action(
                'charge',
                1.5,
                { canAttack: true, hasChargeMomentum: true },
                { hasAttacked: true },
                (entity, target, _entityTracker) => {
                    if (!target.mesh || !entity.mesh) return new BABYLON.Vector3(0, 0, 0);
                    const direction = target.mesh.position.subtract(entity.mesh.position).normalize();
                    return direction.scale(this.config.movement.impulseStrength * 1.2);
                }
            ),
            retreat: new Action(
                'retreat',
                0.8, // Lower base cost to make retreat more appealing
                { canMove: true }, // Remove isThreatenedByStronger requirement to allow retreat at low health
                { isSafe: true },
                (entity, target, _entityTracker) => {
                    if (!target.mesh || !entity.mesh) return new BABYLON.Vector3(0, 0, 0);
                    // Get direction away from target
                    const direction = entity.mesh.position.subtract(target.mesh.position).normalize();

                    // Add more randomization when health is higher
                    const healthState = FuzzySet.health(entity.health || 100);
                    const randomFactor = healthState.critical > 0 ? 0.1 : 0.5;
                    const randomAngle = (Math.random() - 0.5) * Math.PI * randomFactor;

                    // Calculate retreat direction with randomization
                    const rotatedDirection = new BABYLON.Vector3(
                        direction.x * Math.cos(randomAngle) - direction.z * Math.sin(randomAngle),
                        0,
                        direction.x * Math.sin(randomAngle) + direction.z * Math.cos(randomAngle)
                    );

                    // Faster retreat at lower health
                    const speedMultiplier = 0.8 + (healthState.critical + healthState.low) * 0.4;
                    return rotatedDirection.scale(this.config.movement.impulseStrength * speedMultiplier);
                }
            ),
            flank: new Action(
                'flank',
                1.5,
                { canMove: true },
                { hasPositionalAdvantage: true },
                (entity, target, _entityTracker) => {
                    if (!target.mesh || !entity.mesh) return new BABYLON.Vector3(0, 0, 0);
                    const toTarget = target.mesh.position.subtract(entity.mesh.position);
                    // Calculate perpendicular direction for flanking
                    const perpendicular = new BABYLON.Vector3(
                        -toTarget.z,
                        0,
                        toTarget.x
                    ).normalize();
                    // Choose flanking direction based on current momentum
                    const currentVelocity = entity.velocity || new BABYLON.Vector3(0, 0, 0);
                    const dotProduct = BABYLON.Vector3.Dot(currentVelocity, perpendicular);
                    const flankDir = dotProduct >= 0 ? perpendicular : perpendicular.scale(-1);
                    return flankDir.scale(this.config.movement.impulseStrength * 0.6);
                }
            )
        };
    }

    evaluateState(entity: TrackedEntity, entityTracker: EntityTrackerSystem) {
        const state: any = {
            health: entity.health || 100,
            canAttack: true,
            canMove: true,
            isThreatenedByStronger: false,
            hasChargeMomentum: entity.velocity ? entity.velocity.length() > 2 : false
        };

        const nearestTarget = this.findNearestTarget(entity, entityTracker);
        if (nearestTarget && nearestTarget.mesh && entity.mesh) {
            const distance = BABYLON.Vector3.Distance(
                entity.mesh.position,
                nearestTarget.mesh.position
            );
            state.distanceToTarget = distance;

            const healthDiff = (nearestTarget.health || 100) - state.health;
            const healthState = FuzzySet.health(state.health);
            const distanceState = FuzzySet.distance(distance);
            const momentum = entity.velocity ? FuzzySet.momentum(entity.velocity.length()) : { low: 1, medium: 0, high: 0 };

            // Enhanced threat evaluation considering critical health
            const threatLevel = Math.min(
                (healthState.low + healthState.critical) * 1.5 + momentum.low * 0.3,
                distanceState.close * 1.5,
                healthDiff > 0 ? 1 : 0.5
            );

            // More likely to feel threatened when health is low
            state.isThreatenedByStronger = threatLevel > 0.5 || healthState.critical > 0;
        }

        return { state, nearestTarget };
    }

    findNearestTarget(entity: TrackedEntity, entityTracker: EntityTrackerSystem): TrackedEntity | null {
        const others = entityTracker.getEntitiesByGroup('balls')
            .filter(other => other.id !== entity.id);

        let nearest: TrackedEntity | null = null;
        let minDistance = Infinity;

        others.forEach(other => {
            if (entity.mesh && other.mesh) {
                const distance = BABYLON.Vector3.Distance(
                    entity.mesh.position,
                    other.mesh.position
                );
                if (distance < minDistance) {
                    minDistance = distance;
                    nearest = other;
                }
            }
        });

        return nearest;
    }

    planActions(state: any, entity: TrackedEntity) {
        if (!this.actions) return [];
        const validActions = Object.values(this.actions)
            .filter(action => action.isValid(state))
            .sort((a, b) => {
                const costA = a.calculateDynamicCost(state, entity);
                const costB = b.calculateDynamicCost(state, entity);
                return costA - costB;
            });

        return validActions;
    }

    updateBallBehavior(entity: TrackedEntity, entityTracker: EntityTrackerSystem) {
        if (!entity || !entity.mesh || entity.mesh.isDisposed()) {
            return;
        }

        const now = Date.now();
        if (entity.state && now - entity.state.lastBehaviorUpdate < entity.state.behaviorUpdateInterval) {
            return;
        }

        // Track active entities for cleanup
        this.activeEntities.add(entity.id);

        if (entity.state) {
            entity.state.lastBehaviorUpdate = now;
        }

        const { state, nearestTarget } = this.evaluateState(entity, entityTracker);
        const actions = this.planActions(state, entity);
        let impulse = new BABYLON.Vector3(0, 0, 0);

        // Ensure nearestTarget is valid before using it
        if (actions.length > 0 && nearestTarget && nearestTarget.mesh && !nearestTarget.mesh.isDisposed()) {
            const action = actions[0];
            impulse = action.execute(entity, nearestTarget, entityTracker);
            if (entity.state) {
                entity.state.lastAction = action.name;
            }
        } else {
            // Enhanced wandering behavior with momentum consideration
            if (entity.state) {
                entity.state.wanderAngle += (Math.random() - 0.5) * 0.5;
                const wanderDir = new BABYLON.Vector3(
                    Math.cos(entity.state.wanderAngle),
                    0,
                    Math.sin(entity.state.wanderAngle)
                );

                // Consider current velocity for smoother wandering
                if (entity.velocity && entity.mesh) {
                    const currentDir = entity.velocity.normalize();
                    const blendedDir = BABYLON.Vector3.Lerp(currentDir, wanderDir, 0.3);
                    impulse = blendedDir.normalize().scale(this.config.movement.impulseStrength * 0.3);
                } else {
                    impulse = wanderDir.scale(this.config.movement.impulseStrength * 0.3);
                }
            }
        }

        if (impulse.length() > 0 && entity.addImpulse) {
            try {
                entity.addImpulse(impulse);
            } catch (error) {
                console.warn('Failed to apply impulse:', error);
            }
        }
    }

    cleanupEntity(entityId: number) {
        if (!entityId) return;

        // Remove from active entities tracking
        this.activeEntities.delete(entityId);

        // Clear any entity-specific observers
        this.observers = this.observers.filter(observer => {
            if (observer.entityId === entityId) {
                observer.observer.remove();
                return false;
            }
            return true;
        });
    }

    dispose() {
        // Clear all active entities
        this.activeEntities.clear();

        // Remove all observers
        this.observers.forEach(observer => {
            if (observer && observer.observer) {
                observer.observer.remove();
            }
        });
        this.observers = [];

        // Clear action references
        this.actions = null;
        this.config = null;
    }

    // Helper method to safely add observers
    addObserver(observer: BABYLON.Observer<any>, entityId?: number) {
        if (observer) {
            this.observers.push({
                observer,
                entityId
            });
        }
    }

    // Helper method to check if an entity is valid
    isValidEntity(entity: TrackedEntity) {
        return entity &&
            entity.mesh &&
            !entity.mesh.isDisposed() &&
            entity.id &&
            this.activeEntities.has(entity.id);
    }

    getRandomBehavior() {
        return this.behaviors[Math.floor(Math.random() * this.behaviors.length)];
    }
} 