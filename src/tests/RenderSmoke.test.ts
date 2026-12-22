// @vitest-environment jsdom
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Logger } from "@babylonjs/core/Misc/logger";
import { describe, expect, it, vi } from "vitest";
import { MatchSession } from "../app/MatchSession";
import { MatchViews } from "../app/MatchViews";
import { InstancedMesh, type Engine } from "../render/babylon";
import { Environment } from "../render/Environment";
import { ErrorReporter } from "../utils/ErrorReporter";

// jsdom has no 2D canvas; give DynamicTexture a context that accepts anything.
function fake2dContext(): unknown {
  const target = {
    measureText: () => ({ width: 10 }),
    getImageData: () => ({ data: new Uint8ClampedArray(4) }),
    createLinearGradient: () => ({ addColorStop: () => {} }),
    createRadialGradient: () => ({ addColorStop: () => {} }),
  } as Record<string, unknown>;
  return new Proxy(target, {
    get: (t, key) => (key in t ? t[key as string] : () => {}),
    set: () => true,
  });
}

// Babylon's modular imports fail at runtime ("X needs to be imported") when a
// side-effect import is missing from render/babylon.ts. This drives the full
// scene and every match view through a whole match on a NullEngine to catch
// that without a browser. It can't check shaders or what things look like.
describe("render smoke test", () => {
  it("builds the scene and renders a whole match", { timeout: 60_000 }, () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
      () => fake2dContext() as never,
    );
    // Render systems are @guarded, so failures are reported, not thrown.
    const errors: string[] = [];
    const stop = ErrorReporter.onReport((r) =>
      errors.push(`${r.where}: ${String(r.error)}`),
    );
    // Some missing imports are only logged by Babylon (scene.pick without Ray).
    Logger.OnNewCacheEntry = (entry) => {
      if (entry.includes("needs to be imported")) errors.push(entry);
    };

    const canvas = document.createElement("canvas");
    const engine = new NullEngine();
    const env = new Environment(engine as unknown as Engine, canvas);
    const session = new MatchSession({ ballCount: 12, seed: 42 });
    const views = new MatchViews(env, session);

    const dt = 1 / 30;
    let frames = 0;
    for (; frames < 30 * 200 && session.match.phase !== "finished"; frames++) {
      session.advance(dt);
      views.update(dt);
      env.update(dt);
      env.scene.render();
    }
    env.scene.pick(10, 10);
    stop();
    Logger.OnNewCacheEntry = () => {};

    // Shared textures must survive balls being eliminated and bursts ending,
    // and bursts are pooled rather than piling up one system per hit.
    expect(env.textures.softDot.getInternalTexture()).not.toBeNull();
    expect(env.scene.particleSystems.length).toBeLessThan(60);
    expect(session.match.phase).toBe("finished");
    expect(errors).toEqual([]);
    // Faces are shared shapes: balls must leave no copies behind.
    const faces = () =>
      env.scene.meshes.filter((m) => m instanceof InstancedMesh).length;
    expect(faces()).toBeGreaterThan(0);
    views.dispose();
    expect(faces()).toBe(0);
    session.dispose();
    env.scene.dispose();
    engine.dispose();
  });
});
