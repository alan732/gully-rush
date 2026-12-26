import * as THREE from 'three';
import {
  CHARACTERS,
  SCOOTERS,
  type CharacterId,
  type CosmeticId,
  type HelmetId,
  type RiderAnimState,
  type ScooterId,
} from '@gully-rush/shared';
import type { AssetLoader } from '../core/AssetLoader';
import { createContactShadowTexture } from '../core/ProceduralTextures';

let sharedShadowTex: THREE.CanvasTexture | null = null;

export interface RiderVisualConfig {
  name: string;
  characterId: CharacterId;
  scooterId: ScooterId;
  paintHex: string;
  helmetId: HelmetId;
  cosmeticId: CosmeticId;
  isLocal?: boolean;
}

export class ScooterRiderEntity {
  public root = new THREE.Group();
  public bodyGroup = new THREE.Group();
  private scooterGroup = new THREE.Group();
  private riderGroup = new THREE.Group();
  private torsoGroup = new THREE.Group();
  private headGroup = new THREE.Group();
  private rightArm!: THREE.Group;
  private leftArm!: THREE.Group;
  private rightForearm!: THREE.Group;
  private leftForearm!: THREE.Group;
  private leftLeg!: THREE.Group;
  private rightLeg!: THREE.Group;
  private shieldMesh!: THREE.Mesh;
  private boostFlame!: THREE.Mesh;
  private headlampBeam!: THREE.Mesh;
  private headlampLight: THREE.SpotLight | null = null;
  private parcelMesh!: THREE.Object3D;
  private nameSprite!: THREE.Sprite;
  private hpFillMesh!: THREE.Mesh;
  private flagMesh: THREE.Mesh | null = null;
  private blobShadow!: THREE.Mesh;

  private punchTimer = 0;
  private throwTimer = 0;
  private hitRecoilTimer = 0;
  private pickupTimer = 0;

