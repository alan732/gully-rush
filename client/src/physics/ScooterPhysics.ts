import {
  BOOST_PADS,
  DISTRICT,
  DISTRICT_BUILDINGS,
  ROADSIDE_STALLS,
  SCOOTERS,
  SPEED_BREAKERS,
  clamp,
  distXZ,
  lerp,
  resolveCircleBuildingPush,
  wrapAngle,
  type RiderAnimState,
  type ScooterId,
} from '@gully-rush/shared';

export type SurfaceType = 'asphalt' | 'cobble' | 'wet_rain' | 'oil_slick';

export const SURFACE_FRICTION: Record<SurfaceType, { grip: number; brake: number; topMul: number; slipNoise: number }> = {
  asphalt: { grip: 1.0, brake: 1.0, topMul: 1.0, slipNoise: 0 },
  cobble: { grip: 0.86, brake: 0.9, topMul: 0.94, slipNoise: 0.04 },
  wet_rain: { grip: 0.68, brake: 0.72, topMul: 0.96, slipNoise: 0.08 },
  oil_slick: { grip: 0.28, brake: 0.35, topMul: 0.82, slipNoise: 0.65 },
};

export interface ScooterPhysicsState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number; // weight transfer nose-dive / squat
  roll: number; // cornering lean
  speed: number; // forward signed speed m/s
  steerAngle: number; // smoothed front fork angle (-1..1)
  suspOffset: number; // vertical spring-damper compression
  suspVel: number;
  wheelSpin: number; // rad
  grounded: boolean;
  braking: boolean;
  drifting: boolean;
  surface: SurfaceType;
  boostCharge: number;
  animState: RiderAnimState;
}

export interface ScooterControlInput {
  throttle: number; // -1..1
  steer: number; // -1..1
  drift: boolean;
  boost: boolean;
  jump: boolean;
}

export interface ScooterStepResult {
  crashedHard: boolean;
  hitBoostPad: boolean;
  hitBreaker: boolean;
  jumped: boolean;
  landed: boolean;
  impactSpeed: number;
  surface: SurfaceType;
}

export function detectSurface(x: number, z: number, isRain: boolean, onOilSlick: boolean): SurfaceType {
  if (onOilSlick) return 'oil_slick';
  if (isRain) return 'wet_rain';
  // Shortcut alleys occupy |x| or |z| around 26m outside main road width
  const inMainV = Math.abs(x) < 7 || Math.abs(Math.abs(x) - 52) < 7;
  const inMainH = Math.abs(z) < 7 || Math.abs(Math.abs(z) - 52) < 7;
  const inRoundabout = Math.hypot(x, z) < DISTRICT.roundaboutOuterRadius;
  if (!inMainV && !inMainH && !inRoundabout) {
    return 'cobble';
  }
  return 'asphalt';
}

export function createScooterPhysicsState(x: number, z: number, yaw: number): ScooterPhysicsState {
  return {
    x,
    y: 0,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw,
    pitch: 0,
    roll: 0,
    speed: 0,
    steerAngle: 0,
    suspOffset: 0,
    suspVel: 0,
    wheelSpin: 0,
    grounded: true,
    braking: false,
    drifting: false,
    surface: 'asphalt',
    boostCharge: 1.0,
    animState: 'riding',
  };
}

