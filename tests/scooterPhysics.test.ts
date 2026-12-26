import { describe, expect, it } from 'vitest';
import {
  createScooterPhysicsState,
  detectSurface,
  stepScooterPhysics,
} from '../client/src/physics/ScooterPhysics.js';
import { DISTRICT, DISTRICT_BUILDINGS } from '../shared/src/index.js';

describe('ScooterPhysics realistic simulation', () => {
  it('accelerates with torque curve and squats under throttle, then dives under braking', () => {
    const st = createScooterPhysicsState(0, -30, Math.PI);
    for (let i = 0; i < 30; i++) {
      stepScooterPhysics(st, { throttle: 1, steer: 0, drift: false, boost: false, jump: false }, 'chai_express', 1 / 60, {
        isBoosting: false,
        isRain: false,
        onOilSlick: false,
      });
    }
    expect(st.speed).toBeGreaterThan(8);
    expect(st.pitch).toBeLessThan(0); // squat backward under accel

    for (let i = 0; i < 20; i++) {
      stepScooterPhysics(st, { throttle: -1, steer: 0, drift: false, boost: false, jump: false }, 'chai_express', 1 / 60, {
        isBoosting: false,
        isRain: false,
        onOilSlick: false,
      });
    }
    expect(st.braking).toBe(true);
    expect(st.pitch).toBeGreaterThan(0); // nose dive under braking
  });

  it('detects distinct road surfaces (asphalt, cobble alley, wet rain, oil slick)', () => {
    expect(detectSurface(0, -30, false, false)).toBe('asphalt');
    expect(detectSurface(-26, -26, false, false)).toBe('cobble');
    expect(detectSurface(0, -30, true, false)).toBe('wet_rain');
    expect(detectSurface(0, -30, false, true)).toBe('oil_slick');
  });

  it('reduces acceleration grip significantly on wet rain and oil slick surfaces', () => {
    const dry = createScooterPhysicsState(0, -30, 0);
    const rain = createScooterPhysicsState(0, -30, 0);
    const oil = createScooterPhysicsState(0, -30, 0);
    for (let i = 0; i < 30; i++) {
      const inp = { throttle: 1, steer: 0, drift: false, boost: false, jump: false };
      stepScooterPhysics(dry, inp, 'chai_express', 1 / 60, { isBoosting: false, isRain: false, onOilSlick: false });
      stepScooterPhysics(rain, inp, 'chai_express', 1 / 60, { isBoosting: false, isRain: true, onOilSlick: false });
      stepScooterPhysics(oil, inp, 'chai_express', 1 / 60, { isBoosting: false, isRain: false, onOilSlick: true });
    }
    expect(dry.speed).toBeGreaterThan(rain.speed);
    expect(rain.speed).toBeGreaterThan(oil.speed);
  });

  it('launches airborne on hop/jump and compresses suspension upon landing', () => {
    const st = createScooterPhysicsState(0, -30, 0);
    st.speed = 10;
    const res = stepScooterPhysics(st, { throttle: 1, steer: 0, drift: false, boost: false, jump: true }, 'chai_express', 1 / 60, {
      isBoosting: false,
      isRain: false,
      onOilSlick: false,
    });
    expect(res.jumped).toBe(true);
    expect(st.grounded).toBe(false);
    expect(st.y).toBeGreaterThan(0);

    let landed = false;
    for (let i = 0; i < 90; i++) {
      const s = stepScooterPhysics(st, { throttle: 0, steer: 0, drift: false, boost: false, jump: false }, 'chai_express', 1 / 60, {
        isBoosting: false,
        isRain: false,
        onOilSlick: false,
      });
      if (s.landed) {
        landed = true;
        break;
      }
    }
    expect(landed).toBe(true);
    expect(st.grounded).toBe(true);
    expect(Math.abs(st.suspVel)).toBeGreaterThan(0);
  });

  it('clamps scooter inside perimeter barrier and damps speed on impact (regression)', () => {
    const st = createScooterPhysicsState(0, DISTRICT.boundsHalf - 1.2, 0);
    st.speed = 28;
    st.vx = 0;
    st.vz = 28;
    const res = stepScooterPhysics(st, { throttle: 1, steer: 0, drift: false, boost: false, jump: false }, 'mirchi_gt', 1 / 30, {
      isBoosting: false,
      isRain: false,
      onOilSlick: false,
    });
    expect(st.z).toBeLessThanOrEqual(DISTRICT.boundsHalf - 1.05);
    expect(res.crashedHard).toBe(true);
    expect(st.speed).toBeLessThan(10); // no longer stuck reading 103 KM/H!
  });

  it('pushes scooter cleanly out of building colliders', () => {
    const b = DISTRICT_BUILDINGS[0];
    const st = createScooterPhysicsState(b.x + b.w * 0.5 + 0.5, b.z, -Math.PI / 2);
    st.speed = 20;
    st.vx = -20;
    st.vz = 0;
    const res = stepScooterPhysics(st, { throttle: 1, steer: 0, drift: false, boost: false, jump: false }, 'chai_express', 1 / 30, {
      isBoosting: false,
      isRain: false,
      onOilSlick: false,
    });
    expect(st.x).toBeGreaterThanOrEqual(b.x + b.w * 0.5 + 1.01);
    expect(res.crashedHard).toBe(true);
  });
});
