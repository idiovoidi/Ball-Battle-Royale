import * as BABYLON from "./babylon";
import type { MatchSession } from "../app/MatchSession";
import { PICKUPS } from "../config/Pickups";
import type { FrameSystem } from "../core/System";
import { len } from "../core/Vec2";
import { guarded } from "../utils/Decorators";
import type { Environment } from "./Environment";
import { toColor3 } from "./Materials";

interface Shockwave {
  mesh: BABYLON.Mesh;
  mat: BABYLON.StandardMaterial;
  age: number;
  life: number;
  size: number;
}

interface Chunk {
  mesh: BABYLON.Mesh;
  /** Base scale (the mesh is built at size 1). */
  size: number;
  vel: BABYLON.Vector3;
  spin: BABYLON.Vector3;
  age: number;
}

interface Burster {
  ps: BABYLON.ParticleSystem;
  capacity: number;
  emitter: BABYLON.Vector3;
}

/** Particle capacities a burst can be served from; bursts round up to one. */
const BURST_CAPACITIES = [24, 64, 160];
/** Bursts beyond this many at once are skipped, so 4x brawls stay cheap. */
const MAX_ACTIVE_BURSTS = 28;
const MAX_ACTIVE_SHOCKWAVES = 16;
const CHUNKS_PER_DEATH = 10;

interface BurstOptions {
  count: number;
  color: BABYLON.Color3;
  power: [number, number];
  size: [number, number];
  life: [number, number];
  gravity?: number;
  spread?: number;
}

/**
 * Event-driven particle bursts, shockwaves and death debris. Particle systems,
 * shockwave meshes and debris are pooled and reused, because a match fires
 * hundreds of impacts and creating Babylon objects per hit causes GC and
 * shader-compile hitches.
 */
export class FxSystem implements FrameSystem {
  private readonly shockwaves: Shockwave[] = [];
  private readonly idleShockwaves: Shockwave[] = [];
  private readonly chunks: Chunk[] = [];
  private readonly idleChunks: BABYLON.Mesh[][] = [[], [], []];
  private readonly chunkMaterials = new Map<string, BABYLON.StandardMaterial>();
  private readonly idleBursters = new Map<number, Burster[]>();
  private readonly allBursters: Burster[] = [];
  private activeBursts = 0;
  private readonly unsubscribers: (() => void)[] = [];

