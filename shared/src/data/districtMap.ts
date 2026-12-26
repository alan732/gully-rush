import type { Vec3 } from '../types/game.js';

export interface BoxBuilding {
  id: string;
  name: string;
  shopSign: string;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  colorHex: string;
  trimHex: string;
  signHex: string;
  hasAwning: boolean;
  awningHex: string;
  hasBalcony: boolean;
  rotY?: number;
}

export interface RoadsideStall {
  id: string;
  name: string;
  kind: 'chai' | 'samosa' | 'fruit' | 'flowers';
  x: number;
  z: number;
  w: number;
  d: number;
  rotY: number;
  canopyHex: string;
}

export interface DeliveryZone {
  id: string;
  label: string;
  x: number;
  z: number;
  radius: number;
  colorHex: string;
}

export interface BoostPad {
  id: string;
  x: number;
  z: number;
  w: number;
  d: number;
  dirX: number;
  dirZ: number;
}

export interface SpeedBreaker {
  x: number;
  z: number;
  w: number;
  d: number;
}

export interface TrafficRoute {
  id: string;
  vehicleKind: 'auto' | 'car' | 'bus' | 'motorcycle';
  colorHex: string;
  speed: number;
  waypoints: Vec3[];
}

export interface WaypointNode {
  id: string;
  x: number;
  z: number;
  neighbors: string[];
  isShortcut?: boolean;
}

export interface DestructiblePropDef {
  id: string;
  kind: 'crate' | 'cone' | 'barrel' | 'barricade';
  x: number;
  z: number;
}

/**
 * MASALA CHOWK — Original compact Indian bazaar district.
 * Playable bounds: x in [-60, 60], z in [-60, 60]
 * Road network (14m wide):
 *   - Vertical corridors: x = -52, 0, +52
 *   - Horizontal corridors: z = -52, 0, +52
 *   - Central roundabout ring around (0, 0): outer radius 21m, inner plinth 7.5m
 *   - 4 quadrant shortcut alleys (8m wide) slicing through |x|=26 and |z|=26
 */
export const DISTRICT = {
  name: 'Masala Chowk',
  boundsHalf: 59,
  roadWidth: 14,
  alleyWidth: 8,
  roadCenters: [-52, 0, 52],
  roundaboutInnerRadius: 7.5,
  roundaboutOuterRadius: 21,
  safeZoneMaxRadius: 78,
  safeZoneMinRadius: 14,
};

