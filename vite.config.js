import { defineConfig } from 'vite';

export default defineConfig({
  resolve: {
    dedupe: [
      'babylonjs',
      'babylonjs-loaders',
      'babylonjs-inspector'
    ]
  },
  optimizeDeps: {
    include: ['babylonjs', 'babylonjs-loaders', 'babylonjs-inspector', 'cannon-es']
  }
}); 