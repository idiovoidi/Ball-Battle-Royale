// Decorator for handling method errors
export function handleErrors(target, propertyKey, descriptor) {
    const originalMethod = descriptor.value;

    descriptor.value = function (...args) {
        try {
            return originalMethod.apply(this, args);
        } catch (error) {
            console.warn(`Error in ${propertyKey}:`, error);
            return null;
        }
    };

    return descriptor;
}

// Decorator for checking if entity is valid before executing method
export function requireValidEntity(target, propertyKey, descriptor) {
    const originalMethod = descriptor.value;

    descriptor.value = function (entity, ...args) {
        if (!entity || !entity.mesh || entity.mesh.isDisposed() || !entity.id) {
            console.warn(`Invalid entity in ${propertyKey}`);
            return null;
        }
        return originalMethod.apply(this, [entity, ...args]);
    };

    return descriptor;
}

// Decorator for checking if scene is valid
export function requireScene(target, propertyKey, descriptor) {
    const originalMethod = descriptor.value;

    descriptor.value = function (...args) {
        if (!this.scene || this.scene.isDisposed) {
            console.warn(`Invalid scene in ${propertyKey}`);
            return null;
        }
        return originalMethod.apply(this, args);
    };

    return descriptor;
}

// Decorator for cleaning up resources
export function safeDispose(target, propertyKey, descriptor) {
    const originalMethod = descriptor.value;

    descriptor.value = function (...args) {
        try {
            return originalMethod.apply(this, args);
        } finally {
            if (this.disposables) {
                this.disposables.forEach(disposable => {
                    try {
                        if (disposable && !disposable.isDisposed()) {
                            if (disposable.physicsImpostor) {
                                const impostor = disposable.physicsImpostor;
                                disposable.physicsImpostor = null;
                                impostor.dispose();
                            }
                            disposable.dispose();
                        }
                    } catch (error) {
                        console.warn('Error disposing resource:', error);
                    }
                });
                this.disposables.clear();
            }
        }
    };

    return descriptor;
}

// Decorator for tracking disposable resources
export function trackDisposable(target, propertyKey, descriptor) {
    const originalMethod = descriptor.value;

    descriptor.value = function (...args) {
        const result = originalMethod.apply(this, args);
        if (result && typeof result === 'object') {
            if (Array.isArray(result)) {
                result.forEach(item => {
                    if (item && typeof item.dispose === 'function') {
                        this.disposables.add(item);
                    }
                });
            } else if (typeof result.dispose === 'function') {
                this.disposables.add(result);
            }
        }
        return result;
    };

    return descriptor;
} 