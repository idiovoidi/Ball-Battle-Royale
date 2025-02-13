import * as BABYLON from 'babylonjs';
import * as GUI from 'babylonjs-gui';

export class HealthSystem {
    constructor(scene, entityTracker) {
        this.scene = scene;
        this.entityTracker = entityTracker;
        // Create a single shared UI texture for all health indicators
        this.advancedTexture = GUI.AdvancedDynamicTexture.CreateFullscreenUI("HealthUI");
        this.setupCollisionHandling();
    }

    setupCollisionHandling() {
        this.scene.onPhysicsCollide = (collider, collidedWith) => {
            // Only handle ball-to-ball collisions
            if (collider.object.name === 'ball' && collidedWith.object.name === 'ball') {
                const colliderEntity = this.findEntityByMesh(collider.object);
                const collidedEntity = this.findEntityByMesh(collidedWith.object);

                if (colliderEntity && collidedEntity) {
                    // Calculate damage based on collision velocity
                    const relativeVelocity = collider.object.physicsImpostor.getLinearVelocity()
                        .subtract(collidedWith.object.physicsImpostor.getLinearVelocity());
                    const impactSpeed = relativeVelocity.length();
                    const damage = Math.floor(impactSpeed * 2); // Adjust multiplier for desired damage scaling

                    this.applyDamage(colliderEntity, damage);
                    this.applyDamage(collidedEntity, damage);
                }
            }
        };
    }

    findEntityByMesh(mesh) {
        return this.entityTracker.getAllEntities()
            .find(entity => entity.mesh === mesh);
    }

    applyDamage(entity, damage) {
        if (entity.health) {
            const newHealth = Math.max(0, entity.health - damage);
            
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

    updateHealthIndicator(entity) {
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
            rect.linkWithMesh(entity.mesh);
            rect.linkOffsetY = -50;
            stackPanel.linkWithMesh(entity.mesh);
            stackPanel.linkOffsetY = -50;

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
            const healthPercentage = entity.health / 100;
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

    handleDeath(entity) {
        // Remove GUI elements first
        if (entity.healthText) {
            this.advancedTexture.removeControl(entity.stackPanel);
            this.advancedTexture.removeControl(entity.healthRect);
        }

        // Create explosion particle effect
        const explosion = new BABYLON.ParticleSystem("explosion", 2000, this.scene);
        explosion.particleTexture = new BABYLON.Texture("textures/flare.png", this.scene);
        explosion.emitter = entity.mesh.position;
        explosion.minEmitBox = new BABYLON.Vector3(-0.5, -0.5, -0.5);
        explosion.maxEmitBox = new BABYLON.Vector3(0.5, 0.5, 0.5);
        explosion.color1 = new BABYLON.Color4(1, 0.5, 0, 1.0);
        explosion.color2 = new BABYLON.Color4(1, 0.5, 0, 1.0);
        explosion.colorDead = new BABYLON.Color4(0, 0, 0, 0.0);
        explosion.minSize = 0.1;
        explosion.maxSize = 0.5;
        explosion.minLifeTime = 0.3;
        explosion.maxLifeTime = 1.5;
        explosion.emitRate = 2000;
        explosion.gravity = new BABYLON.Vector3(0, -9.81, 0);
        explosion.direction1 = new BABYLON.Vector3(-1, 1, -1);
        explosion.direction2 = new BABYLON.Vector3(1, 1, 1);
        explosion.minEmitPower = 1;
        explosion.maxEmitPower = 3;
        explosion.updateSpeed = 0.01;

        // Start explosion and remove after animation
        explosion.start();
        setTimeout(() => {
            explosion.dispose();
        }, 2000);

        // Remove the entity
        this.entityTracker.removeEntity(entity.id);
    }

    // Add health component to a ball entity
    addHealthComponent(entity, initialHealth = 100) {
        this.entityTracker.updateEntity(entity.id, { 
            health: initialHealth,
            maxHealth: initialHealth
        });
        this.updateHealthIndicator(entity);
    }
} 