import type { GameEvent, GameState, MissionRank } from '../core/types';
import type { SceneManager } from '../render/sceneManager';

export class HudController {
  private readonly hudEl = document.getElementById('hud')!;
  private readonly scoreEl = document.getElementById('hud-score')!;
  private readonly comboEl = document.getElementById('hud-combo')!;
  private readonly phaseEl = document.getElementById('hud-phase')!;
  private readonly modeBadgeEl = document.getElementById('hud-mode-badge')!;
  private readonly progressBarEl = document.getElementById('hud-progress-bar')!;

  private readonly bossHudEl = document.getElementById('boss-hud')!;
  private readonly bossSubEl = document.getElementById('boss-sub')!;
  private readonly bossBarEl = document.getElementById('boss-bar-inner')!;

  private readonly shieldBarEl = document.getElementById('hud-shield-bar')!;
  private readonly shieldValEl = document.getElementById('hud-shield-val')!;
  private readonly boostBarEl = document.getElementById('hud-boost-bar')!;
  private readonly boostValEl = document.getElementById('hud-boost-val')!;
  private readonly weaponTierEl = document.getElementById('hud-weapon-tier')!;
  private readonly speedValEl = document.getElementById('hud-speed-val')!;

  private readonly reticleEl = document.getElementById('reticle')!;
  private readonly reticleLockCountEl = document.getElementById('reticle-lock-count')!;
  private readonly targetMarkersEl = document.getElementById('target-markers')!;
  private readonly alertBannerEl = document.getElementById('alert-banner')!;

  private readonly radioBoxEl = document.getElementById('radio-box')!;
  private readonly radioAvatarEl = document.getElementById('radio-avatar')!;
  private readonly radioBadgeEl = document.getElementById('radio-callsign-badge')!;
  private readonly radioSpeakerEl = document.getElementById('radio-speaker')!;
  private readonly radioMessageEl = document.getElementById('radio-message')!;

  private readonly radarCanvas = document.getElementById('radar-canvas') as HTMLCanvasElement;
  private readonly radarCtx = this.radarCanvas.getContext('2d')!;

  private readonly screenTitle = document.getElementById('screen-title')!;
  private readonly screenPause = document.getElementById('screen-pause')!;
  private readonly screenResult = document.getElementById('screen-result')!;

  private readonly resultEyebrow = document.getElementById('result-eyebrow')!;
  private readonly resultTitle = document.getElementById('result-title')!;
  private readonly resultRank = document.getElementById('result-rank')!;
  private readonly resultScore = document.getElementById('result-score')!;
  private readonly resultKills = document.getElementById('result-kills')!;
  private readonly resultCombo = document.getElementById('result-combo')!;
  private readonly resultReflected = document.getElementById('result-reflected')!;
  private readonly resultRings = document.getElementById('result-rings')!;

  private alertTimer = 0;
  private markerPool: HTMLDivElement[] = [];

  public showScreen(status: GameState['status']): void {
    this.screenTitle.classList.toggle('hidden', status !== 'title');
    this.screenPause.classList.toggle('hidden', status !== 'paused');
    this.screenResult.classList.toggle('hidden', status !== 'victory' && status !== 'gameover');
    this.hudEl.classList.toggle('hidden', status === 'title');
  }

  public showResult(victory: boolean, state: GameState, rank: MissionRank): void {
    this.resultEyebrow.textContent = victory ? 'MISSION ACCOMPLISHED' : 'AIRCRAFT LOST';
    this.resultTitle.textContent = victory ? 'ORBITAL VICTORY' : 'MISSION FAILED';
    this.resultRank.textContent = victory ? rank : 'D';
    this.resultRank.dataset.rank = victory ? rank : 'D';
    this.resultScore.textContent = state.stats.score.toLocaleString();
    this.resultKills.textContent = String(state.stats.kills);
    this.resultCombo.textContent = `${state.stats.maxCombo} HIT`;
    this.resultReflected.textContent = String(state.stats.shotsReflected);
    this.resultRings.textContent = String(state.stats.ringsCollected);
    this.showScreen(victory ? 'victory' : 'gameover');
  }

