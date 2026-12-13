import * as BABYLON from "../babylon";
import type { MatchSession } from "../../app/MatchSession";
import type { FrameSystem } from "../../core/System";
import type { Entity } from "../../core/World";
import { lerpNum } from "../../core/Vec2";
import type { Environment } from "../Environment";
import { createAnnularSector } from "../geometry/AnnularSector";

interface SegmentView {
  ring: number;
  index: number;
  mesh: BABYLON.Mesh;
  home: BABYLON.Vector3;
  falling: boolean;
  vy: number;
  spin: BABYLON.Vector3;
}

interface RingView {
  materials: BABYLON.StandardMaterial[];
  edge: BABYLON.Mesh | null;
  baseColor: BABYLON.Color3;
}

interface BumperView {
  root: BABYLON.TransformNode;
  cap: BABYLON.Mesh;
  flash: number;
  falling: boolean;
  vy: number;
}

const RING_COLORS = [
  new BABYLON.Color3(0.55, 0.58, 0.82),
  new BABYLON.Color3(0.36, 0.42, 0.68),
  new BABYLON.Color3(0.44, 0.38, 0.66),
  new BABYLON.Color3(0.32, 0.36, 0.6),
];
const SEGMENT_GAP = 0.025;
const WARN_COLOR = new BABYLON.Color3(1, 0.12, 0.08);
const NEON = new BABYLON.Color3(0.25, 0.95, 1);

/** Renders the floating, collapsing arena and its bumpers. */
export class ArenaView implements FrameSystem {
  private readonly segments: SegmentView[] = [];
  private readonly rings: RingView[] = [];
  private readonly bumpers = new Map<Entity, BumperView>();
  private readonly disposables: BABYLON.IDisposable[] = [];
  private readonly boundary: BABYLON.Mesh;
  private readonly boundaryMat: BABYLON.StandardMaterial;
  private boundaryRadius: number;
  private time = 0;
  private readonly unsubscribers: (() => void)[] = [];

