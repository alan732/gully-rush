import * as THREE from 'three';
import {
  BOOST_PADS,
  DELIVERY_ZONES,
  DISTRICT,
  DISTRICT_BUILDINGS,
  ROADSIDE_STALLS,
  SPEED_BREAKERS,
  TRAFFIC_LIGHT_POSITIONS,
  type DestructiblePropDef,
  type EnvironmentPreset,
} from '@gully-rush/shared';
import type { AssetLoader } from '../core/AssetLoader';
import {
  createAsphaltPbrSet,
  createBoostPadTexture,
  createCobblePbrSet,
  createFacadePbrSet,
  createShopSignTexture,
  createSkyEquirectTexture,
  createStripeTexture,
  type PbrTextureSet,
} from '../core/ProceduralTextures';
import type { DynamicPropBody } from '../physics/PhysicsWorld';

interface TrafficLightVisual {
  red: THREE.MeshBasicMaterial;
  yellow: THREE.MeshBasicMaterial;
  green: THREE.MeshBasicMaterial;
  phaseOffset: number;
}

interface PedestrianVisual {
  group: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  speed: number;
  t: number;
  dir: number;
}

export class DistrictBuilder {
  public group = new THREE.Group();
  public deliveryBeacons = new Map<string, { ring: THREE.Mesh; pillar: THREE.Mesh }>();
  public propMeshes = new Map<string, THREE.Object3D>();
  public safeZoneMesh!: THREE.Mesh;

  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private fillLight!: THREE.DirectionalLight;
  private roadMat!: THREE.MeshStandardMaterial;
  private alleyMat!: THREE.MeshStandardMaterial;
  private lampGlowMat!: THREE.MeshBasicMaterial;
  private streetSpotLights: THREE.PointLight[] = [];
  private hazardBeaconMat!: THREE.MeshBasicMaterial;
  private rainLines!: THREE.InstancedMesh;
  private rainSeeds: { x: number; y: number; z: number; sp: number }[] = [];
  private rainDummy = new THREE.Object3D();

  private skyTextures = new Map<EnvironmentPreset, THREE.CanvasTexture>();
  private pbrSets: PbrTextureSet[] = [];
  private trafficLights: TrafficLightVisual[] = [];
  private flags: THREE.Mesh[] = [];
  private clockHands: THREE.Object3D[] = [];
  private pedestrians: PedestrianVisual[] = [];
  private currentPreset: EnvironmentPreset = 'evening';

  constructor(private scene: THREE.Scene, private assets: AssetLoader) {}

  build(propDefs: DestructiblePropDef[]): void {
    this.setupAtmosphereAndLights();
    this.buildGroundAndRoads();
    this.buildRoundaboutClockTower();
    this.buildBuildings();
    this.buildRoadsideStalls();
    this.buildTrafficLightsLampsAndWires();
    this.buildConstructionZoneAndParking();
    this.buildPedestrians();
    this.buildFestivalBuntings();
    this.buildDeliveryZones();
    this.buildBoostPadsAndBreakers();
    this.buildBoundaryBarricades();
    this.buildDistantSkylineAndTrees();
    this.buildDynamicProps(propDefs);
    this.buildRainSystem();
    this.buildSafeZoneRing();
    this.applyEnvironmentPreset('evening');
    this.scene.add(this.group);
  }

  public get environment(): EnvironmentPreset {
    return this.currentPreset;
  }

  private setupAtmosphereAndLights() {
    this.hemiLight = new THREE.HemisphereLight(0xfff4d6, 0x8b6239, 0.9);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1cc, 2.5);
    this.sunLight.position.set(52, 74, 38);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.left = -74;
    this.sunLight.shadow.camera.right = 74;
    this.sunLight.shadow.camera.top = 74;
    this.sunLight.shadow.camera.bottom = -74;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 190;
    this.sunLight.shadow.normalBias = 0.04;
    this.sunLight.shadow.bias = -0.0002;
    this.scene.add(this.sunLight);

