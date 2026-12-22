import { GAME_CONFIG } from './config';
import {
  addVec3,
  clamp,
  forwardFromYawPitch,
  lerp,
  lerpAngle,
  normalizeVec3,
  rightFromYaw,
  scaleVec3,
  smoothDampFactor,
  subVec3,
  vec3,
  wrapAngle,
} from './math';
import type {
  FlightMode,
  GameEvent,
  PlayerInput,
  PlayerState,
  Projectile,
  Vec3,
} from './types';

export function createInitialPlayerState(): PlayerState {
  return {
    position: vec3(0, 4, 0),
    velocity: vec3(0, 0, -GAME_CONFIG.player.baseRailSpeed),
    yaw: 0,
    pitch: 0,
    roll: 0,
    speed: GAME_CONFIG.player.baseRailSpeed,
    shield: GAME_CONFIG.player.maxShield,
    maxShield: GAME_CONFIG.player.maxShield,
    boostEnergy: 100,
    weaponTier: 1,
    fireCooldown: 0,
    barrelRollTimer: 0,
    barrelRollDir: 1,
    barrelRollCooldown: 0,
    invulnTimer: 0,
    aimPoint: vec3(0, 4, -140),
    outOfBoundsTurning: false,
  };
}

export function isBarrelRollActive(player: PlayerState): boolean {
  return player.barrelRollTimer > 0;
}

export function getPlayerForward(player: PlayerState, mode: FlightMode): Vec3 {
  if (mode === 'rail') {
    return normalizeVec3(subVec3(player.aimPoint, player.position));
  }
  return forwardFromYawPitch(player.yaw, player.pitch);
}

export function updatePlayer(
  player: PlayerState,
  input: PlayerInput,
  mode: FlightMode,
  dt: number,
  events: GameEvent[],
): void {
  const cfg = GAME_CONFIG.player;

  // Timers
  player.fireCooldown = Math.max(0, player.fireCooldown - dt);
  player.barrelRollCooldown = Math.max(0, player.barrelRollCooldown - dt);
  player.invulnTimer = Math.max(0, player.invulnTimer - dt);

  // Trigger barrel roll
  if (input.barrelRoll && player.barrelRollCooldown <= 0 && player.barrelRollTimer <= 0) {
    const dir: -1 | 1 =
      input.rollDirection !== 0
        ? input.rollDirection
        : input.moveX < -0.1
          ? -1
          : 1;
    player.barrelRollTimer = cfg.barrelRollDuration;
    player.barrelRollDir = dir;
    player.barrelRollCooldown = cfg.barrelRollCooldown;
    events.push({ type: 'barrel_roll', direction: dir });
  }

  // Boost / Brake speed & energy management
  const canBoost = input.boost && !input.brake && player.boostEnergy > 1;
  const canBrake = input.brake && !input.boost && player.boostEnergy > 1;

  const baseSpeed = mode === 'rail' ? cfg.baseRailSpeed : cfg.allRangeBaseSpeed;
  const boostSpeed = mode === 'rail' ? cfg.boostRailSpeed : cfg.allRangeBoostSpeed;
  const brakeSpeed = mode === 'rail' ? cfg.brakeRailSpeed : cfg.allRangeBrakeSpeed;

  let targetSpeed: number = baseSpeed;
  if (canBoost) {
    targetSpeed = boostSpeed;
    player.boostEnergy = Math.max(0, player.boostEnergy - cfg.boostDrainRate * dt);
  } else if (canBrake) {
    targetSpeed = brakeSpeed;
    player.boostEnergy = Math.max(0, player.boostEnergy - cfg.brakeDrainRate * dt);
  } else {
    player.boostEnergy = Math.min(100, player.boostEnergy + cfg.boostRegenRate * dt);
  }

  player.speed = lerp(player.speed, targetSpeed, smoothDampFactor(8, dt));

  const steerX = clamp(input.moveX, -1, 1);
  const steerY = clamp(input.moveY, -1, 1);

  if (mode === 'rail') {
    updateRailMovement(player, input, steerX, steerY, canBoost, canBrake, dt);
  } else {
    updateAllRangeMovement(player, steerX, steerY, dt);
  }

  // Barrel roll visual spin overrides standard banking roll
  if (player.barrelRollTimer > 0) {
    player.barrelRollTimer = Math.max(0, player.barrelRollTimer - dt);
    const progress = 1 - player.barrelRollTimer / cfg.barrelRollDuration;
    player.roll = player.barrelRollDir * progress * Math.PI * 2;
  }
}

function updateRailMovement(
  player: PlayerState,
  input: PlayerInput,
  steerX: number,
  steerY: number,
  isBoosting: boolean,
  isBraking: boolean,
  dt: number,
): void {
  const cfg = GAME_CONFIG.player;
  const bounds = cfg.railBounds;

  const vx = steerX * cfg.railMoveSpeedX;
  const vy = steerY * cfg.railMoveSpeedY;

  player.position.x = clamp(player.position.x + vx * dt, bounds.minX, bounds.maxX);
  player.position.y = clamp(player.position.y + vy * dt, bounds.minY, bounds.maxY);

  const targetZ = isBoosting ? bounds.minZ : isBraking ? bounds.maxZ : 0;
  player.position.z = lerp(player.position.z, targetZ, smoothDampFactor(6, dt));

  player.velocity = vec3(vx, vy, -player.speed);
  player.outOfBoundsTurning = false;

  // Aim point smoothly leads ship movement and reticle aim input
  const aimOffsetX = clamp(input.aimX, -1, 1) * 38;
  const aimOffsetY = clamp(input.aimY, -1, 1) * 24;
  const targetAimX = clamp(player.position.x * 1.18 + aimOffsetX, -56, 56);
  const targetAimY = clamp(player.position.y * 1.15 + aimOffsetY, -28, 36);
  const targetAimZ = player.position.z - 150;

  const damp = smoothDampFactor(14, dt);
  player.aimPoint = {
    x: lerp(player.aimPoint.x, targetAimX, damp),
    y: lerp(player.aimPoint.y, targetAimY, damp),
    z: targetAimZ,
  };

  // Smooth attitude tilt based on steering and aim
  const targetYaw = clamp(-steerX * 0.28 - input.aimX * 0.16, -0.45, 0.45);
  const targetPitch = clamp(steerY * 0.26 + input.aimY * 0.15, -0.4, 0.4);
  player.yaw = lerp(player.yaw, targetYaw, smoothDampFactor(10, dt));
  player.pitch = lerp(player.pitch, targetPitch, smoothDampFactor(10, dt));

  if (player.barrelRollTimer <= 0) {
    const targetRoll = -steerX * 0.72;
    player.roll = lerp(player.roll, targetRoll, smoothDampFactor(10, dt));
  }
}

