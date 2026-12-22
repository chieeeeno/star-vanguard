import * as THREE from 'three';
import type { Vec3 } from '../core/types';

interface Particle {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
}

interface Shockwave {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
}

export class EffectsSystem {
  private readonly group = new THREE.Group();
  private readonly particles: Particle[] = [];
  private readonly shockwaves: Shockwave[] = [];

  private readonly sparkGeo = new THREE.OctahedronGeometry(0.65, 0);
  private readonly ringGeo = new THREE.RingGeometry(0.8, 1.25, 24);

  // Wingtip vapor trail lines (Ace Combat aesthetic)
  private readonly maxVaporPoints = 22;
  private readonly leftVaporPoints: THREE.Vector3[] = [];
  private readonly rightVaporPoints: THREE.Vector3[] = [];
  private readonly leftVaporLine: THREE.Line;
  private readonly rightVaporLine: THREE.Line;

  constructor(scene: THREE.Scene) {
    scene.add(this.group);

    const vaporMat = new THREE.LineBasicMaterial({
      color: 0xd8f5ff,
      transparent: true,
      opacity: 0.38,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.leftVaporLine = new THREE.Line(new THREE.BufferGeometry(), vaporMat);
    this.rightVaporLine = new THREE.Line(new THREE.BufferGeometry(), vaporMat);
    this.leftVaporLine.frustumCulled = false;
    this.rightVaporLine.frustumCulled = false;
    this.group.add(this.leftVaporLine, this.rightVaporLine);
  }

  public spawnExplosion(pos: Vec3, scale = 1.0, primaryColor = 0xff7722): void {
    const count = Math.min(28, Math.round(14 * scale));

    // Bright flash core
    this.spawnParticle(
      pos,
      new THREE.Vector3(0, 0, 0),
      0xffffff,
      0.24 * scale,
      2.2 * scale,
      6.5 * scale,
    );

    // Expanding shockwave ring
    const ringMat = new THREE.MeshBasicMaterial({
      color: primaryColor,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.ringGeo, ringMat);
    ring.position.set(pos.x, pos.y, pos.z);
    ring.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, 0);
    this.group.add(ring);
    this.shockwaves.push({
      mesh: ring,
      life: 0.42 * Math.sqrt(scale),
      maxLife: 0.42 * Math.sqrt(scale),
      maxScale: 9.5 * scale,
    });

    // High-energy sparks & fireballs
    for (let i = 0; i < count; i++) {
      const dir = new THREE.Vector3(
        Math.random() - 0.5,
        Math.random() - 0.5,
        Math.random() - 0.5,
      ).normalize();
      const spd = (18 + Math.random() * 44) * Math.sqrt(scale);
      const col = i % 3 === 0 ? 0xffee88 : i % 3 === 1 ? primaryColor : 0xff2200;
      this.spawnParticle(
        pos,
        dir.multiplyScalar(spd),
        col,
        0.38 + Math.random() * 0.42,
        (0.7 + Math.random() * 1.1) * scale,
        0.05,
      );
    }
  }

  public spawnHitSparks(pos: Vec3, shielded: boolean): void {
    const col = shielded ? 0x22eeff : 0xffcc55;
    for (let i = 0; i < 6; i++) {
      const dir = new THREE.Vector3(
        Math.random() - 0.5,
        Math.random() - 0.5,
        Math.random() - 0.5,
      ).normalize();
      this.spawnParticle(pos, dir.multiplyScalar(28), col, 0.22, 0.75, 0.05);
    }
  }

  public spawnReflectBurst(pos: Vec3): void {
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x4df3ff,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.ringGeo, ringMat);
    ring.position.set(pos.x, pos.y, pos.z);
    this.group.add(ring);
    this.shockwaves.push({
      mesh: ring,
      life: 0.28,
      maxLife: 0.28,
      maxScale: 7.5,
    });
  }

  private spawnParticle(
    pos: Vec3,
    velocity: THREE.Vector3,
    color: number,
    maxLife: number,
    startScale: number,
    endScale: number,
  ): void {
    if (this.particles.length > 260) {
      const oldest = this.particles.shift()!;
      this.group.remove(oldest.mesh);
      (oldest.mesh.material as THREE.Material).dispose();
    }

    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.sparkGeo, mat);
    mesh.position.set(pos.x, pos.y, pos.z);
    mesh.scale.setScalar(startScale);
    this.group.add(mesh);

    this.particles.push({
      mesh,
      velocity,
      life: maxLife,
      maxLife,
      startScale,
      endScale,
    });
  }

  public updateWingtipVapor(
    leftWorld: THREE.Vector3,
    rightWorld: THREE.Vector3,
    isRail: boolean,
    railScrollSpeed: number,
    dt: number,
  ): void {
    if (isRail) {
      const dz = railScrollSpeed * dt;
      for (const p of this.leftVaporPoints) p.z += dz;
      for (const p of this.rightVaporPoints) p.z += dz;
    }

    this.leftVaporPoints.push(leftWorld.clone());
    this.rightVaporPoints.push(rightWorld.clone());

    if (this.leftVaporPoints.length > this.maxVaporPoints) {
      this.leftVaporPoints.shift();
      this.rightVaporPoints.shift();
    }

    this.leftVaporLine.geometry.setFromPoints(this.leftVaporPoints);
    this.rightVaporLine.geometry.setFromPoints(this.rightVaporPoints);
  }

  public clearTrails(): void {
    this.leftVaporPoints.length = 0;
    this.rightVaporPoints.length = 0;
    this.leftVaporLine.geometry.setFromPoints([]);
    this.rightVaporLine.geometry.setFromPoints([]);
  }

  public update(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]!;
      p.life -= dt;
      if (p.life <= 0) {
        this.group.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      const t = 1 - p.life / p.maxLife;
      p.mesh.position.addScaledVector(p.velocity, dt);
      p.velocity.multiplyScalar(0.95);
      p.mesh.scale.setScalar(THREE.MathUtils.lerp(p.startScale, p.endScale, t));
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - t;
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i]!;
      sw.life -= dt;
      if (sw.life <= 0) {
        this.group.remove(sw.mesh);
        (sw.mesh.material as THREE.Material).dispose();
        this.shockwaves.splice(i, 1);
        continue;
      }
      const t = 1 - sw.life / sw.maxLife;
      sw.mesh.scale.setScalar(1 + t * sw.maxScale);
      (sw.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.85;
    }
  }
}
