/** A fixed-timestep simulation system. Must never touch rendering APIs. */
export interface SimSystem {
  readonly name: string;
  update(dt: number): void;
}

/** A per-frame presentation system (render, audio, UI). */
export interface FrameSystem {
  update(dt: number): void;
  dispose(): void;
}
