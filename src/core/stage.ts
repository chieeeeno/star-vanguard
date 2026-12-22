import { GAME_CONFIG } from './config';
import { createEnemy } from './enemy';
import { clamp, lerp, smoothDampFactor, vec3 } from './math';
import { RADIO_SCRIPT } from './radio';
import type {
  EnemyEntity,
  GameEvent,
  ObstacleEntity,
  PlayerState,
  RadioMessage,
  RingEntity,
  StageState,
} from './types';

export function createInitialStageState(): StageState {
  return {
    phase: 1,
    mode: 'rail',
    railDistance: 0,
    phaseProgress: 0,
    environmentBlend: 0,
    waveIndex: 0,
    phaseTimer: 0,
    bossSpawned: false,
    bossShieldsDown: false,
  };
}

export interface StageStepContext {
  stage: StageState;
  player: PlayerState;
  enemies: EnemyEntity[];
  rings: RingEntity[];
  obstacles: ObstacleEntity[];
  nextId: () => number;
  events: GameEvent[];
  emitRadio: (msg: RadioMessage) => void;
}

export function updateStage(ctx: StageStepContext, dt: number): void {
  const { stage, player, rings, obstacles, events, emitRadio } = ctx;
  const stageCfg = GAME_CONFIG.stage;
  stage.phaseTimer += dt;

  // Smoothly blend sky/environment (0 = Crimson Canyon, 1 = Stratosphere, 2 = Deep Orbital Space)
  const targetEnv = stage.phase === 1 ? 0 : stage.phase === 2 ? 1 : 2;
  stage.environmentBlend = lerp(stage.environmentBlend, targetEnv, smoothDampFactor(0.9, dt));

  if (stage.mode === 'rail') {
    stage.railDistance += player.speed * dt;
    updateRailProps(rings, obstacles, player, dt);

    if (stage.phase === 1) {
      stage.phaseProgress = clamp(stage.railDistance / stageCfg.phase1Length, 0, 1);
      spawnPhase1Waves(ctx);

      if (stage.railDistance >= stageCfg.phase1Length) {
        stage.phase = 2;
        stage.waveIndex = 0;
        stage.phaseTimer = 0;
        stage.phaseProgress = 0;
        events.push({
          type: 'phase_changed',
          phase: 2,
          title: 'PHASE 2 // STRATOSPHERE ASCENT',
        });
        emitRadio(RADIO_SCRIPT.phase2_ascent!);
      }
    } else if (stage.phase === 2) {
      const p2Dist = stage.railDistance - stageCfg.phase1Length;
      stage.phaseProgress = clamp(p2Dist / stageCfg.phase2Length, 0, 1);
      spawnPhase2Waves(ctx, p2Dist);

      if (p2Dist >= stageCfg.phase2Length) {
        enterAllRangeBossPhase(ctx);
      }
    }
  } else {
    // Phase 3: All-Range Orbital Fortress Boss Battle
    updateBossPhase(ctx);
  }
}

function updateRailProps(
  rings: RingEntity[],
  obstacles: ObstacleEntity[],
  player: PlayerState,
  dt: number,
): void {
  for (const ring of rings) {
    ring.position.z += player.speed * dt;
    ring.rotation += dt * 1.8;
  }
  for (const obs of obstacles) {
    obs.position.z += player.speed * dt;
    if (obs.kind === 'asteroid') {
      obs.rotation.x += dt * 0.7;
      obs.rotation.y += dt * 0.9;
    }
  }
}