export const DISTRICT_BUILDINGS: BoxBuilding[] = [
  // NW Quadrant (x < 0, z < 0) — clear of roads (-59..-45, -7..7), roundabout (r=21), and alley ([-30..-22])
  { id: 'b_nw_1', name: 'Sharma Chai', shopSign: 'SHARMA CHAI & BUN', x: -36.5, z: -36.5, w: 12, d: 12, h: 12, colorHex: '#F5E6CA', trimHex: '#D97706', signHex: '#15803D', hasAwning: true, awningHex: '#EA580C', hasBalcony: true },
  { id: 'b_nw_2', name: 'Bittu Tyres', shopSign: 'BITTU TYRE WORKS', x: -36.5, z: -15.5, w: 12, d: 11, h: 9.5, colorHex: '#DCEAF2', trimHex: '#0284C7', signHex: '#1E293B', hasAwning: true, awningHex: '#0284C7', hasBalcony: true },
  { id: 'b_nw_3', name: 'Lakshmi Sweets', shopSign: 'LAKSHMI SWEETS', x: -15.5, z: -36.5, w: 11, d: 12, h: 14.5, colorHex: '#FBD5CE', trimHex: '#BE123C', signHex: '#9A3412', hasAwning: true, awningHex: '#E11D48', hasBalcony: true },

  // NE Quadrant (x > 0, z < 0)
  { id: 'b_ne_1', name: 'Raju Kirana', shopSign: 'RAJU KIRANA STORE', x: 36.5, z: -36.5, w: 12, d: 12, h: 13.5, colorHex: '#E4F0D5', trimHex: '#15803D', signHex: '#B45309', hasAwning: true, awningHex: '#16A34A', hasBalcony: true },
  { id: 'b_ne_2', name: 'Desi Motors', shopSign: 'DESI SCOOTER CARE', x: 36.5, z: -15.5, w: 12, d: 11, h: 10, colorHex: '#FCE7B2', trimHex: '#B45309', signHex: '#7C2D12', hasAwning: true, awningHex: '#D97706', hasBalcony: false },
  { id: 'b_ne_3', name: 'Kala Tailors', shopSign: 'KALA TAILORS', x: 15.5, z: -36.5, w: 11, d: 12, h: 11.5, colorHex: '#E8DFF5', trimHex: '#6D28D9', signHex: '#4C1D95', hasAwning: true, awningHex: '#7C3AED', hasBalcony: true },

  // SW Quadrant (x < 0, z > 0)
  { id: 'b_sw_1', name: 'Gupta Hardware', shopSign: 'GUPTA HARDWARE', x: -36.5, z: 36.5, w: 12, d: 12, h: 11, colorHex: '#F4DFC8', trimHex: '#9A3412', signHex: '#0F172A', hasAwning: true, awningHex: '#B91C1C', hasBalcony: true },
  { id: 'b_sw_2', name: 'Chai & Chat', shopSign: 'CHAI & CHAT HOUSE', x: -36.5, z: 15.5, w: 12, d: 11, h: 13, colorHex: '#D1FAE5', trimHex: '#047857', signHex: '#92400E', hasAwning: true, awningHex: '#059669', hasBalcony: true },
  { id: 'b_sw_3', name: 'Bombay Press', shopSign: 'MASALA PHOTO LAB', x: -15.5, z: 36.5, w: 11, d: 12, h: 10.5, colorHex: '#FEF08A', trimHex: '#CA8A04', signHex: '#BE123C', hasAwning: true, awningHex: '#CA8A04', hasBalcony: false },

  // SE Quadrant (x > 0, z > 0)
  { id: 'b_se_1', name: 'Surya Medical', shopSign: 'SURYA MEDICAL', x: 36.5, z: 36.5, w: 12, d: 12, h: 15, colorHex: '#E0F2FE', trimHex: '#0369A1', signHex: '#DC2626', hasAwning: true, awningHex: '#0369A1', hasBalcony: true },
  { id: 'b_se_2', name: 'Mohan Radio', shopSign: 'MOHAN ELECTRONICS', x: 36.5, z: 15.5, w: 12, d: 11, h: 12, colorHex: '#FFEDD5', trimHex: '#C2410C', signHex: '#1D4ED8', hasAwning: true, awningHex: '#EA580C', hasBalcony: true },
  { id: 'b_se_3', name: 'Anand Bakery', shopSign: 'ANAND BAKERY', x: 15.5, z: 36.5, w: 11, d: 12, h: 10, colorHex: '#FCE7F3', trimHex: '#BE185D', signHex: '#831843', hasAwning: true, awningHex: '#DB2777', hasBalcony: true },

  // Perimeter backdrop buildings (outside playable road walls |x| > 62 or |z| > 62)
  { id: 'bg_n1', name: 'North Apt 1', shopSign: 'SUNRISE APARTMENTS', x: -34, z: -70, w: 28, d: 12, h: 20, colorHex: '#F2DEC2', trimHex: '#B45309', signHex: '#334155', hasAwning: false, awningHex: '#B45309', hasBalcony: true },
  { id: 'bg_n2', name: 'North Apt 2', shopSign: 'MARKET ARCADE', x: 0, z: -72, w: 24, d: 12, h: 16, colorHex: '#D8EAF2', trimHex: '#0369A1', signHex: '#0C4A6E', hasAwning: true, awningHex: '#0284C7', hasBalcony: true },
  { id: 'bg_n3', name: 'North Apt 3', shopSign: 'GOKUL NIWAS', x: 34, z: -70, w: 28, d: 12, h: 22, colorHex: '#F7D7D2', trimHex: '#BE123C', signHex: '#881337', hasAwning: false, awningHex: '#E11D48', hasBalcony: true },

  { id: 'bg_s1', name: 'South Apt 1', shopSign: 'KAVERI TOWERS', x: -34, z: 70, w: 28, d: 12, h: 18, colorHex: '#E2EED2', trimHex: '#15803D', signHex: '#14532D', hasAwning: false, awningHex: '#16A34A', hasBalcony: true },
  { id: 'bg_s2', name: 'South Apt 2', shopSign: 'JUNCTION PLAZA', x: 0, z: 72, w: 24, d: 12, h: 15, colorHex: '#FDE6B8', trimHex: '#D97706', signHex: '#78350F', hasAwning: true, awningHex: '#F59E0B', hasBalcony: true },
  { id: 'bg_s3', name: 'South Apt 3', shopSign: 'NARMADA HOUSE', x: 34, z: 70, w: 28, d: 12, h: 21, colorHex: '#E7E0F6', trimHex: '#6D28D9', signHex: '#4C1D95', hasAwning: false, awningHex: '#7C3AED', hasBalcony: true },

  { id: 'bg_w1', name: 'West Apt 1', shopSign: 'BAZAAR MANSION', x: -70, z: -34, w: 12, d: 28, h: 19, colorHex: '#F7E1CA', trimHex: '#C2410C', signHex: '#7C2D12', hasAwning: false, awningHex: '#EA580C', hasBalcony: true },
  { id: 'bg_w2', name: 'West Apt 2', shopSign: 'SHAKTI COMPLEX', x: -72, z: 0, w: 12, d: 24, h: 14, colorHex: '#D1FAE5', trimHex: '#047857', signHex: '#064E3B', hasAwning: true, awningHex: '#10B981', hasBalcony: true },
  { id: 'bg_w3', name: 'West Apt 3', shopSign: 'OLD POST OFFICE', x: -70, z: 34, w: 12, d: 28, h: 17, colorHex: '#FEF3C7', trimHex: '#B45309', signHex: '#78350F', hasAwning: false, awningHex: '#F59E0B', hasBalcony: true },

  { id: 'bg_e1', name: 'East Apt 1', shopSign: 'METRO HEIGHTS', x: 70, z: -34, w: 12, d: 28, h: 23, colorHex: '#E0F2FE', trimHex: '#0284C7', signHex: '#075985', hasAwning: false, awningHex: '#0EA5E9', hasBalcony: true },
  { id: 'bg_e2', name: 'East Apt 2', shopSign: 'STATION GATE', x: 72, z: 0, w: 12, d: 24, h: 15, colorHex: '#FCE7F3', trimHex: '#BE185D', signHex: '#831843', hasAwning: true, awningHex: '#EC4899', hasBalcony: true },
  { id: 'bg_e3', name: 'East Apt 3', shopSign: 'LOTUS CHAMBERS', x: 70, z: 34, w: 12, d: 28, h: 19, colorHex: '#FEE2E2', trimHex: '#B91C1C', signHex: '#7F1D1D', hasAwning: false, awningHex: '#EF4444', hasBalcony: true },
];

