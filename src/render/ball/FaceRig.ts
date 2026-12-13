import * as BABYLON from "../babylon";
import type { Emotion } from "../../components";
import type { MaterialLibrary } from "../Materials";

type MouthId = "flat" | "smile" | "frown" | "wavy" | "open" | "grin";

interface Expression {
  mouth: MouthId;
  /** Brow tilt: positive = angry V, negative = worried. */
  brow: number;
  browLift: number;
  squint: number;
  pupil: number;
}

const EXPRESSIONS: Record<Emotion, Expression> = {
  focused: { mouth: "flat", brow: 0.18, browLift: 0, squint: 0.95, pupil: 1 },
  angry: {
    mouth: "frown",
    brow: 0.6,
    browLift: -0.025,
    squint: 0.7,
    pupil: 0.85,
  },
  happy: { mouth: "smile", brow: -0.2, browLift: 0.03, squint: 0.75, pupil: 1 },
  scared: {
    mouth: "wavy",
    brow: -0.5,
    browLift: 0.05,
    squint: 1.15,
    pupil: 0.55,
  },
  hurt: { mouth: "open", brow: -0.35, browLift: 0.02, squint: 0.3, pupil: 1 },
  dizzy: { mouth: "wavy", brow: 0.1, browLift: 0.03, squint: 1, pupil: 0.75 },
  smug: { mouth: "grin", brow: 0.3, browLift: 0.01, squint: 0.7, pupil: 1 },
};

const SURFACE = 0.5;
const surfaceZ = (x: number, y: number) =>
  Math.sqrt(Math.max(0, SURFACE * SURFACE - x * x - y * y)) + 0.012;

function mouthPath(id: MouthId): BABYLON.Vector3[] {
  const w = id === "grin" ? 0.15 : 0.12;
  const points: BABYLON.Vector3[] = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const x = -w + 2 * w * t;
    const u = x / w;
    let y: number;
    switch (id) {
      case "smile":
        y = -0.1 - 0.055 * (1 - u * u);
        break;
      case "frown":
        y = -0.16 + 0.045 * (1 - u * u);
        break;
      case "wavy":
        y = -0.13 + 0.018 * Math.sin(u * Math.PI * 2.5);
        break;
      case "grin":
        y = -0.12 - 0.05 * ((u + 1) / 2) ** 2 + 0.03 * ((u + 1) / 2);
        break;
      default:
        y = -0.13;
    }
    points.push(new BABYLON.Vector3(x, y, surfaceZ(x, y)));
  }
  return points;
}

/**
 * Cartoon face on the unit ball (radius 0.5, facing +Z): googly eyes that
 * track targets and blink, brows and a mouth that change with emotion.
 */
export class FaceRig {
  private readonly eyes: { white: BABYLON.Mesh; pupil: BABYLON.Mesh }[] = [];
  private readonly brows: BABYLON.Mesh[] = [];
  private readonly mouths = new Map<MouthId, BABYLON.Mesh>();
  private current: MouthId | null = null;
  private blinkIn = 2 + Math.random() * 3;
  private blinkT = 0;
  private dizzyT = 0;

  constructor(
    private readonly scene: BABYLON.Scene,
    private readonly parent: BABYLON.TransformNode,
    private readonly materials: MaterialLibrary,
  ) {
    for (const side of [-1, 1]) {
      const white = BABYLON.MeshBuilder.CreateSphere(
        "eyeWhite",
        { diameter: 0.27, segments: 12 },
        scene,
      );
      white.position = new BABYLON.Vector3(0.165 * side, 0.11, 0.43);
      white.material = materials.eyeWhite;
      white.parent = parent;
      white.isPickable = false;
      const pupil = BABYLON.MeshBuilder.CreateSphere(
        "pupil",
        { diameter: 0.13, segments: 10 },
        scene,
      );
      pupil.position = new BABYLON.Vector3(0, 0, 0.095);
      pupil.material = materials.pupil;
      pupil.parent = white;
      pupil.isPickable = false;
      this.eyes.push({ white, pupil });

      const brow = BABYLON.MeshBuilder.CreateBox(
        "brow",
        { width: 0.2, height: 0.04, depth: 0.05 },
        scene,
      );
      brow.position = new BABYLON.Vector3(0.165 * side, 0.3, 0.39);
      brow.rotation.x = -0.55;
      brow.material = materials.ink;
      brow.parent = parent;
      brow.isPickable = false;
      this.brows.push(brow);
    }
  }

  private mouth(id: MouthId): BABYLON.Mesh {
    let mesh = this.mouths.get(id);
    if (!mesh) {
      if (id === "open") {
        mesh = BABYLON.MeshBuilder.CreateTorus(
          "mouthO",
          { diameter: 0.09, thickness: 0.035, tessellation: 16 },
          this.scene,
        );
        mesh.position = new BABYLON.Vector3(
          0,
          -0.14,
          surfaceZ(0, -0.14) - 0.005,
        );
        mesh.rotation.x = Math.PI / 2 - 0.3;
      } else {
        mesh = BABYLON.MeshBuilder.CreateTube(
          `mouth_${id}`,
          {
            path: mouthPath(id),
            radius: 0.022,
            tessellation: 6,
            cap: BABYLON.Mesh.CAP_ALL,
          },
          this.scene,
        );
      }
      mesh.material = this.materials.ink;
      mesh.parent = this.parent;
      mesh.isPickable = false;
      this.mouths.set(id, mesh);
    }
    return mesh;
  }

  /** `lookX`/`lookY` in [-1, 1] relative to the face. */
  update(dt: number, emotion: Emotion, lookX: number, lookY: number): void {
    const expr = EXPRESSIONS[emotion];

    if (this.current !== expr.mouth) {
      if (this.current) this.mouths.get(this.current)!.isVisible = false;
      this.mouth(expr.mouth).isVisible = true;
      this.current = expr.mouth;
    }

    this.blinkIn -= dt;
    if (this.blinkIn <= 0) {
      this.blinkT = 0.13;
      this.blinkIn = 2 + Math.random() * 4;
    }
    this.blinkT = Math.max(0, this.blinkT - dt);
    const blink = this.blinkT > 0 ? 0.1 : 1;

    this.dizzyT += dt * 9;
    this.eyes.forEach(({ white, pupil }, i) => {
      white.scaling.y = expr.squint * blink;
      const s = expr.pupil;
      pupil.scaling.set(s, s, s);
      let px = lookX * 0.05;
      let py = lookY * 0.04;
      if (emotion === "dizzy") {
        const dir = i === 0 ? 1 : -1;
        px = Math.cos(this.dizzyT * dir) * 0.045;
        py = Math.sin(this.dizzyT * dir) * 0.045;
      }
      pupil.position.x = px;
      pupil.position.y = py;
    });

    this.brows.forEach((brow, i) => {
      const side = i === 0 ? -1 : 1;
      const tilt = emotion === "smug" && i === 0 ? -0.25 : expr.brow;
      brow.rotation.z = tilt * side;
      brow.position.y = 0.3 + expr.browLift;
    });
  }

  dispose(): void {
    this.eyes.forEach(({ white, pupil }) => {
      pupil.dispose();
      white.dispose();
    });
    this.brows.forEach((b) => b.dispose());
    this.mouths.forEach((m) => m.dispose());
  }
}