function spawnPhase1Waves(ctx: StageStepContext): void {
  const { stage, enemies, rings, obstacles, nextId, emitRadio } = ctx;
  const d = stage.railDistance;

  const waveThresholds = [260, 740, 1280, 1850, 2460, 3050, 3620];
  while (
    stage.waveIndex < waveThresholds.length &&
    d >= waveThresholds[stage.waveIndex]!
  ) {
    const idx = stage.waveIndex;
    stage.waveIndex += 1;

    switch (idx) {
      case 0:
        // Opening V-formation of 4 scouts + welcome boost ring
        for (let i = 0; i < 4; i++) {
          const offset = (i - 1.5) * 14;
          enemies.push(
            createEnemy(nextId(), {
              kind: 'scout',
              position: vec3(offset, 6 + Math.abs(offset) * 0.15, -220 - Math.abs(offset) * 1.5),
            }),
          );
        }
        rings.push({
          id: nextId(),
          kind: 'boost',
          position: vec3(0, 4, -185),
          radius: 7.5,
          collected: false,
          rotation: 0,
        });
        break;

      case 1:
        // Canyon pillars + turret ambush
        obstacles.push(
          {
            id: nextId(),
            kind: 'pillar',
            position: vec3(-18, -6, -240),
            scale: vec3(6, 26, 6),
            radius: 5.5,
            rotation: vec3(0, 0, 0),
          },
          {
            id: nextId(),
            kind: 'pillar',
            position: vec3(19, -4, -275),
            scale: vec3(6, 28, 6),
            radius: 5.5,
            rotation: vec3(0, 0, 0),
          },
        );
        enemies.push(
          createEnemy(nextId(), { kind: 'turret', position: vec3(-16, -15, -225) }),
          createEnemy(nextId(), { kind: 'turret', position: vec3(16, -15, -255) }),
          createEnemy(nextId(), { kind: 'scout', position: vec3(-8, 12, -245) }),
          createEnemy(nextId(), { kind: 'scout', position: vec3(8, 12, -260) }),
        );
        emitRadio(RADIO_SCRIPT.barrel_roll_tip!);
        break;

      case 2:
        // Weapon upgrade ring guarded by interceptors
        rings.push({
          id: nextId(),
          kind: 'weapon',
          position: vec3(10, 8, -210),
          radius: 7.5,
          collected: false,
          rotation: 0,
        });
        for (let i = 0; i < 3; i++) {
          enemies.push(
            createEnemy(nextId(), {
              kind: 'interceptor',
              position: vec3((i - 1) * 18, 10, -235 - i * 18),
            }),
          );
        }
        break;

      case 3:
        // Canyon arch gate + mixed squad
        obstacles.push({
          id: nextId(),
          kind: 'arch',
          position: vec3(0, 14, -250),
          scale: vec3(52, 6, 8),
          radius: 5.2,
          rotation: vec3(0, 0, 0),
        });
        for (let i = 0; i < 5; i++) {
          enemies.push(
            createEnemy(nextId(), {
              kind: 'scout',
              position: vec3(-24 + i * 12, -2 + (i % 2) * 10, -230 - i * 12),
            }),
          );
        }
        break;

      case 4:
        // Shield ring + flanking interceptors + turret
        rings.push({
          id: nextId(),
          kind: 'shield',
          position: vec3(-12, 3, -205),
          radius: 7.5,
          collected: false,
          rotation: 0,
        });
        enemies.push(
          createEnemy(nextId(), { kind: 'turret', position: vec3(0, -15, -240) }),
          createEnemy(nextId(), { kind: 'interceptor', position: vec3(-20, 14, -235) }),
          createEnemy(nextId(), { kind: 'interceptor', position: vec3(20, 14, -245) }),
          createEnemy(nextId(), { kind: 'scout', position: vec3(0, 18, -265) }),
        );
        break;

      case 5:
        // Heavy canyon defense line
        obstacles.push(
          {
            id: nextId(),
            kind: 'pillar',
            position: vec3(0, -6, -245),
            scale: vec3(7, 26, 7),
            radius: 6,
            rotation: vec3(0, 0, 0),
          },
        );
        for (let i = 0; i < 4; i++) {
          enemies.push(
            createEnemy(nextId(), {
              kind: 'interceptor',
              position: vec3(-22 + i * 15, 6 + (i % 2) * 8, -225 - i * 16),
            }),
          );
        }
        break;

      case 6:
        // Phase 1 finale: boost ring + sprint squad
        rings.push({
          id: nextId(),
          kind: 'boost',
          position: vec3(0, 6, -210),
          radius: 8,
          collected: false,
          rotation: 0,
        });
        for (let i = 0; i < 5; i++) {
          enemies.push(
            createEnemy(nextId(), {
              kind: 'scout',
              position: vec3((i - 2) * 13, 8, -240 - Math.abs(i - 2) * 14),
            }),
          );
        }
        break;
    }
  }
}