function updateAllRangeMovement(
  player: PlayerState,
  steerX: number,
  steerY: number,
  dt: number,
): void {
  const cfg = GAME_CONFIG.player;

  // Check distance from arena center (boss arena is centered at 0, 26, -135)
  const center = GAME_CONFIG.stage.bossPosition;
  const dx = player.position.x - center.x;
  const dz = player.position.z - center.z;
  const horizDist = Math.hypot(dx, dz);

  if (horizDist > cfg.allRangeArenaRadius) {
    // Smooth Star Fox / Ace Combat style auto turn-back toward arena center
    player.outOfBoundsTurning = true;
    const toCenterX = center.x - player.position.x;
    const toCenterZ = center.z - player.position.z;
    const desiredYaw = Math.atan2(-toCenterX, -toCenterZ);
    player.yaw = wrapAngle(lerpAngle(player.yaw, desiredYaw, smoothDampFactor(4.5, dt)));
    player.pitch = lerp(player.pitch, 0, smoothDampFactor(4, dt));
  } else {
    player.outOfBoundsTurning = false;
    player.yaw = wrapAngle(player.yaw - steerX * cfg.allRangeYawRate * dt);
    player.pitch = clamp(
      player.pitch + steerY * cfg.allRangePitchRate * dt,
      -cfg.allRangeMaxPitch,
      cfg.allRangeMaxPitch,
    );
  }

  // Gentle auto-level pitch when no vertical input
  if (Math.abs(steerY) < 0.05 && !player.outOfBoundsTurning) {
    player.pitch = lerp(player.pitch, 0, smoothDampFactor(0.9, dt));
  }

  const fwd = forwardFromYawPitch(player.yaw, player.pitch);
  player.velocity = scaleVec3(fwd, player.speed);
  player.position = addVec3(player.position, scaleVec3(player.velocity, dt));

  // Clamp altitude cleanly with soft pitch leveling
  if (player.position.y < cfg.allRangeMinY) {
    player.position.y = cfg.allRangeMinY;
    if (player.pitch < 0) player.pitch = lerp(player.pitch, 0.1, smoothDampFactor(8, dt));
  } else if (player.position.y > cfg.allRangeMaxY) {
    player.position.y = cfg.allRangeMaxY;
    if (player.pitch > 0) player.pitch = lerp(player.pitch, -0.1, smoothDampFactor(8, dt));
  }

  // Aim point straight ahead along aircraft nose
  player.aimPoint = addVec3(player.position, scaleVec3(fwd, 160));

  if (player.barrelRollTimer <= 0) {
    const targetRoll = player.outOfBoundsTurning ? 0.95 : -steerX * 0.95;
    player.roll = lerp(player.roll, targetRoll, smoothDampFactor(8, dt));
  }
}

export function tryFirePlayerLaser(
  player: PlayerState,
  mode: FlightMode,
  nextId: () => number,
  events: GameEvent[],
): Projectile[] {
  const cfg = GAME_CONFIG.player;
  if (player.fireCooldown > 0) {
    return [];
  }

  player.fireCooldown = cfg.laserCooldown;
  const fwd = getPlayerForward(player, mode);
  const right = rightFromYaw(player.yaw);

  const offsets: number[] =
    player.weaponTier === 1
      ? [-1.6, 1.6]
      : player.weaponTier === 2
        ? [-2.1, 0, 2.1]
        : [-2.6, -0.9, 0.9, 2.6];

  const damagePerBolt =
    player.weaponTier === 1
      ? cfg.laserDamage
      : player.weaponTier === 2
        ? Math.round(cfg.laserDamage * 0.92)
        : Math.round(cfg.laserDamage * 0.85);

  const spawned: Projectile[] = offsets.map((lateral) => {
    const spawnPos = addVec3(
      addVec3(player.position, scaleVec3(right, lateral)),
      scaleVec3(fwd, 3.2),
    );
    // Slight convergence toward aim point for crisp accuracy
    const dir = normalizeVec3(subVec3(player.aimPoint, spawnPos));
    return {
      id: nextId(),
      owner: 'player',
      kind: 'laser',
      position: spawnPos,
      velocity: scaleVec3(dir, cfg.laserSpeed),
      damage: damagePerBolt,
      radius: 1.15,
      life: cfg.laserLife,
      maxLife: cfg.laserLife,
      targetId: null,
      reflected: false,
      trail: [],
    };
  });

  events.push({
    type: 'laser_fired',
    position: { ...player.position },
    tier: player.weaponTier,
  });

  return spawned;
}
