import * as THREE from 'three';
import type { EnemyKind, ObstacleEntity, RingEntity } from '../core/types';

export interface PlayerModelRefs {
  root: THREE.Group;
  leftFlame: THREE.Mesh;
  rightFlame: THREE.Mesh;
  shieldBubble: THREE.Mesh;
  tier2Pods: THREE.Group;
  tier3Pods: THREE.Group;
  leftWingTip: THREE.Object3D;
  rightWingTip: THREE.Object3D;
}

export interface BossModelRefs {
  root: THREE.Group;
  outerRing: THREE.Mesh;
  innerRing: THREE.Mesh;
  coreMesh: THREE.Mesh;
  shieldSphere: THREE.Mesh;
}

/**
 * Procedural Star Fox (Arwing) x Ace Combat stealth fighter: VF-01 VANGUARD
 */
export function createPlayerModel(): PlayerModelRefs {
  const root = new THREE.Group();

  const hullMat = new THREE.MeshStandardMaterial({
    color: 0xeaf2ff,
    metalness: 0.45,
    roughness: 0.28,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x1e6bff,
    metalness: 0.55,
    roughness: 0.25,
    emissive: 0x0a2566,
    emissiveIntensity: 0.45,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x1b2333,
    metalness: 0.72,
    roughness: 0.32,
  });
  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: 0x1ad6ff,
    metalness: 0.2,
    roughness: 0.08,
    emissive: 0x0b4c6e,
    emissiveIntensity: 0.5,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });

  // Main sleek nose & fuselage pointing toward -Z
  const noseGeo = new THREE.ConeGeometry(0.95, 4.8, 4);
  noseGeo.rotateX(-Math.PI / 2);
  noseGeo.rotateZ(Math.PI / 4);
  noseGeo.scale(1.15, 0.58, 1);
  const nose = new THREE.Mesh(noseGeo, hullMat);
  nose.position.set(0, 0, -2.1);
  root.add(nose);

  const bodyGeo = new THREE.BoxGeometry(1.7, 0.72, 3.2);
  const body = new THREE.Mesh(bodyGeo, hullMat);
  body.position.set(0, -0.05, 0.9);
  root.add(body);

  // Dorsal spine stripe
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 3.6), trimMat);
  spine.position.set(0, 0.36, 0.2);
  root.add(spine);

  // Tinted fighter canopy
  const canopyGeo = new THREE.SphereGeometry(0.68, 14, 10);
  canopyGeo.scale(0.82, 0.55, 2.2);
  const canopy = new THREE.Mesh(canopyGeo, canopyMat);
  canopy.position.set(0, 0.42, -0.55);
  root.add(canopy);

  // Swept Arwing-style main wings
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0);
  wingShape.lineTo(4.2, -1.65);
  wingShape.lineTo(3.8, -2.45);
  wingShape.lineTo(0, -1.45);
  wingShape.closePath();

  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 1,
  });
  wingGeo.rotateX(Math.PI / 2);

  const rightWing = new THREE.Mesh(wingGeo, hullMat);
  rightWing.position.set(0.65, -0.05, 0.0);
  rightWing.rotation.z = -0.1;
  root.add(rightWing);

  const leftWing = rightWing.clone();
  leftWing.scale.x = -1;
  leftWing.position.x = -0.65;
  leftWing.rotation.z = 0.1;
  root.add(leftWing);

  // Blue tactical wing trim & G-Diffuser inner fins
  const finGeo = new THREE.BoxGeometry(0.16, 1.25, 2.2);
  const leftFin = new THREE.Mesh(finGeo, trimMat);
  leftFin.position.set(-1.35, 0.45, 1.05);
  leftFin.rotation.z = 0.38;
  root.add(leftFin);

  const rightFin = new THREE.Mesh(finGeo, trimMat);
  rightFin.position.set(1.35, 0.45, 1.05);
  rightFin.rotation.z = -0.38;
  root.add(rightFin);

  // Canard foreplanes (Ace Combat style)
  const canardGeo = new THREE.BoxGeometry(1.5, 0.08, 0.55);
  const leftCanard = new THREE.Mesh(canardGeo, trimMat);
  leftCanard.position.set(-1.0, 0.0, -1.5);
  leftCanard.rotation.y = 0.35;
  root.add(leftCanard);

  const rightCanard = new THREE.Mesh(canardGeo, trimMat);
  rightCanard.position.set(1.0, 0.0, -1.5);
  rightCanard.rotation.y = -0.35;
  root.add(rightCanard);

  // Twin thrust vector nozzles
  const nozzleGeo = new THREE.CylinderGeometry(0.28, 0.38, 0.9, 10);
  nozzleGeo.rotateX(Math.PI / 2);
  const leftNozzle = new THREE.Mesh(nozzleGeo, darkMat);
  leftNozzle.position.set(-0.52, -0.04, 2.6);
  root.add(leftNozzle);

  const rightNozzle = new THREE.Mesh(nozzleGeo, darkMat);
  rightNozzle.position.set(0.52, -0.04, 2.6);
  root.add(rightNozzle);

  // Glowing afterburner flames
  const flameGeo = new THREE.ConeGeometry(0.32, 2.4, 10);
  flameGeo.rotateX(Math.PI / 2);
  flameGeo.translate(0, 0, 1.2);
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38d9ff,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const leftFlame = new THREE.Mesh(flameGeo, flameMat);
  leftFlame.position.set(-0.52, -0.04, 2.95);
  root.add(leftFlame);

  const rightFlame = new THREE.Mesh(flameGeo, flameMat);
  rightFlame.position.set(0.52, -0.04, 2.95);
  root.add(rightFlame);

  // Wingtip markers for vapor trail ribbons
  const leftWingTip = new THREE.Object3D();
  leftWingTip.position.set(-4.55, -0.35, 1.9);
  root.add(leftWingTip);

  const rightWingTip = new THREE.Object3D();
  rightWingTip.position.set(4.55, -0.35, 1.9);
  root.add(rightWingTip);

  // Weapon Tier 2 & 3 visual wing pods
  const podMat = new THREE.MeshStandardMaterial({
    color: 0xffd15c,
    emissive: 0xff8800,
    emissiveIntensity: 0.7,
    metalness: 0.6,
    roughness: 0.25,
  });

  const tier2Pods = new THREE.Group();
  const centerPod = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.8, 8).rotateX(Math.PI / 2), podMat);
  centerPod.position.set(0, -0.5, -1.2);
  tier2Pods.add(centerPod);
  tier2Pods.visible = false;
  root.add(tier2Pods);

  const tier3Pods = new THREE.Group();
  for (const side of [-1, 1]) {
    const outerPod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.13, 1.9, 8).rotateX(Math.PI / 2),
      podMat,
    );
    outerPod.position.set(side * 2.8, -0.25, 0.6);
    tier3Pods.add(outerPod);
  }
  tier3Pods.visible = false;
  root.add(tier3Pods);

  // Barrel Roll Reflect Shield Bubble
  const shieldBubble = new THREE.Mesh(
    new THREE.IcosahedronGeometry(3.8, 2),
    new THREE.MeshBasicMaterial({
      color: 0x4df3ff,
      wireframe: true,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  root.add(shieldBubble);

  return {
    root,
    leftFlame,
    rightFlame,
    shieldBubble,
    tier2Pods,
    tier3Pods,
    leftWingTip,
    rightWingTip,
  };
}

/**
 * Procedural Enemy & Boss 3D Models
 */
export function createEnemyModel(kind: EnemyKind): {
  root: THREE.Group;
  bossRefs?: BossModelRefs;
} {
  const root = new THREE.Group();

  if (kind === 'boss_core') {
    return createBossCoreModel(root);
  }

  if (kind === 'boss_generator') {
    const body = new THREE.Mesh(
      new THREE.OctahedronGeometry(4.2, 1),
      new THREE.MeshStandardMaterial({
        color: 0x2c364d,
        metalness: 0.78,
        roughness: 0.25,
      }),
    );
    root.add(body);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(5.6, 0.55, 8, 20),
      new THREE.MeshStandardMaterial({
        color: 0x00e5ff,
        emissive: 0x00c8ff,
        emissiveIntensity: 1.5,
      }),
    );
    ring.rotation.x = Math.PI / 3;
    root.add(ring);

    const core = new THREE.Mesh(
      new THREE.SphereGeometry(2.3, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0x62f5ff }),
    );
    root.add(core);
    return { root };
  }

  if (kind === 'turret') {
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 4.2, 3.0, 8),
      new THREE.MeshStandardMaterial({
        color: 0x3a404f,
        metalness: 0.65,
        roughness: 0.45,
      }),
    );
    root.add(base);

    const head = new THREE.Mesh(
      new THREE.BoxGeometry(3.0, 2.2, 3.2),
      new THREE.MeshStandardMaterial({
        color: 0x612832,
        metalness: 0.6,
        roughness: 0.35,
      }),
    );
    head.position.y = 2.0;
    root.add(head);

    const barrelMat = new THREE.MeshStandardMaterial({
      color: 0xff5a2e,
      emissive: 0xff2200,
      emissiveIntensity: 0.85,
    });
    for (const side of [-0.7, 0.7]) {
      const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.28, 4.2, 8).rotateX(Math.PI / 2),
        barrelMat,
      );
      barrel.position.set(side, 2.1, -2.0);
      root.add(barrel);
    }
    return { root };
  }

  // Fighter variants: scout, interceptor, ace
  const isAce = kind === 'ace';
  const isInterceptor = kind === 'interceptor';

  const primaryColor = isAce ? 0x161822 : isInterceptor ? 0x8f1d2c : 0x3b495e;
  const accentColor = isAce ? 0xffbf2e : isInterceptor ? 0xff4040 : 0xff7b29;

  const hullMat = new THREE.MeshStandardMaterial({
    color: primaryColor,
    metalness: 0.7,
    roughness: 0.28,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });

  const noseLen = isAce ? 6.2 : isInterceptor ? 5.0 : 4.0;
  const nose = new THREE.Mesh(
    new THREE.ConeGeometry(isAce ? 1.25 : 0.95, noseLen, 4)
      .rotateX(-Math.PI / 2)
      .rotateZ(Math.PI / 4),
    hullMat,
  );
  nose.scale.set(1.2, 0.52, 1);
  root.add(nose);

  const wingSpan = isAce ? 8.8 : isInterceptor ? 7.2 : 5.6;
  const wings = new THREE.Mesh(new THREE.BoxGeometry(wingSpan, 0.22, 1.8), hullMat);
  wings.position.set(0, 0, 0.6);
  root.add(wings);

  // Forward-swept wing tips for interceptor / ace
  if (isInterceptor || isAce) {
    for (const side of [-1, 1]) {
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 3.6), glowMat);
      tip.position.set(side * (wingSpan * 0.48), 0, -0.5);
      tip.rotation.y = side * 0.25;
      root.add(tip);
    }
  }

  // Twin tail fins for Ace
  if (isAce) {
    for (const side of [-1, 1]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.9, 2.2), glowMat);
      fin.position.set(side * 1.4, 0.85, 1.4);
      fin.rotation.z = side * -0.35;
      root.add(fin);
    }
  }

  // Glowing enemy cockpit / engine core
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.7, 10, 10), glowMat);
  core.position.set(0, 0.22, 0.9);
  root.add(core);

  return { root };
}

