import './styles/main.css';
import { SoundEngine } from './audio/soundEngine';
import { GAME_CONFIG } from './core/config';
import { GameEngine } from './core/engine';
import { RendererBridge } from './render/rendererBridge';
import { HudController } from './ui/hudController';
import { InputManager } from './ui/inputManager';

function bootstrap(): void {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  const engine = new GameEngine();
  const renderer = new RendererBridge(canvas);
  const sound = new SoundEngine();
  const hud = new HudController();

  const togglePause = () => {
    const state = engine.getState();
    if (state.status !== 'playing' && state.status !== 'paused') return;
    engine.togglePause();
    hud.showScreen(engine.getState().status);
  };

  const input = new InputManager(
    canvas,
    {
      stickZone: document.getElementById('touch-stick-zone')!,
      stickBase: document.getElementById('touch-stick-base')!,
      stickKnob: document.getElementById('touch-stick-knob')!,
      btnMissile: document.getElementById('touch-missile')!,
      btnRoll: document.getElementById('touch-roll')!,
      btnBoost: document.getElementById('touch-boost')!,
      btnBrake: document.getElementById('touch-brake')!,
    },
    togglePause,
  );

  const startMission = () => {
    sound.unlock();
    renderer.reset();
    const events = engine.startNewGame();
    sound.startBgm(1);
    renderer.processEvents(events);
    sound.handleEvents(events);
    hud.showScreen('playing');
    hud.handleEvents(events, engine.getState());
  };

  // UI Buttons
  document.getElementById('btn-start')!.addEventListener('click', startMission);
  document.getElementById('btn-retry')!.addEventListener('click', startMission);
  document.getElementById('btn-restart-pause')!.addEventListener('click', startMission);
  document.getElementById('btn-resume')!.addEventListener('click', togglePause);
  document.getElementById('btn-pause')!.addEventListener('click', togglePause);

  const btnAutoFire = document.getElementById('btn-autofire')!;
  btnAutoFire.addEventListener('click', () => {
    const active = input.toggleAutoFire();
    btnAutoFire.textContent = `AUTO: ${active ? 'ON' : 'OFF'}`;
    btnAutoFire.classList.toggle('active', active);
  });

  const btnMute = document.getElementById('btn-mute')!;
  btnMute.addEventListener('click', () => {
    sound.unlock();
    const muted = sound.toggleMute();
    btnMute.textContent = `SFX: ${muted ? 'OFF' : 'ON'}`;
    btnMute.classList.toggle('active', !muted);
  });

  // Handle viewport resize (including mobile orientation changes)
  const onResize = () => {
    renderer.sceneManager.resize(window.innerWidth, window.innerHeight);
  };
  window.addEventListener('resize', onResize);

  // Auto-pause when switching browser tabs / backgrounding mobile app
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && engine.getState().status === 'playing') {
      engine.setPaused(true);
      hud.showScreen('paused');
    }
  });

  // Fixed-timestep simulation + smooth visual interpolation loop
  let lastTime = performance.now();
  let accumulator = 0;

  const frame = (now: number) => {
    requestAnimationFrame(frame);

    const frameDt = Math.min((now - lastTime) / 1000, GAME_CONFIG.maxDeltaTime);
    lastTime = now;

    const state = engine.getState();
    if (state.status === 'playing') {
      accumulator += frameDt;
      const sampledInput = input.sample();

      while (accumulator >= GAME_CONFIG.fixedStep) {
        const events = engine.step(sampledInput, GAME_CONFIG.fixedStep);
        // Consume one-shot barrel roll edge after first fixed tick
        sampledInput.barrelRoll = false;
        if (events.length > 0) {
          renderer.processEvents(events);
          sound.handleEvents(events);
          hud.handleEvents(events, engine.getState());
        }
        accumulator -= GAME_CONFIG.fixedStep;
      }

      sound.updateWarningBeep(engine.getState().missileWarning, frameDt);
    }

    renderer.syncAndRender(engine.getState(), frameDt);
    hud.update(engine.getState(), renderer.sceneManager, frameDt);
  };

  hud.showScreen('title');
  requestAnimationFrame(frame);
}

bootstrap();