  constructor(
    private readonly env: Environment,
    private readonly session: MatchSession,
  ) {
    const { bus, roster } = session;
    const colorOf = (e: number | null) => {
      const entry = roster.get(e);
      return entry ? toColor3(entry.color) : new BABYLON.Color3(1, 1, 1);
    };

    this.unsubscribers.push(
      bus.on("impact", ({ point, strength, attacker, tags }) => {
        const pos = new BABYLON.Vector3(point.x, 0.6, point.z);
        const k = Math.min(1, strength / 14);
        this.burst(pos, {
          count: Math.round(10 + k * 50),
          color: colorOf(attacker),
          power: [2, 4 + k * 8],
          size: [0.08, 0.22 + k * 0.2],
          life: [0.2, 0.5],
          gravity: -12,
        });
        if (strength > 7)
          this.shockwave(
            pos,
            tags.includes("blocked")
              ? new BABYLON.Color3(0.7, 0.85, 1)
              : colorOf(attacker),
            1.5 + k * 3,
          );
      }),
      bus.on("bumperHit", ({ point }) => {
        const pos = new BABYLON.Vector3(point.x, 0.5, point.z);
        this.burst(pos, {
          count: 18,
          color: new BABYLON.Color3(1, 0.3, 0.7),
          power: [3, 6],
          size: [0.1, 0.25],
          life: [0.2, 0.4],
        });
        this.shockwave(pos, new BABYLON.Color3(1, 0.3, 0.7), 2);
      }),
      bus.on("pickupCollected", ({ kind, pos }) => {
        const color = toColor3(PICKUPS[kind].color);
        const p = new BABYLON.Vector3(pos.x, 0.8, pos.z);
        this.burst(p, {
          count: 40,
          color,
          power: [1, 4],
          size: [0.1, 0.3],
          life: [0.4, 0.8],
          gravity: 3,
        });
        this.shockwave(p, color, 2.4);
      }),
      bus.on("landed", ({ entity, speed }) => {
        if (speed < 7) return;
        const t = session.world.get(entity, "transform");
        if (!t) return;
        this.burst(new BABYLON.Vector3(t.pos.x, 0.1, t.pos.z), {
          count: 14,
          color: new BABYLON.Color3(0.7, 0.7, 0.85),
          power: [1, 3],
          size: [0.2, 0.45],
          life: [0.3, 0.6],
          spread: 0.2,
        });
      }),
      bus.on("fallStarted", ({ entity }) => {
        // Ring-outs had no effect at the edge; a puff and ripple sell the fall.
        const t = session.world.get(entity, "transform");
        if (!t) return;
        const color = colorOf(entity);
        const p = new BABYLON.Vector3(t.pos.x, 0.2, t.pos.z);
        this.burst(p, {
          count: 28,
          color,
          power: [1.5, 4],
          size: [0.12, 0.3],
          life: [0.3, 0.7],
          gravity: -14,
          spread: 0.3,
        });
        this.shockwave(p, color, 3);
      }),
      bus.on("matchEnded", ({ winner }) => {
        if (winner === null) return;
        const t = session.world.get(winner, "transform");
        if (!t) return;
        const p = new BABYLON.Vector3(t.pos.x, 1.2, t.pos.z);
        const colors = [
          colorOf(winner),
          new BABYLON.Color3(1, 0.85, 0.3),
          new BABYLON.Color3(1, 1, 1),
        ];
        for (const color of colors)
          this.burst(p, {
            count: 60,
            color,
            power: [4, 10],
            size: [0.1, 0.28],
            life: [1, 2],
            gravity: -5,
            spread: 0.5,
          });
        this.shockwave(p, colorOf(winner), 8);
      }),
      bus.on("eliminated", ({ victim, cause, pos }) => {
        if (cause === "ringout") return;
        const color = colorOf(victim);
        const p = new BABYLON.Vector3(pos.x, 0.7, pos.z);
        this.burst(p, {
          count: 140,
          color,
          power: [3, 11],
          size: [0.12, 0.45],
          life: [0.4, 1.2],
          gravity: -10,
        });
        this.burst(p, {
          count: 60,
          color: new BABYLON.Color3(1, 0.9, 0.5),
          power: [4, 9],
          size: [0.05, 0.15],
          life: [0.6, 1.4],
          gravity: -8,
        });
        this.shockwave(p, color, 6);
        this.shatter(p, color);
      }),
      bus.on("segmentCollapsed", ({ ring, segment }) => {
        const r = session.arena.rings[ring];
        const s = r.segments[segment];
        const angle = (s.a0 + s.a1) / 2;
        const rad = (r.inner + r.outer) / 2;
        this.burst(
          new BABYLON.Vector3(
            Math.cos(angle) * rad,
            -0.2,
            Math.sin(angle) * rad,
          ),
          {
            count: 30,
            color: new BABYLON.Color3(0.55, 0.5, 0.7),
            power: [0.5, 2.5],
            size: [0.3, 0.8],
            life: [0.6, 1.4],
            gravity: -3,
            spread: 1.4,
          },
        );
      }),
    );
  }

