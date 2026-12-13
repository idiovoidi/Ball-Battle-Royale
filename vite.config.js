import { defineConfig } from "vite";

// Standard (TC39) decorators are lowered by esbuild when targeting ES2022.
export default defineConfig({
  esbuild: { target: "es2022" },
  build: { target: "es2022", chunkSizeWarningLimit: 1600 },
  optimizeDeps: {
    esbuildOptions: { target: "es2022" },
  },
});
