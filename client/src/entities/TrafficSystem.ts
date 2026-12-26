import * as THREE from 'three';
import { TRAFFIC_ROUTES, distXZ, type TrafficDensity, type TrafficRoute } from '@gully-rush/shared';
import type { AssetLoader } from '../core/AssetLoader';
import type { PhysicsWorld } from '../physics/PhysicsWorld';

export interface ActiveTrafficVehicle {
  route: TrafficRoute;
  mesh: THREE.Group;
  beam: THREE.Mesh;
  wpIdx: number;
  x: number;
  z: number;
  yaw: number;
  halfW: number;
  halfD: number;
  tier: 'low' | 'normal' | 'heavy';
  active: boolean;
}

const EXTRA_ROUTES: (TrafficRoute & { vehicleKind: 'auto' | 'car' | 'bus' | 'motorcycle'; tier: 'normal' | 'heavy' })[] = [
  {
    id: 'tr_moto_1',
    vehicleKind: 'motorcycle',
    colorHex: '#1D4ED8',
    speed: 14.5,
    tier: 'normal',
    waypoints: [
      { x: 18, y: 0, z: 0 },
      { x: 0, y: 0, z: 18 },
      { x: -18, y: 0, z: 0 },
      { x: 0, y: 0, z: -18 },
    ],
  },
  {
    id: 'tr_auto_3',
    vehicleKind: 'auto',
    colorHex: '#16A34A',
    speed: 10.2,
    tier: 'heavy',
    waypoints: [
      { x: -55, y: 0, z: 55 },
      { x: 55, y: 0, z: 55 },
      { x: 55, y: 0, z: -55 },
      { x: -55, y: 0, z: -55 },
    ],
  },
  {
    id: 'tr_moto_2',
    vehicleKind: 'motorcycle',
    colorHex: '#DC2626',
    speed: 15.2,
    tier: 'heavy',
    waypoints: [
      { x: -48.5, y: 0, z: -20 },
      { x: 48.5, y: 0, z: -20 },
      { x: 48.5, y: 0, z: -48.5 },
      { x: -48.5, y: 0, z: -48.5 },
    ],
  },
];

export class TrafficSystem {
  public vehicles: ActiveTrafficVehicle[] = [];
  private group = new THREE.Group();
  private density: TrafficDensity = 'normal';

  constructor(
    private scene: THREE.Scene,
    private assets: AssetLoader,
    private physics: PhysicsWorld
  ) {
    const allRoutes: { route: TrafficRoute & { vehicleKind: 'auto' | 'car' | 'bus' | 'motorcycle' }; tier: 'low' | 'normal' | 'heavy' }[] = [
      ...TRAFFIC_ROUTES.map((route, i) => ({ route: route as TrafficRoute & { vehicleKind: 'auto' | 'car' | 'bus' | 'motorcycle' }, tier: (i < 2 ? 'low' : 'normal') as 'low' | 'normal' })),
      ...EXTRA_ROUTES.map((r) => ({ route: r, tier: r.tier })),
    ];

    for (const item of allRoutes) {
      const start = item.route.waypoints[0];
      const next = item.route.waypoints[1];
      const yaw = Math.atan2(next.x - start.x, next.z - start.z);
      const { mesh, beam, halfW, halfH, halfD } = this.createVehicleMesh(item.route);
      mesh.position.set(start.x, 0, start.z);
      mesh.rotation.y = yaw;
      this.group.add(mesh);
      this.physics.registerTrafficVehicle(item.route.id, start.x, start.z, halfW, halfH, halfD);
      this.vehicles.push({
        route: item.route,
        mesh,
        beam,
        wpIdx: 1,
        x: start.x,
        z: start.z,
        yaw,
        halfW,
        halfD,
        tier: item.tier,
        active: true,
      });
    }
    this.setDensity('normal');
    this.scene.add(this.group);
  }

  public setDensity(density: TrafficDensity) {
    this.density = density;
    for (const v of this.vehicles) {
      v.active =
        density === 'heavy' ||
        (density === 'normal' && v.tier !== 'heavy') ||
        (density === 'low' && v.tier === 'low');
      v.mesh.visible = v.active;
      if (!v.active) {
        this.physics.updateTrafficPose(v.route.id, 999, 999, 0);
      }
    }
  }

  public setHeadlightsOn(on: boolean) {
    for (const v of this.vehicles) {
      v.beam.visible = on;
    }
  }

  private createVehicleMesh(route: TrafficRoute & { vehicleKind: 'auto' | 'car' | 'bus' | 'motorcycle' }): {
    mesh: THREE.Group;
    beam: THREE.Mesh;
    halfW: number;
    halfH: number;
    halfD: number;
  } {
    const g = new THREE.Group();
    const beam = new THREE.Mesh(
      new THREE.ConeGeometry(1.7, 6.2, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide })
    );
    beam.rotation.x = -Math.PI / 2 - 0.1;
    beam.position.set(0, 0.85, 4.4);
    beam.visible = false;
    g.add(beam);

