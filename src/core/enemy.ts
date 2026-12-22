import { GAME_CONFIG } from './config';
import {
  addVec3,
  distanceVec3,
  lerp,
  normalizeVec3,
  scaleVec3,
  smoothDampFactor,
  subVec3,
  vec3,
} from './math';
import type {
  EnemyEntity,
  EnemyKind,
  FlightMode,
  PlayerState,
  Projectile,
  Vec3,
} from './types';

export interface EnemySpawnOptions {
  kind: EnemyKind;
  position: Vec3;
  anchor?: Vec3;
  orbitAngle?: number;
  orbitRadius?: number;
  aiPhase?: number;
}

const ENEMY_SPECS: Record<
  EnemyKind,
  { hp: number; radius: number; score: number; fireInterval: number }
> = {
  scout: { hp: 28, radius: 3.1, score: 250, fireInterval: 2.1 },
  interceptor: { hp: 48, radius: 3.5, score: 450, fireInterval: 1.75 },
  turret: { hp: 64, radius: 4.5, score: 500, fireInterval: 1.9 },
  ace: { hp: 110, radius: 3.8, score: 1200, fireInterval: 1.45 },
  boss_generator: { hp: 190, radius: 7.2, score: 1800, fireInterval: 2.35 },
  boss_core: { hp: 460, radius: 13.5, score: 5000, fireInterval: 1.6 },
};

export function createEnemy(id: number, opts: EnemySpawnOptions): EnemyEntity {
  const spec = ENEMY_SPECS[opts.kind];
  return {
    id,
    kind: opts.kind,
    position: { ...opts.position },
    velocity: vec3(0, 0, 0),
    yaw: 0,
    pitch: 0,
    roll: 0,
    hp: spec.hp,
    maxHp: spec.hp,
    radius: spec.radius,
    scoreValue: spec.score,
    fireTimer: 0.9 + (id % 5) * 0.25,
    aiTimer: 0,
    aiPhase: opts.aiPhase ?? (id % 7) * 0.9,
    anchor: opts.anchor ? { ...opts.anchor } : { ...opts.position },
    orbitAngle: opts.orbitAngle ?? 0,
    orbitRadius: opts.orbitRadius ?? GAME_CONFIG.stage.bossGeneratorOrbitRadius,
    invulnerable: opts.kind === 'boss_core',
    hitFlashTimer: 0,
    alive: true,
  };
}

export function updateEnemies(
  enemies: EnemyEntity[],
  player: PlayerState,
  mode: FlightMode,
  railScrollSpeed: number,
  dt: number,
  nextId: () => number,
): Projectile[] {
  const spawnedProjectiles: Projectile[] = [];

  for (const enemy of enemies) {
    if (!enemy.alive) continue;

    enemy.aiTimer += dt;
    enemy.hitFlashTimer = Math.max(0, enemy.hitFlashTimer - dt);
    enemy.fireTimer -= dt;

    switch (enemy.kind) {
      case 'scout':
        updateScout(enemy, mode, railScrollSpeed, dt);
        break;
      case 'interceptor':
        updateInterceptor(enemy, player, mode, railScrollSpeed, dt);
        break;
      case 'turret':
        updateTurret(enemy, player, railScrollSpeed, dt);
        break;
      case 'ace':
        updateAce(enemy, player, mode, railScrollSpeed, dt);
        break;
      case 'boss_generator':
        updateBossGenerator(enemy, dt);
        break;
      case 'boss_core':
        updateBossCore(enemy, dt);
        break;
    }

    // Remove rail enemies that flew far behind the player
    if (mode === 'rail' && enemy.position.z > player.position.z + 32) {
      enemy.alive = false;
      continue;
    }

    // Firing logic
    if (enemy.fireTimer <= 0) {
      const shots = tryFireEnemyWeapon(enemy, player, mode, nextId);
      if (shots.length > 0) {
        spawnedProjectiles.push(...shots);
      }
      enemy.fireTimer = ENEMY_SPECS[enemy.kind].fireInterval;
    }
  }

  return spawnedProjectiles;
}