  public handleEvents(events: GameEvent[], state: GameState): void {
    for (const ev of events) {
      switch (ev.type) {
        case 'phase_changed':
          this.phaseEl.textContent = ev.title;
          this.showAlert(ev.title, 'info', 2.8);
          break;
        case 'mode_changed':
          if (ev.mode === 'all_range') {
            this.showAlert('ALL-RANGE MODE ENGAGED // 360° DOGFIGHT', 'accent', 3.2);
          }
          break;
        case 'boss_shield_down':
          this.showAlert('AEGIS SHIELD DOWN // TARGET CENTRAL CORE!', 'accent', 3.4);
          break;
        case 'shot_reflected':
          this.showAlert('REFLECTED! +150', 'good', 0.9);
          break;
        case 'ring_collected': {
          const msg =
            ev.kind === 'weapon'
              ? 'WEAPON UPGRADE!'
              : ev.kind === 'shield'
                ? 'SHIELD REPAIRED +30'
                : 'BOOST FULL CHARGED';
          this.showAlert(msg, 'good', 1.3);
          break;
        }
        case 'victory':
          this.showResult(true, state, ev.rank);
          break;
        case 'game_over':
          this.showResult(false, state, 'C');
          break;
        default:
          break;
      }
    }
  }

  public showAlert(text: string, tone: 'info' | 'accent' | 'warn' | 'good', duration: number): void {
    this.alertBannerEl.textContent = text;
    this.alertBannerEl.className = `alert-banner ${tone}`;
    this.alertTimer = duration;
  }

  public update(state: GameState, sceneManager: SceneManager, dt: number): void {
    if (state.status === 'title') return;

    // Alert timer & missile warning override
    if (this.alertTimer > 0) {
      this.alertTimer = Math.max(0, this.alertTimer - dt);
      if (this.alertTimer <= 0 && !state.missileWarning) {
        this.alertBannerEl.classList.add('hidden');
      }
    } else if (state.missileWarning) {
      this.alertBannerEl.textContent = '⚠ MISSILE ALERT // BARREL ROLL TO EVADE';
      this.alertBannerEl.className = 'alert-banner warn';
    } else if (state.player.outOfBoundsTurning) {
      this.alertBannerEl.textContent = 'RETURN TO COMBAT AREA';
      this.alertBannerEl.className = 'alert-banner warn';
    } else {
      this.alertBannerEl.classList.add('hidden');
    }

    // Telemetry numbers
    this.scoreEl.textContent = String(state.stats.score).padStart(6, '0');
    if (state.stats.combo >= 2) {
      const mult = Math.min(5, 1 + (state.stats.combo - 1) * 0.25);
      this.comboEl.textContent = `${state.stats.combo} COMBO (x${mult.toFixed(2)})`;
      this.comboEl.classList.remove('hidden');
    } else {
      this.comboEl.classList.add('hidden');
    }

    // Mode & progress
    const isAllRange = state.stage.mode === 'all_range';
    this.modeBadgeEl.textContent = isAllRange ? 'ALL-RANGE 360°' : 'RAIL CORRIDOR';
    this.modeBadgeEl.className = `hud-mode-badge ${isAllRange ? 'all-range' : 'rail'}`;
    this.progressBarEl.style.width = `${Math.round(state.stage.phaseProgress * 100)}%`;

    // Shield & boost gauges
    const shieldPct = Math.round((state.player.shield / state.player.maxShield) * 100);
    this.shieldBarEl.style.width = `${shieldPct}%`;
    this.shieldBarEl.classList.toggle('low', shieldPct <= 30);
    this.shieldValEl.textContent = String(Math.ceil(state.player.shield));

    const boostPct = Math.round(state.player.boostEnergy);
    this.boostBarEl.style.width = `${boostPct}%`;
    this.boostValEl.textContent = String(boostPct);

    const tierNames: Record<1 | 2 | 3, string> = {
      1: 'TWIN LASER',
      2: 'TRIPLE LASER',
      3: 'HYPER QUAD',
    };
    this.weaponTierEl.textContent = tierNames[state.player.weaponTier];
    this.speedValEl.textContent = `SPD ${Math.round(state.player.speed)}`;

    // Boss HUD
    this.updateBossHud(state);

    // Radio box
    this.updateRadio(state);

    // 3D -> 2D Reticle & Enemy Lock-on Markers
    this.updateProjections(state, sceneManager);

    // Mini Tactical Radar
    this.renderRadar(state);
  }

