import { defineConfig } from "vite";

// Standard (TC39) decorators are lowered by esbuild when targeting ES2022.
export default defineConfig({
  esbuild: { target: "es2022" },
  build: { target: "es2022", chunkSizeWarningLimit: 8000 },
  resolve: { dedupe: ["babylonjs"] },
  optimizeDeps: {
    include: ["babylonjs"],
    esbuildOptions: { target: "es2022" },
  },
});
