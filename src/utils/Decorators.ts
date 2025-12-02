import { TrackedEntity } from '../systems/EntityTrackerSystem';

export function withErrorHandling(fn: Function, name: string) {
    return function (this: any, ...args: any[]) {
        try {
            return fn.apply(this, args);
        } catch (error) {
            console.error(`Error in ${name}:`, error);
            // Return null or undefined on error to prevent cascading failures
            return null;
        }
    };
}

export function withEntityValidation(fn: Function, _name: string) {
    return function (this: any, entity: TrackedEntity | any, ...args: any[]) {
        if (!entity) {
            // console.warn(`Invalid entity passed to ${_name}`);
            return null;
        }

        // Check if entity is disposed if it has a mesh
        if (entity.mesh && entity.mesh.isDisposed()) {
            // console.warn(`Disposed entity passed to ${_name}`);
            return null;
        }

        return fn.apply(this, [entity, ...args]);
    };
}

export function withSceneValidation(fn: Function, _name: string) {
    return function (this: any, ...args: any[]) {
        if (!this.scene || this.scene.isDisposed) {
            // console.warn(`Scene is not ready or disposed in ${_name}`);
            return null;
        }
        return fn.apply(this, args);
    };
}

export function withSafeDisposal(fn: Function, _name: string) {
    return function (this: any, ...args: any[]) {
        if (this.isDisposed) {
            return;
        }

        try {
            const result = fn.apply(this, args);
            this.isDisposed = true;
            return result;
        } catch (error) {
            console.error(`Error disposing object:`, error);
        }
    };
}

export function withResourceTracking(fn: Function, _name: string) {
    return function (this: any, ...args: any[]) {
        const result = fn.apply(this, args);

        if (result && this.disposables) {
            if (Array.isArray(result)) {
                result.forEach(r => this.disposables.add(r));
            } else {
                this.disposables.add(result);
            }
        }

        return result;
    };
}

// Decorator for class methods
export function LogMethod(_target: any, propertyKey: string, descriptor: PropertyDescriptor) {
    const originalMethod = descriptor.value;
    descriptor.value = function (...args: any[]) {
        console.log(`Calling ${propertyKey} with args:`, args);
        return originalMethod.apply(this, args);
    };
    return descriptor;
}

// Decorator for performance monitoring
export function MeasurePerformance(_target: any, propertyKey: string, descriptor: PropertyDescriptor) {
    const originalMethod = descriptor.value;
    descriptor.value = function (...args: any[]) {
        const start = performance.now();
        const result = originalMethod.apply(this, args);
        const end = performance.now();
        if (end - start > 16) { // Log if takes more than 1 frame (approx)
            console.warn(`${propertyKey} took ${end - start}ms`);
        }
        return result;
    };
    return descriptor;
}