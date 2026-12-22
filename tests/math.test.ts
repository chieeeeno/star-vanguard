import { describe, expect, it } from 'vitest';
import {
  addVec3,
  clamp,
  coneAlignment,
  distanceVec3,
  forwardFromYawPitch,
  lerpAngle,
  normalizeVec3,
  segmentIntersectsSphere,
  spheresIntersect,
  subVec3,
  vec3,
  wrapAngle,
} from '../src/core/math';

describe('math utilities', () => {
  it('performs basic 3D vector arithmetic and normalization', () => {
    const a = vec3(3, 4, 0);
    const b = vec3(1, -2, 5);
    expect(addVec3(a, b)).toEqual({ x: 4, y: 2, z: 5 });
    expect(subVec3(a, b)).toEqual({ x: 2, y: 6, z: -5 });
    expect(distanceVec3(vec3(0, 0, 0), a)).toBeCloseTo(5, 5);

    const n = normalizeVec3(a);
    expect(n.x).toBeCloseTo(0.6, 5);
    expect(n.y).toBeCloseTo(0.8, 5);
    expect(n.z).toBeCloseTo(0, 5);

    // Zero vector falls back safely to -Z forward
    expect(normalizeVec3(vec3(0, 0, 0))).toEqual({ x: 0, y: 0, z: -1 });
  });

  it('computes forward vector from yaw and pitch', () => {
    const straight = forwardFromYawPitch(0, 0);
    expect(straight.x).toBeCloseTo(0, 5);
    expect(straight.y).toBeCloseTo(0, 5);
    expect(straight.z).toBeCloseTo(-1, 5);

    const left90 = forwardFromYawPitch(Math.PI / 2, 0);
    expect(left90.x).toBeCloseTo(-1, 5);
    expect(left90.z).toBeCloseTo(0, 5);

    const up45 = forwardFromYawPitch(0, Math.PI / 4);
    expect(up45.y).toBeCloseTo(Math.SQRT1_2, 5);
    expect(up45.z).toBeCloseTo(-Math.SQRT1_2, 5);
  });

  it('wraps angles and interpolates across the PI/-PI boundary', () => {
    expect(wrapAngle(Math.PI * 1.5)).toBeCloseTo(-Math.PI / 2, 5);
    expect(wrapAngle(-Math.PI * 1.5)).toBeCloseTo(Math.PI / 2, 5);

    const interp = lerpAngle(Math.PI - 0.1, -Math.PI + 0.1, 0.5);
    expect(Math.abs(wrapAngle(interp))).toBeCloseTo(Math.PI, 4);
  });

  it('detects sphere and swept segment-sphere intersections accurately', () => {
    expect(spheresIntersect(vec3(0, 0, 0), 2, vec3(3.5, 0, 0), 2)).toBe(true);
    expect(spheresIntersect(vec3(0, 0, 0), 2, vec3(5, 0, 0), 2)).toBe(false);

    // Fast laser passing straight through a target sphere without tunneling
    expect(
      segmentIntersectsSphere(vec3(0, 0, 10), vec3(0, 0, -50), vec3(0, 0, -20), 2),
    ).toBe(true);
    expect(
      segmentIntersectsSphere(vec3(0, 0, 10), vec3(0, 0, -50), vec3(5, 0, -20), 2),
    ).toBe(false);
  });

  it('computes cone alignment and clamp', () => {
    expect(coneAlignment(vec3(0, 0, 0), vec3(0, 0, -1), vec3(0, 0, -100))).toBeCloseTo(1, 5);
    expect(coneAlignment(vec3(0, 0, 0), vec3(0, 0, -1), vec3(100, 0, 0))).toBeCloseTo(0, 5);
    expect(clamp(12, -5, 10)).toBe(10);
    expect(clamp(-12, -5, 10)).toBe(-5);
  });
});
