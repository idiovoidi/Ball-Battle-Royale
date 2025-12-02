import * as BABYLON from 'babylonjs';
import { EntityTrackerSystem } from './EntityTrackerSystem';
import { HealthSystem } from './HealthSystem';
import { EffectsSystem } from './EffectsSystem';

export class CollisionSystem {
    scene: BABYLON.Scene;
    entityTracker: EntityTrackerSystem;
    healthSystem: HealthSystem;
    effectsSystem: EffectsSystem;
    particleTexture: BABYLON.Texture;

    constructor(
        scene: BABYLON.Scene,
        entityTracker: EntityTrackerSystem,
        healthSystem: HealthSystem,
        effectsSystem: EffectsSystem
    ) {
        this.scene = scene;
        this.entityTracker = entityTracker;
        this.healthSystem = healthSystem;
        this.effectsSystem = effectsSystem;

        // Create a default particle texture if none exists
        this.particleTexture = new BABYLON.Texture("data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==", scene);

        // Setup collision handling immediately
        this.setupCollisionHandling();
    }

    setupCollisionHandling() {
        // Enable collision detection in the scene
        this.scene.collisionsEnabled = true;

        // Wait for a frame to ensure physics is initialized
        this.scene.executeWhenReady(() => {
            // Set up collision handling for existing balls
            const balls = this.entityTracker.getEntitiesByGroup('balls');
            balls.forEach(entity => {
                if (entity.mesh && entity.mesh.physicsImpostor) {
                    this.setupBallCollision(entity.mesh.physicsImpostor);
                }
            });
        });

        // Listen for new balls being added
        // Note: onNewPhysicsImpostorAdded is not a standard Babylon property, checking if it was added via custom logic or if we need an observable
        // Assuming it's a custom hook or we should use an observable.
        // For now, let's use the physics engine observable if possible, or keep it if it's a known custom thing.
        // Given the context, I'll assume it's intended to be an observable or callback.
        // But Babylon doesn't have onNewPhysicsImpostorAdded on Scene.
        // I'll comment it out or replace with an observer if I knew the intent.
        // Let's try to use onNewMeshAdded and check for impostor?
        this.scene.onNewMeshAddedObservable.add((mesh) => {
            if (mesh.name === 'ball' && mesh.physicsImpostor) {
                this.setupBallCollision(mesh.physicsImpostor);
            }
            // Also check if impostor is added later?
            // mesh.onPhysicsImpostorSet is not a thing.
            // But usually we set impostor at creation.
        });
    }

    setupBallCollision(impostor: BABYLON.PhysicsImpostor) {
        // Get all other impostors in the scene
        const physicsEngine = this.scene.getPhysicsEngine();
        if (!physicsEngine) return;

        const otherImpostors = (physicsEngine as any).getImpostors();

        // Register collision with all other impostors
        impostor.registerOnPhysicsCollide(otherImpostors, (collider: BABYLON.PhysicsImpostor, collidedWith: BABYLON.PhysicsImpostor) => {
            if (collider && collidedWith && collidedWith.object && (collidedWith.object as BABYLON.AbstractMesh).name === 'ball') {
                const entity1 = this.findEntityByMesh(collider.object as BABYLON.AbstractMesh);
                const entity2 = this.findEntityByMesh(collidedWith.object as BABYLON.AbstractMesh);

                if (entity1 && entity2) {
                    console.log(`Processing collision between balls ${entity1.id} and ${entity2.id}`);
                    this.processBallCollision(entity1, entity2, collider.object as BABYLON.AbstractMesh, collidedWith.object as BABYLON.AbstractMesh);
                }
            }
        });
    }

    findEntityByMesh(mesh: BABYLON.AbstractMesh) {
        return this.entityTracker.getAllEntities()
            .find(entity => entity.mesh === mesh);
    }

