import type { Vec3 } from './types';

export function vec3(x = 0, y = 0, z = 0): Vec3 {
  return { x, y, z };
}

export function cloneVec3(v: Vec3): Vec3 {
  return { x: v.x, y: v.y, z: v.z };
}

export function addVec3(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

export function subVec3(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

export function scaleVec3(v: Vec3, s: number): Vec3 {
  return { x: v.x * s, y: v.y * s, z: v.z * s };
}

export function dotVec3(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

export function crossVec3(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

export function lengthSqVec3(v: Vec3): number {
  return v.x * v.x + v.y * v.y + v.z * v.z;
}

export function lengthVec3(v: Vec3): number {
  return Math.sqrt(lengthSqVec3(v));
}

export function distanceVec3(a: Vec3, b: Vec3): number {
  return lengthVec3(subVec3(a, b));
}

export function distanceSqVec3(a: Vec3, b: Vec3): number {
  return lengthSqVec3(subVec3(a, b));
}

export function normalizeVec3(v: Vec3): Vec3 {
  const len = lengthVec3(v);
  if (len <= 1e-8) {
    return { x: 0, y: 0, z: -1 };
  }
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function lerpVec3(a: Vec3, b: Vec3, t: number): Vec3 {
  return {
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    z: lerp(a.z, b.z, t),
  };
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function smoothDampFactor(lambda: number, dt: number): number {
  return 1 - Math.exp(-lambda * dt);
}

/**
 * Compute forward unit vector from yaw (Y-up, 0 = -Z) and pitch (+ = nose up).
 */
export function forwardFromYawPitch(yaw: number, pitch: number): Vec3 {
  const cosPitch = Math.cos(pitch);
  return {
    x: -Math.sin(yaw) * cosPitch,
    y: Math.sin(pitch),
    z: -Math.cos(yaw) * cosPitch,
  };
}

/**
 * Compute right unit vector in XZ plane from yaw.
 */
export function rightFromYaw(yaw: number): Vec3 {
  return {
    x: Math.cos(yaw),
    y: 0,
    z: -Math.sin(yaw),
  };
}

/**
 * Wrap angle in radians to [-PI, PI].
 */
export function wrapAngle(rad: number): number {
  let a = (rad + Math.PI) % (Math.PI * 2);
  if (a < 0) a += Math.PI * 2;
  return a - Math.PI;
}

/**
 * Shortest-angle interpolation.
 */
export function lerpAngle(a: number, b: number, t: number): number {
  const diff = wrapAngle(b - a);
  return a + diff * t;
}

/**
 * Sphere-to-sphere intersection test.
 */
export function spheresIntersect(
  posA: Vec3,
  radiusA: number,
  posB: Vec3,
  radiusB: number,
): boolean {
  const r = radiusA + radiusB;
  return distanceSqVec3(posA, posB) <= r * r;
}

/**
 * Swept segment-to-sphere intersection test (prevents fast laser tunneling).
 */
export function segmentIntersectsSphere(
  segStart: Vec3,
  segEnd: Vec3,
  center: Vec3,
  radius: number,
): boolean {
  const ab = subVec3(segEnd, segStart);
  const ac = subVec3(center, segStart);
  const abLenSq = lengthSqVec3(ab);
  if (abLenSq <= 1e-8) {
    return distanceSqVec3(segStart, center) <= radius * radius;
  }
  const t = clamp(dotVec3(ac, ab) / abLenSq, 0, 1);
  const closest = addVec3(segStart, scaleVec3(ab, t));
  return distanceSqVec3(closest, center) <= radius * radius;
}

/**
 * Compute angular cosine between forward vector and vector from origin to target.
 */
export function coneAlignment(origin: Vec3, forward: Vec3, target: Vec3): number {
  const toTarget = subVec3(target, origin);
  const len = lengthVec3(toTarget);
  if (len <= 1e-6) return 1;
  return dotVec3(normalizeVec3(forward), scaleVec3(toTarget, 1 / len));
}
