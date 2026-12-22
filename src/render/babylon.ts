/**
 * The slice of Babylon.js this game uses, imported from individual
 * `@babylonjs/core` modules so the bundler can drop everything else.
 *
 * Import it as `import * as BABYLON from "../render/babylon"`. When code needs
 * a Babylon class that isn't exported here, add it below, plus any
 * side-effect import it needs (Babylon throws "... needs to be imported"
 * at runtime when one is missing).
 */

// Side effects: register the scene components and mesh extensions we use.
import "@babylonjs/core/Culling/ray"; // scene.pick
import "@babylonjs/core/Meshes/thinInstanceMesh"; // mesh.thinInstanceAdd
import "@babylonjs/core/Meshes/instancedMesh"; // mesh.createInstance
import "@babylonjs/core/Particles/particleSystemComponent"; // particle rendering
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent"; // shadows
import "@babylonjs/core/Layers/effectLayerSceneComponent"; // glow layer

import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateDisc } from "@babylonjs/core/Meshes/Builders/discBuilder";
import { CreateGround } from "@babylonjs/core/Meshes/Builders/groundBuilder";
import { CreatePolyhedron } from "@babylonjs/core/Meshes/Builders/polyhedronBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { CreateTorus } from "@babylonjs/core/Meshes/Builders/torusBuilder";
import { CreateTube } from "@babylonjs/core/Meshes/Builders/tubeBuilder";

export { Engine } from "@babylonjs/core/Engines/engine";
export { Scene, type IDisposable } from "@babylonjs/core/scene";
export { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
export { Matrix, Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
export { Camera } from "@babylonjs/core/Cameras/camera";
export { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
export type { ArcRotateCameraPointersInput } from "@babylonjs/core/Cameras/Inputs/arcRotateCameraPointersInput";
export { Mesh } from "@babylonjs/core/Meshes/mesh";
export { InstancedMesh } from "@babylonjs/core/Meshes/instancedMesh";
export type { Node } from "@babylonjs/core/node";
export { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
export { TransformNode } from "@babylonjs/core/Meshes/transformNode";
export { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
export { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
export { FresnelParameters } from "@babylonjs/core/Materials/fresnelParameters";
export { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
export { ImageProcessingConfiguration } from "@babylonjs/core/Materials/imageProcessingConfiguration";
export { ParticleSystem } from "@babylonjs/core/Particles/particleSystem";
export { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
export { PointLight } from "@babylonjs/core/Lights/pointLight";
export { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
export { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
export { GlowLayer } from "@babylonjs/core/Layers/glowLayer";
export { DefaultRenderingPipeline } from "@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline";

/** Only the mesh builders the game uses (the full MeshBuilder pulls in all of them). */
export const MeshBuilder = {
  CreateBox,
  CreateCylinder,
  CreateDisc,
  CreateGround,
  CreatePolyhedron,
  CreateSphere,
  CreateTorus,
  CreateTube,
};
