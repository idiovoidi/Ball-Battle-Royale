import * as BABYLON from 'babylonjs';

export interface TrackedEntity {
    id: number;
    createdAt: number;
    mesh?: BABYLON.AbstractMesh;
    cleanup?: () => void;
    health?: number;
    [key: string]: any;
}

export class EntityTrackerSystem {
    entities: Map<number, TrackedEntity>;
    lastEntityId: number;
    entityGroups: Map<string, Set<number>>;

    constructor() {
        this.entities = new Map();
        this.lastEntityId = 0;
        this.entityGroups = new Map(); // For grouping entities by properties
    }

    getNextEntityId(): number {
        return ++this.lastEntityId;
    }

    registerEntity(entity: any, groups: string[] = []): TrackedEntity {
        const entityId = this.getNextEntityId();
        const trackedEntity: TrackedEntity = {
            ...entity,
            id: entityId,
            createdAt: Date.now()
        };

        this.entities.set(entityId, trackedEntity);

        // Add entity to specified groups
        groups.forEach(group => {
            if (!this.entityGroups.has(group)) {
                this.entityGroups.set(group, new Set());
            }
            this.entityGroups.get(group)!.add(entityId);
        });

        return trackedEntity;
    }

    getEntityById(id: number): TrackedEntity | undefined {
        return this.entities.get(id);
    }

    getAllEntities(): TrackedEntity[] {
        return Array.from(this.entities.values());
    }

    getEntitiesByGroup(group: string): TrackedEntity[] {
        const groupIds = this.entityGroups.get(group);
        return groupIds ? Array.from(groupIds).map(id => this.entities.get(id)).filter((e): e is TrackedEntity => !!e) : [];
    }

    getEntitiesByProperty(propertyName: string, value: any): TrackedEntity[] {
        return Array.from(this.entities.values())
            .filter(entity => entity[propertyName] === value);
    }

    updateEntity(id: number, updates: Partial<TrackedEntity>): boolean {
        const entity = this.entities.get(id);
        if (entity) {
            Object.assign(entity, updates);
            return true;
        }
        return false;
    }

    removeEntity(id: number): boolean {
        const entity = this.entities.get(id);
        if (entity) {
            // Remove from all groups
            this.entityGroups.forEach((groupEntities) => {
                groupEntities.delete(id);
            });

            // Clean up any Babylon.js resources
            if (entity.cleanup && typeof entity.cleanup === 'function') {
                entity.cleanup();
            }

            // Remove from main entities map
            this.entities.delete(id);
            return true;
        }
        return false;
    }

    // Get statistics about entities
    getStats(): any {
        const stats: any = {
            totalEntities: this.entities.size,
            groupCounts: {},
            averageAge: 0
        };

        // Group counts
        this.entityGroups.forEach((entities, group) => {
            stats.groupCounts[group] = entities.size;
        });

        // Calculate average age
        const now = Date.now();
        const totalAge = Array.from(this.entities.values())
            .reduce((sum, entity) => sum + (now - entity.createdAt), 0);

        if (this.entities.size > 0) {
            stats.averageAge = totalAge / this.entities.size;
        }

        return stats;
    }
} 