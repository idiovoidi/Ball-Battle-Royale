import { describe, it, expect, beforeEach, vi } from 'vitest';
import { MatchSystemIntegration } from '../MatchSystemIntegration.js';

// Mock systems
class MockEntityTrackerSystem {
    constructor() {
        this.entities = new Map();
        this.nextId = 1;
    }

    getAllEntities() {
        return Array.from(this.entities.values());
    }

    getEntityById(id) {
        return this.entities.get(id);
    }

    addEntity(entity) {
        const id = this.nextId++;
        const fullEntity = { id, ...entity };
        this.entities.set(id, fullEntity);
        return fullEntity;
    }

    removeEntity(id) {
        return this.entities.delete(id);
    }

    updateEntity(id, updates) {
        const entity = this.entities.get(id);
        if (entity) {
            Object.assign(entity, updates);
            return true;
        }
        return false;
    }
}

class MockHealthSystem {
    constructor() {
        this.eventListeners = new Map();
    }

    addHealthComponent(entity, health) {
        entity.health = health;
        entity.maxHealth = health;
    }

    addEventListener(event, callback) {
        if (!this.eventListeners.has(event)) {
            this.eventListeners.set(event, []);
        }
        this.eventListeners.get(event).push(callback);
    }
}

class MockCollisionSystem {
    constructor() {
        this.eventListeners = new Map();
    }

    addEventListener(event, callback) {
        if (!this.eventListeners.has(event)) {
            this.eventListeners.set(event, []);
        }
        this.eventListeners.get(event).push(callback);
    }
}

class MockBallSystem {
    constructor(entityTracker) {
        this.entityTracker = entityTracker;
    }

    createRollingBall(position) {
        const ball = this.entityTracker.addEntity({
            position,
            health: 100,
            cleanup: vi.fn()
        });
        return ball;
    }
}

// Mock BABYLON.Vector3
global.BABYLON = {
    Vector3: class Vector3 {
        constructor(x, y, z) {
            this.x = x;
            this.y = y;
            this.z = z;
        }
    }
};

