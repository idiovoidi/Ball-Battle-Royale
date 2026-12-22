import * as BABYLON from "./babylon";
import { FaceParts } from "./ball/FaceParts";
import { MaterialLibrary } from "./Materials";
import { gradientSkyTexture, TextureLibrary } from "./Textures";

interface FloatingRock {
  mesh: BABYLON.Mesh;
  baseY: number;
  phase: number;
  spin: BABYLON.Vector3;
}

/**
 * Persistent presentation backdrop: scene, camera, lights, sky, post-processing
 * and shared asset libraries. Lives across matches.
 */
export class Environment {
  readonly scene: BABYLON.Scene;
  readonly camera: BABYLON.ArcRotateCamera;
  readonly shadows: BABYLON.ShadowGenerator;
  readonly glow: BABYLON.GlowLayer;
  readonly materials: MaterialLibrary;
  readonly textures: TextureLibrary;
  readonly faces: FaceParts;
  private readonly rocks: FloatingRock[] = [];
  private time = 0;

  constructor(
    readonly engine: BABYLON.Engine,
    readonly canvas: HTMLCanvasElement,
    /** Cheaper shadows, glow and post-processing for phones. */
    private readonly lite = false,
  ) {
    const scene = new BABYLON.Scene(engine);
    this.scene = scene;
    scene.clearColor = new BABYLON.Color4(0.02, 0.015, 0.05, 1);
    scene.ambientColor = new BABYLON.Color3(0.15, 0.12, 0.22);
    scene.fogMode = BABYLON.Scene.FOGMODE_EXP2;
    scene.fogDensity = 0.011;
    scene.fogColor = new BABYLON.Color3(0.09, 0.05, 0.16);

    this.materials = new MaterialLibrary(scene);
    this.textures = new TextureLibrary(scene);
    this.faces = new FaceParts(scene, this.materials);

    this.camera = this.createCamera();
    this.shadows = this.createLights();
    this.glow = new BABYLON.GlowLayer("glow", scene, {
      mainTextureSamples: lite ? 1 : 2,
      mainTextureRatio: lite ? 0.25 : 0.5,
      blurKernelSize: lite ? 24 : 48,
    });
    this.glow.intensity = 0.7;
    // Faces are bright so they read from afar; glowing would wash them out.
    this.glow.customEmissiveColorSelector = (_mesh, _part, material, out) => {
      const { emissiveColor: c, metadata } =
        material as BABYLON.StandardMaterial;
      if (!c || metadata?.noGlow) out.set(0, 0, 0, material.alpha);
      else out.set(c.r, c.g, c.b, material.alpha);
    };

    this.createSky();
    this.createStars();
    this.createAbyss();
    this.createRocks();
    this.createPipeline();
  }

  private createCamera(): BABYLON.ArcRotateCamera {
    const camera = new BABYLON.ArcRotateCamera(
      "camera",
      -Math.PI / 2.4,
      0.92,
      34,
      BABYLON.Vector3.Zero(),
      this.scene,
    );
    camera.fov = 0.78;
    camera.minZ = 0.2;
    camera.maxZ = 1200;
    camera.lowerBetaLimit = 0.2;
    camera.upperBetaLimit = 1.38;
    camera.lowerRadiusLimit = 6;
    camera.upperRadiusLimit = 70;
    camera.panningSensibility = 0;
    camera.angularSensibilityX = 1600;
    camera.angularSensibilityY = 1600;
    camera.inputs.removeByType("ArcRotateCameraMouseWheelInput");
    // Pinch zoom is handled by CameraDirector, which owns the distance.
    const pointers = camera.inputs.attached
      .pointers as BABYLON.ArcRotateCameraPointersInput;
    pointers.pinchZoom = false;
    pointers.multiTouchPanAndZoom = false;
    pointers.multiTouchPanning = false;
    camera.attachControl(this.canvas, true);
    return camera;
  }

  private createLights(): BABYLON.ShadowGenerator {
    const scene = this.scene;
    const hemi = new BABYLON.HemisphericLight(
      "hemi",
      new BABYLON.Vector3(0.2, 1, 0.1),
      scene,
    );
    hemi.intensity = 0.55;
    hemi.diffuse = new BABYLON.Color3(0.72, 0.78, 1);
    hemi.groundColor = new BABYLON.Color3(0.32, 0.14, 0.42);
    hemi.specular = new BABYLON.Color3(0.15, 0.15, 0.25);

    const sun = new BABYLON.DirectionalLight(
      "sun",
      new BABYLON.Vector3(-0.45, -1, -0.32),
      scene,
    );
    sun.position = new BABYLON.Vector3(22, 40, 16);
    sun.intensity = 1.65;
    sun.diffuse = new BABYLON.Color3(1, 0.92, 0.8);
    sun.specular = new BABYLON.Color3(1, 0.95, 0.85);

    const under = new BABYLON.PointLight(
      "underGlow",
      new BABYLON.Vector3(0, -7, 0),
      scene,
    );
    under.diffuse = new BABYLON.Color3(0.9, 0.3, 1);
    under.specular = BABYLON.Color3.Black();
    under.intensity = 0.9;
    under.range = 30;

    const shadows = new BABYLON.ShadowGenerator(this.lite ? 1024 : 2048, sun);
    shadows.useBlurExponentialShadowMap = true;
    shadows.blurKernel = this.lite ? 12 : 24;
    shadows.setDarkness(0.35);
    return shadows;
  }

