import * as THREE from 'three';

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale0: number;
  gravity: number;
}

export class ParticleSystem {
  private particles: Particle[] = [];
  private geom = new THREE.BoxGeometry(0.24, 0.24, 0.24);
  private matCache = new Map<number, THREE.MeshBasicMaterial>();
  private group = new THREE.Group();

  constructor(private scene: THREE.Scene) {
    scene.add(this.group);
  }

  private getMaterial(colorHex: number): THREE.MeshBasicMaterial {
    let mat = this.matCache.get(colorHex);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({ color: colorHex });
      this.matCache.set(colorHex, mat);
    }
    return mat;
  }

  burst(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    count = 10,
    speed = 7,
    scale = 1,
    life = 0.55,
    gravity = 14
  ) {
    const mat = this.getMaterial(colorHex);
    for (let i = 0; i < count; i++) {
      if (this.particles.length > 220) break;
      const mesh = new THREE.Mesh(this.geom, mat);
      mesh.position.set(x, y, z);
      mesh.scale.setScalar(scale);
      const a = Math.random() * Math.PI * 2;
      const sp = (0.35 + Math.random() * 0.85) * speed;
      this.group.add(mesh);
      this.particles.push({
        mesh,
        vx: Math.cos(a) * sp,
        vy: (0.4 + Math.random() * 0.9) * speed * 0.55,
        vz: Math.sin(a) * sp,
        life,
        maxLife: life,
        scale0: scale,
        gravity,
      });
    }
  }

  emitOne(x: number, y: number, z: number, colorHex: number, scale = 0.65, life = 0.28) {
    this.burst(x, y, z, colorHex, 1, 2.2, scale, life, 2);
  }

  update(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.group.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += dt * 6;
      p.mesh.rotation.y += dt * 6;
      const r = p.life / p.maxLife;
      p.mesh.scale.setScalar(p.scale0 * r);
    }
  }

  dispose() {
    this.geom.dispose();
    this.matCache.forEach((m) => m.dispose());
    this.matCache.clear();
    this.scene.remove(this.group);
  }
}