describe('MatchSystemIntegration', () => {
    let integration;
    let mockEntityTracker;
    let mockHealthSystem;
    let mockCollisionSystem;
    let mockBallSystem;

    beforeEach(() => {
        mockEntityTracker = new MockEntityTrackerSystem();
        mockHealthSystem = new MockHealthSystem();
        mockCollisionSystem = new MockCollisionSystem();
        mockBallSystem = new MockBallSystem(mockEntityTracker);
        
        integration = new MatchSystemIntegration(
            mockEntityTracker,
            mockHealthSystem,
            mockCollisionSystem,
            mockBallSystem
        );
    });

    describe('Constructor', () => {
        it('should initialize with all required systems', () => {
            expect(integration.entityTracker).toBe(mockEntityTracker);
            expect(integration.healthSystem).toBe(mockHealthSystem);
            expect(integration.collisionSystem).toBe(mockCollisionSystem);
            expect(integration.ballSystem).toBe(mockBallSystem);
            expect(integration.matchSystem).toBeDefined();
            expect(integration.isMatchActive).toBe(false);
        });
    });

    describe('Match Lifecycle', () => {
        describe('startBattleRoyaleMatch', () => {
            it('should start a match with default configuration', () => {
                const result = integration.startBattleRoyaleMatch();
                
                expect(result).toBe(true);
                expect(integration.isMatchActive).toBe(true);
                expect(integration.matchSystem.getCurrentPhase()).toBe('spawning');
            });

            it('should spawn entities according to configuration', () => {
                const customConfig = {
                    entities: { count: 5 }
                };
                
                integration.startBattleRoyaleMatch(customConfig);
                
                const entities = mockEntityTracker.getAllEntities();
                expect(entities).toHaveLength(5);
                expect(integration.matchSystem.state.participants).toHaveLength(5);
            });

            it('should clear existing entities before starting', () => {
                // Add some existing entities
                const existingEntity = mockEntityTracker.addEntity({ cleanup: vi.fn() });
                
                integration.startBattleRoyaleMatch({ entities: { count: 3 } });
                
                expect(existingEntity.cleanup).toHaveBeenCalled();
                expect(mockEntityTracker.getAllEntities()).toHaveLength(3); // Only new entities
            });

            it('should handle spawn patterns correctly', () => {
                // Test random spawn pattern
                integration.startBattleRoyaleMatch({
                    entities: { count: 3, spawnPattern: 'random' }
                });
                
                const entities = mockEntityTracker.getAllEntities();
                expect(entities).toHaveLength(3);
                entities.forEach(entity => {
                    expect(entity.position).toBeDefined();
                    expect(entity.position.x).toBeTypeOf('number');
                    expect(entity.position.y).toBeTypeOf('number');
                    expect(entity.position.z).toBeTypeOf('number');
                });
            });
        });

        describe('endCurrentMatch', () => {
            beforeEach(() => {
                integration.startBattleRoyaleMatch({ entities: { count: 3 } });
            });

            it('should end an active match', () => {
                const result = integration.endCurrentMatch();
                
                expect(result).toBe(true);
                expect(integration.isMatchActive).toBe(false);
                expect(integration.matchSystem.getCurrentPhase()).toBe('finished');
            });

            it('should not end a non-active match', () => {
                integration.isMatchActive = false;
                const result = integration.endCurrentMatch();
                
                expect(result).toBe(false);
            });

            it('should determine winner correctly', () => {
                const entities = mockEntityTracker.getAllEntities();
                
                // Eliminate all but one entity
                for (let i = 1; i < entities.length; i++) {
                    entities[i].health = 0;
                    integration.matchSystem.eliminateEntity(entities[i].id);
                }
                
                integration.endCurrentMatch();
                
                expect(integration.matchSystem.state.winner).toBeDefined();
                expect(integration.matchSystem.state.winner.id).toBe(entities[0].id);
            });
        });

        describe('pauseMatch and resumeMatch', () => {
            beforeEach(() => {
                integration.startBattleRoyaleMatch();
            });

            it('should pause and resume match', () => {
                expect(integration.pauseMatch()).toBe(true);
                expect(integration.matchSystem.state.isPaused).toBe(true);
                
                expect(integration.resumeMatch()).toBe(true);
                expect(integration.matchSystem.state.isPaused).toBe(false);
            });
        });
    });

    describe('Match Status', () => {
        describe('isMatchRunning', () => {
            it('should return false when no match is active', () => {
                expect(integration.isMatchRunning()).toBe(false);
            });

            it('should return true when match is active and not finished', () => {
                integration.startBattleRoyaleMatch();
                expect(integration.isMatchRunning()).toBe(true);
            });

            it('should return false when match is finished', () => {
                integration.startBattleRoyaleMatch();
                integration.endCurrentMatch();
                expect(integration.isMatchRunning()).toBe(false);
            });
        });

        describe('getMatchStatistics', () => {
            it('should return current match statistics', () => {
                integration.startBattleRoyaleMatch({ entities: { count: 5 } });
                
                const stats = integration.getMatchStatistics();
                
                expect(stats).toHaveProperty('matchDuration');
                expect(stats).toHaveProperty('activeEntities');
                expect(stats).toHaveProperty('eliminatedEntities');
                expect(stats).toHaveProperty('phase');
                expect(stats.activeEntities).toBe(5);
                expect(stats.eliminatedEntities).toBe(0);
            });
        });
    });

    describe('Update Loop', () => {
        it('should update match system when active', () => {
            integration.startBattleRoyaleMatch();
            
            const updateSpy = vi.spyOn(integration.matchSystem, 'update');
            integration.update();
            
            expect(updateSpy).toHaveBeenCalled();
        });

        it('should not update match system when inactive', () => {
            const updateSpy = vi.spyOn(integration.matchSystem, 'update');
            integration.update();
            
            expect(updateSpy).not.toHaveBeenCalled();
        });
    });

    describe('Spawn Position Calculation', () => {
        it('should calculate random spawn positions', () => {
            const position = integration.calculateSpawnPosition(0, 5, 'random');
            
            expect(position).toBeInstanceOf(global.BABYLON.Vector3);
            expect(position.x).toBeTypeOf('number');
            expect(position.y).toBe(4); // spawnHeight from GameConfig
            expect(position.z).toBeTypeOf('number');
        });

        it('should calculate circle spawn positions', () => {
            const position1 = integration.calculateSpawnPosition(0, 4, 'circle');
            const position2 = integration.calculateSpawnPosition(1, 4, 'circle');
            
            expect(position1).toBeInstanceOf(global.BABYLON.Vector3);
            expect(position2).toBeInstanceOf(global.BABYLON.Vector3);
            
            // Positions should be different
            expect(position1.x).not.toBe(position2.x);
            expect(position1.z).not.toBe(position2.z);
        });

        it('should calculate grid spawn positions', () => {
            const position1 = integration.calculateSpawnPosition(0, 4, 'grid');
            const position2 = integration.calculateSpawnPosition(1, 4, 'grid');
            
            expect(position1).toBeInstanceOf(global.BABYLON.Vector3);
            expect(position2).toBeInstanceOf(global.BABYLON.Vector3);
            
            // Grid positions should be systematically different
            expect(position1.x).not.toBe(position2.x);
        });
    });

    describe('Event Handling', () => {
        it('should handle match started event', () => {
            const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
            
            integration.startBattleRoyaleMatch();
            
            expect(consoleSpy).toHaveBeenCalledWith(
                'Battle Royale match started with', 20, 'entities'
            );
            
            consoleSpy.mockRestore();
        });

        it('should handle match ended event', () => {
            const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
            
            integration.startBattleRoyaleMatch();
            integration.endCurrentMatch();
            
            expect(consoleSpy).toHaveBeenCalledWith(
                'Match ended:', expect.any(Object)
            );
            
            consoleSpy.mockRestore();
        });

        it('should handle entity elimination event', () => {
            const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
            
            integration.startBattleRoyaleMatch();
            const entities = mockEntityTracker.getAllEntities();
            integration.matchSystem.eliminateEntity(entities[0].id);
            
            expect(consoleSpy).toHaveBeenCalledWith(
                expect.stringContaining('Entity')
            );
            
            consoleSpy.mockRestore();
        });
    });

    describe('Error Handling', () => {
        it('should handle errors during match start gracefully', () => {
            const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
            
            // Force an error by providing invalid configuration
            vi.spyOn(integration.matchSystem, 'startMatch').mockImplementation(() => {
                throw new Error('Test error');
            });
            
            const result = integration.startBattleRoyaleMatch();
            
            expect(result).toBe(false);
            expect(integration.isMatchActive).toBe(false);
            expect(consoleSpy).toHaveBeenCalled();
            
            consoleSpy.mockRestore();
        });
    });
});