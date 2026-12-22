import { GAME_CONFIG } from './config';
import { updateEnemies } from './enemy';
import { createInitialLockOnState, updateHomingMissile, updateLockOn } from './lockon';
import {
  addVec3,
  distanceVec3,
  normalizeVec3,
  scaleVec3,
  segmentIntersectsSphere,
  spheresIntersect,
  subVec3,
} from './math';
import {
  createInitialPlayerState,
  isBarrelRollActive,
  tryFirePlayerLaser,
  updatePlayer,
} from './player';
import { RADIO_SCRIPT } from './radio';
import { createInitialStageState, enterAllRangeBossPhase, updateStage } from './stage';
import type {
  EnemyEntity,
  GameEvent,
  GameState,
  MissionRank,
  PlayerInput,
  RadioMessage,
} from './types';

export function createNeutralInput(): PlayerInput {
  return {
    moveX: 0,
    moveY: 0,
    aimX: 0,
    aimY: 0,
    fire: false,
    missileHold: false,
    barrelRoll: false,
    rollDirection: 0,
    boost: false,
    brake: false,
  };
}

export function calculateMissionRank(score: number, damageTaken: number): MissionRank {
  const effectiveScore = score - damageTaken * 15;
  if (effectiveScore >= GAME_CONFIG.rankThresholds.S) return 'S';
  if (effectiveScore >= GAME_CONFIG.rankThresholds.A) return 'A';
  if (effectiveScore >= GAME_CONFIG.rankThresholds.B) return 'B';
  return 'C';
}

export class GameEngine {
  private state: GameState;
  private boundaryRadioCooldown = 0;

  constructor() {
    this.state = this.createFreshState('title');
  }

  private createFreshState(status: GameState['status']): GameState {
    return {
      status,
      time: 0,
      player: createInitialPlayerState(),
      stage: createInitialStageState(),
      lockOn: createInitialLockOnState(),
      enemies: [],
      projectiles: [],
      rings: [],
      obstacles: [],
      stats: {
        score: 0,
        combo: 0,
        maxCombo: 0,
        comboTimer: 0,
        kills: 0,
        shotsReflected: 0,
        ringsCollected: 0,
        damageTaken: 0,
      },
      activeRadio: null,
      radioTimer: 0,
      missileWarning: false,
      nextEntityId: 1,
    };
  }

  public getState(): GameState {
    return this.state;
  }

  public allocateId = (): number => {
    const id = this.state.nextEntityId;
    this.state.nextEntityId += 1;
    return id;
  };

  public startNewGame(): GameEvent[] {
    this.state = this.createFreshState('playing');
    this.boundaryRadioCooldown = 0;
    const events: GameEvent[] = [];
    events.push({
      type: 'phase_changed',
      phase: 1,
      title: 'PHASE 1 // CRIMSON CANYON',
    });
    this.emitRadio(RADIO_SCRIPT.mission_start!, events);
    return events;
  }

  public togglePause(): void {
    if (this.state.status === 'playing') {
      this.state.status = 'paused';
    } else if (this.state.status === 'paused') {
      this.state.status = 'playing';
    }
  }

  public setPaused(paused: boolean): void {
    if (paused && this.state.status === 'playing') {
      this.state.status = 'paused';
    } else if (!paused && this.state.status === 'paused') {
      this.state.status = 'playing';
    }
  }

  /** Helper for testing or debug jump directly to Phase 3 All-Range Boss */
  public jumpToBossPhase(): GameEvent[] {
    const events: GameEvent[] = [];
    enterAllRangeBossPhase({
      stage: this.state.stage,
      player: this.state.player,
      enemies: this.state.enemies,
      rings: this.state.rings,
      obstacles: this.state.obstacles,
      nextId: this.allocateId,
      events,
      emitRadio: (msg) => this.emitRadio(msg, events),
    });
    this.state.enemies = this.state.enemies.filter((e) => e.alive);
    return events;
  }

  private emitRadio(msg: RadioMessage, events: GameEvent[]): void {
    this.state.activeRadio = msg;
    this.state.radioTimer = msg.duration;
    events.push({ type: 'radio_message', message: msg });
  }

