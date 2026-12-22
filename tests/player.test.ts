import { describe, expect, it } from 'vitest';
import { GAME_CONFIG } from '../src/core/config';
import { createNeutralInput } from '../src/core/engine';
import {
  createInitialPlayerState,
  isBarrelRollActive,
  tryFirePlayerLaser,
  updatePlayer,
} from '../src/core/player';
import type { GameEvent } from '../src/core/types';

describe('player flight & weapons', () => {
  it('moves horizontally/vertically in rail mode and clamps within corridor bounds', () => {
    const player = createInitialPlayerState();
    const events: GameEvent[] = [];
    const input = { ...createNeutralInput(), moveX: 1, moveY: 1 };

    for (let i = 0; i < 120; i++) {
      updatePlayer(player, input, 'rail', 1 / 60, events);
    }

    expect(player.position.x).toBe(GAME_CONFIG.player.railBounds.maxX);
    expect(player.position.y).toBe(GAME_CONFIG.player.railBounds.maxY);
  });

  it('consumes boost energy during boost/brake and regenerates when idle', () => {
    const player = createInitialPlayerState();
    const events: GameEvent[] = [];
    const boostInput = { ...createNeutralInput(), boost: true };

    for (let i = 0; i < 60; i++) {
      updatePlayer(player, boostInput, 'rail', 1 / 60, events);
    }
    expect(player.speed).toBeGreaterThan(GAME_CONFIG.player.baseRailSpeed + 40);
    expect(player.boostEnergy).toBeLessThan(80);

    const energyAfterBoost = player.boostEnergy;
    const neutral = createNeutralInput();
    for (let i = 0; i < 60; i++) {
      updatePlayer(player, neutral, 'rail', 1 / 60, events);
    }
    expect(player.boostEnergy).toBeGreaterThan(energyAfterBoost);
  });

  it('triggers barrel roll, emits event, respects cooldown, and completes spin', () => {
    const player = createInitialPlayerState();
    const events: GameEvent[] = [];

    updatePlayer(
      player,
      { ...createNeutralInput(), barrelRoll: true, rollDirection: -1 },
      'rail',
      1 / 60,
      events,
    );

    expect(isBarrelRollActive(player)).toBe(true);
    expect(events).toContainEqual({ type: 'barrel_roll', direction: -1 });

    // Trying again immediately should not fire a second barrel_roll event
    updatePlayer(
      player,
      { ...createNeutralInput(), barrelRoll: true, rollDirection: 1 },
      'rail',
      1 / 60,
      events,
    );
    expect(events.filter((e) => e.type === 'barrel_roll')).toHaveLength(1);

    // Advance past barrelRollDuration
    for (let i = 0; i < 40; i++) {
      updatePlayer(player, createNeutralInput(), 'rail', 1 / 60, events);
    }
    expect(isBarrelRollActive(player)).toBe(false);
  });

  it('rotates freely in all-range mode and activates boundary auto-turn outside arena', () => {
    const player = createInitialPlayerState();
    const events: GameEvent[] = [];

    // Turn right in all-range mode
    const turnInput = { ...createNeutralInput(), moveX: 1 };
    updatePlayer(player, turnInput, 'all_range', 0.25, events);
    expect(player.yaw).toBeLessThan(0);
    expect(player.outOfBoundsTurning).toBe(false);

    // Place player far outside arena radius
    player.position = { x: 400, y: 20, z: -135 };
    player.yaw = -Math.PI / 2; // facing outward (+X)
    updatePlayer(player, createNeutralInput(), 'all_range', 0.1, events);
    expect(player.outOfBoundsTurning).toBe(true);
  });

  it('fires 2, 3, or 4 lasers depending on weapon tier and enforces cooldown', () => {
    const player = createInitialPlayerState();
    const events: GameEvent[] = [];
    let id = 1;
    const nextId = () => id++;

    player.weaponTier = 1;
    const twin = tryFirePlayerLaser(player, 'rail', nextId, events);
    expect(twin).toHaveLength(2);

    // Immediate second fire blocked by cooldown
    const blocked = tryFirePlayerLaser(player, 'rail', nextId, events);
    expect(blocked).toHaveLength(0);

    // Tier 2
    player.fireCooldown = 0;
    player.weaponTier = 2;
    expect(tryFirePlayerLaser(player, 'rail', nextId, events)).toHaveLength(3);

    // Tier 3
    player.fireCooldown = 0;
    player.weaponTier = 3;
    expect(tryFirePlayerLaser(player, 'rail', nextId, events)).toHaveLength(4);
  });
});