function updateScout(
  enemy: EnemyEntity,
  mode: FlightMode,
  railScrollSpeed: number,
  dt: number,
): void {
  if (mode === 'rail') {
    const waveX = Math.sin(enemy.aiTimer * 2.1 + enemy.aiPhase) * 16;
    const waveY = Math.cos(enemy.aiTimer * 1.6 + enemy.aiPhase) * 6;
    const targetX = enemy.anchor.x + waveX;
    const targetY = enemy.anchor.y + waveY;
    enemy.velocity.x = (targetX - enemy.position.x) * 3;
    enemy.velocity.y = (targetY - enemy.position.y) * 3;
    enemy.velocity.z = railScrollSpeed * 0.56;
    enemy.position = addVec3(enemy.position, scaleVec3(enemy.velocity, dt));
    enemy.roll = -enemy.velocity.x * 0.025;
  } else {
    // Orbit around arena in all-range mode
    enemy.orbitAngle += dt * 0.65;
    const r = Math.max(55, enemy.orbitRadius);
    const target = vec3(
      enemy.anchor.x + Math.cos(enemy.orbitAngle) * r,
      enemy.anchor.y + Math.sin(enemy.aiTimer * 1.4 + enemy.aiPhase) * 24,
      enemy.anchor.z + Math.sin(enemy.orbitAngle) * r,
    );
    const dir = normalizeVec3(subVec3(target, enemy.position));
    enemy.velocity = scaleVec3(dir, 56);
    enemy.position = addVec3(enemy.position, scaleVec3(enemy.velocity, dt));
    enemy.yaw = Math.atan2(-dir.x, -dir.z);
    enemy.roll = 0.5;
  }
}

function updateInterceptor(
  enemy: EnemyEntity,
  player: PlayerState,
  mode: FlightMode,
  railScrollSpeed: number,
  dt: number,
): void {
  if (mode === 'rail') {
    const weaveX = Math.sin(enemy.aiTimer * 3.1 + enemy.aiPhase) * 22;
    const desiredX = lerp(enemy.anchor.x + weaveX, player.position.x, 0.25);
    const desiredY = lerp(enemy.anchor.y, player.position.y, 0.22);
    enemy.velocity.x = (desiredX - enemy.position.x) * 2.8;
    enemy.velocity.y = (desiredY - enemy.position.y) * 2.8;
    // Slow down briefly in engagement zone for thrilling dogfight exchange
    const inZone = enemy.position.z > -150 && enemy.position.z < -45;
    enemy.velocity.z = inZone ? railScrollSpeed * 0.28 : railScrollSpeed * 0.72;
    enemy.position = addVec3(enemy.position, scaleVec3(enemy.velocity, dt));
    enemy.roll = -enemy.velocity.x * 0.032;
  } else {
    // Dogfight pursuit around player in all-range mode
    const toPlayer = subVec3(player.position, enemy.position);
    const dist = Math.hypot(toPlayer.x, toPlayer.y, toPlayer.z);
    let desiredDir = normalizeVec3(toPlayer);
    if (dist < 48) {
      // Peel off and flank when close
      desiredDir = normalizeVec3({
        x: -toPlayer.z,
        y: Math.sin(enemy.aiTimer * 2 + enemy.aiPhase) * 25,
        z: toPlayer.x,
      });
    }
    const currentDir = normalizeVec3(
      enemy.velocity.x === 0 && enemy.velocity.z === 0 ? desiredDir : enemy.velocity,
    );
    const turn = smoothDampFactor(2.4, dt);
    const nextDir = normalizeVec3({
      x: lerp(currentDir.x, desiredDir.x, turn),
      y: lerp(currentDir.y, desiredDir.y, turn),
      z: lerp(currentDir.z, desiredDir.z, turn),
    });
    enemy.velocity = scaleVec3(nextDir, 68);
    enemy.position = addVec3(enemy.position, scaleVec3(enemy.velocity, dt));
    enemy.yaw = Math.atan2(-nextDir.x, -nextDir.z);
    enemy.pitch = Math.asin(Math.max(-0.85, Math.min(0.85, nextDir.y)));
    enemy.roll = Math.sin(enemy.aiTimer * 2.5 + enemy.aiPhase) * 0.65;
  }
}

function updateTurret(
  enemy: EnemyEntity,
  player: PlayerState,
  railScrollSpeed: number,
  dt: number,
): void {
  // Ground / structure mounted turret scrolls with canyon floor
  enemy.velocity = vec3(0, 0, railScrollSpeed);
  enemy.position.z += railScrollSpeed * dt;
  const toPlayer = subVec3(player.position, enemy.position);
  enemy.yaw = Math.atan2(-toPlayer.x, -toPlayer.z);
}

