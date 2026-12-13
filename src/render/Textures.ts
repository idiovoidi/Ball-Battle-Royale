import * as BABYLON from "./babylon";

type Ctx2D = CanvasRenderingContext2D;

function dynamic(
  name: string,
  scene: BABYLON.Scene,
  width: number,
  height: number,
  draw: (ctx: Ctx2D, w: number, h: number) => void,
  mipmaps = true,
): BABYLON.DynamicTexture {
  const tex = new BABYLON.DynamicTexture(
    name,
    { width, height },
    scene,
    mipmaps,
  );
  const ctx = tex.getContext() as unknown as Ctx2D;
  draw(ctx, width, height);
  tex.update();
  tex.hasAlpha = true;
  return tex;
}

/** Procedurally drawn textures, created once and shared. */
export class TextureLibrary {
  readonly softDot: BABYLON.DynamicTexture;
  readonly ring: BABYLON.DynamicTexture;
  readonly tile: BABYLON.DynamicTexture;
  readonly emblem: BABYLON.DynamicTexture;
  readonly radialGlow: BABYLON.DynamicTexture;

  constructor(scene: BABYLON.Scene) {
    this.softDot = dynamic("softDot", scene, 64, 64, (ctx, w) => {
      const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      g.addColorStop(0, "rgba(255,255,255,1)");
      g.addColorStop(0.35, "rgba(255,255,255,0.8)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, w);
    });

    this.ring = dynamic("ring", scene, 128, 128, (ctx, w) => {
      const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      g.addColorStop(0, "rgba(255,255,255,0)");
      g.addColorStop(0.62, "rgba(255,255,255,0)");
      g.addColorStop(0.82, "rgba(255,255,255,1)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, w);
    });

    this.radialGlow = dynamic("radialGlow", scene, 128, 128, (ctx, w) => {
      const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      g.addColorStop(0, "rgb(255,255,255)");
      g.addColorStop(0.4, "rgb(110,110,110)");
      g.addColorStop(1, "rgb(0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, w);
    });

    // A bevelled panel; tinted per ring through diffuseColor.
    this.tile = dynamic("tile", scene, 256, 256, (ctx, w, h) => {
      ctx.fillStyle = "#c9cede";
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) {
        const shade = 190 + Math.floor(Math.random() * 30);
        ctx.fillStyle = `rgba(${shade},${shade},${shade + 10},0.35)`;
        ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
      ctx.strokeStyle = "rgba(255,255,255,0.85)";
      ctx.lineWidth = 6;
      ctx.strokeRect(10, 10, w - 20, h - 20);
      ctx.strokeStyle = "rgba(40,40,70,0.9)";
      ctx.lineWidth = 10;
      ctx.strokeRect(0, 0, w, h);
      ctx.strokeStyle = "rgba(255,255,255,0.18)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(w * 0.5, 22);
      ctx.lineTo(w * 0.5, h - 22);
      ctx.stroke();
    });

    this.emblem = dynamic("emblem", scene, 512, 512, (ctx, w) => {
      const c = w / 2;
      ctx.fillStyle = "#3a3f63";
      ctx.fillRect(0, 0, w, w);
      const g = ctx.createRadialGradient(c, c, 0, c, c, c);
      g.addColorStop(0, "rgba(255,190,90,0.55)");
      g.addColorStop(0.6, "rgba(120,80,200,0.25)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, w);
      ctx.strokeStyle = "rgba(255,255,255,0.75)";
      [0.94, 0.7, 0.42].forEach((r, i) => {
        ctx.lineWidth = i === 0 ? 10 : 5;
        ctx.beginPath();
        ctx.arc(c, c, c * r, 0, Math.PI * 2);
        ctx.stroke();
      });
      ctx.fillStyle = "rgba(255,220,140,0.9)";
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? c * 0.36 : c * 0.15;
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
        ctx.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.fillStyle = "rgba(255,255,255,0.6)";
        ctx.beginPath();
        ctx.arc(
          c + Math.cos(a) * c * 0.82,
          c + Math.sin(a) * c * 0.82,
          8,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    });
  }

  dispose(): void {
    [this.softDot, this.ring, this.tile, this.emblem, this.radialGlow].forEach(
      (t) => t.dispose(),
    );
  }
}

export function gradientSkyTexture(
  scene: BABYLON.Scene,
): BABYLON.DynamicTexture {
  return dynamic(
    "sky",
    scene,
    8,
    512,
    (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#04030b");
      g.addColorStop(0.3, "#0b0a26");
      g.addColorStop(0.47, "#2a1450");
      g.addColorStop(0.53, "#3b1650");
      g.addColorStop(0.7, "#0e0820");
      g.addColorStop(1, "#020106");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    },
    false,
  );
}
