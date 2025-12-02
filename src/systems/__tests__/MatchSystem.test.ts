import { describe, it, expect, beforeEach, vi } from 'vitest';
import { MatchSystem } from '../MatchSystem.js';

// Mock EntityTrackerSystem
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

// Mock HealthSystem
class MockHealthSystem {
    constructor() {
        this.healthValues = new Map();
    }

    setHealth(entity, health) {
        this.healthValues.set(entity.id, health);
    }

    getHealth(entityId) {
        return this.healthValues.get(entityId) || 0;
    }
}

describe('MatchSystem', () => {
    let matchSystem;
    let mockEntityTracker;
    let mockHealthSystem;

    beforeEach(() => {
        mockEntityTracker = new MockEntityTrackerSystem();
        mockHealthSystem = new MockHealthSystem();
        matchSystem = new MatchSystem(mockEntityTracker, mockHealthSystem);
    });

    describe('Constructor', () => {
        it('should initialize with default state', () => {
            expect(matchSystem.getCurrentPhase()).toBe('waiting');
            expect(matchSystem.state.isPaused).toBe(false);
            expect(matchSystem.state.participants).toEqual([]);
            expect(matchSystem.state.eliminated).toEqual([]);
            expect(matchSystem.state.winner).toBeNull();
        });

        it('should initialize with default configuration', () => {
            expect(matchSystem.config.entities.count).toBe(20);
            expect(matchSystem.config.arena.type).toBe('circular');
            expect(matchSystem.config.rules.winCondition).toBe('last_standing');
        });
    });

    describe('Match Lifecycle', () => {
        describe('startMatch', () => {
            it('should start a match with default configuration', () => {
                const result = matchSystem.startMatch();
                
                expect(result).toBe(true);
                expect(matchSystem.getCurrentPhase()).toBe('spawning');
                expect(matchSystem.state.startTime).toBeTruthy();
            });

            it('should start a match with custom configuration', () => {
                const customConfig = {
                    entities: { count: 10 },
                    rules: { timeLimit: 120000 }
                };

                const result = matchSystem.startMatch(customConfig);
                
                expect(result).toBe(true);
                expect(matchSystem.config.entities.count).toBe(10);
                expect(matchSystem.config.rules.timeLimit).toBe(120000);
            });

            it('should emit matchStarted event', () => {
                const eventSpy = vi.fn();
                matchSystem.addEventListener('matchStarted', eventSpy);

                matchSystem.startMatch();

                expect(eventSpy).toHaveBeenCalledWith({
                    config: expect.any(Object)
                });
            });

            it('should reject invalid configuration', () => {
                const invalidConfig = {
                    entities: { count: 1 } // Too few entities
                };

                const result = matchSystem.startMatch(invalidConfig);
                
                expect(result).toBe(false);
                expect(matchSystem.getCurrentPhase()).toBe('waiting');
            });
        });

        describe('endMatch', () => {
            beforeEach(() => {
                matchSystem.startMatch();
            });

            it('should end a match successfully', () => {
                const winner = { id: 1, name: 'Winner' };
                const result = matchSystem.endMatch(winner);
                
                expect(result).toBe(true);
                expect(matchSystem.getCurrentPhase()).toBe('finished');
                expect(matchSystem.state.winner).toBe(winner);
                expect(matchSystem.state.endTime).toBeTruthy();
            });

            it('should emit matchEnded event', () => {
                const eventSpy = vi.fn();
                matchSystem.addEventListener('matchEnded', eventSpy);

                const winner = { id: 1 };
                matchSystem.endMatch(winner);

                expect(eventSpy).toHaveBeenCalledWith({
                    winner,
                    statistics: expect.any(Object),
                    duration: expect.any(Number)
                });
            });

            it('should not end an already finished match', () => {
                matchSystem.endMatch();
                const result = matchSystem.endMatch();
                
                expect(result).toBe(false);
            });
        });

        describe('pauseMatch and resumeMatch', () => {
            beforeEach(() => {
                matchSystem.startMatch();
            });

            it('should pause a running match', () => {
                const result = matchSystem.pauseMatch();
                
                expect(result).toBe(true);
                expect(matchSystem.state.isPaused).toBe(true);
                expect(matchSystem.state.pausedTime).toBeTruthy();
            });

            it('should resume a paused match', async () => {
                matchSystem.pauseMatch();
                // Wait a small amount to ensure pause duration > 0
                await new Promise(resolve => setTimeout(resolve, 1));
                const result = matchSystem.resumeMatch();
                
                expect(result).toBe(true);
                expect(matchSystem.state.isPaused).toBe(false);
                expect(matchSystem.state.pausedTime).toBeNull();
                expect(matchSystem.state.totalPausedDuration).toBeGreaterThan(0);
            });

            it('should not pause a finished match', () => {
                matchSystem.endMatch();
                const result = matchSystem.pauseMatch();
                
                expect(result).toBe(false);
            });

            it('should not resume a non-paused match', () => {
                const result = matchSystem.resumeMatch();
                
                expect(result).toBe(false);
            });

            it('should emit pause and resume events', () => {
                const pauseSpy = vi.fn();
                const resumeSpy = vi.fn();
                matchSystem.addEventListener('matchPaused', pauseSpy);
                matchSystem.addEventListener('matchResumed', resumeSpy);

                matchSystem.pauseMatch();
                matchSystem.resumeMatch();

                expect(pauseSpy).toHaveBeenCalled();
                expect(resumeSpy).toHaveBeenCalled();
            });
        });

        describe('resetMatch', () => {
            it('should reset match to initial state', () => {
                matchSystem.startMatch();
                matchSystem.eliminateEntity(1);
                
                matchSystem.resetMatch();
                
                expect(matchSystem.getCurrentPhase()).toBe('waiting');
                expect(matchSystem.state.eliminated).toEqual([]);
                expect(matchSystem.state.startTime).toBeNull();
                expect(matchSystem.state.winner).toBeNull();
            });

            it('should emit matchReset event', () => {
                const eventSpy = vi.fn();
                matchSystem.addEventListener('matchReset', eventSpy);

                matchSystem.resetMatch();

                expect(eventSpy).toHaveBeenCalled();
            });
        });
    });

    describe('Phase Management', () => {
        describe('transitionToPhase', () => {
            it('should transition to valid phases', () => {
                // waiting -> spawning
                expect(matchSystem.transitionToPhase('spawning')).toBe(true);
                expect(matchSystem.getCurrentPhase()).toBe('spawning');

                // spawning -> combat
                expect(matchSystem.transitionToPhase('combat')).toBe(true);
                expect(matchSystem.getCurrentPhase()).toBe('combat');

                // combat -> endgame
                expect(matchSystem.transitionToPhase('endgame')).toBe(true);
                expect(matchSystem.getCurrentPhase()).toBe('endgame');

                // endgame -> finished
                expect(matchSystem.transitionToPhase('finished')).toBe(true);
                expect(matchSystem.getCurrentPhase()).toBe('finished');
            });

            it('should reject invalid phase transitions', () => {
                // waiting -> combat (skipping spawning)
                const result = matchSystem.transitionToPhase('combat');
                
                expect(result).toBe(false);
                expect(matchSystem.getCurrentPhase()).toBe('waiting');
            });

            it('should emit phaseTransition event', () => {
                const eventSpy = vi.fn();
                matchSystem.addEventListener('phaseTransition', eventSpy);

                matchSystem.transitionToPhase('spawning');

                expect(eventSpy).toHaveBeenCalledWith({
                    from: 'waiting',
                    to: 'spawning'
                });
            });
        });
    });

    describe('Win Conditions', () => {
        beforeEach(() => {
            matchSystem.startMatch();
            // Add some test entities
            for (let i = 0; i < 5; i++) {
                const entity = mockEntityTracker.addEntity({ health: 100 });
                mockHealthSystem.setHealth(entity, 100);
            }
        });

        describe('checkWinConditions', () => {
            it('should detect last standing win condition', () => {
                // Eliminate all but one entity
                const entities = mockEntityTracker.getAllEntities();
                for (let i = 1; i < entities.length; i++) {
                    entities[i].health = 0;
                }

                const result = matchSystem.checkWinConditions();
                
                expect(result.shouldEnd).toBe(true);
                expect(result.reason).toBe('last_standing');
                expect(result.winner).toBe(entities[0]);
            });

            it('should detect time limit win condition', () => {
                // Set a very short time limit and simulate time passing
                matchSystem.config.rules.timeLimit = 100;
                matchSystem.state.startTime = Date.now() - 200; // 200ms ago

                const result = matchSystem.checkWinConditions();
                
                expect(result.shouldEnd).toBe(true);
                expect(result.reason).toBe('time_limit');
            });

            it('should return no winner if all entities eliminated', () => {
                // Eliminate all entities
                const entities = mockEntityTracker.getAllEntities();
                entities.forEach(entity => {
                    entity.health = 0;
                });

                const result = matchSystem.checkWinConditions();
                
                expect(result.shouldEnd).toBe(true);
                expect(result.winner).toBeNull();
            });

            it('should not end match when multiple entities remain', () => {
                const result = matchSystem.checkWinConditions();
                
                expect(result.shouldEnd).toBe(false);
                expect(result.winner).toBeNull();
            });
        });

        describe('eliminateEntity', () => {
            it('should eliminate an entity successfully', () => {
                const entity = mockEntityTracker.getAllEntities()[0];
                const result = matchSystem.eliminateEntity(entity.id);
                
                expect(result).toBe(true);
                expect(matchSystem.state.eliminated).toHaveLength(1);
                expect(matchSystem.state.eliminated[0].id).toBe(entity.id);
                expect(matchSystem.state.statistics.eliminations).toBe(1);
            });

            it('should not eliminate non-existent entity', () => {
                const result = matchSystem.eliminateEntity(999);
                
                expect(result).toBe(false);
                expect(matchSystem.state.eliminated).toHaveLength(0);
            });

            it('should not duplicate eliminations', () => {
                const entity = mockEntityTracker.getAllEntities()[0];
                
                matchSystem.eliminateEntity(entity.id);
                matchSystem.eliminateEntity(entity.id);
                
                expect(matchSystem.state.eliminated).toHaveLength(1);
            });

            it('should emit entityEliminated event', () => {
                const eventSpy = vi.fn();
                matchSystem.addEventListener('entityEliminated', eventSpy);

                const entity = mockEntityTracker.getAllEntities()[0];
                matchSystem.eliminateEntity(entity.id);

                expect(eventSpy).toHaveBeenCalledWith({
                    id: entity.id,
                    eliminatedAt: expect.any(Number),
                    survivalTime: expect.any(Number),
                    finalHealth: expect.any(Number)
                });
            });

            it('should track longest survival time', () => {
                const entities = mockEntityTracker.getAllEntities();
                
                // Eliminate first entity immediately
                matchSystem.eliminateEntity(entities[0].id);
                
                // Wait a bit and eliminate second entity
                matchSystem.state.startTime = Date.now() - 1000; // 1 second ago
                matchSystem.eliminateEntity(entities[1].id);
                
                expect(matchSystem.state.statistics.longestSurvival).toBeGreaterThan(0);
            });
        });
    });

    describe('Configuration Management', () => {
        describe('setMatchConfig', () => {
            it('should update configuration with valid values', () => {
                const newConfig = {
                    entities: { count: 15 },
                    arena: { size: 25 }
                };

                const result = matchSystem.setMatchConfig(newConfig);
                
                expect(result).toBe(true);
                expect(matchSystem.config.entities.count).toBe(15);
                expect(matchSystem.config.arena.size).toBe(25);
            });

            it('should reject invalid configuration', () => {
                const invalidConfig = {
                    entities: { count: 200 } // Too many entities
                };

                const result = matchSystem.setMatchConfig(invalidConfig);
                
                expect(result).toBe(false);
                expect(matchSystem.config.entities.count).toBe(20); // Should remain unchanged
            });

            it('should emit configUpdated event', () => {
                const eventSpy = vi.fn();
                matchSystem.addEventListener('configUpdated', eventSpy);

                matchSystem.setMatchConfig({ entities: { count: 15 } });

                expect(eventSpy).toHaveBeenCalledWith({
                    config: expect.any(Object)
                });
            });
        });
    });

    describe('Statistics and Duration', () => {
        beforeEach(() => {
            matchSystem.startMatch();
        });

        describe('getMatchStats', () => {
            it('should return current match statistics', () => {
                const stats = matchSystem.getMatchStats();
                
                expect(stats).toHaveProperty('matchDuration');
                expect(stats).toHaveProperty('activeEntities');
                expect(stats).toHaveProperty('eliminatedEntities');
                expect(stats).toHaveProperty('phase');
                expect(stats).toHaveProperty('isPaused');
                expect(stats.phase).toBe('spawning');
                expect(stats.isPaused).toBe(false);
            });
        });

        describe('getMatchDuration', () => {
            it('should return 0 for unstarted match', () => {
                matchSystem.resetMatch();
                expect(matchSystem.getMatchDuration()).toBe(0);
            });

            it('should return positive duration for started match', () => {
                // Set start time to 1 second ago
                matchSystem.state.startTime = Date.now() - 1000;
                const duration = matchSystem.getMatchDuration();
                
                expect(duration).toBeGreaterThan(900); // Allow some tolerance
                expect(duration).toBeLessThan(1100);
            });

            it('should exclude paused time from duration', () => {
                matchSystem.state.startTime = Date.now() - 1000;
                matchSystem.state.totalPausedDuration = 500;
                
                const duration = matchSystem.getMatchDuration();
                
                expect(duration).toBeLessThan(600); // Should be around 500ms
            });

            it('should use end time when match is finished', () => {
                matchSystem.state.startTime = Date.now() - 1000;
                matchSystem.state.endTime = Date.now() - 500;
                
                const duration = matchSystem.getMatchDuration();
                
                expect(duration).toBeCloseTo(500, -1); // Around 500ms
            });
        });
    });

    describe('Event System', () => {
        it('should add and trigger event listeners', () => {
            const eventSpy = vi.fn();
            matchSystem.addEventListener('testEvent', eventSpy);

            matchSystem._emitEvent('testEvent', { data: 'test' });

            expect(eventSpy).toHaveBeenCalledWith({ data: 'test' });
        });

        it('should remove event listeners', () => {
            const eventSpy = vi.fn();
            matchSystem.addEventListener('testEvent', eventSpy);
            matchSystem.removeEventListener('testEvent', eventSpy);

            matchSystem._emitEvent('testEvent');

            expect(eventSpy).not.toHaveBeenCalled();
        });

        it('should handle multiple listeners for same event', () => {
            const spy1 = vi.fn();
            const spy2 = vi.fn();
            
            matchSystem.addEventListener('testEvent', spy1);
            matchSystem.addEventListener('testEvent', spy2);

            matchSystem._emitEvent('testEvent');

            expect(spy1).toHaveBeenCalled();
            expect(spy2).toHaveBeenCalled();
        });

        it('should handle errors in event listeners gracefully', () => {
            const errorSpy = vi.fn(() => { throw new Error('Test error'); });
            const normalSpy = vi.fn();
            
            matchSystem.addEventListener('testEvent', errorSpy);
            matchSystem.addEventListener('testEvent', normalSpy);

            // Should not throw
            expect(() => matchSystem._emitEvent('testEvent')).not.toThrow();
            expect(normalSpy).toHaveBeenCalled();
        });
    });

    describe('Configuration Validation', () => {
        describe('_validateAndMergeConfig', () => {
            it('should validate entity count limits', () => {
                const result1 = matchSystem._validateAndMergeConfig({ entities: { count: 1 } });
                expect(result1.isValid).toBe(false);
                expect(result1.errors).toContain('Entity count must be between 2 and 100');

                const result2 = matchSystem._validateAndMergeConfig({ entities: { count: 101 } });
                expect(result2.isValid).toBe(false);
                expect(result2.errors).toContain('Entity count must be between 2 and 100');
            });

            it('should validate health range', () => {
                const result = matchSystem._validateAndMergeConfig({ 
                    entities: { healthRange: { min: 100, max: 50 } } 
                });
                expect(result.isValid).toBe(false);
                expect(result.errors).toContain('Health range minimum must be less than maximum');
            });

            it('should validate arena size', () => {
                const result = matchSystem._validateAndMergeConfig({ arena: { size: 2 } });
                expect(result.isValid).toBe(false);
                expect(result.errors).toContain('Arena size must be at least 5');
            });

            it('should validate arena type', () => {
                const result = matchSystem._validateAndMergeConfig({ arena: { type: 'invalid' } });
                expect(result.isValid).toBe(false);
                expect(result.errors).toContain('Arena type must be circular, polygonal, or irregular');
            });

            it('should validate time limit', () => {
                const result = matchSystem._validateAndMergeConfig({ rules: { timeLimit: 5000 } });
                expect(result.isValid).toBe(false);
                expect(result.errors).toContain('Time limit must be at least 10 seconds');
            });

            it('should validate win condition', () => {
                const result = matchSystem._validateAndMergeConfig({ rules: { winCondition: 'invalid' } });
                expect(result.isValid).toBe(false);
                expect(result.errors).toContain('Win condition must be last_standing or time_limit');
            });

            it('should pass valid configuration', () => {
                const result = matchSystem._validateAndMergeConfig({
                    entities: { count: 10, healthRange: { min: 100, max: 200 } },
                    arena: { size: 20, type: 'circular' },
                    rules: { timeLimit: 60000, winCondition: 'last_standing' }
                });
                expect(result.isValid).toBe(true);
                expect(result.errors).toHaveLength(0);
            });
        });
    });

    describe('Update Loop', () => {
        it('should not update when paused', () => {
            matchSystem.startMatch();
            matchSystem.pauseMatch();
            
            const phaseSpy = vi.spyOn(matchSystem, '_handleSpawningPhase');
            matchSystem.update();
            
            expect(phaseSpy).not.toHaveBeenCalled();
        });

        it('should not update when finished', () => {
            matchSystem.startMatch();
            matchSystem.endMatch();
            
            const phaseSpy = vi.spyOn(matchSystem, 'checkWinConditions');
            matchSystem.update();
            
            expect(phaseSpy).not.toHaveBeenCalled();
        });

        it('should call appropriate phase handler', () => {
            matchSystem.startMatch();
            
            const winSpy = vi.spyOn(matchSystem, 'checkWinConditions').mockReturnValue({
                shouldEnd: false,
                winner: null,
                reason: null
            });
            matchSystem.update();
            
            expect(winSpy).toHaveBeenCalled();
        });

        it('should check win conditions during update', () => {
            matchSystem.startMatch();
            
            const winSpy = vi.spyOn(matchSystem, 'checkWinConditions').mockReturnValue({
                shouldEnd: true,
                winner: { id: 1 },
                reason: 'test'
            });
            const endSpy = vi.spyOn(matchSystem, 'endMatch');
            
            matchSystem.update();
            
            expect(winSpy).toHaveBeenCalled();
            expect(endSpy).toHaveBeenCalledWith({ id: 1 });
        });
    });
});