function spawnPhase2Waves(ctx: StageStepContext, p2Dist: number): void {
  const { stage, enemies, rings, obstacles, nextId, emitRadio } = ctx;
  const waveThresholds = [320, 920, 1580, 2240, 2950, 3620];

  while (
    stage.waveIndex < waveThresholds.length &&
    p2Dist >= waveThresholds[stage.waveIndex]!
  ) {
    const idx = stage.waveIndex;
    stage.waveIndex += 1;

    switch (idx) {
      case 0:
        // Stratosphere asteroid debris + interceptor patrol
        for (let i = 0; i < 4; i++) {
          obstacles.push({
            id: nextId(),
            kind: 'asteroid',
            position: vec3(-24 + i * 16, -6 + (i % 2) * 16, -245 - i * 24),
            scale: vec3(5.5, 5.5, 5.5),
            radius: 5.2,
            rotation: vec3(i, i * 0.5, 0),
          });
        }
        for (let i = 0; i < 4; i++) {
          enemies.push(
            createEnemy(nextId(), {
              kind: 'interceptor',
              position: vec3((i - 1.5) * 15, 10, -230 - i * 12),
            }),
          );
        }
        break;

      case 1:
        // Weapon tier 3 ring + dense formation
        rings.push({
          id: nextId(),
          kind: 'weapon',
          position: vec3(-10, 9, -205),
          radius: 7.5,
          collected: false,
          rotation: 0,
        });
        for (let i = 0; i < 6; i++) {
          enemies.push(
            createEnemy(nextId(), {
              kind: i % 2 === 0 ? 'scout' : 'interceptor',
              position: vec3(-25 + i * 10, 4 + Math.sin(i) * 10, -235 - i * 10),
            }),
          );
        }
        break;

      case 2:
        // Rival Ace ambush!
        emitRadio(RADIO_SCRIPT.ace_incoming!);
        enemies.push(
          createEnemy(nextId(), { kind: 'ace', position: vec3(0, 12, -235) }),
          createEnemy(nextId(), { kind: 'interceptor', position: vec3(-20, 8, -255) }),
          createEnemy(nextId(), { kind: 'interceptor', position: vec3(20, 8, -255) }),
        );
        break;

      case 3:
        // Asteroid corridor + shield recovery ring
        rings.push({
          id: nextId(),
          kind: 'shield',
          position: vec3(12, 4, -205),
          radius: 7.8,
          collected: false,
          rotation: 0,
        });
        for (let i = 0; i < 5; i++) {
          obstacles.push({
            id: nextId(),
            kind: 'asteroid',
            position: vec3(-26 + i * 13, 12 - (i % 3) * 12, -230 - i * 20),
            scale: vec3(6, 6, 6),
            radius: 5.5,
            rotation: vec3(i * 0.4, i * 0.8, 0),
          });
        }
        for (let i = 0; i < 4; i++) {
          enemies.push(
            createEnemy(nextId(), {
              kind: 'interceptor',
              position: vec3(-18 + i * 12, 12, -250 - i * 14),
            }),
          );
        }
        break;

      case 4:
        // Twin Ace + Scout screen
        enemies.push(
          createEnemy(nextId(), { kind: 'ace', position: vec3(-16, 12, -235) }),
          createEnemy(nextId(), { kind: 'ace', position: vec3(16, 12, -245) }),
          createEnemy(nextId(), { kind: 'scout', position: vec3(0, 4, -225) }),
        );
        break;

      case 5:
        // Final approach boost ring before Orbital Fortress
        rings.push({
          id: nextId(),
          kind: 'shield',
          position: vec3(0, 6, -205),
          radius: 8,
          collected: false,
          rotation: 0,
        });
        for (let i = 0; i < 4; i++) {
          enemies.push(
            createEnemy(nextId(), {
              kind: 'interceptor',
              position: vec3((i - 1.5) * 16, 8, -240 - i * 10),
            }),
          );
        }
        break;
    }
  }
}

