import * as BABYLON from "babylonjs";

export interface CreatureState {
  isHopping: boolean;
  lastHopTime: number;
  nextHopTime: number;
  hopCooldown: number;
  idleTime: number;
  hopDirection: BABYLON.Vector3;
}

export class CreaturePhysics {
  private static readonly HOP_VERTICAL_FORCE = 3;
  private static readonly HOP_HORIZONTAL_FORCE = 1.5;
  private static readonly MIN_HOP_INTERVAL = 2000;
  private static readonly MAX_HOP_INTERVAL = 5000;
  private static readonly IDLE_CHANCE = 0.3;

  static createState(): CreatureState {
    const now = Date.now();
    return {
      isHopping: false,
      lastHopTime: now,
      nextHopTime: now + this.getRandomInterval(),
      hopCooldown: 0,
      idleTime: 0,
      hopDirection: new BABYLON.Vector3(0, 0, 0),
    };
  }

  private static getRandomInterval(): number {
    return Math.random() * (this.MAX_HOP_INTERVAL - this.MIN_HOP_INTERVAL) + this.MIN_HOP_INTERVAL;
  }

  static update(
    impostor: BABYLON.PhysicsImpostor,
    state: CreatureState,
    targetPosition?: BABYLON.Vector3,
    currentPosition?: BABYLON.Vector3,
  ): void {
    const now = Date.now();

    // Check if it's time to hop
    if (now >= state.nextHopTime && !state.isHopping) {
      this.performHop(impostor, state, targetPosition, currentPosition);
    }

    // Reset hop state after cooldown
    if (state.isHopping && now - state.lastHopTime > 500) {
      state.isHopping = false;
    }
  }

  private static performHop(
    impostor: BABYLON.PhysicsImpostor,
    state: CreatureState,
    targetPosition?: BABYLON.Vector3,
    currentPosition?: BABYLON.Vector3,
  ): void {
    const now = Date.now();
    state.isHopping = true;
    state.lastHopTime = now;

    // Decide next hop time (some randomness for organic feel)
    const shouldIdle = Math.random() < this.IDLE_CHANCE;
    const idleDuration = shouldIdle ? Math.random() * 3000 + 1000 : 0;
    state.nextHopTime = now + this.getRandomInterval() + idleDuration;

    // Calculate hop direction
    let direction: BABYLON.Vector3;

    if (targetPosition && currentPosition) {
      // Hop toward target with some randomness
      const toTarget = targetPosition.subtract(currentPosition);
      toTarget.y = 0;
      toTarget.normalize();

      // Add random variation (±30 degrees)
      const randomAngle = (Math.random() - 0.5) * Math.PI * 0.3;
      direction = new BABYLON.Vector3(
        toTarget.x * Math.cos(randomAngle) - toTarget.z * Math.sin(randomAngle),
        0,
        toTarget.x * Math.sin(randomAngle) + toTarget.z * Math.cos(randomAngle),
      );
    } else {
      // Random wander direction
      const wanderAngle = Math.random() * Math.PI * 2;
      direction = new BABYLON.Vector3(
        Math.cos(wanderAngle),
        0,
        Math.sin(wanderAngle),
      );
    }

    // Apply hop impulse (vertical + horizontal for bouncing arc)
    const horizontalImpulse = direction.scale(this.HOP_HORIZONTAL_FORCE * (0.5 + Math.random() * 0.5));
    const verticalImpulse = new BABYLON.Vector3(0, this.HOP_VERTICAL_FORCE * (0.8 + Math.random() * 0.4), 0);

    const totalImpulse = horizontalImpulse.add(verticalImpulse);

    // Apply at center of ball to prevent unwanted spin
    impostor.applyImpulse(totalImpulse, (impostor.object as BABYLON.AbstractMesh).getAbsolutePosition());
  }

  static calmSpin(impostor: BABYLON.PhysicsImpostor): void {
    // Reduce angular velocity if spinning too fast
    const angularVel = impostor.getAngularVelocity();
    if (angularVel && angularVel.length() > 5) {
      const dampedAngular = angularVel.scale(0.95);
      impostor.setAngularVelocity(dampedAngular);
    }
  }
}
