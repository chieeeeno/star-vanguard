import { GAME_CONFIG } from './config';
import {
  addVec3,
  coneAlignment,
  distanceVec3,
  lerpVec3,
  normalizeVec3,
  rightFromYaw,
  scaleVec3,
  smoothDampFactor,
  subVec3,
} from './math';
import { getPlayerForward } from './player';
import type {
  EnemyEntity,
  FlightMode,
  GameEvent,
  LockOnState,
  PlayerState,
  Projectile,
} from './types';

export function createInitialLockOnState(): LockOnState {
  return {
    charging: false,
    lockedIds: [],
    maxLocks: GAME_CONFIG.lockOn.maxLocks,
    lockCooldown: 0,
    salvoCooldown: 0,
  };
}

export function updateLockOn(
  lockOn: LockOnState,
  player: PlayerState,
  enemies: EnemyEntity[],
  mode: FlightMode,
  missileHold: boolean,
  dt: number,
  nextId: () => number,
  events: GameEvent[],
): Projectile[] {
  const cfg = GAME_CONFIG.lockOn;
  lockOn.lockCooldown = Math.max(0, lockOn.lockCooldown - dt);
  lockOn.salvoCooldown = Math.max(0, lockOn.salvoCooldown - dt);

  // Prune dead or invulnerable targets from current lock list
  const aliveSet = new Set(
    enemies.filter((e) => e.alive && !e.invulnerable).map((e) => e.id),
  );
  lockOn.lockedIds = lockOn.lockedIds.filter((id) => aliveSet.has(id));

  const launchedMissiles: Projectile[] = [];

  if (missileHold && lockOn.salvoCooldown <= 0) {
    lockOn.charging = true;
    if (lockOn.lockedIds.length < lockOn.maxLocks && lockOn.lockCooldown <= 0) {
      const candidate = findBestLockCandidate(player, enemies, mode, lockOn.lockedIds);
      if (candidate) {
        lockOn.lockedIds.push(candidate.id);
        lockOn.lockCooldown = cfg.acquireInterval;
        events.push({
          type: 'missile_locked',
          enemyId: candidate.id,
          count: lockOn.lockedIds.length,
        });
      }
    }
  } else if (lockOn.charging && !missileHold) {
    // Button released: fire homing missile salvo!
    lockOn.charging = false;
    if (lockOn.lockedIds.length > 0) {
      const forward = getPlayerForward(player, mode);
      const right = rightFromYaw(player.yaw);

      lockOn.lockedIds.forEach((targetId, idx) => {
        const side = idx % 2 === 0 ? -1 : 1;
        const spread = 2.4 + Math.floor(idx / 2) * 0.9;
        const spawnPos = addVec3(player.position, scaleVec3(right, side * spread));
        // Initial launch kicks slightly outward before homing in (Itano Circus feel!)
        const initialDir = normalizeVec3(
          addVec3(
            scaleVec3(forward, 0.85),
            addVec3(scaleVec3(right, side * 0.45), { x: 0, y: 0.2, z: 0 }),
          ),
        );

        launchedMissiles.push({
          id: nextId(),
          owner: 'player',
          kind: 'missile',
          position: spawnPos,
          velocity: scaleVec3(initialDir, cfg.missileSpeed),
          damage: cfg.missileDamage,
          radius: 1.8,
          life: cfg.missileLife,
          maxLife: cfg.missileLife,
          targetId,
          reflected: false,
          trail: [{ ...spawnPos }],
        });
      });

      events.push({
        type: 'missile_launched',
        count: launchedMissiles.length,
        position: { ...player.position },
      });

      lockOn.lockedIds = [];
      lockOn.salvoCooldown = cfg.salvoCooldown;
    }
  }

  return launchedMissiles;
}

export function findBestLockCandidate(
  player: PlayerState,
  enemies: EnemyEntity[],
  mode: FlightMode,
  alreadyLocked: number[],
): EnemyEntity | null {
  const cfg = GAME_CONFIG.lockOn;
  const maxRange = mode === 'rail' ? cfg.maxRangeRail : cfg.maxRangeAllRange;
  const minCos = mode === 'rail' ? cfg.minConeCosRail : cfg.minConeCosAllRange;
  const forward = getPlayerForward(player, mode);
  const lockedSet = new Set(alreadyLocked);

  let best: EnemyEntity | null = null;
  let bestScore = -Infinity;

  for (const enemy of enemies) {
    if (!enemy.alive || enemy.invulnerable || lockedSet.has(enemy.id)) {
      continue;
    }
    const dist = distanceVec3(player.position, enemy.position);
    if (dist > maxRange || dist < 6) {
      continue;
    }
    if (mode === 'rail' && enemy.position.z > player.position.z - 5) {
      continue;
    }

    const align = coneAlignment(player.position, forward, enemy.position);
    if (align < minCos) {
      continue;
    }

    // Prefer targets closest to reticle center and moderately close
    const score = align * 100 - dist * 0.15;
    if (score > bestScore) {
      bestScore = score;
      best = enemy;
    }
  }

  return best;
}

export function updateHomingMissile(
  missile: Projectile,
  enemies: EnemyEntity[],
  player: PlayerState,
  dt: number,
): void {
  const cfg = GAME_CONFIG.lockOn;
  let targetPos = null;

  if (missile.owner === 'player' && missile.targetId !== null) {
    const enemy = enemies.find((e) => e.id === missile.targetId && e.alive);
    if (enemy) {
      targetPos = enemy.position;
    }
  } else if (missile.owner === 'enemy') {
    targetPos = player.position;
  }

  if (targetPos) {
    const desiredDir = normalizeVec3(subVec3(targetPos, missile.position));
    const currentDir = normalizeVec3(missile.velocity);
    const turnFactor = smoothDampFactor(
      missile.owner === 'player' ? cfg.missileTurnRate : 2.3,
      dt,
    );
    const newDir = normalizeVec3(lerpVec3(currentDir, desiredDir, turnFactor));
    const speed =
      missile.owner === 'player' ? cfg.missileSpeed : 112;
    missile.velocity = scaleVec3(newDir, speed);
  }

  // Record smoke trail points (capped length for memory/GC predictability)
  missile.trail.push({ ...missile.position });
  if (missile.trail.length > 14) {
    missile.trail.shift();
  }
}
