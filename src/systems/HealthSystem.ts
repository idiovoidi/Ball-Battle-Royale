import * as BABYLON from 'babylonjs';
import * as GUI from 'babylonjs-gui';
import { EntityTrackerSystem, TrackedEntity } from './EntityTrackerSystem';
import { ExplosionSystem } from './ExplosionSystem';

export class HealthSystem {
    scene: BABYLON.Scene;
    entityTracker: EntityTrackerSystem;
    explosionSystem: ExplosionSystem;
    advancedTexture: GUI.AdvancedDynamicTexture;
    eventListeners: Map<string, Function[]>;

    constructor(scene: BABYLON.Scene, entityTracker: EntityTrackerSystem, explosionSystem: ExplosionSystem) {
        this.scene = scene;
        this.entityTracker = entityTracker;
        this.explosionSystem = explosionSystem;
        // Create a single shared UI texture for all health indicators
        this.advancedTexture = GUI.AdvancedDynamicTexture.CreateFullscreenUI("HealthUI");
        this.eventListeners = new Map();
    }

    setHealth(entity: TrackedEntity, newHealth: number) {
        if (entity) {
            // Update the entity's health
            this.entityTracker.updateEntity(entity.id, { health: newHealth });

            // Create or update health indicator
            this.updateHealthIndicator(entity);

            // If health reaches 0, destroy the ball
            if (newHealth === 0) {
                this.handleDeath(entity);
            }
        }
    }

    applyDamage(entity: TrackedEntity, damage: number) {
        if (entity && typeof entity.health === 'number') {
            const newHealth = Math.max(0, entity.health - damage);
            this.setHealth(entity, newHealth);
        }
    }

    updateHealthIndicator(entity: TrackedEntity) {
        if (!entity.healthText) {
            // Create stack panel to hold both texts vertically
            const stackPanel = new GUI.StackPanel("stackPanel_" + entity.id);
            stackPanel.isVertical = true;

            // Create ID text
            const idText = new GUI.TextBlock("idText_" + entity.id);
            idText.text = `ID: ${entity.id}`;
            idText.color = "white";
            idText.fontSize = 12;
            idText.height = "16px";
            idText.outlineWidth = 2;
            idText.outlineColor = "black";

            // Create health text
            const healthText = new GUI.TextBlock("healthText_" + entity.id);
            healthText.text = `HP: ${entity.health}`;
            healthText.color = "white";
            healthText.fontSize = 14;
            healthText.height = "18px";
            healthText.outlineWidth = 2;
            healthText.outlineColor = "black";

            // Create background for better visibility
            const rect = new GUI.Rectangle("healthRect_" + entity.id);
            rect.width = "60px";
            rect.height = "40px";
            rect.cornerRadius = 5;
            rect.background = "rgba(0, 0, 0, 0.5)";

            // Add texts to stack panel
            stackPanel.addControl(idText);
            stackPanel.addControl(healthText);

            // Add to scene
            this.advancedTexture.addControl(rect);
            this.advancedTexture.addControl(stackPanel);

            // Link position to ball
            if (entity.mesh) {
                rect.linkWithMesh(entity.mesh);
                rect.linkOffsetY = -50;
                stackPanel.linkWithMesh(entity.mesh);
                stackPanel.linkOffsetY = -50;
            }

            // Store references
            this.entityTracker.updateEntity(entity.id, {
                healthText,
                idText,
                healthRect: rect,
                stackPanel
            });
        } else {
            // Update existing health text
            entity.healthText.text = `HP: ${entity.health}`;

            // Update color based on health percentage
            const health = entity.health || 0;
            const healthPercentage = health / 100;
            if (healthPercentage < 0.3) {
                entity.healthText.color = "red";
                entity.idText.color = "red";
            } else if (healthPercentage < 0.6) {
                entity.healthText.color = "yellow";
                entity.idText.color = "yellow";
            } else {
                entity.healthText.color = "white";
                entity.idText.color = "white";
            }
        }
    }

    handleDeath(entity: TrackedEntity) {
        // Remove GUI elements first
        if (entity.healthText) {
            this.advancedTexture.removeControl(entity.stackPanel);
            this.advancedTexture.removeControl(entity.healthRect);
        }

        // Create death explosion at the entity's position
        if (entity.mesh) {
            this.explosionSystem.createDeathExplosion(entity.mesh.position);
        }

        // Emit death event
        this._emitEvent('entityDeath', { entityId: entity.id });

        // Call cleanup with shatter effect
        if (entity.cleanup) {
            entity.cleanup(); // cleanup(true) was passed in JS, check if signature supports it
        }

        // Remove the entity
        this.entityTracker.removeEntity(entity.id);
    }

    // Add health component to a ball entity
    addHealthComponent(entity: TrackedEntity, initialHealth: number = 100) {
        this.entityTracker.updateEntity(entity.id, {
            health: initialHealth,
            maxHealth: initialHealth
        });
        this.updateHealthIndicator(entity);
    }

    addEventListener(event: string, callback: Function) {
        if (!this.eventListeners.has(event)) {
            this.eventListeners.set(event, []);
        }
        this.eventListeners.get(event)!.push(callback);
    }

    _emitEvent(event: string, data: any) {
        const listeners = this.eventListeners.get(event);
        if (listeners) {
            listeners.forEach(callback => callback(data));
        }
    }
} 