export function enterAllRangeBossPhase(ctx: StageStepContext): void {
  const { stage, player, enemies, rings, obstacles, nextId, events, emitRadio } = ctx;
  const bossPos = GAME_CONFIG.stage.bossPosition;

  stage.phase = 3;
  stage.mode = 'all_range';
  stage.phaseProgress = 0;
  stage.phaseTimer = 0;
  stage.bossSpawned = true;
  stage.bossShieldsDown = false;

  // Clear leftover rail clutter for a clean dramatic arena
  rings.length = 0;
  obstacles.length = 0;
  for (const e of enemies) {
    e.alive = false;
  }

  // Position player facing the fortress cleanly
  player.position = vec3(0, 18, 25);
  player.yaw = 0;
  player.pitch = 0.05;
  player.roll = 0;
  player.speed = GAME_CONFIG.player.allRangeBaseSpeed;

  // Spawn AEGIS-01 Boss Core (invulnerable until all 4 generators are destroyed)
  enemies.push(
    createEnemy(nextId(), {
      kind: 'boss_core',
      position: { ...bossPos },
      anchor: { ...bossPos },
    }),
  );

  // Spawn 4 orbiting Shield Generators
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    const r = GAME_CONFIG.stage.bossGeneratorOrbitRadius;
    enemies.push(
      createEnemy(nextId(), {
        kind: 'boss_generator',
        position: vec3(
          bossPos.x + Math.cos(angle) * r,
          bossPos.y,
          bossPos.z + Math.sin(angle) * r,
        ),
        anchor: { ...bossPos },
        orbitAngle: angle,
        orbitRadius: r,
      }),
    );
  }

  // Spawn initial escort fighters
  for (let i = 0; i < 3; i++) {
    const ang = (i * Math.PI * 2) / 3;
    enemies.push(
      createEnemy(nextId(), {
        kind: 'interceptor',
        position: vec3(
          bossPos.x + Math.cos(ang) * 90,
          bossPos.y + 18,
          bossPos.z + Math.sin(ang) * 90,
        ),
        anchor: { ...bossPos },
        orbitAngle: ang,
        orbitRadius: 90,
      }),
    );
  }

  events.push({
    type: 'phase_changed',
    phase: 3,
    title: 'PHASE 3 // ORBITAL FORTRESS AEGIS',
  });
  events.push({ type: 'mode_changed', mode: 'all_range' });
  emitRadio(RADIO_SCRIPT.all_range_engage!);
}

function updateBossPhase(ctx: StageStepContext): void {
  const { stage, enemies, nextId, events, emitRadio } = ctx;
  const bossCore = enemies.find((e) => e.kind === 'boss_core' && e.alive);
  const aliveGenerators = enemies.filter((e) => e.kind === 'boss_generator' && e.alive);

  // Play boss taunt shortly after entering phase 3
  if (stage.phaseTimer > 5.5 && stage.waveIndex === 0) {
    stage.waveIndex = 1;
    emitRadio(RADIO_SCRIPT.boss_taunt!);
  }

  // Check if all 4 shield generators have been destroyed -> expose boss core!
  if (bossCore && aliveGenerators.length === 0 && !stage.bossShieldsDown) {
    stage.bossShieldsDown = true;
    bossCore.invulnerable = false;
    events.push({
      type: 'boss_shield_down',
      position: { ...bossCore.position },
    });
    emitRadio(RADIO_SCRIPT.boss_shields_down!);
  }

  // Periodically deploy replacement escort fighters if count drops low
  const escorts = enemies.filter(
    (e) => (e.kind === 'interceptor' || e.kind === 'scout') && e.alive,
  );
  if (bossCore && escorts.length < 2 && stage.phaseTimer > 8 && Math.floor(stage.phaseTimer) % 10 === 0 && stage.waveIndex < 12) {
    stage.waveIndex += 1;
    const bossPos = GAME_CONFIG.stage.bossPosition;
    const ang = stage.waveIndex * 1.9;
    enemies.push(
      createEnemy(nextId(), {
        kind: 'interceptor',
        position: vec3(
          bossPos.x + Math.cos(ang) * 85,
          bossPos.y + 12,
          bossPos.z + Math.sin(ang) * 85,
        ),
        anchor: { ...bossPos },
        orbitAngle: ang,
        orbitRadius: 85,
      }),
    );
  }

  // Calculate Phase 3 progress based on boss & generator HP remaining
  const totalGenMax = 4 * 190;
  const totalCoreMax = 460;
  const remainingGenHp = aliveGenerators.reduce((sum, g) => sum + g.hp, 0);
  const remainingCoreHp = bossCore ? bossCore.hp : 0;
  const totalMax = totalGenMax + totalCoreMax;
  stage.phaseProgress = clamp(1 - (remainingGenHp + remainingCoreHp) / totalMax, 0, 1);
}
