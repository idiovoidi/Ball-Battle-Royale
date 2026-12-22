import * as BABYLON from "./babylon";
import type { Rgb } from "../components";

export const toColor3 = (c: Rgb | [number, number, number]): BABYLON.Color3 =>
  Array.isArray(c)
    ? new BABYLON.Color3(c[0], c[1], c[2])
    : new BABYLON.Color3(c.r, c.g, c.b);

/** Lit from within a little for contrast, but left out of the glow layer. */
const matte = (m: BABYLON.StandardMaterial): void => {
  m.metadata = { noGlow: true };
};

/** Shared, lazily created materials so hundreds of meshes reuse a handful of materials. */
export class MaterialLibrary {
  private readonly cache = new Map<string, BABYLON.StandardMaterial>();

  constructor(private readonly scene: BABYLON.Scene) {}

  private get(
    key: string,
    build: (m: BABYLON.StandardMaterial) => void,
  ): BABYLON.StandardMaterial {
    let mat = this.cache.get(key);
    if (!mat) {
      mat = new BABYLON.StandardMaterial(key, this.scene);
      build(mat);
      this.cache.set(key, mat);
    }
    return mat;
  }

  get eyeWhite() {
    return this.get("eyeWhite", (m) => {
      matte(m);
      m.diffuseColor = new BABYLON.Color3(1, 1, 1);
      m.emissiveColor = new BABYLON.Color3(0.35, 0.35, 0.35);
      m.specularColor = new BABYLON.Color3(0.6, 0.6, 0.6);
      m.specularPower = 96;
    });
  }

  get pupil() {
    return this.get("pupil", (m) => {
      m.diffuseColor = new BABYLON.Color3(0.03, 0.03, 0.05);
      m.specularColor = new BABYLON.Color3(0.8, 0.8, 0.8);
      m.specularPower = 128;
    });
  }

  get ink() {
    return this.get("ink", (m) => {
      m.diffuseColor = new BABYLON.Color3(0.06, 0.04, 0.08);
      m.specularColor = BABYLON.Color3.Black();
    });
  }

  /** Catchlight in the eyes. */
  get glint() {
    return this.get("glint", (m) => {
      matte(m);
      m.disableLighting = true;
      m.emissiveColor = new BABYLON.Color3(1, 1, 1);
    });
  }

  /** White; each eyelid is tinted with its ball's color. */
  get lid() {
    return this.get("lid", (m) => {
      matte(m);
      m.emissiveColor = new BABYLON.Color3(0.22, 0.22, 0.22);
      m.specularColor = new BABYLON.Color3(0.05, 0.05, 0.05);
    });
  }

  /** White; mouths carry their colors in the mesh. */
  get mouth() {
    return this.get("mouth", (m) => {
      matte(m);
      m.emissiveColor = new BABYLON.Color3(0.3, 0.3, 0.3);
      m.specularColor = BABYLON.Color3.Black();
    });
  }

  get steel() {
    return this.get("steel", (m) => {
      m.diffuseColor = new BABYLON.Color3(0.55, 0.6, 0.7);
      m.specularColor = new BABYLON.Color3(1, 1, 1);
      m.specularPower = 48;
      m.emissiveColor = new BABYLON.Color3(0.08, 0.1, 0.14);
    });
  }

  get gold() {
    return this.get("gold", (m) => {
      m.diffuseColor = new BABYLON.Color3(1, 0.78, 0.2);
      m.specularColor = new BABYLON.Color3(1, 0.95, 0.7);
      m.specularPower = 64;
      m.emissiveColor = new BABYLON.Color3(0.45, 0.3, 0.05);
    });
  }

  get bone() {
    return this.get("bone", (m) => {
      m.diffuseColor = new BABYLON.Color3(0.95, 0.92, 0.85);
      m.emissiveColor = new BABYLON.Color3(0.25, 0.08, 0.06);
      m.specularColor = new BABYLON.Color3(0.5, 0.5, 0.5);
    });
  }

  get shield() {
    return this.get("shield", (m) => {
      m.diffuseColor = new BABYLON.Color3(0.3, 0.7, 1);
      m.emissiveColor = new BABYLON.Color3(0.15, 0.45, 0.9);
      m.alpha = 0.22;
      m.specularPower = 32;
      m.backFaceCulling = false;
      m.emissiveFresnelParameters = new BABYLON.FresnelParameters({
        bias: 0.2,
        power: 2,
        leftColor: new BABYLON.Color3(0.6, 0.9, 1),
        rightColor: BABYLON.Color3.Black(),
      });
    });
  }

  get star() {
    return this.get("star", (m) => {
      m.disableLighting = true;
      m.emissiveColor = new BABYLON.Color3(1, 0.9, 0.3);
    });
  }

  get rock() {
    return this.get("rock", (m) => {
      m.diffuseColor = new BABYLON.Color3(0.2, 0.17, 0.27);
      m.specularColor = new BABYLON.Color3(0.05, 0.05, 0.08);
    });
  }

  get bumperBase() {
    return this.get("bumperBase", (m) => {
      m.diffuseColor = new BABYLON.Color3(0.15, 0.13, 0.22);
      m.specularColor = new BABYLON.Color3(0.8, 0.8, 0.9);
      m.specularPower = 64;
    });
  }

  dispose(): void {
    this.cache.forEach((m) => m.dispose());
    this.cache.clear();
  }
}