// Roadside stalls sit on the inner corner aprons just outside roundabout r=21 and clear of alleys
export const ROADSIDE_STALLS: RoadsideStall[] = [
  { id: 'st_nw', name: 'Tapri Chai', kind: 'chai', x: -17.5, z: -17.5, w: 3.4, d: 2.2, rotY: Math.PI / 4, canopyHex: '#F59E0B' },
  { id: 'st_ne', name: 'Samosa Point', kind: 'samosa', x: 17.5, z: -17.5, w: 3.4, d: 2.2, rotY: -Math.PI / 4, canopyHex: '#E11D48' },
  { id: 'st_sw', name: 'Mango Cart', kind: 'fruit', x: -17.5, z: 17.5, w: 3.4, d: 2.2, rotY: (3 * Math.PI) / 4, canopyHex: '#16A34A' },
  { id: 'st_se', name: 'Genda Flowers', kind: 'flowers', x: 17.5, z: 17.5, w: 3.4, d: 2.2, rotY: (-3 * Math.PI) / 4, canopyHex: '#F97316' },
];

export const PLAYER_SPAWNS: (Vec3 & { yaw: number })[] = [
  { x: -3, y: 0, z: -30, yaw: Math.PI },
  { x: 3, y: 0, z: 30, yaw: 0 },
  { x: -30, y: 0, z: 3, yaw: Math.PI / 2 },
  { x: 30, y: 0, z: -3, yaw: -Math.PI / 2 },
  { x: -49, y: 0, z: -26, yaw: Math.PI },
  { x: 49, y: 0, z: 26, yaw: 0 },
];

export const DELIVERY_ZONES: DeliveryZone[] = [
  { id: 'dz_north', label: 'Station Road Bay', x: 0, z: -52, radius: 5.5, colorHex: '#16A34A' },
  { id: 'dz_south', label: 'Bazaar Gate Bay', x: 0, z: 52, radius: 5.5, colorHex: '#F59E0B' },
  { id: 'dz_west', label: 'Temple Corner Bay', x: -52, z: 0, radius: 5.5, colorHex: '#0EA5E9' },
  { id: 'dz_east', label: 'Sabzi Mandi Bay', x: 52, z: 0, radius: 5.5, colorHex: '#E11D48' },
];

