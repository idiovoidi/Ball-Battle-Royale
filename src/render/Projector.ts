import * as BABYLON from "./babylon";

export interface ScreenPoint {
  x: number;
  y: number;
  visible: boolean;
  depth: number;
}

/** Projects world positions to CSS pixel coordinates for HTML overlays. */
export class Projector {
  private readonly tmp = new BABYLON.Vector3();

  constructor(
    private readonly scene: BABYLON.Scene,
    private readonly camera: BABYLON.Camera,
    private readonly canvas: HTMLCanvasElement,
  ) {}

  project(x: number, y: number, z: number): ScreenPoint {
    const engine = this.scene.getEngine();
    const width = engine.getRenderWidth();
    const height = engine.getRenderHeight();
    const viewport = this.camera.viewport.toGlobal(width, height);
    this.tmp.set(x, y, z);
    const p = BABYLON.Vector3.Project(
      this.tmp,
      BABYLON.Matrix.IdentityReadOnly,
      this.scene.getTransformMatrix(),
      viewport,
    );
    const scale = this.canvas.clientWidth / width;
    return {
      x: p.x * scale,
      y: p.y * scale,
      visible: p.z > 0 && p.z < 1,
      depth: p.z,
    };
  }
}
