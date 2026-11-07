import {
  ComponentMissingError,
  EntityNotFoundError,
} from "../errors/GameErrors";

export type Entity = number;

/**
 * Minimal ECS world. Components are plain data stored per type; systems
 * query entities by the component types they need. Destruction is deferred
 * until `flush()` so systems can safely iterate while eliminating entities.
 */
export class World<C extends object> {
  private nextId = 1;
  private readonly alive = new Set<Entity>();
  private readonly pending = new Set<Entity>();
  private readonly stores = new Map<keyof C, Map<Entity, unknown>>();

  create(): Entity {
    const entity = this.nextId++;
    this.alive.add(entity);
    return entity;
  }

  isAlive(entity: Entity): boolean {
    return this.alive.has(entity) && !this.pending.has(entity);
  }

  add<K extends keyof C>(entity: Entity, key: K, value: C[K]): C[K] {
    if (!this.alive.has(entity))
      throw new EntityNotFoundError(entity, `add ${String(key)}`);
    this.store(key).set(entity, value);
    return value;
  }

  get<K extends keyof C>(entity: Entity, key: K): C[K] | undefined {
    return this.stores.get(key)?.get(entity) as C[K] | undefined;
  }

  require<K extends keyof C>(entity: Entity, key: K): C[K] {
    const value = this.get(entity, key);
    if (value === undefined)
      throw new ComponentMissingError(entity, String(key));
    return value;
  }

  has<K extends keyof C>(entity: Entity, key: K): boolean {
    return this.stores.get(key)?.has(entity) ?? false;
  }

  remove<K extends keyof C>(entity: Entity, key: K): void {
    this.stores.get(key)?.delete(entity);
  }

  /** Entities (excluding ones pending destruction) that have every listed component. */
  query<K extends keyof C>(...keys: K[]): Entity[] {
    if (keys.length === 0)
      return [...this.alive].filter((e) => !this.pending.has(e));
    let smallest: Map<Entity, unknown> | undefined;
    for (const key of keys) {
      const store = this.stores.get(key);
      if (!store) return [];
      if (!smallest || store.size < smallest.size) smallest = store;
    }
    const result: Entity[] = [];
    for (const entity of smallest!.keys()) {
      if (this.pending.has(entity)) continue;
      if (keys.every((k) => this.stores.get(k)!.has(entity)))
        result.push(entity);
    }
    return result;
  }

  destroy(entity: Entity): void {
    if (this.alive.has(entity)) this.pending.add(entity);
  }

  flush(): void {
    for (const entity of this.pending) {
      this.stores.forEach((store) => store.delete(entity));
      this.alive.delete(entity);
    }
    this.pending.clear();
  }

  get size(): number {
    return this.alive.size - this.pending.size;
  }

  private store<K extends keyof C>(key: K): Map<Entity, unknown> {
    let store = this.stores.get(key);
    if (!store) {
      store = new Map();
      this.stores.set(key, store);
    }
    return store;
  }
}