function updateAce(
  enemy: EnemyEntity,
  player: PlayerState,
  mode: FlightMode,
  railScrollSpeed: number,
  dt: number,
): void {
  if (mode === 'rail') {
    const hoverZ = -95 + Math.sin(enemy.aiTimer * 1.3) * 18;
    const targetX = Math.sin(enemy.aiTimer * 2.2 + enemy.aiPhase) * 26;
    const targetY = 6 + Math.cos(enemy.aiTimer * 1.7 + enemy.aiPhase) * 12;
    enemy.velocity.x = (targetX - enemy.position.x) * 3.5;
    enemy.velocity.y = (targetY - enemy.position.y) * 3.5;
    enemy.velocity.z =
      enemy.aiTimer < 9.5
        ? (hoverZ - enemy.position.z) * 2.5
        : railScrollSpeed * 0.85;
    enemy.position = addVec3(enemy.position, scaleVec3(enemy.velocity, dt));
    enemy.roll = -enemy.velocity.x * 0.04;
  } else {
    updateInterceptor(enemy, player, mode, railScrollSpeed, dt);
  }
}

function updateBossGenerator(enemy: EnemyEntity, dt: number): void {
  enemy.orbitAngle += dt * 0.42;
  const r = enemy.orbitRadius;
  enemy.position.x = enemy.anchor.x + Math.cos(enemy.orbitAngle) * r;
  enemy.position.y = enemy.anchor.y + Math.sin(enemy.orbitAngle * 2) * 9;
  enemy.position.z = enemy.anchor.z + Math.sin(enemy.orbitAngle) * r;
  enemy.yaw = -enemy.orbitAngle;
  enemy.roll += dt * 0.9;
}

function updateBossCore(enemy: EnemyEntity, dt: number): void {
  enemy.position.y = enemy.anchor.y + Math.sin(enemy.aiTimer * 0.85) * 4.5;
  enemy.yaw += dt * 0.35;
}

function tryFireEnemyWeapon(
  enemy: EnemyEntity,
  player: PlayerState,
  mode: FlightMode,
  nextId: () => number,
): Projectile[] {
  const dist = distanceVec3(enemy.position, player.position);
  if (dist > 245 || dist < 16) return [];
  if (mode === 'rail' && enemy.position.z > player.position.z - 14) return [];

  const toPlayer = normalizeVec3(subVec3(player.position, enemy.position));

  // Ace and Boss Core occasionally fire homing missiles!
  if (
    (enemy.kind === 'ace' || (enemy.kind === 'boss_core' && !enemy.invulnerable)) &&
    Math.floor(enemy.aiTimer) % 3 === 0
  ) {
    return [
      {
        id: nextId(),
        owner: 'enemy',
        kind: 'missile',
        position: { ...enemy.position },
        velocity: scaleVec3(toPlayer, 108),
        damage: 16,
        radius: 1.8,
        life: 3.4,
        maxLife: 3.4,
        targetId: null,
        reflected: false,
        trail: [{ ...enemy.position }],
      },
    ];
  }

  // Boss core fires 3-way plasma fan when exposed
  if (enemy.kind === 'boss_core' && !enemy.invulnerable) {
    const spreadAngles = [-0.14, 0, 0.14];
    return spreadAngles.map((ang) => {
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      const dir = normalizeVec3({
        x: toPlayer.x * cos - toPlayer.z * sin,
        y: toPlayer.y,
        z: toPlayer.x * sin + toPlayer.z * cos,
      });
      return {
        id: nextId(),
        owner: 'enemy',
        kind: 'plasma',
        position: { ...enemy.position },
        velocity: scaleVec3(dir, 145),
        damage: 13,
        radius: 2.0,
        life: 2.8,
        maxLife: 2.8,
        targetId: null,
        reflected: false,
        trail: [],
      };
    });
  }

  // Standard enemy plasma shot
  const speed = enemy.kind === 'turret' ? 132 : 148;
  return [
    {
      id: nextId(),
      owner: 'enemy',
      kind: 'plasma',
      position: { ...enemy.position },
      velocity: scaleVec3(toPlayer, speed),
      damage: enemy.kind === 'boss_generator' ? 12 : 9,
      radius: 1.6,
      life: 2.6,
      maxLife: 2.6,
      targetId: null,
      reflected: false,
      trail: [],
    },
  ];
}
