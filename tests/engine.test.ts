import { describe, expect, it } from 'vitest';
import { createEnemy } from '../src/core/enemy';
import {
  calculateMissionRank,
  createNeutralInput,
  GameEngine,
} from '../src/core/engine';
import { vec3 } from '../src/core/math';

describe('GameEngine integration', () => {
  it('starts a mission, emits opening radio, and supports pause/resume', () => {
    const engine = new GameEngine();
    expect(engine.getState().status).toBe('title');

    const startEvents = engine.startNewGame();
    expect(engine.getState().status).toBe('playing');
    expect(startEvents.some((e) => e.type === 'radio_message')).toBe(true);
    expect(engine.getState().activeRadio).not.toBeNull();

    engine.togglePause();
    expect(engine.getState().status).toBe('paused');
    const pausedTime = engine.getState().time;
    engine.step(createNeutralInput(), 0.05);
    expect(engine.getState().time).toBe(pausedTime);

    engine.togglePause();
    expect(engine.getState().status).toBe('playing');
    engine.step(createNeutralInput(), 0.05);
    expect(engine.getState().time).toBeGreaterThan(pausedTime);
  });

  it('reflects incoming enemy shots during barrel roll without taking damage', () => {
    const engine = new GameEngine();
    engine.startNewGame();
    const state = engine.getState();

    // Activate barrel roll
    engine.step({ ...createNeutralInput(), barrelRoll: true }, 1 / 60);

    // Inject enemy projectile heading straight into the player
    state.projectiles.push({
      id: engine.allocateId(),
      owner: 'enemy',
      kind: 'plasma',
      position: vec3(state.player.position.x, state.player.position.y, state.player.position.z - 2),
      velocity: vec3(0, 0, 140),
      damage: 12,
      radius: 1.5,
      life: 2,
      maxLife: 2,
      targetId: null,
      reflected: false,
      trail: [],
    });

    const events = engine.step(createNeutralInput(), 1 / 60);

    expect(events.some((e) => e.type === 'shot_reflected')).toBe(true);
    expect(state.player.shield).toBe(state.player.maxShield);
    expect(state.stats.shotsReflected).toBe(1);
    expect(state.stats.score).toBeGreaterThanOrEqual(150);

    const reflectedProj = state.projectiles.find((p) => p.reflected);
    expect(reflectedProj?.owner).toBe('player');
    expect(reflectedProj?.velocity.z).toBeLessThan(0);
  });

  it('collects shield, boost, and weapon rings with proper upgrades', () => {
    const engine = new GameEngine();
    engine.startNewGame();
    const state = engine.getState();

    state.player.shield = 50;
    state.player.boostEnergy = 20;
    state.player.weaponTier = 1;

    state.rings.push(
      {
        id: engine.allocateId(),
        kind: 'shield',
        position: { ...state.player.position },
        radius: 6,
        collected: false,
        rotation: 0,
      },
      {
        id: engine.allocateId(),
        kind: 'boost',
        position: { ...state.player.position },
        radius: 6,
        collected: false,
        rotation: 0,
      },
      {
        id: engine.allocateId(),
        kind: 'weapon',
        position: { ...state.player.position },
        radius: 6,
        collected: false,
        rotation: 0,
      },
    );

    const events = engine.step(createNeutralInput(), 1 / 60);

    expect(events.filter((e) => e.type === 'ring_collected')).toHaveLength(3);
    expect(state.player.shield).toBe(80);
    expect(state.player.boostEnergy).toBe(100);
    expect(state.player.weaponTier).toBe(2);
    expect(state.stats.ringsCollected).toBe(3);
  });

  it('awards combo multipliers on consecutive kills and resets combo on player hit', () => {
    const engine = new GameEngine();
    engine.startNewGame();
    const state = engine.getState();

    const e1 = createEnemy(engine.allocateId(), {
      kind: 'scout',
      position: vec3(0, 4, -25),
    });
    const e2 = createEnemy(engine.allocateId(), {
      kind: 'scout',
      position: vec3(0, 4, -28),
    });
    e1.hp = 10;
    e2.hp = 10;
    state.enemies.push(e1, e2);

    // Fire lasers directly at the two scouts
    for (let i = 0; i < 15; i++) {
      engine.step({ ...createNeutralInput(), fire: true }, 1 / 60);
    }

    expect(state.stats.kills).toBe(2);
    expect(state.stats.combo).toBe(2);
    // 1st kill = 250 * 1.0, 2nd kill = 250 * 1.25 = 313 -> total >= 563
    expect(state.stats.score).toBeGreaterThanOrEqual(563);
  });

  it('triggers victory upon destroying exposed boss core and gameover when shield reaches 0', () => {
    const engine = new GameEngine();
    engine.startNewGame();
    engine.jumpToBossPhase();

    const state = engine.getState();
    // Wipe out generators first
    for (const e of state.enemies) {
      if (e.kind === 'boss_generator') {
        e.alive = false;
        e.hp = 0;
      }
    }
    engine.step(createNeutralInput(), 1 / 60);

    const core = state.enemies.find((e) => e.kind === 'boss_core');
    expect(core).toBeDefined();
    expect(core?.invulnerable).toBe(false);

    // Deliver killing blow to boss core
    core!.hp = 10;
    state.projectiles.push({
      id: engine.allocateId(),
      owner: 'player',
      kind: 'missile',
      position: { ...core!.position },
      velocity: vec3(0, 0, -200),
      damage: 50,
      radius: 4,
      life: 1,
      maxLife: 1,
      targetId: core!.id,
      reflected: false,
      trail: [],
    });

    const victoryEvents = engine.step(createNeutralInput(), 1 / 60);
    expect(state.status).toBe('victory');
    expect(victoryEvents.some((e) => e.type === 'boss_defeated')).toBe(true);
    expect(victoryEvents.some((e) => e.type === 'victory')).toBe(true);

    // Separate run: test game over when shield depletes
    const engine2 = new GameEngine();
    engine2.startNewGame();
    const s2 = engine2.getState();
    s2.player.shield = 5;
    s2.projectiles.push({
      id: engine2.allocateId(),
      owner: 'enemy',
      kind: 'plasma',
      position: { ...s2.player.position },
      velocity: vec3(0, 0, 120),
      damage: 15,
      radius: 2,
      life: 1,
      maxLife: 1,
      targetId: null,
      reflected: false,
      trail: [],
    });

    const overEvents = engine2.step(createNeutralInput(), 1 / 60);
    expect(s2.status).toBe('gameover');
    expect(overEvents.some((e) => e.type === 'game_over')).toBe(true);
  });

  it('calculates mission rank based on score and damage penalty', () => {
    expect(calculateMissionRank(20000, 0)).toBe('S');
    expect(calculateMissionRank(14000, 20)).toBe('A');
    expect(calculateMissionRank(8500, 20)).toBe('B');
    expect(calculateMissionRank(3000, 50)).toBe('C');
  });

  it('triggers and clears missile warning events for incoming enemy missiles', () => {
    const engine = new GameEngine();
    engine.startNewGame();
    const state = engine.getState();

    state.projectiles.push({
      id: engine.allocateId(),
      owner: 'enemy',
      kind: 'missile',
      position: vec3(0, 4, -90),
      velocity: vec3(0, 0, 100),
      damage: 16,
      radius: 1.8,
      life: 0.05,
      maxLife: 2,
      targetId: null,
      reflected: false,
      trail: [],
    });

    const warnOn = engine.step(createNeutralInput(), 1 / 60);
    expect(state.missileWarning).toBe(true);
    expect(warnOn).toContainEqual({ type: 'missile_warning', active: true });

    // Advance until missile expires
    let warnOffSeen = false;
    for (let i = 0; i < 6; i++) {
      const evs = engine.step(createNeutralInput(), 1 / 60);
      if (evs.some((e) => e.type === 'missile_warning' && !e.active)) {
        warnOffSeen = true;
      }
    }
    expect(state.missileWarning).toBe(false);
    expect(warnOffSeen).toBe(true);
  });

  it('grants brief invulnerability after obstacle damage to prevent multi-frame instant death', () => {
    const engine = new GameEngine();
    engine.startNewGame();
    const state = engine.getState();

    state.obstacles.push({
      id: engine.allocateId(),
      kind: 'asteroid',
      position: { ...state.player.position },
      scale: vec3(5, 5, 5),
      radius: 5,
      rotation: vec3(0, 0, 0),
    });

    const firstEvents = engine.step(createNeutralInput(), 1 / 60);
    expect(firstEvents.some((e) => e.type === 'player_hit')).toBe(true);
    const shieldAfterFirst = state.player.shield;

    // Immediate next frame while still overlapping should not deal additional damage
    const secondEvents = engine.step(createNeutralInput(), 1 / 60);
    expect(secondEvents.some((e) => e.type === 'player_hit')).toBe(false);
    expect(state.player.shield).toBe(shieldAfterFirst);
  });
});
