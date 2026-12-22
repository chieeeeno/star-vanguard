import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { forwardFromYawPitch } from '../core/math';
import type { GameState, Vec3 } from '../core/types';

export interface ProjectedPoint {
  x: number;
  y: number;
  visible: boolean;
  depth: number;
}

export class SceneManager {
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;

  private shakeIntensity = 0;
  private readonly cameraPos = new THREE.Vector3(0, 12, 24);
  private readonly cameraLook = new THREE.Vector3(0, 4, -80);
  private readonly tempVec = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement) {
    this.scene = new THREE.Scene();

    const width = window.innerWidth;
    const height = window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(62, width / height, 0.5, 1300);

    const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    const maxDpr = isMobile ? 1.5 : 2.0;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !isMobile,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.setSize(width, height, false);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    // Post-processing Bloom for crisp neon lasers, afterburners & explosions
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      isMobile ? 0.45 : 0.62,
      0.55,
      0.72,
    );
    this.composer.addPass(this.bloomPass);
  }

  public addCameraShake(amount: number): void {
    this.shakeIntensity = Math.min(2.8, this.shakeIntensity + amount);
  }

  public resize(width: number, height: number): void {
    if (width <= 0 || height <= 0) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    this.composer.setSize(width, height);
    this.bloomPass.setSize(width, height);
  }

  public updateCamera(state: GameState, dt: number): void {
    const p = state.player;
    const damp = 1 - Math.exp(-7.5 * dt);

    if (state.status === 'title') {
      // Heroic orbiting camera around VF-01 on title screen
      const t = performance.now() * 0.0004;
      this.camera.position.set(Math.sin(t) * 14, 7.5 + Math.sin(t * 1.4) * 1.5, Math.cos(t) * 14 + 4);
      this.camera.lookAt(0, 4, -2);
      return;
    }

    let desiredPos: THREE.Vector3;
    let desiredLook: THREE.Vector3;

    if (state.stage.mode === 'rail') {
      desiredPos = new THREE.Vector3(
        p.position.x * 0.56,
        p.position.y * 0.52 + 6.8,
        p.position.z + 23,
      );
      desiredLook = new THREE.Vector3(
        p.position.x * 0.45 + p.aimPoint.x * 0.25,
        p.position.y * 0.45 + p.aimPoint.y * 0.25,
        p.position.z - 85,
      );
    } else {
      // Dynamic Ace Combat chase camera behind fighter nose
      const fwd = forwardFromYawPitch(p.yaw, p.pitch);
      const fwdVec = new THREE.Vector3(fwd.x, fwd.y, fwd.z);
      const upVec = new THREE.Vector3(0, 1, 0);
      desiredPos = new THREE.Vector3(p.position.x, p.position.y, p.position.z)
        .addScaledVector(fwdVec, -21)
        .addScaledVector(upVec, 6.2);
      desiredLook = new THREE.Vector3(p.position.x, p.position.y, p.position.z)
        .addScaledVector(fwdVec, 65);
    }

    this.cameraPos.lerp(desiredPos, damp);
    this.cameraLook.lerp(desiredLook, 1 - Math.exp(-10 * dt));

    // Dynamic FOV boost kick
    const boostRatio = THREE.MathUtils.clamp((p.speed - 95) / 110, 0, 1);
    const targetFov = state.stage.mode === 'rail' ? 60 + boostRatio * 14 : 64 + boostRatio * 14;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 1 - Math.exp(-6 * dt));
      this.camera.updateProjectionMatrix();
    }

    // Apply decaying camera shake
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 3.8);
    const shakeX = (Math.random() - 0.5) * this.shakeIntensity;
    const shakeY = (Math.random() - 0.5) * this.shakeIntensity;

    this.camera.position.set(
      this.cameraPos.x + shakeX,
      this.cameraPos.y + shakeY,
      this.cameraPos.z,
    );
    this.camera.lookAt(this.cameraLook);

    // Subtle cockpit banking roll on camera
    if (p.barrelRollTimer <= 0) {
      this.camera.rotation.z += p.roll * 0.08;
    }
  }

  public projectToScreen(pos: Vec3): ProjectedPoint {
    this.tempVec.set(pos.x, pos.y, pos.z);
    this.tempVec.project(this.camera);

    const visible = this.tempVec.z >= -1 && this.tempVec.z <= 1;
    const x = (this.tempVec.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-this.tempVec.y * 0.5 + 0.5) * window.innerHeight;

    return { x, y, visible, depth: this.tempVec.z };
  }

  public render(): void {
    this.composer.render();
  }
}
