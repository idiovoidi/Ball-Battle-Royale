import * as BABYLON from 'babylonjs';
import { EntityTrackerSystem } from './EntityTrackerSystem';
import { ExplosionSystem } from './ExplosionSystem';

export class HealthSystem {
    scene: BABYLON.Scene;
    entityTracker: EntityTrackerSystem;
    explosionSystem: ExplosionSystem;
    private healthValues: Map<number, number>;

    constructor(
        scene: BABYLON.Scene,
        entityTracker: EntityTrackerSystem,
        explosionSystem: ExplosionSystem
    ) {
        this.scene = scene;
        this.entityTracker = entityTracker;
        this.explosionSystem = explosionSystem;
        this.healthValues = new Map();
    }

    /**
     * Set the health value for an entity
     * @param entity The entity to update
     * @param health The new health value
     */
    setHealth(entity: any, health: number): void {
        const previousHealth = this.healthValues.get(entity.id) || entity.health || 100;
        this.healthValues.set(entity.id, health);

        // Update the entity's health property
        if (entity.health !== undefined) {
            entity.health = health;
        }

        // Update the entity in the tracker
        this.entityTracker.updateEntity(entity.id, { health });

        // If health reached zero, trigger death effects
        if (health === 0 && previousHealth > 0) {
            this.handleEntityDeath(entity);
        }
    }

    /**
     * Get the current health of an entity
     * @param entityId The entity ID
     * @returns The current health value
     */
    getHealth(entityId: number): number {
        return this.healthValues.get(entityId) || 0;
    }

    /**
     * Apply damage to an entity
     * @param entity The entity to damage
     * @param damage The amount of damage
     */
    applyDamage(entity: any, damage: number): void {
        const currentHealth = this.getHealth(entity.id) || entity.health || 100;
        const newHealth = Math.max(0, currentHealth - damage);
        this.setHealth(entity, newHealth);
    }

    /**
     * Heal an entity
     * @param entity The entity to heal
     * @param amount The amount to heal
     */
    heal(entity: any, amount: number): void {
        const currentHealth = this.getHealth(entity.id) || entity.health || 0;
        const newHealth = currentHealth + amount;
        this.setHealth(entity, newHealth);
    }

    /**
     * Check if an entity is alive
     * @param entityId The entity ID
     * @returns True if the entity has health > 0
     */
    isAlive(entityId: number): boolean {
        return this.getHealth(entityId) > 0;
    }

    /**
     * Handle entity death
     * @param entity The entity that died
     */
    private handleEntityDeath(entity: any): void {
        console.log(`Entity ${entity.id} died`);

        // Create explosion effect at the entity's position
        if (entity.mesh && this.explosionSystem) {
            this.explosionSystem.createDeathExplosion(entity.mesh.position);
        }

        // Remove the entity's mesh from the scene
        if (entity.mesh) {
            entity.mesh.dispose();
        }
    }

    /**
     * Initialize health for an entity
     * @param entity The entity to initialize
     * @param initialHealth The initial health value (default: 100)
     */
    initializeHealth(entity: any, initialHealth: number = 100): void {
        this.healthValues.set(entity.id, initialHealth);
        if (entity.health === undefined) {
            entity.health = initialHealth;
        }
        this.entityTracker.updateEntity(entity.id, { health: initialHealth });
    }

    /**
     * Add health component to an entity (alias for initializeHealth)
     * @param entity The entity to add health to
     * @param health The initial health value
     */
    addHealthComponent(entity: any, health: number): void {
        this.initializeHealth(entity, health);
    }

    /**
     * Reset all health values
     */
    reset(): void {
        this.healthValues.clear();
    }
}