  constructor(
    private readonly env: Environment,
    private readonly session: MatchSession,
  ) {
    const { scene } = env;
    const { thickness } = session.config.arena;

    session.arena.rings.forEach((ring, ringIndex) => {
      const baseColor = RING_COLORS[ringIndex % RING_COLORS.length];
      const materials = [0, 1].map((parity) => {
        const m = new BABYLON.StandardMaterial(
          `ring${ringIndex}_${parity}`,
          scene,
        );
        m.diffuseTexture =
          ringIndex === 0 ? env.textures.emblem : env.textures.tile;
        m.diffuseColor = parity === 0 ? baseColor : baseColor.scale(0.88);
        m.specularColor = new BABYLON.Color3(0.25, 0.25, 0.35);
        m.specularPower = 40;
        m.backFaceCulling = false;
        this.disposables.push(m);
        return m;
      });

      let edge: BABYLON.Mesh | null = null;
      if (ringIndex < session.arena.rings.length - 1) {
        edge = BABYLON.MeshBuilder.CreateTorus(
          `ringEdge${ringIndex}`,
          { diameter: ring.outer * 2, thickness: 0.05, tessellation: 96 },
          scene,
        );
        edge.position.y = 0.02;
        const edgeMat = new BABYLON.StandardMaterial(
          `ringEdgeMat${ringIndex}`,
          scene,
        );
        edgeMat.disableLighting = true;
        edgeMat.emissiveColor = NEON.scale(0.35);
        edge.material = edgeMat;
        edge.isPickable = false;
        this.disposables.push(edge, edgeMat);
      }
      this.rings.push({ materials, edge, baseColor });

      ring.segments.forEach((seg) => {
        const mesh =
          ring.inner === 0
            ? this.createCenterDisc(ring.outer, thickness)
            : createAnnularSector(`seg${ringIndex}_${seg.index}`, scene, {
                inner: ring.inner + SEGMENT_GAP,
                outer: ring.outer - SEGMENT_GAP,
                a0: seg.a0 + SEGMENT_GAP / ring.outer,
                a1: seg.a1 - SEGMENT_GAP / ring.outer,
                thickness,
                steps: Math.max(
                  3,
                  Math.round(((seg.a1 - seg.a0) * ring.outer) / 0.6),
                ),
              });
        mesh.material = materials[seg.index % 2];
        mesh.receiveShadows = true;
        mesh.isPickable = false;
        this.segments.push({
          ring: ringIndex,
          index: seg.index,
          mesh,
          home: mesh.position.clone(),
          falling: false,
          vy: 0,
          spin: BABYLON.Vector3.Zero(),
        });
      });
    });

    const underside = BABYLON.MeshBuilder.CreateCylinder(
      "underside",
      {
        diameterTop: session.arena.rings[0].outer * 2 - 0.4,
        diameterBottom: 0.6,
        height: 11,
        tessellation: 10,
      },
      scene,
    );
    underside.position.y = -thickness - 5.5;
    underside.convertToFlatShadedMesh();
    underside.material = env.materials.rock;
    underside.isPickable = false;
    this.disposables.push(underside);

    this.boundaryRadius = session.arena.maxRadius;
    this.boundary = BABYLON.MeshBuilder.CreateTorus(
      "boundary",
      { diameter: this.boundaryRadius * 2, thickness: 0.14, tessellation: 160 },
      scene,
    );
    this.boundary.position.y = 0.03;
    this.boundaryMat = new BABYLON.StandardMaterial("boundaryMat", scene);
    this.boundaryMat.disableLighting = true;
    this.boundaryMat.emissiveColor = NEON;
    this.boundary.material = this.boundaryMat;
    this.boundary.isPickable = false;
    this.disposables.push(this.boundary, this.boundaryMat);

    for (const e of session.world.query("bumper", "transform"))
      this.createBumper(e);

    this.unsubscribers.push(
      session.bus.on("segmentCollapsed", ({ ring, segment }) =>
        this.dropSegment(ring, segment),
      ),
      session.bus.on("bumperHit", ({ bumper }) => {
        const view = this.bumpers.get(bumper);
        if (view) view.flash = 1;
      }),
      session.bus.on("bumperRemoved", ({ bumper }) => {
        const view = this.bumpers.get(bumper);
        if (view) view.falling = true;
      }),
    );
  }

  private createCenterDisc(radius: number, thickness: number): BABYLON.Mesh {
    const disc = BABYLON.MeshBuilder.CreateCylinder(
      "centerDisc",
      {
        diameter: radius * 2 - SEGMENT_GAP * 2,
        height: thickness,
        tessellation: 72,
      },
      this.env.scene,
    );
    disc.position.y = -thickness / 2;
    return disc;
  }

  private createBumper(e: Entity): void {
    const { scene, materials } = this.env;
    const def = this.session.world.require(e, "bumper");
    const pos = this.session.world.require(e, "transform").pos;
    const root = new BABYLON.TransformNode(`bumper${e}`, scene);
    root.position = new BABYLON.Vector3(pos.x, 0, pos.z);

    const base = BABYLON.MeshBuilder.CreateCylinder(
      "bumperBase",
      {
        diameterTop: def.radius * 1.9,
        diameterBottom: def.radius * 2.2,
        height: 0.45,
        tessellation: 32,
      },
      scene,
    );
    base.position.y = 0.22;
    base.material = materials.bumperBase;
    base.parent = root;

    const ring = BABYLON.MeshBuilder.CreateTorus(
      "bumperRing",
      { diameter: def.radius * 2, thickness: 0.16, tessellation: 40 },
      scene,
    );
    ring.position.y = 0.5;
    ring.parent = root;

    const cap = BABYLON.MeshBuilder.CreateSphere(
      "bumperCap",
      { diameter: def.radius * 1.3, segments: 20 },
      scene,
    );
    cap.position.y = 0.5;
    cap.scaling.y = 0.6;
    cap.parent = root;

    const glowMat = new BABYLON.StandardMaterial(`bumperGlow${e}`, scene);
    glowMat.diffuseColor = new BABYLON.Color3(1, 0.3, 0.7);
    glowMat.emissiveColor = new BABYLON.Color3(0.9, 0.15, 0.55);
    ring.material = glowMat;
    cap.material = glowMat;
    [base, ring, cap].forEach((m) => {
      m.isPickable = false;
      this.env.addShadowCaster(m);
    });
    this.disposables.push(glowMat);
    this.bumpers.set(e, { root, cap, flash: 0, falling: false, vy: 0 });
  }

