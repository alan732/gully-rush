import type { MatchResultRow } from '../types/game.js';
import type { BoxBuilding } from '../data/districtMap.js';

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function wrapAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function lerpAngle(a: number, b: number, t: number): number {
  return a + wrapAngle(b - a) * t;
}

export function distXZ(ax: number, az: number, bx: number, bz: number): number {
  const dx = ax - bx;
  const dz = az - bz;
  return Math.hypot(dx, dz);
}

export function sanitizePlayerName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Gully Rider';
  const cleaned = raw.replace(/[^\w\s]/g, '').trim().slice(0, 18);
  return cleaned.length >= 2 ? cleaned : 'Gully Rider';
}

export function sanitizeRoomCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

export function isPointInsideBuilding(x: number, z: number, b: BoxBuilding, margin = 0): boolean {
  const hw = b.w * 0.5 + margin;
  const hd = b.d * 0.5 + margin;
  return Math.abs(x - b.x) < hw && Math.abs(z - b.z) < hd;
}

export function resolveCircleBuildingPush(
  x: number,
  z: number,
  radius: number,
  b: BoxBuilding
): { x: number; z: number; hit: boolean; nx: number; nz: number } {
  const hw = b.w * 0.5;
  const hd = b.d * 0.5;
  const closestX = clamp(x, b.x - hw, b.x + hw);
  const closestZ = clamp(z, b.z - hd, b.z + hd);
  const dx = x - closestX;
  const dz = z - closestZ;
  const distSq = dx * dx + dz * dz;
  if (distSq >= radius * radius) {
    return { x, z, hit: false, nx: 0, nz: 0 };
  }
  if (distSq > 0.00001) {
    const dist = Math.sqrt(distSq);
    const nx = dx / dist;
    const nz = dz / dist;
    return {
      x: closestX + nx * radius,
      z: closestZ + nz * radius,
      hit: true,
      nx,
      nz,
    };
  }
  // Inside box — push out along shallowest axis
  const overlapX = hw - Math.abs(x - b.x);
  const overlapZ = hd - Math.abs(z - b.z);
  if (overlapX < overlapZ) {
    const dir = x >= b.x ? 1 : -1;
    return { x: b.x + dir * (hw + radius), z, hit: true, nx: dir, nz: 0 };
  }
  const dir = z >= b.z ? 1 : -1;
  return { x, z: b.z + dir * (hd + radius), hit: true, nx: 0, nz: dir };
}

export function rankResults(rows: Omit<MatchResultRow, 'rank'>[]): MatchResultRow[] {
  const sorted = [...rows].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.survivalTime !== a.survivalTime) return b.survivalTime - a.survivalTime;
    if (b.deliveries !== a.deliveries) return b.deliveries - a.deliveries;
    return b.kos - a.kos;
  });
  return sorted.map((row, idx) => ({ ...row, rank: idx + 1 }));
}

export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode(length = 5): string {
  let code = '';
  for (let i = 0; i < length; i++) {
    code += ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)];
  }
  return code;
}

export function isWithinPunchArc(
  attackerX: number,
  attackerZ: number,
  attackerYaw: number,
  targetX: number,
  targetZ: number,
  range: number,
  arcCos: number
): boolean {
  const dx = targetX - attackerX;
  const dz = targetZ - attackerZ;
  const dist = Math.hypot(dx, dz);
  if (dist > range || dist < 0.001) return dist <= 1.1;
  const fwdX = Math.sin(attackerYaw);
  const fwdZ = Math.cos(attackerYaw);
  const dot = (dx * fwdX + dz * fwdZ) / dist;
  return dot >= arcCos;
}
