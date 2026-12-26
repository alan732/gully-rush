import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { logger } from './Logger';

const MODEL_PATHS = [
  '/models/scooter_classic.glb',
  '/models/scooter_sport.glb',
  '/models/auto_rickshaw.glb',
  '/models/motorcycle.glb',
  '/models/parcel_box.glb',
  '/models/chappal.glb',
  '/models/rocket.glb',
  '/models/traffic_cone.glb',
];

export class AssetLoader {
  private loader = new GLTFLoader();
  private cache = new Map<string, THREE.Group>();
  private loadingPromise: Promise<void> | null = null;

  preloadAll(): Promise<void> {
    if (this.loadingPromise) return this.loadingPromise;
    this.loadingPromise = Promise.all(
      MODEL_PATHS.map(async (path) => {
        try {
          const gltf: GLTF = await this.loader.loadAsync(path);
          gltf.scene.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) {
              const mesh = obj as THREE.Mesh;
              mesh.castShadow = true;
              mesh.receiveShadow = true;
            }
          });
          this.cache.set(path, gltf.scene);
        } catch (err) {
          logger.warn('Assets', `Failed loading ${path}, fallback geometry will be used`, err);
        }
      })
    ).then(() => {
      logger.info('Assets', `Loaded ${this.cache.size}/${MODEL_PATHS.length} Blender GLB models`);
    });
    return this.loadingPromise;
  }

  instantiate(path: string, paintHex?: string): THREE.Group | null {
    const src = this.cache.get(path);
    if (!src) return null;
    const clone = src.clone(true);
    clone.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        if (mesh.material) {
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          const nextMats = mats.map((m) => {
            const c = m.clone();
            if (paintHex && c.name.includes('BodyPaint') && 'color' in c) {
              (c as THREE.MeshStandardMaterial).color.set(paintHex);
            }
            return c;
          });
          mesh.material = Array.isArray(mesh.material) ? nextMats : nextMats[0];
        }
      }
    });
    return clone;
  }
}
