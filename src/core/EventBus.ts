import { attempt } from "../utils/Decorators";

export type Listener<T> = (payload: T) => void;

/** Synchronous, typed pub/sub used to decouple simulation from presentation. */
export class EventBus<Events extends object> {
  private readonly listeners = new Map<keyof Events, Set<Listener<never>>>();

  on<K extends keyof Events>(
    type: K,
    listener: Listener<Events[K]>,
  ): () => void {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(listener as Listener<never>);
    return () => set.delete(listener as Listener<never>);
  }

  emit<K extends keyof Events>(type: K, payload: Events[K]): void {
    const set = this.listeners.get(type);
    if (!set) return;
    for (const listener of Array.from(set)) {
      attempt(`EventBus:${String(type)}`, () =>
        (listener as Listener<Events[K]>)(payload),
      );
    }
  }

  clear(): void {
    this.listeners.clear();
  }
}
