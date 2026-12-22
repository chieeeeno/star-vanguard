import { describe, expect, it } from 'vitest';
import { createEnemy, updateEnemies } from '../src/core/enemy';
import { vec3 } from '../src/core/math';
import { createInitialPlayerState } from '../src/core/player';

describe('enemy AI & weapons', () => {
  it('despawns rail enemies once they pass far behind the player', () => {
    const player = createInitialPlayerState();
    const scout = createEnemy(1, { kind: 'scout', position: vec3(0, 4, 28) });
    let id = 10;

    updateEnemies([scout], player, 'rail', 120, 0.2, () => id++);
    expect(scout.alive).toBe(false);
  });

  it('orbits boss shield generators around fortress anchor', () => {
    const player = createInitialPlayerState();
    const anchor = vec3(0, 26, -135);
    const gen = createEnemy(1, {
      kind: 'boss_generator',
      position: vec3(34, 26, -135),
      anchor,
      orbitAngle: 0,
      orbitRadius: 34,
    });
    let id = 10;

    const startX = gen.position.x;
    updateEnemies([gen], player, 'all_range', 84, 0.5, () => id++);
    expect(gen.position.x).not.toBeCloseTo(startX, 2);
    expect(gen.orbitAngle).toBeGreaterThan(0);
  });

  it('fires 3-way plasma fan when boss core shield is exposed', () => {
    const player = createInitialPlayerState();
    player.position = vec3(0, 26, -30);
    const core = createEnemy(1, {
      kind: 'boss_core',
      position: vec3(0, 26, -135),
    });
    core.invulnerable = false;
    core.fireTimer = 0;
    core.aiTimer = 1.2; // non-multiple of 3 -> 3-way fan

    let id = 50;
    const shots = updateEnemies([core], player, 'all_range', 84, 0.016, () => id++);
    expect(shots).toHaveLength(3);
    expect(shots.every((s) => s.owner === 'enemy' && s.kind === 'plasma')).toBe(true);
  });
});
