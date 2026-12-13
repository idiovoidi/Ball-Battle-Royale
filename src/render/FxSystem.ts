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
  vel: BABYLON.Vector3;
  spin: BABYLON.Vector3;
  age: number;
}

interface BurstOptions {
  count: number;
  color: BABYLON.Color3;
  power: [number, number];
  size: [number, number];
  life: [number, number];
  gravity?: number;
  spread?: number;
}

/** Event-driven particle bursts, shockwaves and death debris. */
export class FxSystem implements FrameSystem {
  private readonly shockwaves: Shockwave[] = [];
  private readonly chunks: Chunk[] = [];
  private readonly chunkMaterials = new Set<BABYLON.StandardMaterial>();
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
    const ps = new BABYLON.ParticleSystem("burst", o.count, this.env.scene);
    ps.particleTexture = this.env.textures.softDot;
    ps.emitter = pos;
    const spread = o.spread ?? 0.1;
    ps.minEmitBox = new BABYLON.Vector3(-spread, -spread * 0.3, -spread);
    ps.maxEmitBox = new BABYLON.Vector3(spread, spread * 0.3, spread);
    ps.direction1 = new BABYLON.Vector3(-1, 0.4, -1);
    ps.direction2 = new BABYLON.Vector3(1, 1.4, 1);
    ps.color1 = new BABYLON.Color4(o.color.r, o.color.g, o.color.b, 1);
    ps.color2 = new BABYLON.Color4(
      Math.min(1, o.color.r + 0.4),
      Math.min(1, o.color.g + 0.4),
      Math.min(1, o.color.b + 0.4),
      1,
    );
    ps.colorDead = new BABYLON.Color4(
      o.color.r * 0.3,
      o.color.g * 0.3,
      o.color.b * 0.3,
      0,
    );
    ps.minSize = o.size[0];
    ps.maxSize = o.size[1];
    ps.minLifeTime = o.life[0];
    ps.maxLifeTime = o.life[1];
    ps.minEmitPower = o.power[0];
    ps.maxEmitPower = o.power[1];
    ps.gravity = new BABYLON.Vector3(0, o.gravity ?? -6, 0);
    ps.blendMode = BABYLON.ParticleSystem.BLENDMODE_ADD;
    ps.manualEmitCount = o.count;
    ps.targetStopDuration = o.life[1] + 0.1;
    ps.disposeOnStop = true;
    ps.start();
  }

  private shockwave(
    pos: BABYLON.Vector3,
    color: BABYLON.Color3,
    size: number,
  ): void {
    const mesh = BABYLON.MeshBuilder.CreateGround(
      "shock",
      { width: 1, height: 1 },
      this.env.scene,
    );
    mesh.position.set(pos.x, 0.06, pos.z);
    const mat = new BABYLON.StandardMaterial("shockMat", this.env.scene);
    mat.disableLighting = true;
    mat.emissiveColor = color;
    mat.opacityTexture = this.env.textures.ring;
    mat.backFaceCulling = false;
    mesh.material = mat;
    mesh.isPickable = false;
    this.shockwaves.push({ mesh, mat, age: 0, life: 0.45, size });
  }

  private shatter(pos: BABYLON.Vector3, color: BABYLON.Color3): void {
    const mat = new BABYLON.StandardMaterial("chunkMat", this.env.scene);
    mat.diffuseColor = color;
    mat.emissiveColor = color.scale(0.3);
    this.chunkMaterials.add(mat);
    for (let i = 0; i < 10; i++) {
      const mesh = BABYLON.MeshBuilder.CreatePolyhedron(
        "chunk",
        { type: i % 3, size: 0.12 + Math.random() * 0.12 },
        this.env.scene,
      );
      mesh.position.copyFrom(pos);
      mesh.material = mat;
      mesh.isPickable = false;
      const a = Math.random() * Math.PI * 2;
      const power = 3 + Math.random() * 5;
      this.chunks.push({
        mesh,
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
        s.mesh.dispose();
        s.mat.dispose();
        this.shockwaves.splice(i, 1);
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
        c.mesh.scaling.setAll(Math.max(0, 1 - (c.age - 2.2) * 2));
      if (c.age > 2.7 || c.mesh.position.y < -40) {
        c.mesh.dispose();
        this.chunks.splice(i, 1);
      }
    }
    if (this.chunks.length === 0 && this.chunkMaterials.size > 0) {
      this.chunkMaterials.forEach((m) => m.dispose());
      this.chunkMaterials.clear();
    }
  }

  dispose(): void {
    this.unsubscribers.forEach((u) => u());
    this.shockwaves.forEach((s) => {
      s.mesh.dispose();
      s.mat.dispose();
    });
    this.chunks.forEach((c) => c.mesh.dispose());
    this.chunkMaterials.forEach((m) => m.dispose());
  }
}