  private updateBossHud(state: GameState): void {
    if (state.stage.phase !== 3) {
      this.bossHudEl.classList.add('hidden');
      return;
    }

    const core = state.enemies.find((e) => e.kind === 'boss_core' && e.alive);
    if (!core) {
      this.bossHudEl.classList.add('hidden');
      return;
    }

    this.bossHudEl.classList.remove('hidden');
    const gens = state.enemies.filter((e) => e.kind === 'boss_generator' && e.alive);
    if (gens.length > 0) {
      this.bossSubEl.textContent = `SHIELD GENERATORS REMAINING: ${gens.length} / 4`;
      const genHp = gens.reduce((sum, g) => sum + g.hp, 0);
      this.bossBarEl.style.width = `${Math.round((genHp / (4 * 190)) * 100)}%`;
      this.bossBarEl.classList.remove('exposed');
    } else {
      this.bossSubEl.textContent = 'SHIELD DOWN — DESTROY CENTRAL CORE!';
      this.bossBarEl.style.width = `${Math.round((core.hp / core.maxHp) * 100)}%`;
      this.bossBarEl.classList.add('exposed');
    }
  }

  private updateRadio(state: GameState): void {
    const radio = state.activeRadio;
    if (!radio) {
      this.radioBoxEl.classList.add('hidden');
      return;
    }

    this.radioBoxEl.classList.remove('hidden');
    this.radioBoxEl.dataset.speaker = radio.speaker;
    this.radioAvatarEl.dataset.speaker = radio.speaker;
    this.radioBadgeEl.textContent =
      radio.speaker === 'overlord'
        ? 'AWACS'
        : radio.speaker === 'falcon'
          ? 'W-2'
          : radio.speaker === 'viper'
            ? 'W-3'
            : 'AEGIS';
    this.radioSpeakerEl.textContent = radio.callsign;
    this.radioMessageEl.textContent = radio.text;
  }

  private updateProjections(state: GameState, sceneManager: SceneManager): void {
    // 1. Reticle at player's 3D aim point
    const aimProj = sceneManager.projectToScreen(state.player.aimPoint);
    if (aimProj.visible) {
      this.reticleEl.style.display = 'block';
      this.reticleEl.style.transform = `translate3d(${aimProj.x}px, ${aimProj.y}px, 0)`;
    } else {
      this.reticleEl.style.display = 'none';
    }

    const lockCount = state.lockOn.lockedIds.length;
    this.reticleEl.classList.toggle('charging', state.lockOn.charging);
    if (lockCount > 0) {
      this.reticleLockCountEl.textContent = `LOCK ${lockCount}/${state.lockOn.maxLocks}`;
      this.reticleLockCountEl.classList.remove('hidden');
    } else {
      this.reticleLockCountEl.classList.add('hidden');
    }

    // 2. Enemy target boxes & off-screen directional arrows
    const lockedSet = new Set(state.lockOn.lockedIds);
    const w = window.innerWidth;
    const h = window.innerHeight;
    let used = 0;

    for (const enemy of state.enemies) {
      if (!enemy.alive) continue;
      const proj = sceneManager.projectToScreen(enemy.position);
      const isLocked = lockedSet.has(enemy.id);
      const isBossPart = enemy.kind === 'boss_core' || enemy.kind === 'boss_generator';
      const inBounds = proj.visible && proj.x > 20 && proj.x < w - 20 && proj.y > 20 && proj.y < h - 20;

      // Show off-screen edge arrow for important enemies in all-range mode
      if (!inBounds && !(state.stage.mode === 'all_range' && (isBossPart || enemy.kind === 'ace' || isLocked))) {
        continue;
      }

      const marker = this.acquireMarker(used++);
      if (inBounds) {
        marker.className = `target-box ${isLocked ? 'locked' : ''} ${
          enemy.invulnerable ? 'shielded' : isBossPart ? 'boss' : ''
        }`;
        marker.style.transform = `translate3d(${proj.x}px, ${proj.y}px, 0)`;
        const label = isLocked
          ? 'LOCK'
          : enemy.invulnerable
            ? 'SHIELD'
            : enemy.kind === 'boss_generator'
              ? 'GEN'
              : enemy.kind === 'boss_core'
                ? 'CORE'
                : enemy.kind === 'ace'
                  ? 'ACE'
                  : '';
        marker.dataset.label = label;
      } else {
        // Clamp indicator to screen perimeter pointing toward offscreen enemy
        let dx = proj.x - w / 2;
        let dy = proj.y - h / 2;
        if (!proj.visible) {
          dx = -dx;
          dy = -dy;
        }
        const ang = Math.atan2(dy, dx);
        const pad = 42;
        const ex = Math.max(pad, Math.min(w - pad, w / 2 + Math.cos(ang) * (w * 0.45)));
        const ey = Math.max(pad, Math.min(h - pad, h / 2 + Math.sin(ang) * (h * 0.42)));
        marker.className = `target-arrow ${isBossPart ? 'boss' : ''}`;
        marker.style.transform = `translate3d(${ex}px, ${ey}px, 0) rotate(${ang + Math.PI / 2}rad)`;
        marker.dataset.label = '';
      }
    }

    // Hide unused pooled markers
    for (let i = used; i < this.markerPool.length; i++) {
      this.markerPool[i]!.style.display = 'none';
    }
  }

