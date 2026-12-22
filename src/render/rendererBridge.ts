import * as THREE from 'three';
import type { GameEvent, GameState } from '../core/types';
import { EffectsSystem } from './effects';
import { EnvironmentSystem } from './environment';
import {
  type BossModelRefs,
  createEnemyModel,
  createObstacleModel,
  createPlayerModel,
  createRingModel,
  type PlayerModelRefs,
} from './models';
import { SceneManager } from './sceneManager';

interface ProjectileVisual {
  mesh: THREE.Mesh;
  trailLine?: THREE.Line;
}

export class RendererBridge {
  public readonly sceneManager: SceneManager;
  private readonly env: EnvironmentSystem;
  private readonly effects: EffectsSystem;
  private readonly playerRefs: PlayerModelRefs;

  private readonly enemyMeshes = new Map<
    number,
    { root: THREE.Group; bossRefs?: BossModelRefs }
  >();
  private readonly projectileVisuals = new Map<number, ProjectileVisual>();
  private readonly ringMeshes = new Map<number, THREE.Group>();
  private readonly obstacleMeshes = new Map<number, THREE.Group>();
  private readonly tetherLines: THREE.Line[] = [];

  // Shared geometries & materials for projectiles (zero GC spikes)
  private readonly playerLaserGeo = new THREE.CylinderGeometry(0.18, 0.18, 7.5, 6).rotateX(
    Math.PI / 2,
  );
  private readonly enemyPlasmaGeo = new THREE.SphereGeometry(1.15, 8, 8);
  private readonly missileGeo = new THREE.ConeGeometry(0.45, 3.2, 6).rotateX(-Math.PI / 2);

  private readonly playerLaserMat = new THREE.MeshBasicMaterial({ color: 0x3ef7ff });
  private readonly reflectedLaserMat = new THREE.MeshBasicMaterial({ color: 0x80ff80 });
  private readonly enemyPlasmaMat = new THREE.MeshBasicMaterial({ color: 0xff4422 });
  private readonly playerMissileMat = new THREE.MeshBasicMaterial({ color: 0xffe46b });
  private readonly enemyMissileMat = new THREE.MeshBasicMaterial({ color: 0xff2266 });
  private readonly smokeTrailMat = new THREE.LineBasicMaterial({
    color: 0xe6f2ff,
    transparent: true,
    opacity: 0.65,
  });
  private readonly enemySmokeTrailMat = new THREE.LineBasicMaterial({
    color: 0xff6688,
    transparent: true,
    opacity: 0.65,
  });

