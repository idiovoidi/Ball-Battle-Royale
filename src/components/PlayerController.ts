import * as BABYLON from 'babylonjs';
import { TrackedEntity } from '../systems/EntityTrackerSystem';

export class PlayerController {
    scene: BABYLON.Scene;
    entity: TrackedEntity;
    camera: BABYLON.Camera;
    inputMap: { [key: string]: boolean };
    speed: number;
    observer: BABYLON.Observer<BABYLON.Scene> | null;

    constructor(scene: BABYLON.Scene, entity: TrackedEntity, camera: BABYLON.Camera) {
        this.scene = scene;
        this.entity = entity;
        this.camera = camera;
        this.inputMap = {};
        this.speed = 0.5; // Adjustable speed

        // Setup input handling
        this.scene.actionManager = new BABYLON.ActionManager(this.scene);
        this.scene.actionManager.registerAction(new BABYLON.ExecuteCodeAction(BABYLON.ActionManager.OnKeyDownTrigger, (evt) => {
            this.inputMap[evt.sourceEvent.key.toLowerCase()] = evt.sourceEvent.type === "keydown";
        }));
        this.scene.actionManager.registerAction(new BABYLON.ExecuteCodeAction(BABYLON.ActionManager.OnKeyUpTrigger, (evt) => {
            this.inputMap[evt.sourceEvent.key.toLowerCase()] = evt.sourceEvent.type === "keydown";
        }));

        // Register update loop
        this.observer = this.scene.onBeforeRenderObservable.add(() => {
            this.update();
        });
    }

    update() {
        if (!this.entity || !this.entity.mesh || this.entity.mesh.isDisposed()) {
            return;
        }

        const mesh = this.entity.mesh;
        const camera = this.camera;

        // Movement logic
        const forward = camera.getDirection(new BABYLON.Vector3(0, 0, 1));
        forward.y = 0;
        forward.normalize();

        const right = camera.getDirection(new BABYLON.Vector3(1, 0, 0));
        right.y = 0;
        right.normalize();

        const impulse = new BABYLON.Vector3(0, 0, 0);

        if (this.inputMap["w"] || this.inputMap["arrowup"]) {
            impulse.addInPlace(forward);
        }
        if (this.inputMap["s"] || this.inputMap["arrowdown"]) {
            impulse.subtractInPlace(forward);
        }
        if (this.inputMap["a"] || this.inputMap["arrowleft"]) {
            impulse.subtractInPlace(right);
        }
        if (this.inputMap["d"] || this.inputMap["arrowright"]) {
            impulse.addInPlace(right);
        }

        if (impulse.length() > 0) {
            impulse.normalize().scaleInPlace(this.speed);
            if (mesh.physicsImpostor) {
                mesh.physicsImpostor.applyImpulse(impulse, mesh.getAbsolutePosition());
            }
        }

        // Camera follow logic (simple)
        // Ideally, the CameraSystem handles this, but we can enforce target here if needed.
        // For now, we assume the CameraSystem is set to follow this mesh.
    }

    dispose() {
        if (this.observer) {
            this.scene.onBeforeRenderObservable.remove(this.observer);
        }
        // Clean up action manager if we created it exclusively? 
        // Better not to dispose the whole scene action manager if shared.
        // But here we assigned a new one.
    }
}