  constructor(private assets: AssetLoader, config: RiderVisualConfig) {
    this.root.add(this.bodyGroup);
    this.bodyGroup.add(this.scooterGroup);
    this.bodyGroup.add(this.riderGroup);

    if (!sharedShadowTex) sharedShadowTex = createContactShadowTexture();
    this.blobShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.3, 3.0),
      new THREE.MeshBasicMaterial({
        map: sharedShadowTex,
        transparent: true,
        depthWrite: false,
      })
    );
    this.blobShadow.rotation.x = -Math.PI / 2;
    this.blobShadow.position.y = 0.03;
    this.root.add(this.blobShadow);

    this.buildVisuals(config);
  }

  public rebuild(config: RiderVisualConfig) {
    this.scooterGroup.clear();
    this.riderGroup.clear();
    this.torsoGroup.clear();
    this.headGroup.clear();
    if (this.nameSprite) {
      const hpBg = this.nameSprite.userData.hpBg as THREE.Object3D | undefined;
      if (hpBg) this.root.remove(hpBg);
      this.root.remove(this.nameSprite);
    }
    if (this.shieldMesh) this.bodyGroup.remove(this.shieldMesh);
    if (this.boostFlame) this.bodyGroup.remove(this.boostFlame);
    if (this.parcelMesh) this.bodyGroup.remove(this.parcelMesh);
    if (this.headlampBeam) this.bodyGroup.remove(this.headlampBeam);
    if (this.headlampLight) {
      this.bodyGroup.remove(this.headlampLight.target);
      this.bodyGroup.remove(this.headlampLight);
      this.headlampLight = null;
    }
    this.flagMesh = null;
    this.buildVisuals(config);
  }

  private buildVisuals(cfg: RiderVisualConfig) {
    const scooterDef = SCOOTERS[cfg.scooterId] ?? SCOOTERS.chai_express;
    const charDef = CHARACTERS[cfg.characterId] ?? CHARACTERS.bunty;

    // 1. High-detail Blender scooter GLB
    const glb = this.assets.instantiate(scooterDef.modelFile, cfg.paintHex);
    if (glb) {
      this.scooterGroup.add(glb);
    }

    // 2. Headlamp volumetric cone & subtle night spot for local player
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.headlampBeam = new THREE.Mesh(new THREE.ConeGeometry(1.8, 7.5, 16, 1, true), beamMat);
    this.headlampBeam.rotation.x = -Math.PI / 2 - 0.12;
    this.headlampBeam.position.set(0, 0.85, 4.3);
    this.headlampBeam.visible = false;
    this.bodyGroup.add(this.headlampBeam);

    if (cfg.isLocal) {
      this.headlampLight = new THREE.SpotLight(0xfff4c2, 0, 26, Math.PI / 5, 0.55, 1.8);
      this.headlampLight.position.set(0, 1.15, 0.85);
      this.headlampLight.target.position.set(0, 0.2, 10);
      this.bodyGroup.add(this.headlampLight, this.headlampLight.target);
    }

    // 3. Cosmetics
    if (cfg.cosmeticId === 'marigold_garland') {
      const mat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.78 });
      const matAlt = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.78 });
      for (let i = -3; i <= 3; i++) {
        const flower = new THREE.Mesh(new THREE.DodecahedronGeometry(0.072, 1), i % 2 === 0 ? mat : matAlt);
        flower.position.set(i * 0.08, 0.86 - Math.abs(i) * 0.04, 0.65);
        this.scooterGroup.add(flower);
      }
    } else if (cfg.cosmeticId === 'delivery_flag') {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.02, 1.6, 8),
        new THREE.MeshStandardMaterial({ color: 0xe5e7eb, metalness: 0.85, roughness: 0.22 })
      );
      pole.position.set(-0.22, 1.5, -0.98);
      this.scooterGroup.add(pole);
      this.flagMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(0.72, 0.36),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.7, side: THREE.DoubleSide })
      );
      this.flagMesh.position.set(-0.22, 2.1, -1.32);
      this.flagMesh.rotation.y = Math.PI / 2;
      this.scooterGroup.add(this.flagMesh);
    } else if (cfg.cosmeticId === 'street_umbrella') {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.022, 1.5, 8),
        new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.35 })
      );
      pole.position.set(0.24, 1.52, -0.82);
      this.scooterGroup.add(pole);
      const canopy = new THREE.Mesh(
        new THREE.ConeGeometry(0.68, 0.28, 12),
        new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.62 })
      );
      canopy.position.set(0.24, 2.32, -0.82);
      this.scooterGroup.add(canopy);
    } else if (cfg.cosmeticId === 'chrome_mirrors') {
      const chrome = new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.96, roughness: 0.1 });
      for (const sx of [-0.46, 0.46]) {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.078, 0.34, 12), chrome);
        horn.rotation.x = Math.PI / 2;
        horn.position.set(sx, 0.88, 0.56);
        this.scooterGroup.add(horn);
      }
    }

    // 4. Semi-realistic articulated rounded-limb rider
    this.riderGroup.position.set(0, 0.82, -0.18);
    const skinMat = new THREE.MeshStandardMaterial({ color: charDef.skinHex, roughness: 0.65 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: charDef.shirtHex, roughness: 0.72 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: charDef.pantsHex, roughness: 0.84 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.72 });

    // Pelvis / hips
    const pelvis = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.14, 8, 12), pantsMat);
    pelvis.rotation.z = Math.PI / 2;
    pelvis.position.set(0, 0.08, 0);
    pelvis.castShadow = true;
    this.riderGroup.add(pelvis);

    // Legs (articulated hip -> thigh -> shin -> sneaker)
    this.leftLeg = this.makeLeg(-0.16, pantsMat, shoeMat);
    this.rightLeg = this.makeLeg(0.16, pantsMat, shoeMat);
    this.riderGroup.add(this.leftLeg, this.rightLeg);

    // Articulated torso pivot
    this.torsoGroup.position.set(0, 0.14, 0.02);
    const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.20, 0.34, 8, 14), shirtMat);
    chest.scale.set(1.12, 1.0, 0.78);
    chest.position.set(0, 0.30, 0.02);
    chest.castShadow = true;
    this.torsoGroup.add(chest);

    // Collar + backpack delivery strap detail
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.028, 6, 12), new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.8 }));
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.56, 0.03);
    this.torsoGroup.add(collar);

    // Neck & head
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.075, 0.12, 10), skinMat);
    neck.position.set(0, 0.60, 0.04);
    this.torsoGroup.add(neck);

    this.headGroup.position.set(0, 0.76, 0.05);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.185, 18, 14), skinMat);
    head.castShadow = true;
    this.headGroup.add(head);

    // Headgear
    if (cfg.helmetId === 'turban') {
      const turb = new THREE.Mesh(
        new THREE.SphereGeometry(0.235, 16, 12),
        new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.88 })
      );
      turb.scale.set(1.06, 0.82, 1.08);
      turb.position.set(0, 0.08, -0.01);
      this.headGroup.add(turb);
    } else if (cfg.helmetId === 'bandana') {
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(0.198, 0.195, 0.10, 16),
        new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.8 })
      );
      band.position.set(0, 0.08, 0);
      this.headGroup.add(band);
    } else {
      const helm = new THREE.Mesh(
        new THREE.SphereGeometry(0.215, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.64),
        new THREE.MeshPhysicalMaterial({ color: cfg.paintHex, roughness: 0.2, metalness: 0.22, clearcoat: 1.0 })
      );
      helm.position.set(0, 0.03, -0.01);
      helm.castShadow = true;
      this.headGroup.add(helm);
      if (cfg.helmetId === 'aviator') {
        const visor = new THREE.Mesh(
          new THREE.BoxGeometry(0.29, 0.08, 0.07),
          new THREE.MeshPhysicalMaterial({ color: 0x0f172a, metalness: 0.9, roughness: 0.08 })
        );
        visor.position.set(0, 0.01, 0.18);
        this.headGroup.add(visor);
      }
    }
    this.torsoGroup.add(this.headGroup);

    // Articulated upper arms + forearms + fists
    const buildArm = (side: number) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.26, 0.48, 0.04);
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.22, 6, 10), shirtMat);
      upper.rotation.x = Math.PI / 2 - 0.35;
      upper.position.set(0, -0.06, 0.14);
      upper.castShadow = true;
      const forearm = new THREE.Group();
      forearm.position.set(0, -0.10, 0.26);
      const foreMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.20, 6, 10), skinMat);
      foreMesh.rotation.x = Math.PI / 2;
      foreMesh.position.set(0, 0.02, 0.14);
      const fist = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 8), skinMat);
      fist.position.set(0, 0.02, 0.28);
      forearm.add(foreMesh, fist);
      shoulder.add(upper, forearm);
      return { shoulder, forearm };
    };
    const lArm = buildArm(-1);
    const rArm = buildArm(1);
    this.leftArm = lArm.shoulder;
    this.leftForearm = lArm.forearm;
    this.rightArm = rArm.shoulder;
    this.rightForearm = rArm.forearm;
    this.torsoGroup.add(this.leftArm, this.rightArm);
    this.riderGroup.add(this.torsoGroup);

    // 5. Shield, Boost Flame, Parcel
    this.shieldMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1.58, 22, 16),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.24, wireframe: true })
    );
    this.shieldMesh.position.y = 0.96;
    this.shieldMesh.visible = false;
    this.bodyGroup.add(this.shieldMesh);

    this.boostFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 1.4, 12),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.85 })
    );
    this.boostFlame.rotation.x = -Math.PI / 2;
    this.boostFlame.position.set(0, 0.34, -1.72);
    this.boostFlame.visible = false;
    this.bodyGroup.add(this.boostFlame);

    this.parcelMesh =
      this.assets.instantiate('/models/parcel_box.glb') ??
      new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.58, 0.56), new THREE.MeshStandardMaterial({ color: 0xb9854a, roughness: 0.86 }));
    this.parcelMesh.scale.setScalar(0.84);
    this.parcelMesh.position.set(0, 1.05, -0.82);
    this.parcelMesh.visible = false;
    this.bodyGroup.add(this.parcelMesh);

    // 6. Rival Nameplate & HP bar
    this.nameSprite = this.createNameSprite(cfg.name, cfg.isLocal ?? false);
    this.nameSprite.position.set(0, 2.58, 0);
    this.nameSprite.visible = !cfg.isLocal;
    this.root.add(this.nameSprite);

    const hpBg = new THREE.Mesh(
      new THREE.PlaneGeometry(1.18, 0.13),
      new THREE.MeshBasicMaterial({ color: 0x18181b, side: THREE.DoubleSide })
    );
    hpBg.position.set(0, 2.26, 0);
    this.hpFillMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 0.085),
      new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide })
    );
    this.hpFillMesh.position.set(0, 0, 0.01);
    hpBg.add(this.hpFillMesh);
    hpBg.visible = !cfg.isLocal;
    this.nameSprite.userData.hpBg = hpBg;
    this.root.add(hpBg);
  }

  private makeLeg(x: number, pantsMat: THREE.Material, shoeMat: THREE.Material): THREE.Group {
    const leg = new THREE.Group();
    leg.position.set(x, 0.08, 0.06);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.28, 6, 10), pantsMat);
    thigh.rotation.x = Math.PI / 2 - 0.18;
    thigh.position.set(0, -0.02, 0.18);
    thigh.castShadow = true;
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.28, 6, 10), pantsMat);
    shin.position.set(0, -0.22, 0.34);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.09, 0.25), shoeMat);
    shoe.position.set(0, -0.40, 0.40);
    leg.add(thigh, shin, shoe);
    return leg;
  }

  private createNameSprite(name: string, isLocal: boolean): THREE.Sprite {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = isLocal ? 'rgba(245, 158, 11, 0.92)' : 'rgba(24, 24, 27, 0.86)';
    ctx.beginPath();
    ctx.roundRect(14, 10, 228, 44, 10);
    ctx.fill();
    ctx.strokeStyle = isLocal ? '#FEF3C7' : '#F59E0B';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = isLocal ? '#181818' : '#FEF3C7';
    ctx.font = '700 24px Poppins, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(name.slice(0, 14), 128, 33);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
    sprite.scale.set(2.2, 0.55, 1);
    return sprite;
  }

  public triggerPunchAnim() {
    this.punchTimer = 0.36;
  }

  public triggerThrowAnim() {
    this.throwTimer = 0.38;
  }

  public triggerHitRecoil() {
    this.hitRecoilTimer = 0.34;
  }

  public triggerPickupAnim() {
    this.pickupTimer = 0.35;
  }

  public setHeadlightsOn(on: boolean) {
    this.headlampBeam.visible = on;
    if (this.headlampLight) {
      this.headlampLight.intensity = on ? 95 : 0;
    }
  }

  public updateVisual(params: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch?: number;
    roll: number;
    steerAngle?: number;
    suspOffset?: number;
    braking?: boolean;
    grounded?: boolean;
    speed: number;
    animState: RiderAnimState;
    hasParcel: boolean;
    hasShield: boolean;
    hasBoost: boolean;
    hpRatio: number;
    dt: number;
    elapsed: number;
    cameraPos?: THREE.Vector3;
  }) {
    this.root.position.set(params.x, params.y, params.z);
    this.root.rotation.y = params.yaw;

    // Grounded contact shadow fades slightly when jumping
    this.blobShadow.position.y = Math.max(0.03, -params.y + 0.03);
    this.blobShadow.scale.setScalar(Math.max(0.55, 1 - params.y * 0.14));

    const pitch = params.pitch ?? 0;
    const susp = params.suspOffset ?? 0;
    const steer = params.steerAngle ?? 0;

    // Smooth blended arm actions (punch, throw, pickup)
    if (this.punchTimer > 0) {
      this.punchTimer = Math.max(0, this.punchTimer - params.dt);
      const p = Math.sin((this.punchTimer / 0.36) * Math.PI);
      this.rightArm.rotation.x = -p * 0.65;
      this.rightForearm.rotation.x = p * 0.3;
      this.rightArm.position.z = 0.04 + p * 0.32;
      this.torsoGroup.rotation.y = -p * 0.34;
    } else if (this.throwTimer > 0) {
      this.throwTimer = Math.max(0, this.throwTimer - params.dt);
      const p = Math.sin((this.throwTimer / 0.38) * Math.PI);
      this.rightArm.rotation.x = -p * 1.4;
      this.rightForearm.rotation.x = -p * 0.4;
      this.torsoGroup.rotation.y = p * 0.28;
    } else if (this.pickupTimer > 0) {
      this.pickupTimer = Math.max(0, this.pickupTimer - params.dt);
      const p = Math.sin((this.pickupTimer / 0.35) * Math.PI);
      this.leftArm.rotation.x = -p * 0.9;
      this.rightArm.rotation.x = -p * 0.9;
    } else {
      this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, steer * 0.16, params.dt * 12);
      this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, -steer * 0.16, params.dt * 12);
      this.rightForearm.rotation.x = 0;
      this.rightArm.position.z = 0.04;
      this.torsoGroup.rotation.y = THREE.MathUtils.lerp(this.torsoGroup.rotation.y, steer * 0.22, params.dt * 10);
    }

    // Hit recoil stagger
    const recoilPitch = this.hitRecoilTimer > 0 ? Math.sin((this.hitRecoilTimer / 0.34) * Math.PI) * -0.4 : 0;
    if (this.hitRecoilTimer > 0) this.hitRecoilTimer = Math.max(0, this.hitRecoilTimer - params.dt);

    // Body pose transitions
    if (params.animState === 'fallen') {
      this.bodyGroup.rotation.z = THREE.MathUtils.lerp(this.bodyGroup.rotation.z, 1.38, params.dt * 12);
      this.bodyGroup.rotation.x = THREE.MathUtils.lerp(this.bodyGroup.rotation.x, 0, params.dt * 10);
      this.bodyGroup.position.y = THREE.MathUtils.lerp(this.bodyGroup.position.y, 0.16, params.dt * 10);
      this.riderGroup.position.x = THREE.MathUtils.lerp(this.riderGroup.position.x, -0.58, params.dt * 10);
    } else if (params.animState === 'recovering') {
      this.bodyGroup.rotation.z = THREE.MathUtils.lerp(this.bodyGroup.rotation.z, Math.sin(params.elapsed * 20) * 0.16, params.dt * 10);
      this.bodyGroup.position.y = THREE.MathUtils.lerp(this.bodyGroup.position.y, 0, params.dt * 10);
      this.riderGroup.position.x = THREE.MathUtils.lerp(this.riderGroup.position.x, 0, params.dt * 8);
    } else {
      const targetRoll = params.roll;
      this.bodyGroup.rotation.z = THREE.MathUtils.lerp(this.bodyGroup.rotation.z, targetRoll, params.dt * 11);
      this.bodyGroup.rotation.x = THREE.MathUtils.lerp(this.bodyGroup.rotation.x, pitch, params.dt * 11);
      const bump = Math.abs(params.speed) > 1 && (params.grounded ?? true) ? Math.sin(params.elapsed * 24) * 0.014 : 0;
      this.bodyGroup.position.y = -susp * 0.65 + bump;
      // Natural rider torso counter-lean + braking brace
      const brakeLean = params.braking ? 0.24 : params.hasBoost ? -0.18 : 0.12;
      this.torsoGroup.rotation.x = THREE.MathUtils.lerp(this.torsoGroup.rotation.x, brakeLean + recoilPitch, params.dt * 10);
      this.riderGroup.position.x = THREE.MathUtils.lerp(this.riderGroup.position.x, -targetRoll * 0.28, params.dt * 10);
      this.riderGroup.rotation.z = THREE.MathUtils.lerp(this.riderGroup.rotation.z, -targetRoll * 0.42, params.dt * 10);
      // Slight foot-out stabilization during sharp drifts
      this.leftLeg.rotation.z = THREE.MathUtils.lerp(this.leftLeg.rotation.z, params.animState === 'drifting' && steer > 0.1 ? -0.45 : 0, params.dt * 10);
      this.rightLeg.rotation.z = THREE.MathUtils.lerp(this.rightLeg.rotation.z, params.animState === 'drifting' && steer < -0.1 ? 0.45 : 0, params.dt * 10);
      this.headGroup.rotation.y = THREE.MathUtils.lerp(this.headGroup.rotation.y, steer * 0.3, params.dt * 9);
    }

    this.parcelMesh.visible = params.hasParcel;
    this.shieldMesh.visible = params.hasShield;
    if (params.hasShield) this.shieldMesh.rotation.y += params.dt * 2.4;
    this.boostFlame.visible = params.hasBoost;
    if (params.hasBoost) this.boostFlame.scale.set(1, 0.72 + Math.random() * 0.78, 1);
    if (this.flagMesh) this.flagMesh.rotation.y = Math.PI / 2 + Math.sin(params.elapsed * 12 + params.speed * 0.2) * 0.25;

    const hpBg = this.nameSprite.userData.hpBg as THREE.Mesh | undefined;
    if (hpBg && params.cameraPos) {
      hpBg.lookAt(params.cameraPos);
      const r = THREE.MathUtils.clamp(params.hpRatio, 0, 1);
      this.hpFillMesh.scale.x = Math.max(0.01, r);
      this.hpFillMesh.position.x = -(1 - r) * 0.55;
      (this.hpFillMesh.material as THREE.MeshBasicMaterial).color.setHex(
        r > 0.55 ? 0x22c55e : r > 0.25 ? 0xfacc15 : 0xef4444
      );
    }
  }
}
