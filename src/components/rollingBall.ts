import * as BABYLON from "babylonjs";
import { GameConfig } from "../config/GameConfig";
import { BallModel } from "./3D_Model/BallModel";
import { BallBehavior } from "./BallBehavior";
import { CreaturePhysics, CreatureState } from "./CreaturePhysics";
import {
  EntityTrackerSystem,
  TrackedEntity,
} from "../systems/EntityTrackerSystem";

export class RollingBallSystem {
  scene: BABYLON.Scene;
  entityTracker: EntityTrackerSystem;
  config: any;
  visualSystem: BallModel;
  behaviorSystem: BallBehavior;
  updateInterval: NodeJS.Timeout | null;

  constructor(scene: BABYLON.Scene, entityTracker: EntityTrackerSystem) {
    this.scene = scene;
    this.entityTracker = entityTracker;
    this.config = GameConfig.BallConfig;
    this.visualSystem = new BallModel(scene);
    this.behaviorSystem = new BallBehavior(this.config);
    this.updateInterval = null;
  }

  createRollingBall(
    position: BABYLON.Vector3,
    behavior: string | null = null,
  ): TrackedEntity {
    // Create main ball body
    const ball = BABYLON.MeshBuilder.CreateSphere(
      "ball",
      {
        diameter: this.config.physics.diameter,
        segments: 16,
      },
      this.scene,
    );
    ball.position = position;

    // Enable collisions for the ball
    ball.checkCollisions = true;

    // Add physics to the ball with proper collision settings
    ball.physicsImpostor = new BABYLON.PhysicsImpostor(
      ball,
      BABYLON.PhysicsImpostor.SphereImpostor,
      {
        mass: this.config.physics.mass,
        restitution: this.config.physics.restitution,
        friction: this.config.physics.friction,
        ignoreParent: true,
      },
    );

    // Set damping for creature-like bouncy movement
    if (ball.physicsImpostor.physicsBody) {
      ball.physicsImpostor.physicsBody.angularDamping = 0.9;
      ball.physicsImpostor.physicsBody.linearDamping = 0.1;
    }

    // Ensure the ball's name is set for collision detection
    ball.name = "ball";

    // Generate ID
    const entityId = parseInt(Math.random().toString(36).substr(2, 9), 36);

    // Assign ID to mesh for easier lookup if needed, though TrackedEntity holds it
    (ball as any).id = entityId;

    // Apply visuals using the visual system
    // Cast ball to any to satisfy the method signature which expects { id: number }
    const visuals = this.visualSystem.applyVisuals(ball as any);

    // Assign random behavior if none specified
    const ballBehavior = behavior || this.behaviorSystem.getRandomBehavior();

    // Create entity with components and AI behavior
    const entity: TrackedEntity = {
      id: entityId,
      createdAt: Date.now(),
      mesh: ball,
      behavior: ballBehavior,
      ...visuals,
      velocity: new BABYLON.Vector3(0, 0, 0),
      target: null,
      state: {
        lastBehaviorUpdate: 0,
        behaviorUpdateInterval: 500, // ms
        wanderAngle: Math.random() * Math.PI * 2,
        isAvoiding: false,
        followTarget: null,
        creature: CreaturePhysics.createState(), // Creature-like hopping state
      },
      addImpulse: (impulse: BABYLON.Vector3) => {
        if (ball.physicsImpostor) {
          ball.physicsImpostor.applyImpulse(
            impulse,
            ball.getAbsolutePosition(),
          );
        }
      },
      cleanup: (shouldShatter: boolean = false) => {
        if (ball.physicsImpostor) {
          ball.physicsImpostor.dispose();
        }
        this.visualSystem.cleanup(entity as any, shouldShatter);
      },
    };

    // Register with entity tracker and add to behavior group
    return this.entityTracker.registerEntity(entity, [
      "balls",
      `emotion_${visuals.emotion}`,
      `behavior_${ballBehavior}`,
    ]);
  }

  createInitialBalls(count: number = this.config.initial.count) {
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * this.config.initial.spawnAreaSize;
      const z = (Math.random() - 0.5) * this.config.initial.spawnAreaSize;
      this.createRollingBall(
        new BABYLON.Vector3(x, this.config.initial.spawnHeight, z),
      );
    }
  }

  startBehaviorSystem() {
    // Clear any existing interval
    if (this.updateInterval) {
      clearInterval(this.updateInterval);
    }

    // Start the creature update loop - slower for organic movement
    this.updateInterval = setInterval(() => {
      const balls = this.entityTracker.getEntitiesByGroup("balls");
      balls.forEach((ball) => {
        if (ball.mesh?.physicsImpostor && ball.state?.creature) {
          // Update creature physics (hopping behavior)
          const target = this.behaviorSystem.findNearestTarget(ball, this.entityTracker);
          CreaturePhysics.update(
            ball.mesh.physicsImpostor,
            ball.state.creature as CreatureState,
            target?.mesh?.position,
            ball.mesh.position,
          );
          // Calm any excessive spinning
          CreaturePhysics.calmSpin(ball.mesh.physicsImpostor);
        }
      });
    }, 100); // Check every 100ms but hops are throttled internally
  }

  stopBehaviorSystem() {
    if (this.updateInterval) {
      clearInterval(this.updateInterval);
      this.updateInterval = null;
    }
  }

  changeEmotion(entityId: number, newEmotion: string) {
    const entity = this.entityTracker.getEntityById(entityId);
    if (entity) {
      const newVisuals = this.visualSystem.changeEmotion(
        entity as any,
        newEmotion,
      );
      if (newVisuals) {
        this.entityTracker.updateEntity(entityId, newVisuals);
      }
    }
  }

  getEmotionStats() {
    return this.visualSystem.emotions.reduce((stats: any, emotion: string) => {
      stats[emotion] = this.entityTracker.getEntitiesByGroup(
        `emotion_${emotion}`,
      ).length;
      return stats;
    }, {});
  }

  dispose() {
    this.stopBehaviorSystem();
    const balls = this.entityTracker.getEntitiesByGroup("balls");
    balls.forEach((ball) => {
      if (ball.cleanup) ball.cleanup();
    });
  }
}