function createBossCoreModel(root: THREE.Group): {
  root: THREE.Group;
  bossRefs: BossModelRefs;
} {
  const armorMat = new THREE.MeshStandardMaterial({
    color: 0x20283a,
    metalness: 0.82,
    roughness: 0.26,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xff3b3b,
    emissive: 0xd91c1c,
    emissiveIntensity: 1.3,
    metalness: 0.5,
    roughness: 0.2,
  });

  // Central octagonal armored superstructure
  const hull = new THREE.Mesh(new THREE.CylinderGeometry(11, 13, 18, 8), armorMat);
  root.add(hull);

  // Heavy radial armor spires
  for (let i = 0; i < 8; i++) {
    const ang = (i * Math.PI) / 4;
    const spire = new THREE.Mesh(new THREE.BoxGeometry(3.2, 5.5, 10), armorMat);
    spire.position.set(Math.cos(ang) * 14, 0, Math.sin(ang) * 14);
    spire.rotation.y = -ang;
    root.add(spire);
  }

  // Rotating orbital armor rings
  const outerRing = new THREE.Mesh(
    new THREE.TorusGeometry(22, 1.5, 10, 32),
    armorMat,
  );
  outerRing.rotation.x = Math.PI / 2;
  root.add(outerRing);

  const innerRing = new THREE.Mesh(
    new THREE.TorusGeometry(16, 0.85, 10, 28),
    accentMat,
  );
  innerRing.rotation.x = Math.PI / 3;
  root.add(innerRing);

  // Radiant destructible reactor core
  const coreMesh = new THREE.Mesh(
    new THREE.IcosahedronGeometry(7.2, 2),
    new THREE.MeshStandardMaterial({
      color: 0xff6238,
      emissive: 0xff2b00,
      emissiveIntensity: 2.2,
      roughness: 0.15,
    }),
  );
  root.add(coreMesh);

  // Protective energy barrier while generators are alive
  const shieldSphere = new THREE.Mesh(
    new THREE.IcosahedronGeometry(16.5, 2),
    new THREE.MeshBasicMaterial({
      color: 0x00e1ff,
      wireframe: true,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  root.add(shieldSphere);

  return {
    root,
    bossRefs: { root, outerRing, innerRing, coreMesh, shieldSphere },
  };
}

export function createRingModel(kind: RingEntity['kind']): THREE.Group {
  const group = new THREE.Group();
  const color =
    kind === 'shield' ? 0x2cff9c : kind === 'weapon' ? 0xffcb38 : 0x33e0ff;

  const outer = new THREE.Mesh(
    new THREE.TorusGeometry(6.5, 0.55, 10, 28),
    new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 1.6,
      metalness: 0.4,
      roughness: 0.2,
    }),
  );
  group.add(outer);

  const inner = new THREE.Mesh(
    new THREE.TorusGeometry(5.1, 0.18, 8, 24),
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.75,
    }),
  );
  group.add(inner);

  return group;
}