export function stepScooterPhysics(
  state: ScooterPhysicsState,
  input: ScooterControlInput,
  scooterId: ScooterId,
  dtRaw: number,
  options: {
    isBoosting: boolean;
    isRain: boolean;
    onOilSlick: boolean;
  }
): ScooterStepResult {
  const dt = clamp(dtRaw, 0.001, 0.05);
  const scooter = SCOOTERS[scooterId] ?? SCOOTERS.chai_express;
  const surface = detectSurface(state.x, state.z, options.isRain, options.onOilSlick);
  state.surface = surface;
  const sfx = SURFACE_FRICTION[surface];

  const prevSpeed = state.speed;
  const maxSpd = (scooter.maxSpeed + (options.isBoosting ? 13 : 0)) * sfx.topMul;

  // 1. Boost charge management
  if (input.boost && state.boostCharge > 0.1 && input.throttle > 0) {
    state.boostCharge = Math.max(0, state.boostCharge - dt * 0.5);
  } else {
    state.boostCharge = Math.min(1, state.boostCharge + dt * (input.drift ? 0.42 : 0.16));
  }

  // 2. Non-linear torque acceleration curve & progressive braking
  const speedRatio = clamp(Math.abs(state.speed) / Math.max(1, maxSpd), 0, 1.3);
  const torqueCurve = 1.25 - 0.68 * Math.min(speedRatio, 1); // punchy low-end, smooth top-end taper
  state.braking = false;

  if (state.grounded) {
    if (input.throttle > 0) {
      const accelBoost = options.isBoosting ? 1.48 : 1.0;
      state.speed += scooter.accel * torqueCurve * accelBoost * sfx.grip * input.throttle * dt;
    } else if (input.throttle < 0) {
      if (state.speed > 1.2) {
        state.braking = true;
        state.speed -= scooter.brakePower * sfx.brake * dt;
      } else {
        state.speed -= scooter.accel * 0.62 * sfx.grip * dt;
      }
    } else {
      // Natural engine braking & rolling resistance
      const dragRate = surface === 'cobble' ? 3.8 : surface === 'wet_rain' ? 2.4 : 2.9;
      state.speed *= Math.exp(-dragRate * dt);
      if (Math.abs(state.speed) < 0.18) state.speed = 0;
    }
  } else {
    // Minimal air drag
    state.speed *= Math.exp(-0.25 * dt);
  }

  state.speed = clamp(state.speed, -scooter.reverseSpeed, maxSpd);

  // 3. Speed-dependent steering & drift slip angle
  state.steerAngle = lerp(state.steerAngle, input.steer, 1 - Math.exp(-13 * dt));
  const absSpd = Math.abs(state.speed);
  const lowSpeedRamp = clamp(absSpd / 6.5, 0.22, 1.0);
  const highSpeedDamp = 1.0 - clamp((absSpd - 16) / 36, 0, 0.28);
  const reverseFlip = state.speed >= -0.2 ? 1 : -1;
  const isDrifting =
    state.grounded && (input.drift || surface === 'oil_slick') && absSpd > 7.5 && Math.abs(input.steer) > 0.05;
  state.drifting = isDrifting;

  let turnRate = scooter.turnRate * lowSpeedRamp * highSpeedDamp * (isDrifting ? 1.42 : 1.0);
  if (surface === 'oil_slick' && absSpd > 5) {
    // Slippery wobble on ghee slick!
    turnRate *= 1.3;
    state.yaw = wrapAngle(state.yaw + (Math.sin(state.wheelSpin * 0.3) * 1.4) * dt);
  }
  state.yaw = wrapAngle(state.yaw + state.steerAngle * turnRate * reverseFlip * dt);

  // 4. Velocity vector blending (tire grip vs drift slide)
  const targetVx = Math.sin(state.yaw) * state.speed;
  const targetVz = Math.cos(state.yaw) * state.speed;
  const lateralGripBase = isDrifting ? scooter.driftGrip * 4.2 : 14.0;
  const alpha = 1 - Math.exp(-lateralGripBase * sfx.grip * dt);
  state.vx = lerp(state.vx, targetVx, alpha);
  state.vz = lerp(state.vz, targetVz, alpha);

  // 5. Weight transfer (pitch dive on brake, squat on accel) & lean roll
  const accelDelta = (state.speed - prevSpeed) / dt;
  const targetPitch = clamp(-accelDelta * 0.0085, -0.17, 0.14); // negative = squat up, positive = nose dive
  state.pitch = lerp(state.pitch, state.grounded ? targetPitch : -0.08, 1 - Math.exp(-9 * dt));

  const lateralG = state.steerAngle * clamp(absSpd / 18, 0, 1.3);
  const targetRoll = -lateralG * (isDrifting ? 0.44 : 0.28);
  state.roll = lerp(state.roll, targetRoll, 1 - Math.exp(-11 * dt));

  // Wheel rotation
  state.wheelSpin += (state.speed / 0.265) * dt;

  // 6. Jump / hop & gravity & spring-damper suspension
  let jumped = false;
  let landed = false;
  if (input.jump && state.grounded && absSpd > 2) {
    state.vy = 6.6;
    state.grounded = false;
    state.suspVel -= 1.8; // extension
    jumped = true;
  }

  let groundY = 0;
  let hitBreaker = false;
  for (const sb of SPEED_BREAKERS) {
    if (Math.abs(state.x - sb.x) < sb.w * 0.5 && Math.abs(state.z - sb.z) < sb.d * 0.5) {
      groundY = 0.22;
      if (state.grounded && absSpd > 11) {
        hitBreaker = true;
        state.vy = Math.max(state.vy, Math.min(4.8, absSpd * 0.16));
        state.grounded = false;
        state.suspVel += 2.6;
      }
    }
  }

  if (!state.grounded || state.y > groundY) {
    state.vy -= 19.5 * dt;
    state.y += state.vy * dt;
    if (state.y <= groundY) {
      state.y = groundY;
      if (!state.grounded) {
        landed = true;
        state.suspVel = clamp(-state.vy * 0.32, 0.3, 2.5); // landing squash compression
      }
      state.vy = 0;
      state.grounded = true;
    }
  } else {
    state.y = lerp(state.y, groundY, 1 - Math.exp(-18 * dt));
    // Subtle cobble road chatter into suspension
    if (surface === 'cobble' && absSpd > 4) {
      state.suspVel += (Math.sin(state.wheelSpin * 2.2) * 0.35) * dt * 10;
    }
  }

  // Spring-damper equation for vertical body suspension
  const kSpring = 110;
  const cDamp = 14;
  const suspForce = -kSpring * state.suspOffset - cDamp * state.suspVel;
  state.suspVel += suspForce * dt;
  state.suspOffset = clamp(state.suspOffset + state.suspVel * dt, -0.14, 0.12);

  // 7. Horizontal movement & solid collision pushback
  const maxB = DISTRICT.boundsHalf - 1.05;
  let nx = state.x + state.vx * dt;
  let nz = state.z + state.vz * dt;
  let crashedHard = false;
  let impactSpeed = 0;

  if (nx < -maxB || nx > maxB) {
    impactSpeed = Math.max(impactSpeed, Math.abs(state.vx));
    nx = clamp(nx, -maxB, maxB);
    state.vx = -state.vx * 0.25;
    state.speed *= 0.22;
    if (impactSpeed > 11) crashedHard = true;
  }
  if (nz < -maxB || nz > maxB) {
    impactSpeed = Math.max(impactSpeed, Math.abs(state.vz));
    nz = clamp(nz, -maxB, maxB);
    state.vz = -state.vz * 0.25;
    state.speed *= 0.22;
    if (impactSpeed > 11) crashedHard = true;
  }

  // Building collisions
  for (const b of DISTRICT_BUILDINGS) {
    const hit = resolveCircleBuildingPush(nx, nz, 1.02, b);
    if (hit.hit) {
      nx = hit.x;
      nz = hit.z;
      const vn = state.vx * hit.nx + state.vz * hit.nz;
      if (vn < 0) {
        impactSpeed = Math.max(impactSpeed, Math.abs(vn));
        state.vx -= hit.nx * vn * 1.32;
        state.vz -= hit.nz * vn * 1.32;
        state.speed *= 0.42;
        if (Math.abs(vn) > 12) crashedHard = true;
      }
    }
  }

  // Roundabout island plinth collision
  const rDist = distXZ(nx, nz, 0, 0);
  const minRound = DISTRICT.roundaboutInnerRadius + 1.02;
  if (rDist < minRound && rDist > 0.01) {
    const nxDir = nx / rDist;
    const nzDir = nz / rDist;
    nx = nxDir * minRound;
    nz = nzDir * minRound;
    const vn = state.vx * nxDir + state.vz * nzDir;
    if (vn < 0) {
      impactSpeed = Math.max(impactSpeed, Math.abs(vn));
      state.vx -= nxDir * vn * 1.3;
      state.vz -= nzDir * vn * 1.3;
      state.speed *= 0.48;
      if (Math.abs(vn) > 12) crashedHard = true;
    }
  }

  // Roadside stalls
  for (const s of ROADSIDE_STALLS) {
    const sd = distXZ(nx, nz, s.x, s.z);
    const minStall = 2.25;
    if (sd < minStall && sd > 0.01) {
      nx = s.x + ((nx - s.x) / sd) * minStall;
      nz = s.z + ((nz - s.z) / sd) * minStall;
      state.speed *= 0.45;
    }
  }

  // Boost pads
  let hitBoostPad = false;
  for (const bp of BOOST_PADS) {
    if (Math.abs(nx - bp.x) < bp.w * 0.55 && Math.abs(nz - bp.z) < bp.d * 0.55 && state.grounded) {
      hitBoostPad = true;
      state.speed = Math.max(state.speed, maxSpd);
    }
  }

  state.x = nx;
  state.z = nz;
  state.animState = isDrifting ? 'drifting' : 'riding';

  return { crashedHard, hitBoostPad, hitBreaker, jumped, landed, impactSpeed, surface };
}