  private burst(pos: BABYLON.Vector3, o: BurstOptions): void {
    if (this.activeBursts >= MAX_ACTIVE_BURSTS) return;
    const capacity =
      BURST_CAPACITIES.find((c) => c >= o.count) ??
      BURST_CAPACITIES[BURST_CAPACITIES.length - 1];
    const burster =
      this.idleBursters.get(capacity)?.pop() ?? this.createBurster(capacity);
    const { ps } = burster;

    burster.emitter.copyFrom(pos);
    const spread = o.spread ?? 0.1;
    ps.minEmitBox.set(-spread, -spread * 0.3, -spread);
    ps.maxEmitBox.set(spread, spread * 0.3, spread);
    ps.color1.set(o.color.r, o.color.g, o.color.b, 1);
    ps.color2.set(
      Math.min(1, o.color.r + 0.4),
      Math.min(1, o.color.g + 0.4),
      Math.min(1, o.color.b + 0.4),
      1,
    );
    ps.colorDead.set(o.color.r * 0.3, o.color.g * 0.3, o.color.b * 0.3, 0);
    ps.minSize = o.size[0];
    ps.maxSize = o.size[1];
    ps.minLifeTime = o.life[0];
    ps.maxLifeTime = o.life[1];
    ps.minEmitPower = o.power[0];
    ps.maxEmitPower = o.power[1];
    ps.gravity.set(0, o.gravity ?? -6, 0);
    ps.manualEmitCount = Math.min(o.count, capacity);
    ps.targetStopDuration = o.life[1] + 0.1;
    ps.reset();
    ps.start();
    this.activeBursts++;
  }

  private createBurster(capacity: number): Burster {
    const ps = new BABYLON.ParticleSystem("burst", capacity, this.env.scene);
    const emitter = new BABYLON.Vector3();
    ps.particleTexture = this.env.textures.softDot;
    ps.emitter = emitter;
    ps.minEmitBox = new BABYLON.Vector3();
    ps.maxEmitBox = new BABYLON.Vector3();
    ps.direction1 = new BABYLON.Vector3(-1, 0.4, -1);
    ps.direction2 = new BABYLON.Vector3(1, 1.4, 1);
    ps.color1 = new BABYLON.Color4();
    ps.color2 = new BABYLON.Color4();
    ps.colorDead = new BABYLON.Color4();
    ps.gravity = new BABYLON.Vector3();
    ps.blendMode = BABYLON.ParticleSystem.BLENDMODE_ADD;
    ps.disposeOnStop = false;
    const burster: Burster = { ps, capacity, emitter };
    // Fires once the burst has stopped and its last particle has died.
    ps.onAnimationEnd = () => {
      this.activeBursts = Math.max(0, this.activeBursts - 1);
      const idle = this.idleBursters.get(capacity) ?? [];
      idle.push(burster);
      this.idleBursters.set(capacity, idle);
    };
    this.allBursters.push(burster);
    return burster;
  }

  private shockwave(
    pos: BABYLON.Vector3,
    color: BABYLON.Color3,
    size: number,
  ): void {
    if (this.shockwaves.length >= MAX_ACTIVE_SHOCKWAVES) return;
    const s = this.idleShockwaves.pop() ?? this.createShockwave();
    s.mesh.position.set(pos.x, 0.06, pos.z);
    s.mesh.scaling.set(0.3, 1, 0.3);
    s.mesh.setEnabled(true);
    s.mat.emissiveColor.copyFrom(color);
    s.mat.alpha = 1;
    s.age = 0;
    s.life = 0.45;
    s.size = size;
    this.shockwaves.push(s);
  }

  private createShockwave(): Shockwave {
    const mesh = BABYLON.MeshBuilder.CreateGround(
      "shock",
      { width: 1, height: 1 },
      this.env.scene,
    );
    const mat = new BABYLON.StandardMaterial("shockMat", this.env.scene);
    mat.disableLighting = true;
    mat.emissiveColor = new BABYLON.Color3();
    mat.opacityTexture = this.env.textures.ring;
    mat.backFaceCulling = false;
    mesh.material = mat;
    mesh.isPickable = false;
    return { mesh, mat, age: 0, life: 0.45, size: 1 };
  }

