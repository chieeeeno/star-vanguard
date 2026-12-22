export const GAME_CONFIG = {
  fixedStep: 1 / 60,
  maxDeltaTime: 0.05,

  player: {
    maxShield: 100,
    radius: 2.3,
    railBounds: {
      minX: -36,
      maxX: 36,
      minY: -17,
      maxY: 24,
      minZ: -10,
      maxZ: 8,
    },
    railMoveSpeedX: 52,
    railMoveSpeedY: 38,
    baseRailSpeed: 120,
    boostRailSpeed: 205,
    brakeRailSpeed: 72,

    allRangeBaseSpeed: 84,
    allRangeBoostSpeed: 148,
    allRangeBrakeSpeed: 46,
    allRangeYawRate: 1.85,
    allRangePitchRate: 1.45,
    allRangeMaxPitch: Math.PI * 0.38,
    allRangeArenaRadius: 235,
    allRangeMinY: -45,
    allRangeMaxY: 135,

    boostDrainRate: 34,
    brakeDrainRate: 24,
    boostRegenRate: 18,

    laserCooldown: 0.135,
    laserSpeed: 390,
    laserDamage: 16,
    laserLife: 1.25,

    barrelRollDuration: 0.48,
    barrelRollCooldown: 0.72,
    barrelRollReflectRadius: 6.2,
    invulnDuration: 0.75,
  },

  lockOn: {
    maxLocks: 6,
    acquireInterval: 0.12,
    salvoCooldown: 0.85,
    maxRangeRail: 280,
    maxRangeAllRange: 340,
    minConeCosRail: 0.72,
    minConeCosAllRange: 0.68,
    missileSpeed: 210,
    missileTurnRate: 5.8,
    missileDamage: 48,
    missileLife: 3.4,
  },

  stage: {
    phase1Length: 4200,
    phase2Length: 4400,
    bossPosition: { x: 0, y: 26, z: -135 },
    bossGeneratorOrbitRadius: 34,
  },

  combo: {
    decaySeconds: 4.5,
    maxMultiplier: 5.0,
    stepPerKill: 0.25,
  },

  rankThresholds: {
    S: 18000,
    A: 12500,
    B: 7500,
  },
} as const;
