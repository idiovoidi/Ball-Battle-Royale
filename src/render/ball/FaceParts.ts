import * as BABYLON from "../babylon";
import type { MaterialLibrary } from "../Materials";
import type { MouthId } from "./Expressions";

/** Eye size on the unit ball. */
export const EYE = 0.35;

type PartId = "white" | "pupil" | "glint" | "lid" | "lash" | "brow" | MouthId;

const INK = new BABYLON.Color3(0.07, 0.04, 0.09);
const THROAT = new BABYLON.Color3(0.3, 0.03, 0.08);
const TONGUE = new BABYLON.Color3(1, 0.36, 0.42);
const TOOTH = new BABYLON.Color3(1, 1, 1);

function paint(mesh: BABYLON.Mesh, color: BABYLON.Color3): BABYLON.Mesh {
  const colors: number[] = [];
  for (let i = 0; i < mesh.getTotalVertices(); i++)
    colors.push(color.r, color.g, color.b, 1);
  mesh.setVerticesData("color", colors);
  return mesh;
}

/** Depth of the ball's surface around the mouth, relative to its middle. */
const curve = (x: number, y: number) => -(x * x + y * y) * 1.05;

const LINES: Partial<Record<MouthId, (u: number) => number>> = {
  flat: () => 0,
  smile: (u) => 0.035 - 0.07 * (1 - u * u),
  frown: (u) => -0.035 + 0.07 * (1 - u * u),
  wavy: (u) => 0.024 * Math.sin(u * Math.PI * 2.5),
  smirk: (u) => -0.03 + 0.07 * ((u + 1) / 2) ** 2,
};

/**
 * One copy of every face shape, drawn as GPU instances. All the faces in the
 * arena cost about a dozen draw calls instead of seven or more per ball.
 */
export class FaceParts {
  private readonly masters = new Map<PartId, BABYLON.Mesh>();

  constructor(
    private readonly scene: BABYLON.Scene,
    private readonly materials: MaterialLibrary,
  ) {}

  create(id: PartId, parent: BABYLON.Node): BABYLON.InstancedMesh {
    let master = this.masters.get(id);
    if (!master) {
      master = this.build(id);
      master.name = `face_${id}`;
      master.isPickable = false;
      master.setEnabled(false);
      this.masters.set(id, master);
    }
    const part = master.createInstance(id);
    part.isPickable = false;
    part.parent = parent;
    return part;
  }

  private build(id: PartId): BABYLON.Mesh {
    const { materials } = this;
    const sphere = (diameter: number, segments: number, slice = 1) =>
      BABYLON.MeshBuilder.CreateSphere(
        id,
        { diameter, segments, slice },
        this.scene,
      );
    switch (id) {
      case "white":
        return this.dress(sphere(EYE, 10), materials.eyeWhite);
      case "pupil":
        return this.dress(sphere(0.19, 8), materials.pupil);
      case "glint":
        return this.dress(sphere(0.06, 4), materials.glint);
      case "lid": {
        const lid = this.dress(sphere(EYE * 1.17, 12, 0.5), materials.lid);
        lid.registerInstancedBuffer("color", 4);
        lid.instancedBuffers.color = new BABYLON.Color4(1, 1, 1, 1);
        return lid;
      }
      case "lash":
        // Dark rim on the lid's edge, so a shut eye still reads as an eye.
        return this.dress(
          BABYLON.MeshBuilder.CreateTorus(
            id,
            { diameter: EYE * 1.15, thickness: 0.034, tessellation: 20 },
            this.scene,
          ),
          materials.ink,
        );
      case "brow":
        return this.dress(
          BABYLON.MeshBuilder.CreateCylinder(
            id,
            { height: 0.21, diameter: 0.05, tessellation: 8 },
            this.scene,
          ),
          materials.ink,
        );
      default:
        return this.dress(this.buildMouth(id), materials.mouth);
    }
  }

  private dress(
    mesh: BABYLON.Mesh,
    material: BABYLON.StandardMaterial,
  ): BABYLON.Mesh {
    mesh.material = material;
    return mesh;
  }

  /** Mouths are modelled around their own middle so they can stretch. */
  private buildMouth(id: MouthId): BABYLON.Mesh {
    const { scene } = this;
    const line = LINES[id];
    if (line) {
      const half = id === "smirk" ? 0.13 : 0.12;
      const path = Array.from({ length: 13 }, (_, i) => {
        const u = i / 6 - 1;
        const y = line(u);
        return new BABYLON.Vector3(u * half, y, curve(u * half, y) + 0.01);
      });
      return paint(
        BABYLON.MeshBuilder.CreateTube(
          id,
          { path, radius: 0.026, tessellation: 6, cap: BABYLON.Mesh.CAP_ALL },
          scene,
        ),
        INK,
      );
    }

    const blob = (
      color: BABYLON.Color3,
      size: [number, number, number],
      at: [number, number, number],
      slice = 1,
    ) => {
      const mesh = BABYLON.MeshBuilder.CreateSphere(
        id,
        { diameter: 1, segments: 10, slice },
        scene,
      );
      if (slice < 1) mesh.rotation.z = Math.PI;
      mesh.scaling.set(...size);
      mesh.position.set(...at);
      mesh.bakeCurrentTransformIntoVertices();
      return paint(mesh, color);
    };
    const box = (
      color: BABYLON.Color3,
      size: [number, number, number],
      at: [number, number, number],
    ) => {
      const mesh = BABYLON.MeshBuilder.CreateBox(id, { size: 1 }, scene);
      mesh.scaling.set(...size);
      mesh.position.set(...at);
      mesh.bakeCurrentTransformIntoVertices();
      return paint(mesh, color);
    };

    let parts: BABYLON.Mesh[];
    if (id === "gasp") {
      parts = [
        blob(INK, [0.15, 0.17, 0.07], [0, 0, -0.012]),
        blob(TONGUE, [0.08, 0.06, 0.06], [0, -0.035, 0.006]),
      ];
    } else if (id === "laugh") {
      parts = [
        blob(THROAT, [0.27, 0.32, 0.1], [0, 0.07, -0.02], 0.5),
        blob(TONGUE, [0.14, 0.08, 0.07], [0, -0.04, 0.0]),
        box(TOOTH, [0.2, 0.032, 0.03], [0, 0.056, 0.018]),
      ];
    } else {
      parts = [
        box(INK, [0.27, 0.125, 0.05], [0, 0, -0.018]),
        box(TOOTH, [0.236, 0.042, 0.05], [0, 0.026, -0.008]),
        box(TOOTH, [0.236, 0.042, 0.05], [0, -0.026, -0.008]),
      ];
    }
    return BABYLON.Mesh.MergeMeshes(parts, true)!;
  }
}