    processBallCollision(entity1: any, entity2: any, mesh1: BABYLON.AbstractMesh, mesh2: BABYLON.AbstractMesh) {
        if (!mesh1.physicsImpostor || !mesh2.physicsImpostor) return;

        // Calculate relative velocity between the balls
        const velocity1 = mesh1.physicsImpostor.getLinearVelocity();
        const velocity2 = mesh2.physicsImpostor.getLinearVelocity();

        if (!velocity1 || !velocity2) return;

        const relativeVelocity = velocity1.subtract(velocity2);
        const impactSpeed = relativeVelocity.length();

        console.log(`Impact speed: ${impactSpeed}`);

        // Only process collision if impact speed is significant
        if (impactSpeed < 0.1) return;

        // Calculate base damage (adjusted for better gameplay)
        const baseDamage = Math.floor(impactSpeed * 10); // Increased multiplier for more noticeable damage

        // Add some randomness to damage (±20%)
        const randomFactor = 0.8 + Math.random() * 0.4;
        const finalDamage = Math.max(5, Math.floor(baseDamage * randomFactor)); // Minimum damage of 5

        console.log(`Base damage: ${baseDamage}, Final damage: ${finalDamage}`);

        // Calculate individual damages based on velocities
        const velocity1Magnitude = velocity1.length();
        const velocity2Magnitude = velocity2.length();
        const totalSpeed = velocity1Magnitude + velocity2Magnitude;

        let damage1 = finalDamage;
        let damage2 = finalDamage;

        if (totalSpeed > 0) {
            const ratio1 = velocity1Magnitude / totalSpeed;
            const ratio2 = velocity2Magnitude / totalSpeed;
            damage1 = Math.max(5, Math.floor(finalDamage * ratio1));
            damage2 = Math.max(5, Math.floor(finalDamage * ratio2));
        }

        console.log(`Applying damage - Ball ${entity1.id}: ${damage2}, Ball ${entity2.id}: ${damage1}`);

        // Calculate and set new health values
        const newHealth1 = Math.max(0, entity1.health - damage2);
        const newHealth2 = Math.max(0, entity2.health - damage1);

        // Update health through health system
        this.healthSystem.setHealth(entity1, newHealth1);
        this.healthSystem.setHealth(entity2, newHealth2);

        // Calculate collision point and normal
        const collisionPoint = mesh1.position.add(mesh2.position).scale(0.5);
        const collisionNormal = mesh2.position.subtract(mesh1.position).normalize();

        // Create blood effects at collision point
        this.effectsSystem.createCollisionEffect(collisionPoint, collisionNormal, impactSpeed);

        // If either ball died, create a corpse
        if (newHealth1 === 0) {
            this.effectsSystem.createCorpse(mesh1);
        }
        if (newHealth2 === 0) {
            this.effectsSystem.createCorpse(mesh2);
        }
    }

    createImpactEffect(position: BABYLON.Vector3, impactSpeed: number) {
        // Create a small particle effect at the collision point
        const impact = new BABYLON.ParticleSystem("impact", 100, this.scene);
        impact.particleTexture = this.particleTexture;
        impact.emitter = position;
        impact.minEmitBox = new BABYLON.Vector3(-0.2, -0.2, -0.2);
        impact.maxEmitBox = new BABYLON.Vector3(0.2, 0.2, 0.2);

        // Color based on impact speed
        const intensity = Math.min(impactSpeed / 10, 1);
        impact.color1 = new BABYLON.Color4(1, 1 - intensity, 0, 1);
        impact.color2 = new BABYLON.Color4(1, 1 - intensity * 0.5, 0, 1);
        impact.colorDead = new BABYLON.Color4(0, 0, 0, 0);

        impact.minSize = 0.1;
        impact.maxSize = 0.4;
        impact.minLifeTime = 0.2;
        impact.maxLifeTime = 0.4;
        impact.emitRate = 200;
        impact.gravity = new BABYLON.Vector3(0, 5, 0);
        impact.direction1 = new BABYLON.Vector3(-1, 1, -1);
        impact.direction2 = new BABYLON.Vector3(1, 1, 1);
        impact.minEmitPower = 2;
        impact.maxEmitPower = 4;
        impact.updateSpeed = 0.01;

        // Start the effect and dispose after animation
        impact.start();
        setTimeout(() => {
            impact.dispose();
        }, 400);
    }
} 