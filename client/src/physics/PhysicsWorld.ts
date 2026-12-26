import RAPIER from '@dimforge/rapier3d-compat';
import {
  DESTRUCTIBLE_PROPS,
  DISTRICT,
  DISTRICT_BUILDINGS,
  ROADSIDE_STALLS,
  type DestructiblePropDef,
} from '@gully-rush/shared';
import { logger } from '../core/Logger';

export interface DynamicPropBody {
  def: DestructiblePropDef;
  body: RAPIER.RigidBody;
}

export interface TrafficCollider {
  id: string;
  body: RAPIER.RigidBody;
  halfW: number;
  halfH: number;
  halfD: number;
}

export class PhysicsWorld {
  public world!: RAPIER.World;
  public propBodies: DynamicPropBody[] = [];
  public trafficBodies = new Map<string, TrafficCollider>();
  private initialized = false;

  async init(): Promise<void> {
    if (this.initialized) return;
    await RAPIER.init();
    this.world = new RAPIER.World({ x: 0, y: -18, z: 0 });
    this.buildStaticDistrictColliders();
    this.buildDynamicProps();
    this.initialized = true;
    logger.info('Physics', `Rapier 3D initialized with ${this.propBodies.length} dynamic props`);
  }

  private buildStaticDistrictColliders() {
    // Ground plane slab
    const groundDesc = RAPIER.ColliderDesc.cuboid(120, 0.5, 120).setTranslation(0, -0.5, 0);
    this.world.createCollider(groundDesc);

    // Buildings
    for (const b of DISTRICT_BUILDINGS) {
      const col = RAPIER.ColliderDesc.cuboid(b.w * 0.5, b.h * 0.5, b.d * 0.5).setTranslation(
        b.x,
        b.h * 0.5,
        b.z
      );
      this.world.createCollider(col);
    }

    // Central roundabout plinth
    const islandCol = RAPIER.ColliderDesc.cylinder(1.2, DISTRICT.roundaboutInnerRadius).setTranslation(
      0,
      1.2,
      0
    );
    this.world.createCollider(islandCol);

    // Roadside stalls
    for (const s of ROADSIDE_STALLS) {
      const col = RAPIER.ColliderDesc.cuboid(s.w * 0.5, 1.4, s.d * 0.5)
        .setTranslation(s.x, 1.4, s.z)
        .setRotation({
          x: 0,
          y: Math.sin(s.rotY * 0.5),
          z: 0,
          w: Math.cos(s.rotY * 0.5),
        });
      this.world.createCollider(col);
    }

    // Playable boundary walls
    const half = DISTRICT.boundsHalf + 1.0;
    const wallH = 3.0;
    const wallDefs = [
      { x: 0, z: -half, hw: half + 2, hd: 1.0 },
      { x: 0, z: half, hw: half + 2, hd: 1.0 },
      { x: -half, z: 0, hw: 1.0, hd: half + 2 },
      { x: half, z: 0, hw: 1.0, hd: half + 2 },
    ];
    for (const w of wallDefs) {
      this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(w.hw, wallH, w.hd).setTranslation(w.x, wallH, w.z)
      );
    }
  }

  private buildDynamicProps() {
    for (const def of DESTRUCTIBLE_PROPS) {
      const isCone = def.kind === 'cone';
      const isBarrel = def.kind === 'barrel';
      const isBarricade = def.kind === 'barricade';
      const halfY = isCone ? 0.4 : isBarrel ? 0.55 : isBarricade ? 0.55 : 0.48;
      const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(def.x, halfY + 0.05, def.z)
        .setLinearDamping(1.8)
        .setAngularDamping(2.0);
      const body = this.world.createRigidBody(bodyDesc);

      const colliderDesc = isCone
        ? RAPIER.ColliderDesc.cylinder(0.4, 0.25).setDensity(0.5)
        : isBarrel
          ? RAPIER.ColliderDesc.cylinder(0.55, 0.38).setDensity(0.8)
          : isBarricade
            ? RAPIER.ColliderDesc.cuboid(1.1, 0.55, 0.25).setDensity(0.9)
            : RAPIER.ColliderDesc.cuboid(0.48, 0.48, 0.48).setDensity(0.7);
      this.world.createCollider(colliderDesc, body);
      this.propBodies.push({ def, body });
    }
  }

  registerTrafficVehicle(id: string, x: number, z: number, halfW: number, halfH: number, halfD: number): TrafficCollider {
    const bodyDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, halfH, z);
    const body = this.world.createRigidBody(bodyDesc);
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(halfW, halfH, halfD), body);
    const entry: TrafficCollider = { id, body, halfW, halfH, halfD };
    this.trafficBodies.set(id, entry);
    return entry;
  }

  updateTrafficPose(id: string, x: number, z: number, yaw: number) {
    const entry = this.trafficBodies.get(id);
    if (!entry) return;
    entry.body.setNextKinematicTranslation({ x, y: entry.halfH, z });
    entry.body.setNextKinematicRotation({
      x: 0,
      y: Math.sin(yaw * 0.5),
      z: 0,
      w: Math.cos(yaw * 0.5),
    });
  }

  impulsePropsNear(x: number, z: number, vx: number, vz: number, radius = 2.0) {
    for (const p of this.propBodies) {
      const pos = p.body.translation();
      const dx = pos.x - x;
      const dz = pos.z - z;
      const d = Math.hypot(dx, dz);
      if (d < radius && pos.y < 3.0) {
        const push = (1 - d / radius) * 5.2 + 2.5;
        const nx = d > 0.01 ? dx / d : vx;
        const nz = d > 0.01 ? dz / d : vz;
        p.body.wakeUp();
        p.body.applyImpulse(
          { x: nx * push + vx * 0.25, y: 2.2 + Math.random() * 1.4, z: nz * push + vz * 0.25 },
          true
        );
        p.body.applyTorqueImpulse(
          { x: (Math.random() - 0.5) * 3, y: (Math.random() - 0.5) * 3, z: (Math.random() - 0.5) * 3 },
          true
        );
      }
    }
  }

  resetProps() {
    for (const p of this.propBodies) {
      p.body.setTranslation({ x: p.def.x, y: 0.6, z: p.def.z }, true);
      p.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
      p.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      p.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    }
  }

  step(dt: number) {
    if (!this.initialized) return;
    this.world.timestep = Math.min(dt, 1 / 30);
    this.world.step();
  }

  dispose() {
    if (this.initialized) {
      this.world.free();
      this.initialized = false;
    }
  }
}
