import * as THREE from 'three';
import { GAME_CONFIG } from '../core/config';
import type { GameState } from '../core/types';

export class EnvironmentSystem {
  public readonly root = new THREE.Group();

  private readonly skyMat: THREE.ShaderMaterial;
  private readonly canyonGroup = new THREE.Group();
  private readonly canyonSegments: THREE.Group[] = [];
  private readonly cloudLayers: THREE.Mesh[] = [];
  private readonly starField: THREE.Points;
  private readonly planetGroup = new THREE.Group();
  private readonly speedLines: THREE.LineSegments;
  private readonly arenaGrid: THREE.Mesh;

  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly fog: THREE.FogExp2;

  private readonly segmentLength = 260;

  constructor(scene: THREE.Scene) {
    this.fog = new THREE.FogExp2(0x3a1929, 0.0024);
    scene.fog = this.fog;

    // Lighting
    this.hemiLight = new THREE.HemisphereLight(0xffb485, 0x261736, 1.35);
    scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffcf99, 2.4);
    this.sunLight.position.set(70, 90, -140);
    scene.add(this.sunLight);

    // Subtle cool rim light for dramatic fighter silhouette
    const rimLight = new THREE.DirectionalLight(0x4cb8ff, 0.95);
    rimLight.position.set(-80, 40, 80);
    scene.add(rimLight);

    // 1. Dynamic Gradient Sky Dome (Crimson Sunset -> Stratosphere -> Deep Orbital Space)
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uEnvBlend: { value: 0.0 },
        uTime: { value: 0.0 },
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uEnvBlend;
        uniform float uTime;
        varying vec3 vWorldDir;

        void main() {
          vec3 d = normalize(vWorldDir);
          float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);

          // Phase 1: Crimson Sunset Canyon
          vec3 p1Bottom = vec3(0.32, 0.09, 0.14);
          vec3 p1Horizon = vec3(0.95, 0.42, 0.22);
          vec3 p1Top = vec3(0.11, 0.08, 0.24);
          vec3 sky1 = mix(p1Bottom, p1Horizon, smoothstep(0.28, 0.52, h));
          sky1 = mix(sky1, p1Top, smoothstep(0.50, 0.92, h));

          // Phase 2: High Stratosphere
          vec3 p2Bottom = vec3(0.08, 0.22, 0.46);
          vec3 p2Horizon = vec3(0.20, 0.58, 0.95);
          vec3 p2Top = vec3(0.02, 0.03, 0.12);
          vec3 sky2 = mix(p2Bottom, p2Horizon, smoothstep(0.28, 0.50, h));
          sky2 = mix(sky2, p2Top, smoothstep(0.48, 0.85, h));

          // Phase 3: Deep Orbital Space
          vec3 p3Bottom = vec3(0.03, 0.09, 0.20);
          vec3 p3Horizon = vec3(0.05, 0.14, 0.30);
          vec3 p3Top = vec3(0.008, 0.012, 0.04);
          vec3 sky3 = mix(p3Bottom, p3Horizon, smoothstep(0.25, 0.48, h));
          sky3 = mix(sky3, p3Top, smoothstep(0.45, 0.82, h));

          vec3 col = uEnvBlend < 1.0
            ? mix(sky1, sky2, clamp(uEnvBlend, 0.0, 1.0))
            : mix(sky2, sky3, clamp(uEnvBlend - 1.0, 0.0, 1.0));