  private createSky(): void {
    const sky = BABYLON.MeshBuilder.CreateSphere(
      "sky",
      { diameter: 900, segments: 24, sideOrientation: BABYLON.Mesh.BACKSIDE },
      this.scene,
    );
    const mat = new BABYLON.StandardMaterial("skyMat", this.scene);
    mat.emissiveTexture = gradientSkyTexture(this.scene);
    mat.disableLighting = true;
    mat.fogEnabled = false;
    mat.backFaceCulling = false;
    sky.material = mat;
    sky.isPickable = false;
    sky.infiniteDistance = true;
  }

  private createStars(): void {
    const star = BABYLON.MeshBuilder.CreateSphere(
      "star",
      { diameter: 1, segments: 2 },
      this.scene,
    );
    const mat = new BABYLON.StandardMaterial("starMat", this.scene);
    mat.disableLighting = true;
    mat.emissiveColor = new BABYLON.Color3(1, 0.95, 0.9);
    mat.fogEnabled = false;
    star.material = mat;
    star.isPickable = false;
    const matrices: BABYLON.Matrix[] = [];
    for (let i = 0; i < 700; i++) {
      const theta = Math.random() * Math.PI * 2;
      const y = Math.random() * 1.6 - 0.45;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const dist = 380 + Math.random() * 40;
      const size = 0.6 + Math.random() ** 3 * 2.4;
      matrices.push(
        BABYLON.Matrix.Scaling(size, size, size).multiply(
          BABYLON.Matrix.Translation(
            Math.cos(theta) * r * dist,
            y * dist,
            Math.sin(theta) * r * dist,
          ),
        ),
      );
    }
    star.thinInstanceAdd(matrices);
  }

  private createAbyss(): void {
    const disc = BABYLON.MeshBuilder.CreateDisc(
      "abyss",
      { radius: 55, tessellation: 64 },
      this.scene,
    );
    disc.rotation.x = Math.PI / 2;
    disc.position.y = -45;
    const mat = new BABYLON.StandardMaterial("abyssMat", this.scene);
    mat.disableLighting = true;
    mat.emissiveColor = new BABYLON.Color3(0.1, 0.025, 0.16);
    mat.opacityTexture = this.textures.radialGlow;
    mat.opacityTexture.getAlphaFromRGB = true;
    mat.fogEnabled = false;
    disc.material = mat;
    disc.isPickable = false;
  }

  private createRocks(): void {
    for (let i = 0; i < 16; i++) {
      const rock = BABYLON.MeshBuilder.CreatePolyhedron(
        `rock${i}`,
        { type: i % 4, size: 1.2 + Math.random() * 3.2 },
        this.scene,
      );
      const angle = (i / 16) * Math.PI * 2 + Math.random() * 0.3;
      const dist = 32 + Math.random() * 40;
      const baseY = -8 + Math.random() * 18;
      rock.position = new BABYLON.Vector3(
        Math.cos(angle) * dist,
        baseY,
        Math.sin(angle) * dist,
      );
      rock.rotation = new BABYLON.Vector3(
        Math.random() * 3,
        Math.random() * 3,
        Math.random() * 3,
      );
      rock.scaling = new BABYLON.Vector3(1, 0.6 + Math.random() * 0.6, 1);
      rock.material = this.materials.rock;
      rock.isPickable = false;
      this.rocks.push({
        mesh: rock,
        baseY,
        phase: Math.random() * Math.PI * 2,
        spin: new BABYLON.Vector3(
          Math.random() - 0.5,
          Math.random() - 0.5,
          Math.random() - 0.5,
        ).scale(0.15),
      });
    }
  }

  private createPipeline(): void {
    const pipeline = new BABYLON.DefaultRenderingPipeline(
      "pipeline",
      true,
      this.scene,
      [this.camera],
    );
    pipeline.samples = this.lite ? 1 : 4;
    pipeline.fxaaEnabled = true;
    pipeline.bloomEnabled = true;
    pipeline.bloomThreshold = 0.78;
    pipeline.bloomWeight = 0.32;
    pipeline.bloomKernel = 64;
    pipeline.bloomScale = this.lite ? 0.25 : 0.5;
    pipeline.imageProcessingEnabled = true;
    const ip = pipeline.imageProcessing;
    ip.toneMappingEnabled = true;
    ip.toneMappingType = BABYLON.ImageProcessingConfiguration.TONEMAPPING_ACES;
    ip.exposure = 1.15;
    ip.contrast = 1.2;
    ip.vignetteEnabled = true;
    ip.vignetteWeight = 2.4;
    ip.vignetteStretch = 0.4;
    ip.vignetteColor = new BABYLON.Color4(0.02, 0, 0.05, 0);
  }

  addShadowCaster(mesh: BABYLON.AbstractMesh): void {
    this.shadows.addShadowCaster(mesh, false);
  }

  removeShadowCaster(mesh: BABYLON.AbstractMesh): void {
    this.shadows.removeShadowCaster(mesh, false);
  }

  update(dt: number): void {
    this.time += dt;
    for (const rock of this.rocks) {
      rock.mesh.position.y =
        rock.baseY + Math.sin(this.time * 0.4 + rock.phase) * 1.2;
      rock.mesh.rotation.addInPlace(rock.spin.scale(dt));
    }
  }
}