export const PARCEL_SPAWNS: Vec3[] = [
  { x: 0, y: 0.7, z: -16 },
  { x: 16, y: 0.7, z: 0 },
  { x: 0, y: 0.7, z: 16 },
  { x: -16, y: 0.7, z: 0 },
  { x: -26, y: 0.7, z: -26 },
  { x: 26, y: 0.7, z: 26 },
];

export const POWERUP_SPAWNS: Vec3[] = [
  { x: -26, y: 0.9, z: -52 },
  { x: 26, y: 0.9, z: -52 },
  { x: -26, y: 0.9, z: 52 },
  { x: 26, y: 0.9, z: 52 },
  { x: -52, y: 0.9, z: -26 },
  { x: 52, y: 0.9, z: -26 },
  { x: -52, y: 0.9, z: 26 },
  { x: 52, y: 0.9, z: 26 },
  { x: 26, y: 0.9, z: -26 },
  { x: -26, y: 0.9, z: 26 },
];

export const BOOST_PADS: BoostPad[] = [
  { id: 'bp_nw', x: -26, z: -40, w: 3.6, d: 6.5, dirX: 0, dirZ: 1 },
  { id: 'bp_ne', x: 40, z: -26, w: 6.5, d: 3.6, dirX: -1, dirZ: 0 },
  { id: 'bp_sw', x: -40, z: 26, w: 6.5, d: 3.6, dirX: 1, dirZ: 0 },
  { id: 'bp_se', x: 26, z: 40, w: 3.6, d: 6.5, dirX: 0, dirZ: -1 },
  { id: 'bp_n', x: -16, z: -52, w: 6.5, d: 3.6, dirX: 1, dirZ: 0 },
  { id: 'bp_s', x: 16, z: 52, w: 6.5, d: 3.6, dirX: -1, dirZ: 0 },
];

export const SPEED_BREAKERS: SpeedBreaker[] = [
  { x: 0, z: -36, w: 12, d: 1.5 },
  { x: 0, z: 36, w: 12, d: 1.5 },
  { x: -36, z: 0, w: 1.5, d: 12 },
  { x: 36, z: 0, w: 1.5, d: 12 },
];

export const TRAFFIC_LIGHT_POSITIONS: { x: number; z: number; rotY: number }[] = [
  { x: -8.5, z: -44, rotY: 0 },
  { x: 8.5, z: 44, rotY: Math.PI },
  { x: -44, z: 8.5, rotY: Math.PI / 2 },
  { x: 44, z: -8.5, rotY: -Math.PI / 2 },
];

export const DESTRUCTIBLE_PROPS: DestructiblePropDef[] = [
  { id: 'p1', kind: 'crate', x: -29, z: -30 },
  { id: 'p2', kind: 'crate', x: -23, z: -22 },
  { id: 'p3', kind: 'cone', x: -10, z: -15 },
  { id: 'p4', kind: 'cone', x: 10, z: -15 },
  { id: 'p5', kind: 'cone', x: -10, z: 15 },
  { id: 'p6', kind: 'cone', x: 10, z: 15 },
  { id: 'p7', kind: 'barrel', x: 29, z: -29 },
  { id: 'p8', kind: 'barrel', x: -29, z: 29 },
  { id: 'p9', kind: 'crate', x: 23, z: 22 },
  { id: 'p10', kind: 'crate', x: 29, z: 30 },
  { id: 'p11', kind: 'barricade', x: -46, z: -12 },
  { id: 'p12', kind: 'barricade', x: 46, z: 12 },
  { id: 'p13', kind: 'cone', x: -2, z: -47 },
  { id: 'p14', kind: 'cone', x: 2, z: 47 },
  { id: 'p15', kind: 'barrel', x: 22, z: -46 },
  { id: 'p16', kind: 'barrel', x: -22, z: 46 },
];