  private acquireMarker(index: number): HTMLDivElement {
    while (this.markerPool.length <= index) {
      const el = document.createElement('div');
      this.targetMarkersEl.appendChild(el);
      this.markerPool.push(el);
    }
    const el = this.markerPool[index]!;
    el.style.display = 'block';
    return el;
  }

  private renderRadar(state: GameState): void {
    const ctx = this.radarCtx;
    const size = this.radarCanvas.width;
    const half = size / 2;
    const scale = state.stage.mode === 'all_range' ? 0.2 : 0.22;

    ctx.clearRect(0, 0, size, size);

    // Radar background & concentric tactical rings
    ctx.fillStyle = 'rgba(4, 18, 30, 0.72)';
    ctx.beginPath();
    ctx.arc(half, half, half - 2, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(56, 224, 255, 0.28)';
    ctx.lineWidth = 1;
    for (const r of [half * 0.35, half * 0.68, half - 2]) {
      ctx.beginPath();
      ctx.arc(half, half, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Forward vision cone
    ctx.fillStyle = 'rgba(56, 224, 255, 0.08)';
    ctx.beginPath();
    ctx.moveTo(half, half);
    ctx.arc(half, half, half - 3, -Math.PI * 0.72, -Math.PI * 0.28);
    ctx.closePath();
    ctx.fill();

    const p = state.player;
    const cosY = Math.cos(p.yaw);
    const sinY = Math.sin(p.yaw);

    const projectRadar = (wx: number, wz: number): [number, number] | null => {
      const dx = wx - p.position.x;
      const dz = wz - p.position.z;
      // Rotate into player heading frame in all-range mode
      const rx = state.stage.mode === 'all_range' ? dx * cosY - dz * sinY : dx;
      const rz = state.stage.mode === 'all_range' ? dx * sinY + dz * cosY : dz;
      const px = half + rx * scale;
      const py = half + rz * scale;
      if (Math.hypot(px - half, py - half) > half - 5) return null;
      return [px, py];
    };

    // Draw rings in emerald
    ctx.fillStyle = '#38ffa0';
    for (const ring of state.rings) {
      if (ring.collected) continue;
      const pt = projectRadar(ring.position.x, ring.position.z);
      if (!pt) continue;
      ctx.fillRect(pt[0] - 2, pt[1] - 2, 4, 4);
    }

    // Draw enemies
    for (const e of state.enemies) {
      if (!e.alive) continue;
      const pt = projectRadar(e.position.x, e.position.z);
      if (!pt) continue;
      const isBoss = e.kind === 'boss_core' || e.kind === 'boss_generator';
      ctx.fillStyle = e.kind === 'boss_core' ? '#ff2a55' : isBoss ? '#00e5ff' : '#ff7733';
      ctx.beginPath();
      ctx.arc(pt[0], pt[1], e.kind === 'boss_core' ? 4.2 : isBoss ? 3.0 : 2.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player chevron at center
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(half, half - 5);
    ctx.lineTo(half - 4, half + 4);
    ctx.lineTo(half + 4, half + 4);
    ctx.closePath();
    ctx.fill();
  }
}