  private readonly tempLeftTip = new THREE.Vector3();
  private readonly tempRightTip = new THREE.Vector3();
  private readonly tempForward = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement) {
    this.sceneManager = new SceneManager(canvas);
    this.env = new EnvironmentSystem(this.sceneManager.scene);
    this.effects = new EffectsSystem(this.sceneManager.scene);
    this.playerRefs = createPlayerModel();
    this.sceneManager.scene.add(this.playerRefs.root);

    // Pre-create 4 energy beam tethers linking Boss Generators to AEGIS Core
    const tetherMat = new THREE.LineBasicMaterial({
      color: 0x00eeff,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
    });
    for (let i = 0; i < 4; i++) {
      const line = new THREE.Line(new THREE.BufferGeometry(), tetherMat);
      line.visible = false;
      line.frustumCulled = false;
      this.tetherLines.push(line);
      this.sceneManager.scene.add(line);
    }
  }

  public reset(): void {
    this.effects.clearTrails();
  }

  public processEvents(events: GameEvent[]): void {
    for (const ev of events) {
      switch (ev.type) {
        case 'enemy_hit':
          this.effects.spawnHitSparks(ev.position, ev.shielded);
          break;
        case 'enemy_destroyed': {
          const scale =
            ev.kind === 'boss_core'
              ? 3.8
              : ev.kind === 'boss_generator'
                ? 2.2
                : ev.kind === 'ace'
                  ? 1.6
                  : 1.05;
          const color = ev.kind === 'boss_generator' ? 0x00e5ff : 0xff7722;
          this.effects.spawnExplosion(ev.position, scale, color);
          if (scale >= 1.6) {
            this.sceneManager.addCameraShake(scale * 0.45);
          }
          break;
        }
        case 'boss_shield_down':
          this.effects.spawnExplosion(ev.position, 2.8, 0x00f0ff);
          this.sceneManager.addCameraShake(1.6);
          break;
        case 'boss_defeated':
          this.effects.spawnExplosion(ev.position, 4.2, 0xffaa22);
          this.sceneManager.addCameraShake(2.4);
          break;
        case 'player_hit':
          this.effects.spawnHitSparks(ev.position, false);
          this.sceneManager.addCameraShake(1.35);
          break;
        case 'shot_reflected':
          this.effects.spawnReflectBurst(ev.position);
          break;
        case 'mode_changed':
          this.effects.clearTrails();
          this.sceneManager.addCameraShake(0.6);
          break;
        default:
          break;
      }
    }
  }

  public syncAndRender(state: GameState, dt: number): void {
    this.syncPlayer(state, dt);
    this.syncEnemies(state, dt);
    this.syncProjectiles(state);
    this.syncRings(state);
    this.syncObstacles(state);

    this.env.update(state, dt);
    this.effects.update(dt);
    this.sceneManager.updateCamera(state, dt);
    this.sceneManager.render();
  }

  private syncPlayer(state: GameState, dt: number): void {
    const p = state.player;
    const root = this.playerRefs.root;

    root.position.set(p.position.x, p.position.y, p.position.z);
    root.rotation.order = 'YXZ';
    root.rotation.set(p.pitch, p.yaw, p.roll);

    // Invulnerability flicker after damage
    root.visible = p.invulnTimer <= 0 || Math.floor(state.time * 24) % 2 === 0;

    // Afterburner flame length reacts to speed & boost
    const speedFactor = THREE.MathUtils.clamp((p.speed - 65) / 130, 0.25, 1.8);
    const flicker = 0.88 + Math.sin(state.time * 52) * 0.14;
    this.playerRefs.leftFlame.scale.set(1, 1, speedFactor * flicker);
    this.playerRefs.rightFlame.scale.set(1, 1, speedFactor * flicker);

    // Barrel roll reflective shield visual
    const shieldMat = this.playerRefs.shieldBubble.material as THREE.MeshBasicMaterial;
    if (p.barrelRollTimer > 0) {
      shieldMat.opacity = 0.55;
      this.playerRefs.shieldBubble.rotation.y += dt * 12;
      this.playerRefs.shieldBubble.rotation.x += dt * 8;
    } else {
      shieldMat.opacity = Math.max(0, shieldMat.opacity - dt * 4);
    }

    // Visual weapon tier wing pods
    this.playerRefs.tier2Pods.visible = p.weaponTier >= 2;
    this.playerRefs.tier3Pods.visible = p.weaponTier >= 3;

    // Update wingtip vapor trails during active gameplay
    if (state.status === 'playing') {
      root.updateMatrixWorld();
      this.playerRefs.leftWingTip.getWorldPosition(this.tempLeftTip);
      this.playerRefs.rightWingTip.getWorldPosition(this.tempRightTip);
      this.effects.updateWingtipVapor(
        this.tempLeftTip,
        this.tempRightTip,
        state.stage.mode === 'rail',
        p.speed,
        dt,
      );
    }
  }

  private syncEnemies(state: GameState, dt: number): void {
    const activeIds = new Set<number>();
    let bossCorePos: THREE.Vector3 | null = null;
    const generatorPositions: THREE.Vector3[] = [];

    for (const enemy of state.enemies) {
      if (!enemy.alive) continue;
      activeIds.add(enemy.id);

      let entry = this.enemyMeshes.get(enemy.id);
      if (!entry) {
        entry = createEnemyModel(enemy.kind);
        this.sceneManager.scene.add(entry.root);
        this.enemyMeshes.set(enemy.id, entry);
      }

      entry.root.position.set(enemy.position.x, enemy.position.y, enemy.position.z);
      entry.root.rotation.order = 'YXZ';
      entry.root.rotation.set(enemy.pitch, enemy.yaw, enemy.roll);

      // Hit flash scale punch
      const flashScale = enemy.hitFlashTimer > 0 ? 1.09 : 1.0;
      entry.root.scale.setScalar(flashScale);

      if (entry.bossRefs) {
        entry.bossRefs.outerRing.rotation.z += dt * 0.45;
        entry.bossRefs.innerRing.rotation.y -= dt * 1.1;
        entry.bossRefs.coreMesh.rotation.y += dt * 1.5;
        entry.bossRefs.shieldSphere.visible = enemy.invulnerable;
        if (enemy.invulnerable) {
          entry.bossRefs.shieldSphere.rotation.y -= dt * 0.6;
        }
        bossCorePos = entry.root.position;
      }

      if (enemy.kind === 'boss_generator') {
        generatorPositions.push(entry.root.position);
      }
    }

    // Update glowing energy tethers between shield generators and boss core
    for (let i = 0; i < this.tetherLines.length; i++) {
      const line = this.tetherLines[i]!;
      const genPos = generatorPositions[i];
      if (bossCorePos && genPos) {
        line.visible = true;
        line.geometry.setFromPoints([genPos, bossCorePos]);
      } else {
        line.visible = false;
      }
    }

    // Remove meshes for destroyed enemies
    for (const [id, entry] of this.enemyMeshes.entries()) {
      if (!activeIds.has(id)) {
        this.sceneManager.scene.remove(entry.root);
        this.enemyMeshes.delete(id);
      }
    }
  }

  private syncProjectiles(state: GameState): void {
    const activeIds = new Set<number>();

    for (const proj of state.projectiles) {
      activeIds.add(proj.id);
      let visual = this.projectileVisuals.get(proj.id);

      if (!visual) {
        let mesh: THREE.Mesh;
        let trailLine: THREE.Line | undefined;

        if (proj.kind === 'missile') {
          mesh = new THREE.Mesh(
            this.missileGeo,
            proj.owner === 'player' ? this.playerMissileMat : this.enemyMissileMat,
          );
          trailLine = new THREE.Line(
            new THREE.BufferGeometry(),
            proj.owner === 'player' ? this.smokeTrailMat : this.enemySmokeTrailMat,
          );
          trailLine.frustumCulled = false;
          this.sceneManager.scene.add(trailLine);
        } else if (proj.owner === 'player') {
          mesh = new THREE.Mesh(this.playerLaserGeo, this.playerLaserMat);
        } else {
          mesh = new THREE.Mesh(this.enemyPlasmaGeo, this.enemyPlasmaMat);
        }

        this.sceneManager.scene.add(mesh);
        visual = { mesh, trailLine };
        this.projectileVisuals.set(proj.id, visual);
      }

      if (proj.reflected && visual.mesh.material !== this.reflectedLaserMat) {
        visual.mesh.material = this.reflectedLaserMat;
      }

      visual.mesh.position.set(proj.position.x, proj.position.y, proj.position.z);

      // Orient laser/missile along velocity vector
      if (proj.kind === 'laser' || proj.kind === 'missile') {
        this.tempForward.set(
          proj.position.x + proj.velocity.x,
          proj.position.y + proj.velocity.y,
          proj.position.z + proj.velocity.z,
        );
        visual.mesh.lookAt(this.tempForward);
      }

      // Update missile smoke trail
      if (visual.trailLine && proj.trail.length > 1) {
        const pts = proj.trail.map((pt) => new THREE.Vector3(pt.x, pt.y, pt.z));
        pts.push(new THREE.Vector3(proj.position.x, proj.position.y, proj.position.z));
        visual.trailLine.geometry.setFromPoints(pts);
      }
    }

    // Cleanup expired projectiles
    for (const [id, visual] of this.projectileVisuals.entries()) {
      if (!activeIds.has(id)) {
        this.sceneManager.scene.remove(visual.mesh);
        if (visual.trailLine) {
          this.sceneManager.scene.remove(visual.trailLine);
          visual.trailLine.geometry.dispose();
        }
        this.projectileVisuals.delete(id);
      }
    }
  }

  private syncRings(state: GameState): void {
    const activeIds = new Set<number>();
    for (const ring of state.rings) {
      if (ring.collected) continue;
      activeIds.add(ring.id);
      let mesh = this.ringMeshes.get(ring.id);
      if (!mesh) {
        mesh = createRingModel(ring.kind);
        this.sceneManager.scene.add(mesh);
        this.ringMeshes.set(ring.id, mesh);
      }
      mesh.position.set(ring.position.x, ring.position.y, ring.position.z);
      mesh.rotation.z = ring.rotation;
    }

    for (const [id, mesh] of this.ringMeshes.entries()) {
      if (!activeIds.has(id)) {
        this.sceneManager.scene.remove(mesh);
        this.ringMeshes.delete(id);
      }
    }
  }

  private syncObstacles(state: GameState): void {
    const activeIds = new Set<number>();
    for (const obs of state.obstacles) {
      activeIds.add(obs.id);
      let mesh = this.obstacleMeshes.get(obs.id);
      if (!mesh) {
        mesh = createObstacleModel(obs);
        this.sceneManager.scene.add(mesh);
        this.obstacleMeshes.set(obs.id, mesh);
      }
      mesh.position.set(obs.position.x, obs.position.y, obs.position.z);
      mesh.rotation.set(obs.rotation.x, obs.rotation.y, obs.rotation.z);
    }

    for (const [id, mesh] of this.obstacleMeshes.entries()) {
      if (!activeIds.has(id)) {
        this.sceneManager.scene.remove(mesh);
        this.obstacleMeshes.delete(id);
      }
    }
  }
}