// Separate lane offsets on outer ring so traffic moves smoothly without gridlock
export const TRAFFIC_ROUTES: TrafficRoute[] = [
  {
    id: 'tr_auto_1',
    vehicleKind: 'auto',
    colorHex: '#16A34A',
    speed: 10.5,
    waypoints: [
      { x: -55, y: 0, z: -55 },
      { x: 55, y: 0, z: -55 },
      { x: 55, y: 0, z: 55 },
      { x: -55, y: 0, z: 55 },
    ],
  },
  {
    id: 'tr_auto_2',
    vehicleKind: 'auto',
    colorHex: '#FACC15',
    speed: 9.8,
    waypoints: [
      { x: 55, y: 0, z: 55 },
      { x: 55, y: 0, z: -55 },
      { x: -55, y: 0, z: -55 },
      { x: -55, y: 0, z: 55 },
    ],
  },
  {
    id: 'tr_car_1',
    vehicleKind: 'car',
    colorHex: '#F8FAFC',
    speed: 12.2,
    waypoints: [
      { x: 48.5, y: 0, z: -48.5 },
      { x: -48.5, y: 0, z: -48.5 },
      { x: -48.5, y: 0, z: 48.5 },
      { x: 48.5, y: 0, z: 48.5 },
    ],
  },
  {
    id: 'tr_bus_1',
    vehicleKind: 'bus',
    colorHex: '#DC2626',
    speed: 8.6,
    waypoints: [
      { x: -48.5, y: 0, z: 48.5 },
      { x: -48.5, y: 0, z: -48.5 },
      { x: 48.5, y: 0, z: -48.5 },
      { x: 48.5, y: 0, z: 48.5 },
    ],
  },
];

// AI Navigation graph covering outer ring, cross streets, roundabout, and all 4 shortcuts
export const AI_WAYPOINTS: WaypointNode[] = [
  // Outer corners & midpoints
  { id: 'nw_c', x: -52, z: -52, neighbors: ['n_w', 'w_n'] },
  { id: 'n_w', x: -26, z: -52, neighbors: ['nw_c', 'n_m', 'al_nw'], isShortcut: true },
  { id: 'n_m', x: 0, z: -52, neighbors: ['n_w', 'n_e', 'r_n'] },
  { id: 'n_e', x: 26, z: -52, neighbors: ['n_m', 'ne_c', 'al_ne'], isShortcut: true },
  { id: 'ne_c', x: 52, z: -52, neighbors: ['n_e', 'e_n'] },

  { id: 'w_n', x: -52, z: -26, neighbors: ['nw_c', 'w_m', 'al_nw'], isShortcut: true },
  { id: 'w_m', x: -52, z: 0, neighbors: ['w_n', 'w_s', 'r_w'] },
  { id: 'w_s', x: -52, z: 26, neighbors: ['w_m', 'sw_c', 'al_sw'], isShortcut: true },

  { id: 'e_n', x: 52, z: -26, neighbors: ['ne_c', 'e_m', 'al_ne'], isShortcut: true },
  { id: 'e_m', x: 52, z: 0, neighbors: ['e_n', 'e_s', 'r_e'] },
  { id: 'e_s', x: 52, z: 26, neighbors: ['e_m', 'se_c', 'al_se'], isShortcut: true },

  { id: 'sw_c', x: -52, z: 52, neighbors: ['w_s', 's_w'] },
  { id: 's_w', x: -26, z: 52, neighbors: ['sw_c', 's_m', 'al_sw'], isShortcut: true },
  { id: 's_m', x: 0, z: 52, neighbors: ['s_w', 's_e', 'r_s'] },
  { id: 's_e', x: 26, z: 52, neighbors: ['s_m', 'se_c', 'al_se'], isShortcut: true },
  { id: 'se_c', x: 52, z: 52, neighbors: ['s_e', 'e_s'] },

  // Shortcut alley hubs
  { id: 'al_nw', x: -26, z: -26, neighbors: ['n_w', 'w_n', 'r_n', 'r_w'], isShortcut: true },
  { id: 'al_ne', x: 26, z: -26, neighbors: ['n_e', 'e_n', 'r_n', 'r_e'], isShortcut: true },
  { id: 'al_sw', x: -26, z: 26, neighbors: ['s_w', 'w_s', 'r_s', 'r_w'], isShortcut: true },
  { id: 'al_se', x: 26, z: 26, neighbors: ['s_e', 'e_s', 'r_s', 'r_e'], isShortcut: true },

  // Roundabout ring gates
  { id: 'r_n', x: 0, z: -15, neighbors: ['n_m', 'r_e', 'r_w', 'al_nw', 'al_ne'] },
  { id: 'r_e', x: 15, z: 0, neighbors: ['e_m', 'r_n', 'r_s', 'al_ne', 'al_se'] },
  { id: 'r_s', x: 0, z: 15, neighbors: ['s_m', 'r_e', 'r_w', 'al_sw', 'al_se'] },
  { id: 'r_w', x: -15, z: 0, neighbors: ['w_m', 'r_n', 'r_s', 'al_nw', 'al_sw'] },
];
