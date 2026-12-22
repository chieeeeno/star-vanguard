import { describe, expect, it } from 'vitest';
import { createEnemy } from '../src/core/enemy';
import {
  createInitialLockOnState,
  updateHomingMissile,
  updateLockOn,
} from '../src/core/lockon';
import { distanceVec3, vec3 } from '../src/core/math';
import { createInitialPlayerState } from '../src/core/player';
import type { GameEvent } from '../src/core/types';

describe('multi-lock-on and homing missiles', () => {
  it('locks onto multiple valid targets up to maxLocks and skips invulnerable targets', () => {
    const player = createInitialPlayerState();
    const lockOn = createInitialLockOnState();
    const events: GameEvent[] = [];
    let next = 100;
    const nextId = () => next++;

    const enemies = [
      createEnemy(1, { kind: 'scout', position: vec3(-6, 4, -90) }),
      createEnemy(2, { kind: 'scout', position: vec3(6, 4, -100) }),
      createEnemy(3, { kind: 'boss_core', position: vec3(0, 4, -120) }), // invulnerable by default
      createEnemy(4, { kind: 'scout', position: vec3(0, 4, 40) }), // behind player
    ];

    // Hold lock button over several frames
    for (let i = 0; i < 30; i++) {
      updateLockOn(lockOn, player, enemies, 'rail', true, 1 / 60, nextId, events);
    }

    expect(lockOn.lockedIds).toEqual([1, 2]);
    expect(events.filter((e) => e.type === 'missile_locked')).toHaveLength(2);

    // Release button -> launch salvo
    const missiles = updateLockOn(lockOn, player, enemies, 'rail', false, 1 / 60, nextId, events);
    expect(missiles).toHaveLength(2);
    expect(lockOn.lockedIds).toEqual([]);
    expect(lockOn.salvoCooldown).toBeGreaterThan(0);
    expect(events.some((e) => e.type === 'missile_launched' && e.count === 2)).toBe(true);
  });

  it('steers homing missile velocity toward its locked target and records smoke trail', () => {
    const player = createInitialPlayerState();
    const target = createEnemy(10, { kind: 'interceptor', position: vec3(30, 10, -100) });

    const missile = {
      id: 99,
      owner: 'player' as const,
      kind: 'missile' as const,
      position: vec3(0, 4, -10),
      velocity: vec3(-120, 0, -120), // initially heading away to the left
      damage: 48,
      radius: 1.8,
      life: 3,
      maxLife: 3,
      targetId: 10,
      reflected: false,
      trail: [],
    };

    const initialDist = distanceVec3(missile.position, target.position);
    for (let i = 0; i < 20; i++) {
      updateHomingMissile(missile, [target], player, 1 / 60);
      missile.position.x += missile.velocity.x / 60;
      missile.position.y += missile.velocity.y / 60;
      missile.position.z += missile.velocity.z / 60;
    }

    expect(missile.velocity.x).toBeGreaterThan(0); // steered right toward target
    expect(distanceVec3(missile.position, target.position)).toBeLessThan(initialDist);
    expect(missile.trail.length).toBeGreaterThan(5);
    expect(missile.trail.length).toBeLessThanOrEqual(14);
  });
});