  private shatter(pos: BABYLON.Vector3, color: BABYLON.Color3): void {
    const mat = this.chunkMaterial(color);
    for (let i = 0; i < CHUNKS_PER_DEATH; i++) {
      const type = i % 3;
      const mesh =
        this.idleChunks[type].pop() ??
        BABYLON.MeshBuilder.CreatePolyhedron(
          "chunk",
          { type, size: 1 },
          this.env.scene,
        );
      const size = 0.12 + Math.random() * 0.12;
      mesh.isPickable = false;
      mesh.material = mat;
      mesh.position.copyFrom(pos);
      mesh.rotation.setAll(0);
      mesh.scaling.setAll(size);
      mesh.setEnabled(true);
      mesh.metadata = { chunkType: type };
      const a = Math.random() * Math.PI * 2;
      const power = 3 + Math.random() * 5;
      this.chunks.push({
        mesh,
        size,
        vel: new BABYLON.Vector3(
          Math.cos(a) * power,
          4 + Math.random() * 5,
          Math.sin(a) * power,
        ),
        spin: new BABYLON.Vector3(
          Math.random() * 10,
          Math.random() * 10,
          Math.random() * 10,
        ),
        age: 0,
      });
    }
  }

  /** One shared material per ball colour, kept for the match. */
  private chunkMaterial(color: BABYLON.Color3): BABYLON.StandardMaterial {
    const key = color.toHexString();
    let mat = this.chunkMaterials.get(key);
    if (!mat) {
      mat = new BABYLON.StandardMaterial("chunkMat", this.env.scene);
      mat.diffuseColor = color.clone();
      mat.emissiveColor = color.scale(0.3);
      this.chunkMaterials.set(key, mat);
    }
    return mat;
  }

  @guarded()
  update(dt: number): void {
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      s.age += dt;
      const t = s.age / s.life;
      const scale = 0.3 + s.size * (1 - (1 - t) ** 3);
      s.mesh.scaling.set(scale, 1, scale);
      s.mat.alpha = Math.max(0, 1 - t);
      if (t >= 1) {
        s.mesh.setEnabled(false);
        this.shockwaves.splice(i, 1);
        this.idleShockwaves.push(s);
      }
    }

    const solid = this.session.arena.solidRadius();
    for (let i = this.chunks.length - 1; i >= 0; i--) {
      const c = this.chunks[i];
      c.age += dt;
      c.vel.y -= 20 * dt;
      c.mesh.position.addInPlace(c.vel.scale(dt));
      c.mesh.rotation.addInPlace(c.spin.scale(dt));
      const overGround =
        len({ x: c.mesh.position.x, z: c.mesh.position.z }) < solid;
      if (overGround && c.mesh.position.y < 0.1 && c.vel.y < 0) {
        c.mesh.position.y = 0.1;
        c.vel.y *= -0.35;
        c.vel.x *= 0.6;
        c.vel.z *= 0.6;
        c.spin.scaleInPlace(0.6);
      }
      if (c.age > 2.2)
        c.mesh.scaling.setAll(c.size * Math.max(0, 1 - (c.age - 2.2) * 2));
      if (c.age > 2.7 || c.mesh.position.y < -40) {
        c.mesh.setEnabled(false);
        this.chunks.splice(i, 1);
        this.idleChunks[c.mesh.metadata?.chunkType ?? 0].push(c.mesh);
      }
    }
  }

  /** Live particle systems, shockwaves and debris meshes (for tests and debugging). */
  get pooledCounts(): { bursts: number; shockwaves: number; chunks: number } {
    return {
      bursts: this.allBursters.length,
      shockwaves: this.shockwaves.length + this.idleShockwaves.length,
      chunks:
        this.chunks.length +
        this.idleChunks.reduce((n, list) => n + list.length, 0),
    };
  }

  dispose(): void {
    this.unsubscribers.forEach((u) => u());
    this.allBursters.forEach((b) => b.ps.dispose(false));
    [...this.shockwaves, ...this.idleShockwaves].forEach((s) => {
      s.mesh.dispose();
      s.mat.dispose();
    });
    this.chunks.forEach((c) => c.mesh.dispose());
    this.idleChunks.forEach((list) => list.forEach((m) => m.dispose()));
    this.chunkMaterials.forEach((m) => m.dispose());
  }
}