  public step(input: PlayerInput, rawDt: number): GameEvent[] {
    if (this.state.status !== 'playing') {
      return [];
    }

    const dt = Math.min(Math.max(rawDt, 0), GAME_CONFIG.maxDeltaTime);
    if (dt <= 0) return [];

    const events: GameEvent[] = [];
    const s = this.state;
    s.time += dt;
    this.boundaryRadioCooldown = Math.max(0, this.boundaryRadioCooldown - dt);

    // Radio timer decay
    if (s.radioTimer > 0) {
      s.radioTimer = Math.max(0, s.radioTimer - dt);
      if (s.radioTimer <= 0) {
        s.activeRadio = null;
      }
    }

    // Combo decay
    if (s.stats.combo > 0) {
      s.stats.comboTimer -= dt;
      if (s.stats.comboTimer <= 0) {
        s.stats.combo = 0;
      }
    }

    // 1. Update player flight & barrel roll
    updatePlayer(s.player, input, s.stage.mode, dt, events);

    if (s.player.outOfBoundsTurning && this.boundaryRadioCooldown <= 0) {
      this.emitRadio(RADIO_SCRIPT.boundary_warning!, events);
      this.boundaryRadioCooldown = 7;
    }

    // 2. Player weapons (laser & multi-lock homing missiles)
    if (input.fire) {
      const lasers = tryFirePlayerLaser(s.player, s.stage.mode, this.allocateId, events);
      if (lasers.length > 0) {
        s.projectiles.push(...lasers);
      }
    }

    const missiles = updateLockOn(
      s.lockOn,
      s.player,
      s.enemies,
      s.stage.mode,
      input.missileHold,
      dt,
      this.allocateId,
      events,
    );
    if (missiles.length > 0) {
      s.projectiles.push(...missiles);
    }

    // 3. Stage progression, waves & boss logic
    updateStage(
      {
        stage: s.stage,
        player: s.player,
        enemies: s.enemies,
        rings: s.rings,
        obstacles: s.obstacles,
        nextId: this.allocateId,
        events,
        emitRadio: (msg) => this.emitRadio(msg, events),
      },
      dt,
    );

    // 4. Update enemies & enemy firing
    const enemyShots = updateEnemies(
      s.enemies,
      s.player,
      s.stage.mode,
      s.player.speed,
      dt,
      this.allocateId,
    );
    if (enemyShots.length > 0) {
      s.projectiles.push(...enemyShots);
    }

    // 5. Update projectiles & collisions
    this.updateProjectilesAndCollisions(dt, events);

    // 6. Check ring collection & obstacle / enemy body collisions
    this.checkRingsAndObstacles(events);

    // 7. Missile warning detection
    const incomingMissile = s.projectiles.some(
      (p) =>
        p.owner === 'enemy' &&
        p.kind === 'missile' &&
        distanceVec3(p.position, s.player.position) < 165,
    );
    if (incomingMissile !== s.missileWarning) {
      s.missileWarning = incomingMissile;
      events.push({ type: 'missile_warning', active: incomingMissile });
    }

    // 8. Cleanup dead entities
    s.enemies = s.enemies.filter((e) => e.alive);
    s.rings = s.rings.filter((r) => !r.collected && r.position.z < s.player.position.z + 25);
    s.obstacles = s.obstacles.filter((o) => o.position.z < s.player.position.z + 35);

    // 9. Check Victory / Game Over
    if (s.player.shield <= 0 && s.status === 'playing') {
      s.player.shield = 0;
      s.status = 'gameover';
      events.push({ type: 'game_over', score: s.stats.score });
    }

    return events;
  }

  private updateProjectilesAndCollisions(dt: number, events: GameEvent[]): void {
    const s = this.state;
    const surviving = [];

    for (const proj of s.projectiles) {
      proj.life -= dt;
      if (proj.life <= 0) continue;

      if (proj.kind === 'missile') {
        updateHomingMissile(proj, s.enemies, s.player, dt);
      }

      const prevPos = { ...proj.position };
      proj.position = addVec3(proj.position, scaleVec3(proj.velocity, dt));

      let consumed = false;

      if (proj.owner === 'player') {
        for (const enemy of s.enemies) {
          if (!enemy.alive) continue;
          const hitRadius = enemy.radius + proj.radius;
          if (segmentIntersectsSphere(prevPos, proj.position, enemy.position, hitRadius)) {
            consumed = true;
            this.damageEnemy(enemy, proj.damage, proj.position, events);
            break;
          }
        }
      } else {
        // Enemy projectile vs Player
        const barrelRolling = isBarrelRollActive(s.player);
        const checkRadius = barrelRolling
          ? GAME_CONFIG.player.barrelRollReflectRadius
          : GAME_CONFIG.player.radius + proj.radius;

        if (segmentIntersectsSphere(prevPos, proj.position, s.player.position, checkRadius)) {
          if (barrelRolling) {
            // Reflect enemy shot back as player projectile!
            proj.owner = 'player';
            proj.reflected = true;
            proj.damage = Math.max(proj.damage * 2.5, 32);
            proj.life = 1.8;
            proj.velocity = scaleVec3(normalizeVec3(proj.velocity), -280);
            s.stats.shotsReflected += 1;
            s.stats.score += 150;
            events.push({ type: 'shot_reflected', position: { ...proj.position } });
          } else {
            consumed = true;
            this.damagePlayer(proj.damage, proj.position, events);
          }
        }
      }

      if (!consumed) {
        surviving.push(proj);
      }
    }

    s.projectiles = surviving;
  }

