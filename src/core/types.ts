export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type FlightMode = 'rail' | 'all_range';

export type StagePhase = 1 | 2 | 3;

export type GameStatus = 'title' | 'playing' | 'paused' | 'victory' | 'gameover';

export type EnemyKind =
  | 'scout'
  | 'interceptor'
  | 'turret'
  | 'ace'
  | 'boss_generator'
  | 'boss_core';

export type RadioSpeakerId = 'overlord' | 'falcon' | 'viper' | 'boss';

export interface RadioMessage {
  id: string;
  speaker: RadioSpeakerId;
  callsign: string;
  text: string;
  duration: number;
}

export interface PlayerInput {
  /** Horizontal steer: -1 (left) to +1 (right) */
  moveX: number;
  /** Vertical steer: -1 (down) to +1 (up) */
  moveY: number;
  /** Aim offset in normalized screen space (-1..1) for rail mode reticle */
  aimX: number;
  aimY: number;
  /** Primary laser trigger */
  fire: boolean;
  /** Hold to lock targets, release to fire homing missiles */
  missileHold: boolean;
  /** Trigger barrel roll (rising edge or button press) */
  barrelRoll: boolean;
  /** Preferred roll direction (-1 left, +1 right, 0 auto) */
  rollDirection: -1 | 0 | 1;
  /** Speed boost */
  boost: boolean;
  /** Air brake */
  brake: boolean;
}

export interface PlayerState {
  position: Vec3;
  velocity: Vec3;
  /** Yaw in radians (0 = looking toward -Z) */
  yaw: number;
  /** Pitch in radians (+ = nose up) */
  pitch: number;
  /** Visual & aerodynamic bank roll in radians */
  roll: number;
  /** Current forward speed */
  speed: number;
  /** Shield HP (0..maxShield) */
  shield: number;
  maxShield: number;
  /** Boost / Brake energy gauge (0..100) */
  boostEnergy: number;
  /** Weapon power tier: 1 (Twin), 2 (Triple), 3 (Hyper Quad) */
  weaponTier: 1 | 2 | 3;
  /** Fire cooldown timer (seconds) */
  fireCooldown: number;
  /** Barrel roll active remaining time (seconds) */
  barrelRollTimer: number;
  /** Barrel roll spin direction (-1 or +1) */
  barrelRollDir: -1 | 1;
  /** Barrel roll cooldown (seconds) */
  barrelRollCooldown: number;
  /** Post-hit invulnerability timer (seconds) */
  invulnTimer: number;
  /** Current reticle world aim point */
  aimPoint: Vec3;
  /** Whether currently turning back from all-range arena boundary */
  outOfBoundsTurning: boolean;
}

export interface Projectile {
  id: number;
  owner: 'player' | 'enemy';
  kind: 'laser' | 'missile' | 'plasma';
  position: Vec3;
  velocity: Vec3;
  damage: number;
  radius: number;
  life: number;
  maxLife: number;
  targetId: number | null;
  reflected: boolean;
  /** Trail history for missile smoke rendering */
  trail: Vec3[];
}

export interface EnemyEntity {
  id: number;
  kind: EnemyKind;
  position: Vec3;
  velocity: Vec3;
  yaw: number;
  pitch: number;
  roll: number;
  hp: number;
  maxHp: number;
  radius: number;
  scoreValue: number;
  fireTimer: number;
  aiTimer: number;
  aiPhase: number;
  /** Optional anchor / orbit parameters */
  anchor: Vec3;
  orbitAngle: number;
  orbitRadius: number;
  /** Whether enemy can currently take damage (boss core is shielded until generators fall) */
  invulnerable: boolean;
  hitFlashTimer: number;
  alive: boolean;
}

export interface RingEntity {
  id: number;
  kind: 'boost' | 'shield' | 'weapon';
  position: Vec3;
  radius: number;
  collected: boolean;
  rotation: number;
}

export interface ObstacleEntity {
  id: number;
  kind: 'pillar' | 'arch' | 'asteroid';
  position: Vec3;
  scale: Vec3;
  radius: number;
  rotation: Vec3;
}

export interface LockOnState {
  charging: boolean;
  lockedIds: number[];
  maxLocks: number;
  lockCooldown: number;
  salvoCooldown: number;
}

export interface GameStats {
  score: number;
  combo: number;
  maxCombo: number;
  comboTimer: number;
  kills: number;
  shotsReflected: number;
  ringsCollected: number;
  damageTaken: number;
}

export interface StageState {
  phase: StagePhase;
  mode: FlightMode;
  /** Distance progressed in rail phases */
  railDistance: number;
  /** 0..1 progress within current phase */
  phaseProgress: number;
  /** Environment blend factor: 0 (crimson sunset canyon) -> 1 (stratosphere) -> 2 (deep orbital space) */
  environmentBlend: number;
  waveIndex: number;
  phaseTimer: number;
  bossSpawned: boolean;
  bossShieldsDown: boolean;
}

export type GameEvent =
  | { type: 'laser_fired'; position: Vec3; tier: 1 | 2 | 3 }
  | { type: 'missile_locked'; enemyId: number; count: number }
  | { type: 'missile_launched'; count: number; position: Vec3 }
  | { type: 'barrel_roll'; direction: -1 | 1 }
  | { type: 'shot_reflected'; position: Vec3 }
  | { type: 'enemy_hit'; enemyId: number; position: Vec3; shielded: boolean }
  | { type: 'enemy_destroyed'; enemyId: number; kind: EnemyKind; position: Vec3; score: number }
  | { type: 'player_hit'; damage: number; position: Vec3 }
  | { type: 'ring_collected'; kind: RingEntity['kind']; position: Vec3 }
  | { type: 'phase_changed'; phase: StagePhase; title: string }
  | { type: 'mode_changed'; mode: FlightMode }
  | { type: 'boss_shield_down'; position: Vec3 }
  | { type: 'boss_defeated'; position: Vec3 }
  | { type: 'radio_message'; message: RadioMessage }
  | { type: 'missile_warning'; active: boolean }
  | { type: 'victory'; score: number; rank: MissionRank }
  | { type: 'game_over'; score: number };

export type MissionRank = 'S' | 'A' | 'B' | 'C';

export interface GameState {
  status: GameStatus;
  time: number;
  player: PlayerState;
  stage: StageState;
  lockOn: LockOnState;
  enemies: EnemyEntity[];
  projectiles: Projectile[];
  rings: RingEntity[];
  obstacles: ObstacleEntity[];
  stats: GameStats;
  activeRadio: RadioMessage | null;
  radioTimer: number;
  missileWarning: boolean;
  nextEntityId: number;
}
