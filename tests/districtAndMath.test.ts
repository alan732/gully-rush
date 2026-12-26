import { describe, expect, it } from 'vitest';
import {
  AI_WAYPOINTS,
  DELIVERY_ZONES,
  DISTRICT,
  DISTRICT_BUILDINGS,
  PARCEL_SPAWNS,
  PLAYER_SPAWNS,
  POWERUP_SPAWNS,
  distXZ,
  isPointInsideBuilding,
  isWithinPunchArc,
  rankResults,
  resolveCircleBuildingPush,
  sanitizePlayerName,
  sanitizeRoomCode,
} from '../shared/src/index.js';

describe('Masala Chowk district geometry invariants', () => {
  it('keeps all player spawns clear of buildings and roundabout island', () => {
    for (const sp of PLAYER_SPAWNS) {
      for (const b of DISTRICT_BUILDINGS) {
        expect(isPointInsideBuilding(sp.x, sp.z, b, 0.8), `spawn ${sp.x},${sp.z} inside ${b.id}`).toBe(false);
      }
      expect(distXZ(sp.x, sp.z, 0, 0)).toBeGreaterThan(DISTRICT.roundaboutInnerRadius + 1);
    }
  });

  it('keeps all parcel spawns, power-ups, delivery zones, and AI waypoints clear of buildings', () => {
    const allPts = [
      ...PARCEL_SPAWNS,
      ...POWERUP_SPAWNS,
      ...DELIVERY_ZONES,
      ...AI_WAYPOINTS,
    ];
    for (const pt of allPts) {
      for (const b of DISTRICT_BUILDINGS) {
        expect(isPointInsideBuilding(pt.x, pt.z, b, 0.5), `point ${pt.x},${pt.z} inside ${b.id}`).toBe(false);
      }
      expect(distXZ(pt.x, pt.z, 0, 0)).toBeGreaterThan(DISTRICT.roundaboutInnerRadius + 0.5);
    }
  });
});

describe('Shared gameplay math and validation helpers', () => {
  it('pushes colliding scooter circle cleanly outside a building box', () => {
    const b = DISTRICT_BUILDINGS[0];
    const inside = resolveCircleBuildingPush(b.x + b.w * 0.5 - 0.2, b.z, 1.0, b);
    expect(inside.hit).toBe(true);
    expect(isPointInsideBuilding(inside.x, inside.z, b, 0.99)).toBe(false);
  });

  it('evaluates punch arc accurately', () => {
    expect(isWithinPunchArc(0, 0, 0, 0, 3.0, 4.0, 0.25)).toBe(true); // straight ahead (+Z)
    expect(isWithinPunchArc(0, 0, 0, 0, -3.0, 4.0, 0.25)).toBe(false); // behind attacker
    expect(isWithinPunchArc(0, 0, 0, 0, 6.0, 4.0, 0.25)).toBe(false); // out of range
  });

  it('ranks leaderboard rows by score, survivalTime, deliveries, and KOs', () => {
    const ranked = rankResults([
      { id: 'b', name: 'B', isBot: false, characterId: 'bunty', scooterId: 'chai_express', paintHex: '#fff', score: 100, deliveries: 1, steals: 0, kos: 0, survivalTime: 20, bestStreak: 0 },
      { id: 'a', name: 'A', isBot: false, characterId: 'pinky', scooterId: 'mirchi_gt', paintHex: '#fff', score: 250, deliveries: 2, steals: 1, kos: 1, survivalTime: 40, bestStreak: 1 },
      { id: 'c', name: 'C', isBot: true, characterId: 'raju', scooterId: 'dabba_hauler', paintHex: '#fff', score: 100, deliveries: 1, steals: 0, kos: 1, survivalTime: 55, bestStreak: 1 },
    ]);
    expect(ranked.map((r) => r.id)).toEqual(['a', 'c', 'b']);
    expect(ranked[0].rank).toBe(1);
    expect(ranked[2].rank).toBe(3);
  });

  it('sanitizes names and room codes safely', () => {
    expect(sanitizePlayerName('  <Bunty>!  ')).toBe('Bunty');
    expect(sanitizePlayerName('')).toBe('Gully Rider');
    expect(sanitizeRoomCode('ab-3z!')).toBe('AB3Z');
  });
});
