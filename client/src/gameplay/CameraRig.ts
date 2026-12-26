import * as THREE from 'three';

export class CameraRig {
  private currentPos = new THREE.Vector3(0, 14, 34);
  private currentLook = new THREE.Vector3(0, 2, 0);
  private shakeStrength = 0;

  constructor(private camera: THREE.PerspectiveCamera) {}

  addShake(amount: number) {
    this.shakeStrength = Math.min(1.4, this.shakeStrength + amount);
  }

  updateOrbit(elapsed: number, focusX = 0, focusZ = 0, radius = 34, height = 13.5) {
    const angle = elapsed * 0.14;
    const tx = focusX + Math.sin(angle) * radius;
    const tz = focusZ + Math.cos(angle) * radius;
    this.currentPos.lerp(new THREE.Vector3(tx, height, tz), 0.04);
    this.currentLook.lerp(new THREE.Vector3(focusX, 3.2, focusZ), 0.06);
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, 54, 0.05);
    this.camera.updateProjectionMatrix();
  }

  updateChase(
    targetX: number,
    targetY: number,
    targetZ: number,
    yaw: number,
    speed: number,
    isDrifting: boolean,
    isBoosting: boolean,
    dt: number
  ) {
    const dist = isBoosting ? 8.8 : 7.6;
    const height = isBoosting ? 3.9 : 4.25;
    const backX = targetX - Math.sin(yaw) * dist;
    const backZ = targetZ - Math.cos(yaw) * dist;
    const desiredPos = new THREE.Vector3(backX, targetY + height, backZ);

    const smooth = 1 - Math.exp(-(isDrifting ? 6.2 : 8.5) * dt);
    this.currentPos.lerp(desiredPos, smooth);

    const lookAhead = 3.2 + Math.min(Math.abs(speed) * 0.12, 3.2);
    const desiredLook = new THREE.Vector3(
      targetX + Math.sin(yaw) * lookAhead,
      targetY + 1.45,
      targetZ + Math.cos(yaw) * lookAhead
    );
    this.currentLook.lerp(desiredLook, 1 - Math.exp(-12 * dt));

    this.camera.position.copy(this.currentPos);
    if (this.shakeStrength > 0.005) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeStrength * 0.7;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeStrength * 0.5;
      this.shakeStrength = Math.max(0, this.shakeStrength - dt * 2.8);
    }
    this.camera.lookAt(this.currentLook);

    const targetFov = isBoosting ? 72 : 58 + Math.min(Math.abs(speed) * 0.25, 8);
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 1 - Math.exp(-7 * dt));
    this.camera.updateProjectionMatrix();
  }
}
