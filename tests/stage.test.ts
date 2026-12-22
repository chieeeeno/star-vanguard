import { describe, expect, it } from 'vitest';
import { GAME_CONFIG } from '../src/core/config';
import { createInitialPlayerState } from '../src/core/player';
import { createInitialStageState, updateStage } from '../src/core/stage';
import type {
  EnemyEntity,
  GameEvent,
  ObstacleEntity,
  RadioMessage,
  RingEntity,
} from '../src/core/types';

describe('stage progression and boss shield mechanics', () => {
  it('transitions seamlessly from Phase 1 -> Phase 2 -> Phase 3 All-Range Mode', () => {
    const stage = createInitialStageState();
    const player = createInitialPlayerState();
    const enemies: EnemyEntity[] = [];
    const rings: RingEntity[] = [];
    const obstacles: ObstacleEntity[] = [];
    const events: GameEvent[] = [];
    const radios: RadioMessage[] = [];
    let id = 1;

    const ctx = {
      stage,
      player,
      enemies,
      rings,
      obstacles,
      nextId: () => id++,
      events,
      emitRadio: (m: RadioMessage) => radios.push(m),
    };

    // Fast-forward near end of Phase 1
    stage.railDistance = GAME_CONFIG.stage.phase1Length - 10;
    updateStage(ctx, 0.2);

    expect(stage.phase).toBe(2);
    expect(stage.mode).toBe('rail');
    expect(events.some((e) => e.type === 'phase_changed' && e.phase === 2)).toBe(true);

    // Fast-forward near end of Phase 2 -> enters Phase 3 All-Range Mode
    stage.railDistance = GAME_CONFIG.stage.phase1Length + GAME_CONFIG.stage.phase2Length - 10;
    updateStage(ctx, 0.2);

    expect(stage.phase).toBe(3);
    expect(stage.mode).toBe('all_range');
    expect(stage.bossSpawned).toBe(true);
    expect(events.some((e) => e.type === 'mode_changed' && e.mode === 'all_range')).toBe(true);

    const bossCore = enemies.find((e) => e.kind === 'boss_core' && e.alive);
    const generators = enemies.filter((e) => e.kind === 'boss_generator' && e.alive);
    expect(bossCore).toBeDefined();
    expect(bossCore?.invulnerable).toBe(true);
    expect(generators).toHaveLength(4);

    // Destroy all 4 generators -> boss core becomes vulnerable
    for (const g of generators) {
      g.alive = false;
      g.hp = 0;
    }
    updateStage(ctx, 0.05);

    expect(stage.bossShieldsDown).toBe(true);
    expect(bossCore?.invulnerable).toBe(false);
    expect(events.some((e) => e.type === 'boss_shield_down')).toBe(true);
  });
});
