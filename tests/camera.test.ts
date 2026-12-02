import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { CameraRig } from '../src/render/cameraRig';

function rig(): CameraRig {
  const r = new CameraRig(new THREE.Vector3(6, 0, 9), new THREE.Box2(new THREE.Vector2(-50, -50), new THREE.Vector2(50, 50)));
  r.resize(390, 844);
  return r;
}

describe('camera rig', () => {
  afterEach(() => vi.restoreAllMocks());

  it('fits the room to about 80 % of the screen width at start', () => {
    const r = rig();
    const corners = [
      [0, 0],
      [12, 0],
      [0, 16],
      [12, 16],
    ].map(([x, z]) => new THREE.Vector3(x, 0, z).project(r.camera).x);
    const width = (Math.max(...corners) - Math.min(...corners)) / 2;
    expect(width).toBeGreaterThan(0.7);
    expect(width).toBeLessThan(0.85);
  });

  it('looks flatter when zoomed in', () => {
    const r = rig();
    const overview = r.pitch;
    r.zoomAt(195, 422, 3);
    expect(r.pitch).toBeLessThan(overview - 0.15);
  });

  it('keeps gliding after a pan and slows down', () => {
    const r = rig();
    let now = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    r.pan(200, 400, 190, 400);
    now += 16;
    r.pan(190, 400, 170, 400);
    now += 16;
    r.pan(170, 400, 150, 400);
    const x0 = r.target.x;
    now += 200; // finger lifted
    r.tick(0.05);
    const x1 = r.target.x;
    expect(Math.abs(x1 - x0)).toBeGreaterThan(0.01);
    for (let i = 0; i < 100; i++) r.tick(0.05);
    const x2 = r.target.x;
    r.tick(0.05);
    expect(Math.abs(r.target.x - x2)).toBeLessThan(0.001);
  });

  it('follows a moving point until the player pans', () => {
    const r = rig();
    const p = new THREE.Vector3(2, 0, 3);
    r.follow(() => p);
    for (let i = 0; i < 60; i++) r.tick(0.05);
    expect(r.target.x).toBeCloseTo(2, 1);
    expect(r.target.z).toBeCloseTo(3, 1);
    r.pan(200, 400, 190, 400);
    expect(r.following).toBe(false);
  });
});