    this.fillLight = new THREE.DirectionalLight(0x93c5fd, 0.55);
    this.fillLight.position.set(-45, 32, -38);
    this.scene.add(this.fillLight);
  }

  public applyEnvironmentPreset(preset: EnvironmentPreset) {
    this.currentPreset = preset;
    let sky = this.skyTextures.get(preset);
    if (!sky) {
      sky = createSkyEquirectTexture(preset);
      this.skyTextures.set(preset, sky);
    }
    this.scene.background = sky;
    this.scene.environment = sky;

    const isNight = preset === 'night';
    const isRain = preset === 'rain';

    if (preset === 'day') {
      this.scene.environmentIntensity = 0.85;
      this.scene.fog = new THREE.FogExp2(0xdbeafe, 0.0028);
      this.hemiLight.color.setHex(0xf0f9ff);
      this.hemiLight.groundColor.setHex(0x8c7355);
      this.hemiLight.intensity = 1.0;
      this.sunLight.color.setHex(0xfffcf0);
      this.sunLight.intensity = 2.9;
      this.sunLight.position.set(36, 92, 28);
      this.fillLight.intensity = 0.65;
    } else if (preset === 'night') {
      this.scene.environmentIntensity = 0.35;
      this.scene.fog = new THREE.FogExp2(0x0f172a, 0.0058);
      this.hemiLight.color.setHex(0x334155);
      this.hemiLight.groundColor.setHex(0x0f172a);
      this.hemiLight.intensity = 0.55;
      this.sunLight.color.setHex(0x93c5fd);
      this.sunLight.intensity = 0.65;
      this.sunLight.position.set(-38, 68, -32);
      this.fillLight.intensity = 0.25;
    } else if (preset === 'rain') {
      this.scene.environmentIntensity = 0.58;
      this.scene.fog = new THREE.FogExp2(0x64748b, 0.0062);
      this.hemiLight.color.setHex(0x94a3b8);
      this.hemiLight.groundColor.setHex(0x334155);
      this.hemiLight.intensity = 0.78;
      this.sunLight.color.setHex(0xcbd5e1);
      this.sunLight.intensity = 1.15;
      this.fillLight.intensity = 0.45;
    } else {
      // evening golden hour
      this.scene.environmentIntensity = 0.68;
      this.scene.fog = new THREE.FogExp2(0xe2b07a, 0.0038);
      this.hemiLight.color.setHex(0xfff4d6);
      this.hemiLight.groundColor.setHex(0x7c5330);
      this.hemiLight.intensity = 0.92;
      this.sunLight.color.setHex(0xffebc2);
      this.sunLight.intensity = 2.45;
      this.sunLight.position.set(54, 62, 38);
      this.fillLight.intensity = 0.52;
    }

    // Wet reflective road surface in rain!
    if (this.roadMat) {
      this.roadMat.roughness = isRain ? 0.26 : isNight ? 0.62 : 0.9;
      this.roadMat.metalness = isRain ? 0.28 : 0.05;
      this.roadMat.needsUpdate = true;
    }
    if (this.alleyMat) {
      this.alleyMat.roughness = isRain ? 0.34 : 0.92;
      this.alleyMat.metalness = isRain ? 0.18 : 0.03;
      this.alleyMat.needsUpdate = true;
    }
    if (this.lampGlowMat) {
      this.lampGlowMat.color.setHex(isNight || isRain ? 0xfde047 : 0xe7e5e4);
    }
    for (const pl of this.streetSpotLights) {
      pl.intensity = isNight ? 180 : isRain ? 95 : 0;
    }
    if (this.rainLines) {
      this.rainLines.visible = isRain;
    }
  }

  private buildGroundAndRoads() {
    const asphalt = createAsphaltPbrSet();
    const cobble = createCobblePbrSet();
    this.pbrSets.push(asphalt, cobble);

    // Sidewalk concrete slab foundation
    const baseGround = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 240),
      new THREE.MeshStandardMaterial({ color: 0xa49480, roughness: 0.94 })
    );
    baseGround.rotation.x = -Math.PI / 2;
    baseGround.position.y = -0.05;
    baseGround.receiveShadow = true;
    this.group.add(baseGround);

    this.roadMat = new THREE.MeshStandardMaterial({
      map: asphalt.map,
      roughnessMap: asphalt.roughnessMap,
      bumpMap: asphalt.bumpMap,
      bumpScale: 0.06,
      roughness: 0.9,
      metalness: 0.05,
    });
    this.alleyMat = new THREE.MeshStandardMaterial({
      map: cobble.map,
      roughnessMap: cobble.roughnessMap,
      bumpMap: cobble.bumpMap,
      bumpScale: 0.08,
      roughness: 0.92,
      metalness: 0.03,
    });

    // Main 14m wide vertical & horizontal roads (y = 0.01)
    for (const c of DISTRICT.roadCenters) {
      const vRoad = new THREE.Mesh(new THREE.PlaneGeometry(DISTRICT.roadWidth, 118), this.roadMat);
      vRoad.rotation.x = -Math.PI / 2;
      vRoad.position.set(c, 0.01, 0);
      vRoad.receiveShadow = true;
      this.group.add(vRoad);

      const hRoad = new THREE.Mesh(new THREE.PlaneGeometry(118, DISTRICT.roadWidth), this.roadMat);
      hRoad.rotation.x = -Math.PI / 2;
      hRoad.position.set(0, 0.012, c);
      hRoad.receiveShadow = true;
      this.group.add(hRoad);
    }

    // Roundabout ring (flush with main roads)
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(DISTRICT.roundaboutInnerRadius, DISTRICT.roundaboutOuterRadius, 48),
      this.roadMat
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.014;
    ring.receiveShadow = true;
    this.group.add(ring);

    // FIXED BUG: Shortcut alleys now fit cleanly BETWEEN main roads ([7..45] => length 38m, center ±26)
    // ZERO overlap onto main asphalt lanes!
    const alleySegs: [number, number, number, number][] = [
      // Vertical legs (x = ±26, z spans 7..45 or -45..-7)
      [-26, -26, DISTRICT.alleyWidth, 38],
      [26, -26, DISTRICT.alleyWidth, 38],
      [-26, 26, DISTRICT.alleyWidth, 38],
      [26, 26, DISTRICT.alleyWidth, 38],
      // Horizontal legs (z = ±26, x spans 7..45 or -45..-7)
      [-26, -26, 38, DISTRICT.alleyWidth],
      [26, -26, 38, DISTRICT.alleyWidth],
      [-26, 26, 38, DISTRICT.alleyWidth],
      [26, 26, 38, DISTRICT.alleyWidth],
    ];
    for (const [x, z, w, d] of alleySegs) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), this.alleyMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.008, z);
      m.receiveShadow = true;
      this.group.add(m);
    }

    // Road lane dashes & zebra crossings (above road plane at y = 0.025)
    const dashMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
    const zebraMat = new THREE.MeshBasicMaterial({ color: 0xe5e7eb });
    for (const c of DISTRICT.roadCenters) {
      for (let t = -48; t <= 48; t += 8) {
        if (Math.abs(t) < 22 && c === 0) continue;
        if (Math.abs(t) < 8 || Math.abs(Math.abs(t) - 52) < 8) continue;
        const d1 = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 3.2), dashMat);
        d1.rotation.x = -Math.PI / 2;
        d1.position.set(c, 0.024, t);
        this.group.add(d1);

        const d2 = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.28), dashMat);
        d2.rotation.x = -Math.PI / 2;
        d2.position.set(t, 0.024, c);
        this.group.add(d2);
      }
    }

    const crossings = [
      { x: 0, z: -43, horiz: true },
      { x: 0, z: 43, horiz: true },
      { x: -43, z: 0, horiz: false },
      { x: 43, z: 0, horiz: false },
    ];
    for (const cr of crossings) {
      for (let i = -5; i <= 5; i += 2) {
        const stripe = new THREE.Mesh(
          new THREE.PlaneGeometry(cr.horiz ? 0.9 : 3.2, cr.horiz ? 3.2 : 0.9),
          zebraMat
        );
        stripe.rotation.x = -Math.PI / 2;
        stripe.position.set(cr.horiz ? cr.x + i : cr.x, 0.026, cr.horiz ? cr.z : cr.z + i);
        this.group.add(stripe);
      }
    }

    // Subtle sidewalk kerb stones bordering the 4 outer quadrant blocks
    const kerbMat = new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.9 });
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const edgeX = sx * 44.6;
        const edgeZ = sz * 44.6;
        const stripV = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.16, 36), kerbMat);
        stripV.position.set(edgeX, 0.08, sz * 26);
        const stripH = new THREE.Mesh(new THREE.BoxGeometry(36, 0.16, 0.45), kerbMat);
        stripH.position.set(sx * 26, 0.08, edgeZ);
        this.group.add(stripV, stripH);
      }
    }
  }

  private buildRoundaboutClockTower() {
    const r = DISTRICT.roundaboutInnerRadius;
    const kerbTex = createStripeTexture('#FACC15', '#18181B');
    kerbTex.repeat.set(10, 1);

    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r + 0.35, 0.72, 40),
      new THREE.MeshStandardMaterial({ map: kerbTex, roughness: 0.72 })
    );
    plinth.position.y = 0.36;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    this.group.add(plinth);

    const lawn = new THREE.Mesh(
      new THREE.CylinderGeometry(r - 0.55, r - 0.55, 0.14, 36),
      new THREE.MeshStandardMaterial({ color: 0x3b7a38, roughness: 0.95 })
    );
    lawn.position.y = 0.76;
    lawn.receiveShadow = true;
    this.group.add(lawn);

    const planterMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.8 });
    const flowerMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.82 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f7d32, roughness: 0.85 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const px = Math.cos(a) * (r - 1.85);
      const pz = Math.sin(a) * (r - 1.85);
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.42, 0.65, 12), planterMat);
      pot.position.set(px, 1.1, pz);
      pot.castShadow = true;
      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.56, 1), i % 2 === 0 ? flowerMat : leafMat);
      bush.position.set(px, 1.62, pz);
      this.group.add(pot, bush);
    }

    const stone = new THREE.MeshStandardMaterial({ color: 0xd9b38c, roughness: 0.84 });
    const redStone = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.75 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.28, metalness: 0.75 });

    const base = new THREE.Mesh(new THREE.BoxGeometry(4.5, 2.2, 4.5), redStone);
    base.position.y = 1.9;
    base.castShadow = true;
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(3.2, 8.2, 3.2), stone);
    shaft.position.y = 7.0;
    shaft.castShadow = true;
    const trim = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.6, 3.8), redStone);
    trim.position.y = 11.2;
    this.group.add(base, shaft, trim);

    const faceMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const cg = new THREE.Group();
      cg.position.set(Math.sin(a) * 1.63, 9.6, Math.cos(a) * 1.63);
      cg.rotation.y = a;
      cg.add(new THREE.Mesh(new THREE.CircleGeometry(0.95, 24), faceMat));
      const hand = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.66, 0.04), new THREE.MeshBasicMaterial({ color: 0x18181b }));
      hand.position.set(0, 0.24, 0.03);
      cg.add(hand);
      this.clockHands.push(hand);
      this.group.add(cg);
    }

    const dome = new THREE.Mesh(new THREE.SphereGeometry(1.9, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), redStone);
    dome.position.y = 11.45;
    dome.castShadow = true;
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.32, 2.6, 14), gold);
    spire.position.y = 14.3;
    const flag = new THREE.Mesh(
      new THREE.PlaneGeometry(2.2, 0.85),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.72, side: THREE.DoubleSide })
    );
    flag.position.set(1.1, 15.1, 0);
    this.group.add(dome, spire, flag);
    this.flags.push(flag);

    const chowkSign = new THREE.Mesh(
      new THREE.BoxGeometry(4.8, 0.92, 0.2),
      new THREE.MeshStandardMaterial({ map: createShopSignTexture('MASALA CHOWK', '#7C2D12', '#FACC15'), roughness: 0.45 })
    );
    chowkSign.position.set(0, 3.0, 2.34);
    this.group.add(chowkSign);
  }

  private buildBuildings() {
    const acMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.55, metalness: 0.25 });
    const tankMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55 });
    const dishMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.4 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.35 });

    for (const b of DISTRICT_BUILDINGS) {
      const facade = createFacadePbrSet(b.colorHex, b.trimHex, true);
      this.pbrSets.push(facade);
      const bodyMat = new THREE.MeshStandardMaterial({
        map: facade.map,
        roughnessMap: facade.roughnessMap,
        bumpMap: facade.bumpMap,
        bumpScale: 0.08,
        roughness: 0.85,
      });
      const trimMat = new THREE.MeshStandardMaterial({ color: b.trimHex, roughness: 0.68 });

      const mesh = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), bodyMat);
      mesh.position.set(b.x, b.h * 0.5, b.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);

      const roof = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.45, 0.65, b.d + 0.45), trimMat);
      roof.position.set(b.x, b.h + 0.25, b.z);
      this.group.add(roof);

      // Rooftop water tank + TV dish
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 1.35, 14), tankMat);
      tank.position.set(b.x + b.w * 0.22, b.h + 1.15, b.z - b.d * 0.2);
      tank.castShadow = true;
      const dish = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 8, 0, Math.PI * 2, 0, 0.6), dishMat);
      dish.position.set(b.x - b.w * 0.25, b.h + 1.05, b.z + b.d * 0.16);
      dish.rotation.x = Math.PI * 0.4;
      this.group.add(tank, dish);

      // Shop sign facing road
      const faceZ = Math.abs(b.z) > Math.abs(b.x) ? -Math.sign(b.z) : 0;
      const faceX = faceZ === 0 ? -Math.sign(b.x) : 0;
      const signMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(Math.min(b.w, b.d) * 0.84, 1.65),
        new THREE.MeshStandardMaterial({ map: createShopSignTexture(b.shopSign, b.signHex), roughness: 0.42 })
      );
      signMesh.position.set(
        b.x + faceX * (b.w * 0.5 + 0.08),
        3.55,
        b.z + faceZ * (b.d * 0.5 + 0.08)
      );
      signMesh.rotation.y = faceZ > 0 ? 0 : faceZ < 0 ? Math.PI : faceX > 0 ? Math.PI / 2 : -Math.PI / 2;
      this.group.add(signMesh);

      // AC outdoor unit
      const ac = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.65, 0.48), acMat);
      ac.position.set(b.x + faceX * (b.w * 0.5 + 0.25) + (faceZ !== 0 ? 2.4 : 0), 5.6, b.z + faceZ * (b.d * 0.5 + 0.25) + (faceX !== 0 ? 2.4 : 0));
      this.group.add(ac);

      if (b.hasAwning) {
        const awning = new THREE.Mesh(
          new THREE.BoxGeometry(faceZ !== 0 ? b.w * 0.9 : 1.7, 0.18, faceZ !== 0 ? 1.7 : b.d * 0.9),
          new THREE.MeshStandardMaterial({ color: b.awningHex, roughness: 0.62, metalness: 0.25 })
        );
        awning.position.set(b.x + faceX * (b.w * 0.5 + 0.8), 2.68, b.z + faceZ * (b.d * 0.5 + 0.8));
        awning.castShadow = true;
        this.group.add(awning);
      }

      if (b.hasBalcony && b.h >= 10) {
        const balcW = faceZ !== 0 ? b.w * 0.62 : 1.15;
        const balcD = faceZ !== 0 ? 1.15 : b.d * 0.62;
        const floor = new THREE.Mesh(new THREE.BoxGeometry(balcW, 0.18, balcD), trimMat);
        floor.position.set(b.x + faceX * (b.w * 0.5 + 0.55), 6.5, b.z + faceZ * (b.d * 0.5 + 0.55));
        const rail = new THREE.Mesh(new THREE.BoxGeometry(balcW, 0.68, balcD), railMat);
        rail.position.set(b.x + faceX * (b.w * 0.5 + 0.55), 6.9, b.z + faceZ * (b.d * 0.5 + 0.55));
        rail.scale.set(faceZ !== 0 ? 0.96 : 0.12, 1, faceZ !== 0 ? 0.12 : 0.96);
        this.group.add(floor, rail);
      }
    }
  }

  private buildRoadsideStalls() {
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6f431f, roughness: 0.88 });
    const counterMat = new THREE.MeshStandardMaterial({ color: 0xd9a05b, roughness: 0.72 });
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x52525b, metalness: 0.6, roughness: 0.35 });

    for (const s of ROADSIDE_STALLS) {
      const sg = new THREE.Group();
      sg.position.set(s.x, 0, s.z);
      sg.rotation.y = s.rotY;

      const base = new THREE.Mesh(new THREE.BoxGeometry(s.w, 1.05, s.d), woodMat);
      base.position.y = 0.525;
      base.castShadow = true;
      base.receiveShadow = true;
      const top = new THREE.Mesh(new THREE.BoxGeometry(s.w + 0.16, 0.12, s.d + 0.16), counterMat);
      top.position.y = 1.08;
      sg.add(base, top);

      for (const sx of [-s.w * 0.46, s.w * 0.46]) {
        for (const sz of [-s.d * 0.44, s.d * 0.44]) {
          const p = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.35, 8), poleMat);
          p.position.set(sx, 1.9, sz);
          sg.add(p);
        }
      }
      const canopy = new THREE.Mesh(
        new THREE.BoxGeometry(s.w + 0.75, 0.2, s.d + 0.75),
        new THREE.MeshStandardMaterial({ color: s.canopyHex, roughness: 0.76 })
      );
      canopy.position.y = 2.98;
      canopy.castShadow = true;
      sg.add(canopy);

      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(s.w * 0.9, 0.56),
        new THREE.MeshBasicMaterial({ map: createShopSignTexture(s.name.toUpperCase(), s.canopyHex, '#18181B'), side: THREE.DoubleSide })
      );
      sign.position.set(0, 2.98, s.d * 0.5 + 0.4);
      sg.add(sign);

      for (let i = -1; i <= 1; i++) {
        const jar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.16, 0.14, 0.34, 10),
          new THREE.MeshStandardMaterial({ color: i === 0 ? 0xfacc15 : i < 0 ? 0x16a34a : 0xef4444, roughness: 0.28 })
        );
        jar.position.set(i * 0.85, 1.32, 0.2);
        sg.add(jar);
      }
      this.group.add(sg);
    }
  }

  private buildTrafficLightsLampsAndWires() {
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.38 });
    const housingMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 });

    TRAFFIC_LIGHT_POSITIONS.forEach((tl, idx) => {
      const g = new THREE.Group();
      g.position.set(tl.x, 0, tl.z);
      g.rotation.y = tl.rotY;

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 5.4, 12), poleMat);
      pole.position.y = 2.7;
      pole.castShadow = true;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.14, 0.14), poleMat);
      arm.position.set(1.0, 5.1, 0);
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.45, 0.45), housingMat);
      box.position.set(1.9, 4.9, 0);
      g.add(pole, arm, box);

      const red = new THREE.MeshBasicMaterial({ color: 0xef4444 });
      const yellow = new THREE.MeshBasicMaterial({ color: 0x451a03 });
      const green = new THREE.MeshBasicMaterial({ color: 0x14532d });
      for (const [by, mat] of [[5.35, red], [4.9, yellow], [4.45, green]] as [number, THREE.MeshBasicMaterial][]) {
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), mat);
        bulb.position.set(1.9, by, 0.24);
        g.add(bulb);
      }
      this.trafficLights.push({ red, yellow, green, phaseOffset: idx * 3 });
      this.group.add(g);
    });

    this.lampGlowMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
    const lampSpots = [
      [-58, -28], [-58, 28], [58, -28], [58, 28],
      [-28, -58], [28, -58], [-28, 58], [28, 58],
    ];
    lampSpots.forEach(([lx, lz], i) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.125, 6.4, 10), poleMat);
      pole.position.set(lx, 3.2, lz);
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.2, 0.36), this.lampGlowMat);
      bulb.position.set(lx, 6.42, lz);
      this.group.add(pole, bulb);
      if (i % 2 === 0) {
        const pl = new THREE.PointLight(0xffd27d, 0, 26, 1.8);
        pl.position.set(lx, 6.0, lz);
        this.group.add(pl);
        this.streetSpotLights.push(pl);
      }
    });

    // Overhead sagging utility cables across main intersections
    const wireMat = new THREE.LineBasicMaterial({ color: 0x18181b });
    const wirePairs: [number, number, number, number][] = [
      [-58, -28, -42, -28], [42, -28, 58, -28],
      [-58, 28, -42, 28], [42, 28, 58, 28],
      [-28, -58, -28, -42], [28, -58, 28, -42],
    ];
    for (const [x1, z1, x2, z2] of wirePairs) {
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(x1, 6.1, z1),
        new THREE.Vector3((x1 + x2) / 2, 5.2, (z1 + z2) / 2),
        new THREE.Vector3(x2, 6.1, z2)
      );
      const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(10));
      this.group.add(new THREE.Line(geo, wireMat));
    }
  }

  private buildConstructionZoneAndParking() {
    // Construction corner at NW apron (-43, -43)
    const cg = new THREE.Group();
    cg.position.set(-43.5, 0, -43.5);
    const brickMat = new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.92 });
    const bricks = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.1, 1.4), brickMat);
    bricks.position.set(0, 0.55, 0);
    bricks.castShadow = true;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.0, 8), new THREE.MeshStandardMaterial({ color: 0x27272a }));
    pole.position.set(1.4, 1.0, 0);
    this.hazardBeaconMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), this.hazardBeaconMat);
    beacon.position.set(1.4, 2.15, 0);
    cg.add(bricks, pole, beacon);
    this.group.add(cg);

    // Parked scooters & auto in NE bay (43, -43) — clearly off the drivable road
    const parkPositions: [number, number, number, string][] = [
      [43.8, -44.2, -Math.PI / 2, '/models/scooter_classic.glb'],
      [43.8, -42.2, -Math.PI / 2, '/models/motorcycle.glb'],
      [-43.8, 43.2, Math.PI / 2, '/models/scooter_sport.glb'],
    ];
    for (const [px, pz, pyaw, file] of parkPositions) {
      const m = this.assets.instantiate(file, '#0EA5E9');
      if (m) {
        m.position.set(px, 0, pz);
        m.rotation.y = pyaw;
        this.group.add(m);
      }
    }
  }

  private buildPedestrians() {
    const shirtPalette = [0xf97316, 0x0ea5e9, 0xe11d48, 0x16a34a, 0xa855f7, 0xfacc15];
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xc68642, roughness: 0.72 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });

    const paths: [number, number, number, number][] = [
      [-44, -18, -44, 18], [44, -18, 44, 18],
      [-18, -44, 18, -44], [-18, 44, 18, 44],
      [-31, -40, -31, -32], [31, 32, 31, 40],
      [-40, 31, -32, 31], [32, -31, 40, -31],
    ];
    paths.forEach(([x1, z1, x2, z2], idx) => {
      const g = new THREE.Group();
      const shirt = new THREE.MeshStandardMaterial({ color: shirtPalette[idx % shirtPalette.length], roughness: 0.75 });
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.20, 0.56, 6, 10), shirt);
      body.position.y = 1.08;
      body.castShadow = true;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), skinMat);
      head.position.y = 1.66;
      const leftLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.42, 4, 8), pantsMat);
      leftLeg.position.set(-0.09, 0.42, 0);
      const rightLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.42, 4, 8), pantsMat);
      rightLeg.position.set(0.09, 0.42, 0);
      g.add(body, head, leftLeg, rightLeg);
      this.group.add(g);
      this.pedestrians.push({
        group: g,
        leftLeg,
        rightLeg,
        x1, z1, x2, z2,
        speed: 1.5 + (idx % 3) * 0.4,
        t: (idx * 0.27) % 1,
        dir: idx % 2 === 0 ? 1 : -1,
      });
    });
  }

  private buildFestivalBuntings() {
    const colors = [0xf59e0b, 0xe11d48, 0x16a34a, 0x0ea5e9, 0xfacc15];
    const spans: [number, number, number, number][] = [
      [-30, -26, -22, -26], [22, -26, 30, -26],
      [-30, 26, -22, 26], [22, 26, 30, 26],
      [-26, -30, -26, -22], [26, -30, 26, -22],
      [-26, 22, -26, 30], [26, 22, 26, 30],
    ];
    const ropeMat = new THREE.MeshBasicMaterial({ color: 0x292524 });
    spans.forEach(([x1, z1, x2, z2]) => {
      const cx = (x1 + x2) / 2;
      const cz = (z1 + z2) / 2;
      const len = Math.hypot(x2 - x1, z2 - z1);
      const ang = Math.atan2(x2 - x1, z2 - z1);
      const rope = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, len), ropeMat);
      rope.position.set(cx, 5.8, cz);
      rope.rotation.y = ang;
      this.group.add(rope);
      for (let i = 0; i < 6; i++) {
        const t = (i + 0.5) / 6 - 0.5;
        const flag = new THREE.Mesh(
          new THREE.ConeGeometry(0.28, 0.55, 3),
          new THREE.MeshBasicMaterial({ color: colors[i % colors.length] })
        );
        flag.rotation.z = Math.PI;
        flag.position.set(cx + Math.sin(ang) * t * len, 5.52, cz + Math.cos(ang) * t * len);
        this.group.add(flag);
      }
    });
  }

  private buildDeliveryZones() {
    for (const z of DELIVERY_ZONES) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(z.radius - 0.85, z.radius, 36),
        new THREE.MeshBasicMaterial({ color: z.colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(z.x, 0.06, z.z);
      const disc = new THREE.Mesh(
        new THREE.CircleGeometry(z.radius - 0.85, 32),
        new THREE.MeshBasicMaterial({ color: z.colorHex, transparent: true, opacity: 0.16, depthWrite: false })
      );
      disc.rotation.x = -Math.PI / 2;
      disc.position.set(z.x, 0.04, z.z);
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(z.radius * 0.45, z.radius * 0.55, 16, 20, 1, true),
        new THREE.MeshBasicMaterial({ color: z.colorHex, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false })
      );
      pillar.position.set(z.x, 8, z.z);
      this.group.add(ring, disc, pillar);
      this.deliveryBeacons.set(z.id, { ring, pillar });
    }
  }

  private buildBoostPadsAndBreakers() {
    const padTex = createBoostPadTexture();
    const padMat = new THREE.MeshBasicMaterial({ map: padTex });
    for (const bp of BOOST_PADS) {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(bp.w, bp.d), padMat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.rotation.z = Math.atan2(bp.dirX, bp.dirZ);
      mesh.position.set(bp.x, 0.04, bp.z);
      this.group.add(mesh);
    }

    const sbTex = createStripeTexture('#FACC15', '#18181B');
    sbTex.repeat.set(4, 1);
    const sbMat = new THREE.MeshStandardMaterial({ map: sbTex, roughness: 0.72 });
    for (const sb of SPEED_BREAKERS) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(sb.w, 0.22, sb.d), sbMat);
      mesh.position.set(sb.x, 0.07, sb.z);
      mesh.receiveShadow = true;
      this.group.add(mesh);
    }
  }

  private buildBoundaryBarricades() {
    const half = DISTRICT.boundsHalf + 0.55;
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x52525b, roughness: 0.88 });
    const stripeTex = createStripeTexture('#F59E0B', '#18181B');
    stripeTex.repeat.set(26, 1);
    const railMat = new THREE.MeshStandardMaterial({ map: stripeTex, roughness: 0.65 });
    const walls = [
      { x: 0, z: -half, w: half * 2, d: 0.65 },
      { x: 0, z: half, w: half * 2, d: 0.65 },
      { x: -half, z: 0, w: 0.65, d: half * 2 },
      { x: half, z: 0, w: 0.65, d: half * 2 },
    ];
    for (const w of walls) {
      const base = new THREE.Mesh(new THREE.BoxGeometry(w.w, 0.72, w.d), concreteMat);
      base.position.set(w.x, 0.36, w.z);
      base.castShadow = true;
      base.receiveShadow = true;
      const top = new THREE.Mesh(new THREE.BoxGeometry(w.w, 0.38, w.d * 0.82), railMat);
      top.position.set(w.x, 0.91, w.z);
      this.group.add(base, top);
    }
  }

  private buildDistantSkylineAndTrees() {
    // Detailed multi-cluster neem/banyan trees
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.94 });
    const leafMats = [
      new THREE.MeshStandardMaterial({ color: 0x2c6e2f, roughness: 0.86 }),
      new THREE.MeshStandardMaterial({ color: 0x3b843b, roughness: 0.84 }),
      new THREE.MeshStandardMaterial({ color: 0x4c8c38, roughness: 0.88 }),
    ];
    const treeSpots: [number, number][] = [
      [-16, -66], [16, -66], [-16, 66], [16, 66],
      [-66, -16], [-66, 16], [66, -16], [66, 16],
      [-54, -68], [54, -68], [-54, 68], [54, 68],
      [-68, -54], [-68, 54], [68, -54], [68, 54],
    ];
    treeSpots.forEach(([tx, tz], idx) => {
      const tg = new THREE.Group();
      tg.position.set(tx, 0, tz);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.72, 5.4, 10), trunkMat);
      trunk.position.y = 2.7;
      trunk.castShadow = true;
      tg.add(trunk);
      const puffs: [number, number, number, number][] = [
        [0, 6.2, 0, 2.5], [1.6, 5.8, 1.0, 1.85], [-1.5, 5.6, -0.9, 1.9], [0.4, 7.6, -0.6, 1.75],
      ];
      puffs.forEach(([px, py, pz, pr], pi) => {
        const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(pr, 1), leafMats[(idx + pi) % leafMats.length]);
        crown.position.set(px, py, pz);
        crown.scale.y = 0.78;
        crown.castShadow = true;
        tg.add(crown);
      });
      this.group.add(tg);
    });

    // Instanced distant Indian city skyline ring
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshStandardMaterial({ color: 0xbfa388, roughness: 0.92 });
    const count = 36;
    const skyline = new THREE.InstancedMesh(geo, mat, count);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const rad = 104 + (i % 3) * 12;
      const w = 14 + (i % 4) * 4;
      const d = 12 + (i % 3) * 4;
      const h = 20 + ((i * 13) % 34);
      dummy.position.set(Math.cos(angle) * rad, h * 0.5, Math.sin(angle) * rad);
      dummy.rotation.set(0, -angle, 0);
      dummy.scale.set(w, h, d);
      dummy.updateMatrix();
      skyline.setMatrixAt(i, dummy.matrix);
    }
    this.group.add(skyline);
  }

  private buildDynamicProps(defs: DestructiblePropDef[]) {
    const crateMat = new THREE.MeshStandardMaterial({ color: 0xa46d34, roughness: 0.88 });
    const barrelMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.42, metalness: 0.5 });
    const barMat = new THREE.MeshStandardMaterial({ map: createStripeTexture('#F59E0B', '#18181B'), roughness: 0.65 });

    for (const d of defs) {
      let obj: THREE.Object3D;
      if (d.kind === 'cone') {
        obj =
          this.assets.instantiate('/models/traffic_cone.glb') ??
          new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.76, 12), new THREE.MeshStandardMaterial({ color: 0xf97316 }));
      } else if (d.kind === 'barrel') {
        obj = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 1.1, 16), barrelMat);
      } else if (d.kind === 'barricade') {
        obj = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.1, 0.48), barMat);
      } else {
        obj = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 0.95), crateMat);
      }
      obj.position.set(d.x, 0.55, d.z);
      obj.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });
      this.group.add(obj);
      this.propMeshes.set(d.id, obj);
    }
  }

  private buildRainSystem() {
    const count = 520;
    const dropGeo = new THREE.BoxGeometry(0.035, 1.15, 0.035);
    const dropMat = new THREE.MeshBasicMaterial({ color: 0xdbeafe, transparent: true, opacity: 0.46 });
    this.rainLines = new THREE.InstancedMesh(dropGeo, dropMat, count);
    this.rainLines.frustumCulled = false;
    this.rainLines.visible = false;
    for (let i = 0; i < count; i++) {
      this.rainSeeds.push({
        x: (Math.random() - 0.5) * 90,
        y: Math.random() * 28,
        z: (Math.random() - 0.5) * 90,
        sp: 26 + Math.random() * 12,
      });
    }
    this.group.add(this.rainLines);
  }

  private buildSafeZoneRing() {
    this.safeZoneMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 18, 48, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x16a34a, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })
    );
    this.safeZoneMesh.position.y = 9;
    this.safeZoneMesh.visible = false;
    this.group.add(this.safeZoneMesh);
  }

  syncDynamicProps(propBodies: DynamicPropBody[]) {
    for (const pb of propBodies) {
      const obj = this.propMeshes.get(pb.def.id);
      if (!obj) continue;
      const t = pb.body.translation();
      const r = pb.body.rotation();
      obj.position.set(t.x, t.y, t.z);
      obj.quaternion.set(r.x, r.y, r.z, r.w);
    }
  }

  update(
    elapsed: number,
    dt: number,
    activeTargetZoneId?: string,
    showSafeZone = false,
    safeZoneRadius = 78,
    focusX = 0,
    focusZ = 0
  ) {
    for (const hand of this.clockHands) hand.rotation.z = -elapsed * 0.25;
    for (const flag of this.flags) flag.rotation.y = Math.sin(elapsed * 4.5) * 0.22;

    if (this.hazardBeaconMat) {
      this.hazardBeaconMat.color.setHex(Math.floor(elapsed * 3) % 2 === 0 ? 0xf59e0b : 0x451a03);
    }

    for (const tl of this.trafficLights) {
      const cycle = (elapsed + tl.phaseOffset) % 12;
      tl.green.color.setHex(cycle < 5 ? 0x22c55e : 0x14532d);
      tl.yellow.color.setHex(cycle >= 5 && cycle < 6.5 ? 0xfacc15 : 0x451a03);
      tl.red.color.setHex(cycle >= 6.5 ? 0xef4444 : 0x450a0a);
    }

    // Living sidewalk pedestrians
    for (const ped of this.pedestrians) {
      const len = Math.max(1, Math.hypot(ped.x2 - ped.x1, ped.z2 - ped.z1));
      ped.t += (ped.speed / len) * dt * ped.dir;
      if (ped.t >= 1) { ped.t = 1; ped.dir = -1; }
      if (ped.t <= 0) { ped.t = 0; ped.dir = 1; }
      const x = ped.x1 + (ped.x2 - ped.x1) * ped.t;
      const z = ped.z1 + (ped.z2 - ped.z1) * ped.t;
      ped.group.position.set(x, 0, z);
      ped.group.rotation.y = Math.atan2((ped.x2 - ped.x1) * ped.dir, (ped.z2 - ped.z1) * ped.dir);
      const swing = Math.sin(elapsed * 7 + ped.x1) * 0.35;
      ped.leftLeg.rotation.x = swing;
      ped.rightLeg.rotation.x = -swing;
    }

    // Monsoon rain droplets tracking around camera/player
    if (this.rainLines && this.rainLines.visible) {
      for (let i = 0; i < this.rainSeeds.length; i++) {
        const s = this.rainSeeds[i];
        s.y -= s.sp * dt;
        if (s.y < -1) s.y = 26;
        this.rainDummy.position.set(focusX + s.x, s.y, focusZ + s.z);
        this.rainDummy.rotation.set(0.08, 0, 0.06);
        this.rainDummy.updateMatrix();
        this.rainLines.setMatrixAt(i, this.rainDummy.matrix);
      }
      this.rainLines.instanceMatrix.needsUpdate = true;
    }

    this.deliveryBeacons.forEach((b, id) => {
      const isTarget = id === activeTargetZoneId;
      const pulse = 1 + Math.sin(elapsed * (isTarget ? 7 : 2.5)) * (isTarget ? 0.14 : 0.05);
      b.ring.scale.setScalar(pulse);
      (b.pillar.material as THREE.MeshBasicMaterial).opacity = isTarget ? 0.38 : 0.12;
      b.pillar.scale.set(isTarget ? 1.15 : 0.85, isTarget ? 1.4 : 0.8, isTarget ? 1.15 : 0.85);
    });

    this.safeZoneMesh.visible = showSafeZone;
    if (showSafeZone) this.safeZoneMesh.scale.set(safeZoneRadius, 1, safeZoneRadius);
  }

  dispose() {
    this.skyTextures.forEach((t) => t.dispose());
    for (const p of this.pbrSets) {
      p.map.dispose();
      p.roughnessMap.dispose();
      p.bumpMap.dispose();
    }
    this.scene.remove(this.group);
  }
}
