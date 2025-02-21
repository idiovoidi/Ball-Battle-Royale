// Higher-order function for handling method errors
export function withErrorHandling(fn, name) {
    return function (...args) {
        try {
            return fn.apply(this, args);
        } catch (error) {
            console.warn(`Error in ${name}:`, error);
            return null;
        }
    };
}

// Higher-order function for checking if entity is valid
export function withEntityValidation(fn, name) {
    return function (entity, ...args) {
        if (!entity || !entity.mesh || entity.mesh.isDisposed() || !entity.id) {
            console.warn(`Invalid entity in ${name}`);
            return null;
        }
        return fn.apply(this, [entity, ...args]);
    };
}

// Higher-order function for checking if scene is valid
export function withSceneValidation(fn, name) {
    return function (...args) {
        if (!this.scene || this.scene.isDisposed) {
            console.warn(`Invalid scene in ${name}`);
            return null;
        }
        return fn.apply(this, args);
    };
}

// Higher-order function for cleaning up resources
export function withSafeDisposal(fn, name) {
    return function (...args) {
        try {
            return fn.apply(this, args);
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
}

// Higher-order function for tracking disposable resources
export function withResourceTracking(fn, name) {
    return function (...args) {
        const result = fn.apply(this, args);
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
} 