  private damageEnemy(
    enemy: EnemyEntity,
    damage: number,
    hitPos: { x: number; y: number; z: number },
    events: GameEvent[],
  ): void {
    const s = this.state;
    enemy.hitFlashTimer = 0.1;

    if (enemy.invulnerable) {
      events.push({
        type: 'enemy_hit',
        enemyId: enemy.id,
        position: { ...hitPos },
        shielded: true,
      });
      return;
    }

    enemy.hp -= damage;
    events.push({
      type: 'enemy_hit',
      enemyId: enemy.id,
      position: { ...hitPos },
      shielded: false,
    });

    if (enemy.hp <= 0) {
      enemy.hp = 0;
      enemy.alive = false;
      s.stats.kills += 1;
      s.stats.combo += 1;
      s.stats.maxCombo = Math.max(s.stats.maxCombo, s.stats.combo);
      s.stats.comboTimer = GAME_CONFIG.combo.decaySeconds;

      const mult = Math.min(
        GAME_CONFIG.combo.maxMultiplier,
        1 + (s.stats.combo - 1) * GAME_CONFIG.combo.stepPerKill,
      );
      const awarded = Math.round(enemy.scoreValue * mult);
      s.stats.score += awarded;

      events.push({
        type: 'enemy_destroyed',
        enemyId: enemy.id,
        kind: enemy.kind,
        position: { ...enemy.position },
        score: awarded,
      });

      if (enemy.kind === 'boss_core') {
        s.stage.phaseProgress = 1;
        // Destroy all remaining enemies on victory
        for (const other of s.enemies) {
          other.alive = false;
        }
        s.status = 'victory';
        const rank = calculateMissionRank(s.stats.score, s.stats.damageTaken);
        events.push({ type: 'boss_defeated', position: { ...enemy.position } });
        this.emitRadio(RADIO_SCRIPT.mission_clear!, events);
        events.push({ type: 'victory', score: s.stats.score, rank });
      }
    }
  }

  private damagePlayer(
    damage: number,
    hitPos: { x: number; y: number; z: number },
    events: GameEvent[],
  ): void {
    const s = this.state;
    if (s.player.invulnTimer > 0) return;

    s.player.shield = Math.max(0, s.player.shield - damage);
    s.player.invulnTimer = GAME_CONFIG.player.invulnDuration;
    s.stats.damageTaken += damage;
    s.stats.combo = 0;

    events.push({
      type: 'player_hit',
      damage,
      position: { ...hitPos },
    });
  }

  private checkRingsAndObstacles(events: GameEvent[]): void {
    const s = this.state;
    const pRadius = GAME_CONFIG.player.radius;

    // Collect rings
    for (const ring of s.rings) {
      if (ring.collected) continue;
      if (spheresIntersect(s.player.position, pRadius + 1.5, ring.position, ring.radius)) {
        ring.collected = true;
        s.stats.ringsCollected += 1;
        s.stats.score += 500;
        if (ring.kind === 'shield') {
          s.player.shield = Math.min(s.player.maxShield, s.player.shield + 30);
        } else if (ring.kind === 'boost') {
          s.player.boostEnergy = 100;
        } else if (ring.kind === 'weapon') {
          if (s.player.weaponTier < 3) {
            s.player.weaponTier = (s.player.weaponTier + 1) as 1 | 2 | 3;
          } else {
            s.stats.score += 1000;
          }
        }
        events.push({
          type: 'ring_collected',
          kind: ring.kind,
          position: { ...ring.position },
        });
      }
    }

    // Obstacle collisions
    for (const obs of s.obstacles) {
      let hit = false;
      if (obs.kind === 'pillar') {
        const horiz = Math.hypot(
          s.player.position.x - obs.position.x,
          s.player.position.z - obs.position.z,
        );
        const withinY =
          s.player.position.y >= obs.position.y - obs.scale.y * 0.5 &&
          s.player.position.y <= obs.position.y + obs.scale.y * 0.5;
        hit = horiz < obs.radius + pRadius && withinY;
      } else if (obs.kind === 'arch') {
        const withinX = Math.abs(s.player.position.x - obs.position.x) < obs.scale.x * 0.5;
        const withinY = Math.abs(s.player.position.y - obs.position.y) < obs.scale.y * 0.5 + pRadius;
        const withinZ = Math.abs(s.player.position.z - obs.position.z) < obs.scale.z * 0.5 + pRadius;
        hit = withinX && withinY && withinZ;
      } else {
        hit = spheresIntersect(s.player.position, pRadius, obs.position, obs.radius);
      }

      if (hit) {
        this.damagePlayer(18, obs.position, events);
      }
    }

    // Direct enemy collision
    for (const enemy of s.enemies) {
      if (!enemy.alive) continue;
      if (spheresIntersect(s.player.position, pRadius, enemy.position, enemy.radius)) {
        this.damagePlayer(20, enemy.position, events);
        if (enemy.kind !== 'boss_core' && enemy.kind !== 'boss_generator') {
          this.damageEnemy(enemy, 45, enemy.position, events);
        } else {
          // Bounce player away from huge boss hull
          const pushDir = normalizeVec3(subVec3(s.player.position, enemy.position));
          s.player.position = addVec3(s.player.position, scaleVec3(pushDir, 12));
        }
      }
    }
  }
}