    if (route.vehicleKind === 'auto') {
      const glb = this.assets.instantiate('/models/auto_rickshaw.glb');
      if (glb) g.add(glb);
      return { mesh: g, beam, halfW: 0.78, halfH: 0.95, halfD: 1.38 };
    }
    if (route.vehicleKind === 'motorcycle') {
      const glb = this.assets.instantiate('/models/motorcycle.glb', route.colorHex);
      if (glb) g.add(glb);
      return { mesh: g, beam, halfW: 0.45, halfH: 0.8, halfD: 1.1 };
    }
    if (route.vehicleKind === 'bus') {
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(2.45, 2.85, 7.6),
        new THREE.MeshPhysicalMaterial({ color: 0xc81e1e, roughness: 0.35, clearcoat: 0.6 })
      );
      body.position.y = 1.75;
      body.castShadow = true;
      body.receiveShadow = true;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.42, 7.65), new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.38 }));
      stripe.position.y = 1.52;
      const windows = new THREE.Mesh(
        new THREE.BoxGeometry(2.52, 0.78, 6.8),
        new THREE.MeshPhysicalMaterial({ color: 0x0f172a, metalness: 0.78, roughness: 0.12 })
      );
      windows.position.y = 2.36;
      const wheelMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9 });
      for (const sx of [-1.15, 1.15]) {
        for (const sz of [-2.3, 2.3]) {
          const w = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.28, 16), wheelMat);
          w.rotation.z = Math.PI / 2;
          w.position.set(sx, 0.45, sz);
          g.add(w);
        }
      }
      beam.position.set(0, 1.0, 6.4);
      g.add(body, stripe, windows);
      return { mesh: g, beam, halfW: 1.32, halfH: 1.6, halfD: 3.85 };
    }

    // Detailed boxy Indian sedan
    const lower = new THREE.Mesh(
      new THREE.BoxGeometry(1.84, 0.78, 4.15),
      new THREE.MeshPhysicalMaterial({ color: route.colorHex, roughness: 0.24, metalness: 0.28, clearcoat: 0.9 })
    );
    lower.position.y = 0.72;
    lower.castShadow = true;
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.66, 0.72, 2.15),
      new THREE.MeshPhysicalMaterial({ color: route.colorHex, roughness: 0.24, metalness: 0.28, clearcoat: 0.9 })
    );
    cabin.position.set(0, 1.42, -0.1);
    cabin.castShadow = true;
    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(1.70, 0.48, 1.9),
      new THREE.MeshPhysicalMaterial({ color: 0x0f172a, metalness: 0.85, roughness: 0.08 })
    );
    glass.position.set(0, 1.42, -0.1);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9 });
    for (const sx of [-0.88, 0.88]) {
      for (const sz of [-1.25, 1.25]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 16), wheelMat);
        w.rotation.z = Math.PI / 2;
        w.position.set(sx, 0.32, sz);
        g.add(w);
      }
    }
    beam.position.set(0, 0.75, 4.8);
    g.add(lower, cabin, glass);
    return { mesh: g, beam, halfW: 0.96, halfH: 0.95, halfD: 2.12 };
  }

  update(dt: number) {
    for (const v of this.vehicles) {
      if (!v.active) continue;
      const target = v.route.waypoints[v.wpIdx];
      const dx = target.x - v.x;
      const dz = target.z - v.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 1.2) {
        v.wpIdx = (v.wpIdx + 1) % v.route.waypoints.length;
      } else {
        const step = Math.min(dist, v.route.speed * dt);
        v.x += (dx / dist) * step;
        v.z += (dz / dist) * step;
        v.yaw = Math.atan2(dx, dz);
      }
      v.mesh.position.set(v.x, 0, v.z);
      v.mesh.rotation.y = v.yaw;
      this.physics.updateTrafficPose(v.route.id, v.x, v.z, v.yaw);
    }
  }

  checkScooterCollision(x: number, z: number, radius = 1.0): {
    hit: boolean;
    nx: number;
    nz: number;
    nearMiss?: boolean;
  } {
    let nearMiss = false;
    for (const v of this.vehicles) {
      if (!v.active) continue;
      const hitRadius = Math.max(v.halfW, v.halfD * 0.65) + radius;
      const d = distXZ(x, z, v.x, v.z);
      if (d < hitRadius) {
        const nx = d > 0.01 ? (x - v.x) / d : 1;
        const nz = d > 0.01 ? (z - v.z) / d : 0;
        return { hit: true, nx, nz };
      }
      if (d < hitRadius + 1.8) nearMiss = true;
    }
    return { hit: false, nx: 0, nz: 0, nearMiss };
  }
}