  private dropSegment(ring: number, index: number): void {
    const view = this.segments.find(
      (s) => s.ring === ring && s.index === index,
    );
    if (!view || view.falling) return;
    view.falling = true;
    view.vy = -1;
    view.spin = new BABYLON.Vector3(
      Math.random() - 0.5,
      Math.random() - 0.5,
      Math.random() - 0.5,
    ).scale(2.2);
  }

  update(dt: number): void {
    this.time += dt;
    const { arena } = this.session;
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 12);

    arena.rings.forEach((ring, i) => {
      const view = this.rings[i];
      const danger = ring.collapsing
        ? 1
        : ring.warned
          ? 0.55 + pulse * 0.45
          : 0;
      for (const mat of view.materials) {
        mat.emissiveColor = WARN_COLOR.scale(
          danger * (ring.collapsing ? 0.6 + pulse * 0.4 : 0.55),
        );
      }
      if (view.edge) {
        const outsideGone = arena.rings[i + 1].segments.every((s) => !s.solid);
        view.edge.isVisible = !outsideGone;
      }
    });

    for (const seg of this.segments) {
      if (seg.falling) {
        seg.vy -= 18 * dt;
        seg.mesh.position.y += seg.vy * dt;
        seg.mesh.rotation.addInPlace(seg.spin.scale(dt));
        if (seg.mesh.position.y < -60) seg.mesh.setEnabled(false);
        continue;
      }
      const ring = arena.rings[seg.ring];
      if (ring.collapsing || ring.warned) {
        const shake = ring.collapsing ? 0.08 : 0.025;
        seg.mesh.position.set(
          seg.home.x + (Math.random() - 0.5) * shake,
          seg.home.y + (Math.random() - 0.5) * shake,
          seg.home.z + (Math.random() - 0.5) * shake,
        );
      }
    }

    const target = arena.solidRadius();
    this.boundaryRadius = lerpNum(
      this.boundaryRadius,
      target,
      Math.min(1, dt * 2.5),
    );
    const ratio = this.boundaryRadius / arena.maxRadius;
    this.boundary.scaling.x = ratio;
    this.boundary.scaling.z = ratio;
    const outer = arena.rings[arena.ringIndexAt(Math.max(0, target - 0.01))];
    const warned = outer && (outer.warned || outer.collapsing);
    this.boundaryMat.emissiveColor = warned
      ? BABYLON.Color3.Lerp(NEON, WARN_COLOR, 0.4 + pulse * 0.6)
      : NEON.scale(0.85 + 0.15 * Math.sin(this.time * 2));

    for (const view of this.bumpers.values()) {
      view.flash = Math.max(0, view.flash - dt * 4);
      const s = 1 + view.flash * 0.35;
      view.cap.scaling.set(s, 0.6 * s, s);
      const mat = view.cap.material as BABYLON.StandardMaterial;
      mat.emissiveColor = new BABYLON.Color3(0.9, 0.15, 0.55).add(
        new BABYLON.Color3(1, 1, 1).scale(view.flash * 0.8),
      );
      if (view.falling) {
        view.vy -= 18 * dt;
        view.root.position.y += view.vy * dt;
        view.root.rotation.x += dt * 1.5;
        if (view.root.position.y < -60) view.root.setEnabled(false);
      }
    }
  }

  dispose(): void {
    this.unsubscribers.forEach((u) => u());
    this.segments.forEach((s) => s.mesh.dispose());
    this.bumpers.forEach((b) => b.root.dispose(false, false));
    this.disposables.forEach((d) => d.dispose());
  }
}