export function createObstacleModel(obs: ObstacleEntity): THREE.Group {
  const group = new THREE.Group();
  if (obs.kind === 'pillar') {
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(obs.scale.x * 0.72, obs.scale.x * 1.05, obs.scale.y, 7),
      new THREE.MeshStandardMaterial({
        color: 0x6b3a2e,
        roughness: 0.85,
        metalness: 0.15,
        flatShading: true,
      }),
    );
    group.add(pillar);
  } else if (obs.kind === 'arch') {
    const beam = new THREE.Mesh(
      new THREE.BoxGeometry(obs.scale.x, obs.scale.y, obs.scale.z),
      new THREE.MeshStandardMaterial({
        color: 0x3b4254,
        metalness: 0.7,
        roughness: 0.35,
      }),
    );
    group.add(beam);

    // Warning beacon strips
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(obs.scale.x * 0.96, 0.7, obs.scale.z + 0.4),
      new THREE.MeshBasicMaterial({ color: 0xff8822 }),
    );
    strip.position.y = -obs.scale.y * 0.35;
    group.add(strip);
  } else {
    const asteroid = new THREE.Mesh(
      new THREE.DodecahedronGeometry(obs.radius, 1),
      new THREE.MeshStandardMaterial({
        color: 0x5c5b69,
        roughness: 0.9,
        metalness: 0.18,
        flatShading: true,
      }),
    );
    group.add(asteroid);
  }

  return group;
}
