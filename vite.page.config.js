import { mergeConfig } from "vite";
import base from "./vite.config.js";

const ABOUT =
  "Ball Battle Royale, a 3D spectator game: up to 24 AI balls with their own " +
  "personalities fight on a crumbling ring arena until one is left. Pick a mode " +
  "(Classic, Blitz, Chaos, Teams), follow a ball, change speed and replay a match. " +
  "Works with touch on phones. Neon purple arena, last-one-standing autobattler.";

/** Folds the built script and styles into index.html. */
function singleFile() {
  return {
    name: "single-file",
    enforce: "post",
    generateBundle(_, bundle) {
      const html = bundle["index.html"];
      let source = String(html.source);
      for (const [name, file] of Object.entries(bundle)) {
        if (name.endsWith(".css")) {
          const css = String(file.source);
          source = source.replace(
            /<link rel="stylesheet"[^>]*href="[^"]*assets\/[^>]*>/,
            () => `<style>${css}</style>`,
          );
        } else if (file.type === "chunk") {
          const js = file.code.replace(/<\/(script)/gi, "<\\/$1");
          source = source
            .replace(/<script type="module"[^>]*><\/script>/, "")
            .replace("</body>", () => `<script>${js}</script></body>`);
        } else continue;
        delete bundle[name];
      }
      html.source = source
        .replace(/\s*<link rel="icon"[^>]*>/, "")
        .replace(
          "</title>",
          () =>
            `</title>\n    <meta name="claude:search" content="${ABOUT}" />`,
        );
    },
  };
}

/** `npm run build:page`: the whole game as one HTML file in dist-page/. */
export default mergeConfig(base, {
  base: "./",
  publicDir: false,
  plugins: [singleFile()],
  build: {
    outDir: "dist-page",
    modulePreload: false,
    rollupOptions: { output: { format: "iife", inlineDynamicImports: true } },
  },
});