          // Radiant Sun Disk & Corona
          vec3 sunDir = normalize(vec3(0.28, 0.22, -0.93));
          float sunDot = max(dot(d, sunDir), 0.0);
          float sunDisk = smoothstep(0.9965, 0.9992, sunDot);
          float sunHalo = pow(sunDot, 16.0) * 0.55 + pow(sunDot, 120.0) * 0.9;
          vec3 sunCol = mix(vec3(1.0, 0.72, 0.42), vec3(0.75, 0.92, 1.0), clamp(uEnvBlend * 0.5, 0.0, 1.0));
          col += sunCol * (sunHalo + sunDisk * 2.0) * (1.0 - clamp(uEnvBlend - 1.2, 0.0, 0.55));

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(780, 24, 18), this.skyMat);
    this.root.add(skyDome);

    // 2. Procedural Canyon Walls & Floor (Loops seamlessly in Phase 1 & fades in Phase 2)
    this.buildCanyonSegments();
    this.root.add(this.canyonGroup);

    // 3. Multi-layered Volumetric-Style Cloud Deck
    this.buildCloudLayers();

    // 4. Starfield (visible in Stratosphere & Orbital Space)
    this.starField = this.buildStarField();
    this.root.add(this.starField);

    // 5. Orbital Planet Curve below Arena in Phase 2/3
    this.buildPlanetBackdrop();
    this.root.add(this.planetGroup);

    // 6. 3D Hyperspeed Lines
    this.speedLines = this.buildSpeedLines();
    this.root.add(this.speedLines);

    // 7. All-Range Arena Tactical Boundary Dome
    this.arenaGrid = new THREE.Mesh(
      new THREE.SphereGeometry(GAME_CONFIG.player.allRangeArenaRadius + 20, 24, 16),
      new THREE.MeshBasicMaterial({
        color: 0x00d9ff,
        wireframe: true,
        transparent: true,
        opacity: 0.08,
        depthWrite: false,
      }),
    );
    const bp = GAME_CONFIG.stage.bossPosition;
    this.arenaGrid.position.set(bp.x, bp.y, bp.z);
    this.arenaGrid.visible = false;
    this.root.add(this.arenaGrid);

    scene.add(this.root);
  }

  private buildCanyonSegments(): void {
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x5c2e28,
      roughness: 0.9,
      metalness: 0.1,
      flatShading: true,
    });
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x261522,
      roughness: 0.65,
      metalness: 0.35,
    });
    const riverMat = new THREE.MeshBasicMaterial({
      color: 0xff6e3b,
      transparent: true,
      opacity: 0.45,
    });

    for (let s = 0; s < 3; s++) {
      const seg = new THREE.Group();

      // Canyon floor
      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(160, this.segmentLength, 12, 16),
        floorMat,
      );
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(0, -28, 0);
      seg.add(floor);

      // Sun-reflecting canyon river centerline
      const river = new THREE.Mesh(
        new THREE.PlaneGeometry(18, this.segmentLength),
        riverMat,
      );
      river.rotation.x = -Math.PI / 2;
      river.position.set(0, -27.7, 0);
      seg.add(river);

      // Left & Right Jagged Mesa Cliffs
      for (const side of [-1, 1]) {
        const cliffGeo = new THREE.PlaneGeometry(110, this.segmentLength, 8, 16);
        const pos = cliffGeo.attributes.position!;
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i);
          const y = pos.getY(i);
          const ridge = Math.sin(y * 0.05 + x * 0.11 + side) * 14 + Math.cos(y * 0.13) * 7;
          const heightBias = (side > 0 ? x + 55 : 55 - x) * 0.55;
          pos.setZ(i, ridge + heightBias);
        }
        cliffGeo.computeVertexNormals();

        const cliff = new THREE.Mesh(cliffGeo, wallMat);
        cliff.rotation.x = -Math.PI / 2;
        cliff.position.set(side * 86, -26, 0);
        seg.add(cliff);
      }

      seg.position.z = -s * this.segmentLength;
      this.canyonSegments.push(seg);
      this.canyonGroup.add(seg);
    }
  }

  private buildCloudLayers(): void {
    const cloudMat = new THREE.MeshBasicMaterial({
      color: 0xffa77a,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    for (let i = 0; i < 24; i++) {
      const w = 45 + (i % 5) * 20;
      const h = 28 + (i % 4) * 14;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), cloudMat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(
        ((i * 53) % 240) - 120,
        -19 + (i % 3) * 5,
        -((i * 41) % 480),
      );
      this.cloudLayers.push(mesh);
      this.root.add(mesh);
    }
  }

  private buildStarField(): THREE.Points {
    const count = 1600;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const r = 460 + Math.random() * 240;

      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi);
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      const tint = 0.75 + Math.random() * 0.25;
      colors[i * 3] = tint;
      colors[i * 3 + 1] = tint;
      colors[i * 3 + 2] = 1.0;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      size: 2.1,
      vertexColors: true,
      transparent: true,
      opacity: 0.1,
      depthWrite: false,
    });

    return new THREE.Points(geo, mat);
  }

  private buildPlanetBackdrop(): void {
    const planet = new THREE.Mesh(
      new THREE.SphereGeometry(280, 32, 24),
      new THREE.MeshStandardMaterial({
        color: 0x164c8f,
        emissive: 0x061d40,
        roughness: 0.75,
        metalness: 0.1,
      }),
    );
    planet.position.set(0, -345, -180);
    this.planetGroup.add(planet);

    // Atmospheric rim glow ring
    const atmo = new THREE.Mesh(
      new THREE.SphereGeometry(288, 32, 24),
      new THREE.MeshBasicMaterial({
        color: 0x3dc6ff,
        transparent: true,
        opacity: 0.18,
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    atmo.position.copy(planet.position);
    this.planetGroup.add(atmo);

    this.planetGroup.visible = false;
  }

  private buildSpeedLines(): THREE.LineSegments {
    const count = 90;
    const positions = new Float32Array(count * 6);
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = 22 + Math.random() * 55;
      const x = Math.cos(ang) * rad;
      const y = Math.sin(ang) * rad * 0.7 + 4;
      const z = -Math.random() * 260;
      positions[i * 6] = x;
      positions[i * 6 + 1] = y;
      positions[i * 6 + 2] = z;
      positions[i * 6 + 3] = x;
      positions[i * 6 + 4] = y;
      positions[i * 6 + 5] = z - 14;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0x99e8ff,
      transparent: true,
      opacity: 0.25,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    return new THREE.LineSegments(geo, mat);
  }

  public update(state: GameState, dt: number): void {
    const env = state.stage.environmentBlend;
    this.skyMat.uniforms.uEnvBlend!.value = env;
    this.skyMat.uniforms.uTime!.value = state.time;

    // Interpolate fog & lighting across the 3 phases
    const fogColor = new THREE.Color();
    if (env <= 1) {
      fogColor.lerpColors(new THREE.Color(0x3a1929), new THREE.Color(0x0b1d3d), env);
    } else {
      fogColor.lerpColors(new THREE.Color(0x0b1d3d), new THREE.Color(0x040712), env - 1);
    }
    this.fog.color.copy(fogColor);
    this.fog.density = THREE.MathUtils.lerp(0.0024, 0.0007, Math.min(1, env * 0.55));

    this.hemiLight.color.lerpColors(
      new THREE.Color(0xffb485),
      new THREE.Color(0x88c9ff),
      Math.min(1, env * 0.65),
    );
    this.sunLight.color.lerpColors(
      new THREE.Color(0xffcf99),
      new THREE.Color(0xd8f1ff),
      Math.min(1, env * 0.65),
    );

    // Canyon drops down and fades out as player ascends to stratosphere
    const canyonDrop = Math.max(0, env - 0.15) * 160;
    this.canyonGroup.position.y = -canyonDrop;
    this.canyonGroup.visible = env < 1.25;

    if (this.canyonGroup.visible && state.stage.mode === 'rail') {
      const scroll = state.player.speed * dt;
      for (const seg of this.canyonSegments) {
        seg.position.z += scroll;
        if (seg.position.z > this.segmentLength * 0.6) {
          seg.position.z -= this.segmentLength * this.canyonSegments.length;
        }
      }
    }

    // Cloud deck scroll & color shift
    const cloudOpacity = Math.max(0, 0.22 * (1 - env * 0.65));
    for (const cloud of this.cloudLayers) {
      cloud.visible = cloudOpacity > 0.01 && state.stage.mode === 'rail';
      if (!cloud.visible) continue;
      (cloud.material as THREE.MeshBasicMaterial).opacity = cloudOpacity;
      (cloud.material as THREE.MeshBasicMaterial).color.lerpColors(
        new THREE.Color(0xffa77a),
        new THREE.Color(0x9bd3ff),
        Math.min(1, env),
      );
      cloud.position.z += state.player.speed * 0.72 * dt;
      if (cloud.position.z > 60) {
        cloud.position.z -= 520;
      }
    }

    // Starfield becomes bright in Phase 2 & 3
    (this.starField.material as THREE.PointsMaterial).opacity = THREE.MathUtils.clamp(
      (env - 0.3) * 0.85,
      0.08,
      0.95,
    );
    this.starField.rotation.y += dt * 0.008;

    // Planet backdrop rises gently in stratosphere / space
    this.planetGroup.visible = env > 0.45;
    if (this.planetGroup.visible) {
      this.planetGroup.position.y = THREE.MathUtils.lerp(-180, 0, Math.min(1, (env - 0.45) * 0.9));
      this.planetGroup.rotation.y += dt * 0.015;
    }

    // Speed lines active during Rail mode & intensified during boost
    const isRail = state.stage.mode === 'rail';
    this.speedLines.visible = isRail;
    if (isRail) {
      const boostFactor = THREE.MathUtils.clamp((state.player.speed - 110) / 90, 0, 1);
      (this.speedLines.material as THREE.LineBasicMaterial).opacity = 0.14 + boostFactor * 0.42;
      const posAttr = this.speedLines.geometry.attributes.position as THREE.BufferAttribute;
      const moveZ = state.player.speed * 2.1 * dt;
      for (let i = 0; i < posAttr.count; i += 2) {
        let z0 = posAttr.getZ(i) + moveZ;
        if (z0 > 20) z0 -= 260;
        posAttr.setZ(i, z0);
        posAttr.setZ(i + 1, z0 - (12 + boostFactor * 16));
      }
      posAttr.needsUpdate = true;
    }

    // All-Range tactical boundary dome
    this.arenaGrid.visible = state.stage.mode === 'all_range';
    if (this.arenaGrid.visible) {
      this.arenaGrid.rotation.y += dt * 0.04;
      (this.arenaGrid.material as THREE.MeshBasicMaterial).opacity = state.player.outOfBoundsTurning
        ? 0.28
        : 0.06;
    }
  }
}
