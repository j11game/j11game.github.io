/**
 * Procedural 3D Isometric Naval Warfare Renderer & Particle Physics Engine
 * Zero external images — 100% Canvas 3D math, dynamic ocean waves, directional lighting,
 * 5 sculpted vessel classes (Carrier, Battleship, Submarine, Destroyer, Patrol Boat),
 * parabolic 3D artillery shells, water geysers, fire/smoke plumes, and exact inverse picking.
 */

export type VesselType = 'carrier' | 'battleship' | 'submarine' | 'destroyer' | 'patrol';

export interface VesselSpec {
  type: VesselType;
  len: number;
  maxCount: number;
  nameEn: string;
  nameAr: string;
  accent: string;
}

export const VESSEL_SPECS: readonly VesselSpec[] = [
  { type: 'carrier', len: 4, maxCount: 2, nameEn: 'Carrier', nameAr: 'حاملة طائرات', accent: '#38bdf8' },
  { type: 'battleship', len: 3, maxCount: 3, nameEn: 'Battleship', nameAr: 'بارجة حربية', accent: '#f59e0b' },
  { type: 'submarine', len: 3, maxCount: 3, nameEn: 'Submarine', nameAr: 'غواصة', accent: '#2dd4bf' },
  { type: 'destroyer', len: 2, maxCount: 4, nameEn: 'Destroyer', nameAr: 'مدمّرة', accent: '#a78bfa' },
  { type: 'patrol', len: 1, maxCount: 6, nameEn: 'Patrol Boat', nameAr: 'زورق سريع', accent: '#fb7185' },
];

export interface ShipInstance {
  id: number;       // unique 1..N per fleet
  type: VesselType;
  len: number;
  r: number;        // origin row (top-left of ship)
  c: number;        // origin col
  horiz: boolean;   // true -> extends along +c, false -> extends along +r
}

export interface FleetCounts {
  carrier: number;
  battleship: number;
  submarine: number;
  destroyer: number;
  patrol: number;
}

export interface FleetPreset {
  id: string;
  nameAr: string;
  nameEn: string;
  counts: FleetCounts;
}

export const FLEET_PRESETS: readonly FleetPreset[] = [
  {
    id: 'classic',
    nameAr: 'الأسطول الكلاسيكي',
    nameEn: 'Classic Fleet',
    counts: { carrier: 1, battleship: 1, submarine: 1, destroyer: 1, patrol: 1 },
  },
  {
    id: 'swarm',
    nameAr: 'سرب الزوارق والغواصات',
    nameEn: 'Boat & Sub Swarm',
    counts: { carrier: 0, battleship: 0, submarine: 2, destroyer: 2, patrol: 4 },
  },
  {
    id: 'armada',
    nameAr: 'البوارج الثقيلة',
    nameEn: 'Heavy Armada',
    counts: { carrier: 2, battleship: 2, submarine: 1, destroyer: 0, patrol: 0 },
  },
  {
    id: 'blitz',
    nameAr: 'معركة خاطفة',
    nameEn: 'Fast Blitz',
    counts: { carrier: 0, battleship: 1, submarine: 1, destroyer: 0, patrol: 2 },
  },
];

export interface IsoMetrics {
  width: number;
  height: number;
  size: number;
  tileW: number;
  tileH: number;
  originX: number;
  originY: number;
  unitZ: number;
}

export function computeIsoMetrics(width: number, height: number, size: number): IsoMetrics {
  // Fit an N×N isometric diamond + slab thickness + ship height cleanly inside (width, height)
  const usableW = width * 0.92;
  const usableH = height * 0.78;
  const tileW = Math.min(usableW / size, (usableH / size) * 1.92);
  const tileH = tileW * 0.52;
  const boardH = size * tileH;
  const originX = width * 0.5;
  const originY = (height - boardH) * 0.5 + tileH * 0.35;
  const unitZ = tileH * 0.75;
  return { width, height, size, tileW, tileH, originX, originY, unitZ };
}

export function isoProject(m: IsoMetrics, gx: number, gy: number, z = 0): [number, number] {
  return [
    m.originX + (gx - gy) * (m.tileW * 0.5),
    m.originY + (gx + gy) * (m.tileH * 0.5) - z * m.unitZ,
  ];
}

export function screenToIsoCell(m: IsoMetrics, sx: number, sy: number): { r: number; c: number } | null {
  const dx = (sx - m.originX) / (m.tileW * 0.5);
  const dy = (sy - m.originY) / (m.tileH * 0.5);
  const gx = (dx + dy) * 0.5;
  const gy = (dy - dx) * 0.5;
  const c = Math.floor(gx);
  const r = Math.floor(gy);
  if (r < 0 || r >= m.size || c < 0 || c >= m.size) return null;
  return { r, c };
}

export interface ShellAnim {
  id: number;
  targetR: number;
  targetC: number;
  fromLeft: boolean;
  hit: boolean;
  sunk: boolean;
  startTime: number;
  duration: number;
  impacted: boolean;
}

export interface Particle3D {
  gx: number;
  gy: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  kind: 'fire' | 'smoke' | 'splash' | 'spark' | 'ring';
}

export interface NavalFXState {
  shells: ShellAnim[];
  particles: Particle3D[];
  shake: number;
  nextId: number;
}

export function createFXState(): NavalFXState {
  return { shells: [], particles: [], shake: 0, nextId: 1 };
}

export function spawnShellFX(
  fx: NavalFXState,
  targetR: number,
  targetC: number,
  hit: boolean,
  sunk: boolean,
  fromLeft = true
): void {
  fx.shells.push({
    id: fx.nextId++,
    targetR,
    targetC,
    fromLeft,
    hit,
    sunk,
    startTime: performance.now(),
    duration: 280,
    impacted: false,
  });
}

export function spawnImpactParticles(
  fx: NavalFXState,
  r: number,
  c: number,
  hit: boolean,
  sunk: boolean
): void {
  const cx = c + 0.5;
  const cy = r + 0.5;

  if (hit) {
    fx.shake = Math.min(11, fx.shake + (sunk ? 9 : 5.5));
    // Shockwave ring
    fx.particles.push({
      gx: cx,
      gy: cy,
      z: 0.12,
      vx: 0,
      vy: 0,
      vz: 0,
      size: sunk ? 1.8 : 1.15,
      color: sunk ? '#facc15' : '#fb923c',
      alpha: 0.95,
      life: 0,
      maxLife: 0.55,
      kind: 'ring',
    });
    // Fireball & embers
    const count = sunk ? 34 : 20;
    const fireColors = ['#ffffff', '#fef08a', '#fb923c', '#ef4444', '#b91c1c'];
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 0.4 + Math.random() * (sunk ? 2.4 : 1.6);
      fx.particles.push({
        gx: cx + (Math.random() - 0.5) * 0.25,
        gy: cy + (Math.random() - 0.5) * 0.25,
        z: 0.15 + Math.random() * 0.25,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        vz: 1.6 + Math.random() * (sunk ? 3.2 : 2.3),
        size: 3 + Math.random() * 5,
        color: fireColors[Math.floor(Math.random() * fireColors.length)],
        alpha: 1,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.45,
        kind: i % 3 === 0 ? 'spark' : 'fire',
      });
    }
    // Billowing dark smoke
    for (let i = 0; i < (sunk ? 14 : 8); i++) {
      const ang = Math.random() * Math.PI * 2;
      fx.particles.push({
        gx: cx + (Math.random() - 0.5) * 0.3,
        gy: cy + (Math.random() - 0.5) * 0.3,
        z: 0.3,
        vx: Math.cos(ang) * 0.35,
        vy: Math.sin(ang) * 0.35,
        vz: 0.8 + Math.random() * 0.9,
        size: 5 + Math.random() * 6,
        color: '#1e293b',
        alpha: 0.65,
        life: 0,
        maxLife: 0.9 + Math.random() * 0.6,
        kind: 'smoke',
      });
    }
  } else {
    // 3D Water Geyser Splash
    fx.particles.push({
      gx: cx,
      gy: cy,
      z: 0.05,
      vx: 0,
      vy: 0,
      vz: 0,
      size: 1.0,
      color: '#bae6fd',
      alpha: 0.9,
      life: 0,
      maxLife: 0.6,
      kind: 'ring',
    });
    for (let i = 0; i < 18; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 0.25 + Math.random() * 1.1;
      fx.particles.push({
        gx: cx,
        gy: cy,
        z: 0.05,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        vz: 2.0 + Math.random() * 2.2,
        size: 2.2 + Math.random() * 3.2,
        color: i % 2 === 0 ? '#f0f9ff' : '#7dd3fc',
        alpha: 0.92,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.35,
        kind: 'splash',
      });
    }
  }
}

/** Draws an extruded 3D isometric box given local bounds [x0..x1], [y0..y1], [z0..z1] */
function drawIsoBox(
  ctx: CanvasRenderingContext2D,
  m: IsoMetrics,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  z0: number,
  z1: number,
  topColor: string,
  leftColor: string,
  rightColor: string,
  strokeColor?: string
) {
  const t00 = isoProject(m, x0, y0, z1);
  const t10 = isoProject(m, x1, y0, z1);
  const t11 = isoProject(m, x1, y1, z1);
  const t01 = isoProject(m, x0, y1, z1);

  const b10 = isoProject(m, x1, y0, z0);
  const b11 = isoProject(m, x1, y1, z0);
  const b01 = isoProject(m, x0, y1, z0);

  // Left-front face (y = y1, facing viewer's bottom-left)
  ctx.beginPath();
  ctx.moveTo(t01[0], t01[1]);
  ctx.lineTo(t11[0], t11[1]);
  ctx.lineTo(b11[0], b11[1]);
  ctx.lineTo(b01[0], b01[1]);
  ctx.closePath();
  ctx.fillStyle = leftColor;
  ctx.fill();
  if (strokeColor) {
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 0.7;
    ctx.stroke();
  }

  // Right-front face (x = x1, facing viewer's bottom-right)
  ctx.beginPath();
  ctx.moveTo(t10[0], t10[1]);
  ctx.lineTo(t11[0], t11[1]);
  ctx.lineTo(b11[0], b11[1]);
  ctx.lineTo(b10[0], b10[1]);
  ctx.closePath();
  ctx.fillStyle = rightColor;
  ctx.fill();
  if (strokeColor) {
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 0.7;
    ctx.stroke();
  }

  // Top face (z = z1)
  ctx.beginPath();
  ctx.moveTo(t00[0], t00[1]);
  ctx.lineTo(t10[0], t10[1]);
  ctx.lineTo(t11[0], t11[1]);
  ctx.lineTo(t01[0], t01[1]);
  ctx.closePath();
  ctx.fillStyle = topColor;
  ctx.fill();
  if (strokeColor) {
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 0.7;
    ctx.stroke();
  }
}

/** Transforms local ship coordinates (u along length [0..len], v across beam [-0.5..0.5]) into board (gx, gy) */
function shipLocalToWorld(ship: ShipInstance, u: number, v: number): [number, number] {
  if (ship.horiz) {
    return [ship.c + u, ship.r + 0.5 + v];
  }
  return [ship.c + 0.5 + v, ship.r + u];
}

function fillIsoPoly(
  ctx: CanvasRenderingContext2D,
  m: IsoMetrics,
  pts: Array<[number, number, number]>,
  fill: string,
  stroke?: string,
  lineWidth = 0.8
) {
  if (pts.length === 0) return;
  ctx.beginPath();
  pts.forEach(([gx, gy, z], i) => {
    const [sx, sy] = isoProject(m, gx, gy, z);
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  });
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

/** Draws a pointed 3D ship hull prism given longitudinal stations [u, halfWidth] */
function drawSculptedHull(
  ctx: CanvasRenderingContext2D,
  m: IsoMetrics,
  ship: ShipInstance,
  profile: Array<[number, number]>, // u from stern (0) to bow (len), half-width w
  zBase: number,
  zTop: number,
  colors: { deck: string; portWall: string; stbdWall: string; rim: string }
) {
  const starPts: Array<[number, number]> = profile.map(([u, w]) => shipLocalToWorld(ship, u, w));
  const portPts: Array<[number, number]> = profile.map(([u, w]) => shipLocalToWorld(ship, u, -w));

  // Water contact shadow & white wake
  const shadowPoly: Array<[number, number, number]> = [
    ...starPts.map(([gx, gy]): [number, number, number] => [gx + 0.08, gy + 0.1, 0.01]),
    ...portPts.slice().reverse().map(([gx, gy]): [number, number, number] => [gx + 0.08, gy + 0.1, 0.01]),
  ];
  fillIsoPoly(ctx, m, shadowPoly, 'rgba(2, 6, 23, 0.42)');

  // Extruded outer side walls (render visible faces based on orientation)
  // For horiz (+gx): starboard (+v = +gy) is viewer-facing bottom-left; bow is viewer-facing bottom-right.
  // For vert (+gy): starboard (+v = +gx) is viewer-facing bottom-right; bow is viewer-facing bottom-left.
  const drawSideStrip = (pts: Array<[number, number]>, color: string) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i];
      const [x1, y1] = pts[i + 1];
      fillIsoPoly(
        ctx,
        m,
        [
          [x0, y0, zTop],
          [x1, y1, zTop],
          [x1, y1, zBase],
          [x0, y0, zBase],
        ],
        color,
        'rgba(15,23,42,0.45)',
        0.65
      );
    }
  };

  // Draw stern transom + both visible sides cleanly (painter's order: far side -> near side -> deck)
  drawSideStrip(portPts, colors.portWall);
  drawSideStrip(starPts, colors.stbdWall);

  // Top Deck
  const deckPoly: Array<[number, number, number]> = [
    ...starPts.map(([gx, gy]): [number, number, number] => [gx, gy, zTop]),
    ...portPts.slice().reverse().map(([gx, gy]): [number, number, number] => [gx, gy, zTop]),
  ];
  fillIsoPoly(ctx, m, deckPoly, colors.deck, colors.rim, 1.0);
}

/** Draws a single 3D sculpted vessel with class-specific details, animations, and sinking state */
function drawVessel3D(
  ctx: CanvasRenderingContext2D,
  m: IsoMetrics,
  ship: ShipInstance,
  timeSec: number,
  sunk: boolean,
  ghostAlpha = 1
) {
  ctx.save();
  ctx.globalAlpha = ghostAlpha;

  const bob = sunk
    ? -0.14
    : Math.sin(timeSec * (ship.type === 'patrol' ? 4.2 : 2.5) + ship.r * 1.1 + ship.c * 0.9) * 0.045;
  const L = ship.len;
  const z0 = Math.max(-0.08, 0.02 + bob);

  // Animated water wake trails behind moving/floating vessels
  if (!sunk && ghostAlpha > 0.85) {
    const wakePulse = (timeSec * 0.8 + ship.id * 0.37) % 1;
    const [wx, wy] = shipLocalToWorld(ship, 0.02, 0);
    const [sx, sy] = isoProject(m, wx, wy, 0.02);
    ctx.beginPath();
    ctx.ellipse(
      sx,
      sy,
      m.tileW * (0.2 + wakePulse * 0.24),
      m.tileH * (0.2 + wakePulse * 0.24),
      0,
      0,
      Math.PI * 2
    );
    ctx.strokeStyle = `rgba(186, 230, 253, ${(1 - wakePulse) * 0.35})`;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  if (ship.type === 'carrier') {
    // 1. AIRCRAFT CARRIER (len 4): Wide angled flight deck + control island + radar + micro jets!
    const deckH = z0 + 0.38;
    const hullProfile: Array<[number, number]> = [
      [0.08, 0.32],
      [0.35, 0.43],
      [L - 0.55, 0.44],
      [L - 0.12, 0.30],
      [L - 0.05, 0.0],
    ];
    drawSculptedHull(ctx, m, ship, hullProfile, z0, deckH, {
      deck: sunk ? '#272f3d' : '#475569',
      portWall: sunk ? '#1e2430' : '#334155',
      stbdWall: sunk ? '#141923' : '#1e293b',
      rim: sunk ? '#475569' : '#94a3b8',
    });

    // Runway markings (dashed yellow centerline + white edge ticks)
    const [r0x, r0y] = shipLocalToWorld(ship, 0.25, -0.04);
    const [r1x, r1y] = shipLocalToWorld(ship, L - 0.25, -0.04);
    const p0 = isoProject(m, r0x, r0y, deckH + 0.01);
    const p1 = isoProject(m, r1x, r1y, deckH + 0.01);
    ctx.save();
    ctx.strokeStyle = sunk ? 'rgba(148,163,184,0.35)' : '#facc15';
    ctx.lineWidth = Math.max(1.2, m.tileW * 0.035);
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(p0[0], p0[1]);
    ctx.lineTo(p1[0], p1[1]);
    ctx.stroke();
    ctx.restore();

    // Starboard Control Island Tower (3D box + glowing bridge + spinning radar)
    const [ix0, iy0] = shipLocalToWorld(ship, L * 0.34, 0.16);
    const [ix1, iy1] = shipLocalToWorld(ship, L * 0.62, 0.40);
    drawIsoBox(
      ctx,
      m,
      Math.min(ix0, ix1),
      Math.min(iy0, iy1),
      Math.max(ix0, ix1),
      Math.max(iy0, iy1),
      deckH,
      deckH + 0.46,
      sunk ? '#334155' : '#94a3b8',
      sunk ? '#1e293b' : '#64748b',
      sunk ? '#0f172a' : '#334155',
      'rgba(15,23,42,0.5)'
    );

    // Spinning radar mast atop the island
    const [rx, ry] = shipLocalToWorld(ship, L * 0.48, 0.28);
    const mastBase = isoProject(m, rx, ry, deckH + 0.46);
    const mastTop = isoProject(m, rx, ry, deckH + 0.72);
    ctx.strokeStyle = sunk ? '#475569' : '#e2e8f0';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(mastBase[0], mastBase[1]);
    ctx.lineTo(mastTop[0], mastTop[1]);
    ctx.stroke();
    if (!sunk) {
      const spin = Math.cos(timeSec * 4.5) * (m.tileW * 0.12);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(mastTop[0] - spin, mastTop[1]);
      ctx.lineTo(mastTop[0] + spin, mastTop[1]);
      ctx.stroke();
    }

    // Parked micro fighter jets on deck
    if (!sunk) {
      for (const ju of [0.85, 2.35, 3.05]) {
        if (ju > L - 0.5) continue;
        const [jx, jy] = shipLocalToWorld(ship, ju, -0.2);
        const jp = isoProject(m, jx, jy, deckH + 0.05);
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.moveTo(jp[0], jp[1] - 3);
        ctx.lineTo(jp[0] + 4.5, jp[1] + 2);
        ctx.lineTo(jp[0] - 4.5, jp[1] + 2);
        ctx.closePath();
        ctx.fill();
      }
    }
  } else if (ship.type === 'battleship') {
    // 2. BATTLESHIP (len 3): Heavy steel hull + armored superstructure + twin rotating gun turrets!
    const deckH = z0 + 0.34;
    const hullProfile: Array<[number, number]> = [
      [0.08, 0.24],
      [0.45, 0.36],
      [L - 0.7, 0.36],
      [L - 0.28, 0.22],
      [L - 0.04, 0.0],
    ];
    drawSculptedHull(ctx, m, ship, hullProfile, z0, deckH, {
      deck: sunk ? '#272f3d' : '#64748b',
      portWall: sunk ? '#1e2430' : '#475569',
      stbdWall: sunk ? '#111827' : '#1e293b',
      rim: sunk ? '#475569' : '#cbd5e1',
    });

    // Central armored bridge citadel
    const [bx0, by0] = shipLocalToWorld(ship, L * 0.32, -0.20);
    const [bx1, by1] = shipLocalToWorld(ship, L * 0.64, 0.20);
    drawIsoBox(
      ctx,
      m,
      Math.min(bx0, bx1),
      Math.min(by0, by1),
      Math.max(bx0, bx1),
      Math.max(by0, by1),
      deckH,
      deckH + 0.38,
      sunk ? '#334155' : '#94a3b8',
      sunk ? '#1e293b' : '#64748b',
      sunk ? '#0f172a' : '#334155',
      'rgba(15,23,42,0.5)'
    );
    // Upper command tower
    const [ux0, uy0] = shipLocalToWorld(ship, L * 0.42, -0.11);
    const [ux1, uy1] = shipLocalToWorld(ship, L * 0.56, 0.11);
    drawIsoBox(
      ctx,
      m,
      Math.min(ux0, ux1),
      Math.min(uy0, uy1),
      Math.max(ux0, ux1),
      Math.max(uy0, uy1),
      deckH + 0.38,
      deckH + 0.62,
      sunk ? '#475569' : '#e2e8f0',
      sunk ? '#1e293b' : '#94a3b8',
      sunk ? '#0f172a' : '#475569'
    );

    // Fore & Aft Twin Cannon Turrets
    for (const [tu, dir] of [
      [0.22 * L, -1],
      [0.78 * L, 1],
    ] as const) {
      const [tx, ty] = shipLocalToWorld(ship, tu, 0);
      const tPos = isoProject(m, tx, ty, deckH + 0.14);
      ctx.fillStyle = sunk ? '#334155' : '#cbd5e1';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(tPos[0], tPos[1], m.tileW * 0.12, m.tileH * 0.14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Twin gun barrels aiming outward
      const [bx, by] = shipLocalToWorld(ship, tu + dir * 0.35, 0);
      const bPos = isoProject(m, bx, by, deckH + 0.22);
      ctx.strokeStyle = sunk ? '#475569' : '#f8fafc';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(tPos[0] - 1.2, tPos[1] - 1);
      ctx.lineTo(bPos[0] - 1.2, bPos[1] - 1);
      ctx.moveTo(tPos[0] + 1.2, tPos[1] + 1);
      ctx.lineTo(bPos[0] + 1.2, bPos[1] + 1);
      ctx.stroke();
    }
  } else if (ship.type === 'submarine') {
    // 3. SUBMARINE (len 3): Sleek dark cylindrical hydrodynamic hull + conning tower + periscope + sonar ping!
    const deckH = z0 + 0.22;
    const hullProfile: Array<[number, number]> = [
      [0.06, 0.06],
      [0.35, 0.22],
      [0.75, 0.28],
      [L - 0.65, 0.28],
      [L - 0.25, 0.20],
      [L - 0.06, 0.0],
    ];
    drawSculptedHull(ctx, m, ship, hullProfile, z0 - 0.04, deckH, {
      deck: sunk ? '#18202c' : '#1e293b',
      portWall: sunk ? '#0f172a' : '#0f172a',
      stbdWall: '#020617',
      rim: sunk ? '#334155' : '#2dd4bf',
    });

    // Cylindrical specular highlight ridge along submarine spine
    const [s0x, s0y] = shipLocalToWorld(ship, 0.45, -0.04);
    const [s1x, s1y] = shipLocalToWorld(ship, L - 0.4, -0.04);
    const sp0 = isoProject(m, s0x, s0y, deckH + 0.02);
    const sp1 = isoProject(m, s1x, s1y, deckH + 0.02);
    ctx.strokeStyle = sunk ? 'rgba(148,163,184,0.2)' : 'rgba(94,234,212,0.55)';
    ctx.lineWidth = Math.max(2, m.tileW * 0.05);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sp0[0], sp0[1]);
    ctx.lineTo(sp1[0], sp1[1]);
    ctx.stroke();

    // Conning tower (Sail)
    const [cx0, cy0] = shipLocalToWorld(ship, L * 0.44, -0.10);
    const [cx1, cy1] = shipLocalToWorld(ship, L * 0.64, 0.10);
    drawIsoBox(
      ctx,
      m,
      Math.min(cx0, cx1),
      Math.min(cy0, cy1),
      Math.max(cx0, cx1),
      Math.max(cy0, cy1),
      deckH,
      deckH + 0.36,
      sunk ? '#1e293b' : '#334155',
      '#0f172a',
      '#020617',
      'rgba(45,212,191,0.4)'
    );

    // Silver periscope + beacon
    const [px, py] = shipLocalToWorld(ship, L * 0.56, 0);
    const pBase = isoProject(m, px, py, deckH + 0.36);
    const pTop = isoProject(m, px, py, deckH + 0.62);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(pBase[0], pBase[1]);
    ctx.lineTo(pTop[0], pTop[1]);
    ctx.lineTo(pTop[0] + (ship.horiz ? 4 : -4), pTop[1]);
    ctx.stroke();

    if (!sunk && ghostAlpha > 0.8) {
      // Glowing underwater sonar ping ring
      const sonar = (timeSec * 0.55 + ship.id * 0.25) % 1;
      const [scx, scy] = shipLocalToWorld(ship, L * 0.5, 0);
      const scp = isoProject(m, scx, scy, 0.02);
      ctx.beginPath();
      ctx.ellipse(
        scp[0],
        scp[1],
        m.tileW * (0.3 + sonar * 0.75),
        m.tileH * (0.3 + sonar * 0.75),
        0,
        0,
        Math.PI * 2
      );
      ctx.strokeStyle = `rgba(45, 212, 191, ${(1 - sonar) * 0.45})`;
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }
  } else if (ship.type === 'destroyer') {
    // 4. DESTROYER (len 2): Stealth sharp-nosed frigate + forward gun + angled bridge!
    const deckH = z0 + 0.28;
    const hullProfile: Array<[number, number]> = [
      [0.08, 0.22],
      [0.45, 0.31],
      [L - 0.55, 0.28],
      [L - 0.04, 0.0],
    ];
    drawSculptedHull(ctx, m, ship, hullProfile, z0, deckH, {
      deck: sunk ? '#272f3d' : '#64748b',
      portWall: sunk ? '#1e2430' : '#475569',
      stbdWall: sunk ? '#0f172a' : '#334155',
      rim: sunk ? '#475569' : '#a78bfa',
    });

    // Angled stealth bridge
    const [bx0, by0] = shipLocalToWorld(ship, 0.45, -0.15);
    const [bx1, by1] = shipLocalToWorld(ship, 1.15, 0.15);
    drawIsoBox(
      ctx,
      m,
      Math.min(bx0, bx1),
      Math.min(by0, by1),
      Math.max(bx0, bx1),
      Math.max(by0, by1),
      deckH,
      deckH + 0.34,
      sunk ? '#334155' : '#cbd5e1',
      sunk ? '#1e293b' : '#64748b',
      sunk ? '#0f172a' : '#334155'
    );

    // Forward rapid deck gun
    const [gx, gy] = shipLocalToWorld(ship, 1.45, 0);
    const [gtX, gtY] = shipLocalToWorld(ship, 1.82, 0);
    const gp0 = isoProject(m, gx, gy, deckH + 0.10);
    const gp1 = isoProject(m, gtX, gtY, deckH + 0.18);
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(gp0[0], gp0[1], 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(gp0[0], gp0[1]);
    ctx.lineTo(gp1[0], gp1[1]);
    ctx.stroke();
  } else {
    // 5. PATROL SPEEDBOAT (len 1): Sleek crimson-and-white fast attack dart with tinted canopy!
    const deckH = z0 + 0.22;
    const hullProfile: Array<[number, number]> = [
      [0.12, 0.22],
      [0.42, 0.27],
      [0.72, 0.18],
      [0.94, 0.0],
    ];
    drawSculptedHull(ctx, m, ship, hullProfile, z0, deckH, {
      deck: sunk ? '#334155' : '#f8fafc',
      portWall: sunk ? '#1e293b' : '#e11d48',
      stbdWall: sunk ? '#0f172a' : '#9f1239',
      rim: sunk ? '#475569' : '#fda4af',
    });

    // Tinted glass cockpit canopy
    const [cx0, cy0] = shipLocalToWorld(ship, 0.28, -0.12);
    const [cx1, cy1] = shipLocalToWorld(ship, 0.62, 0.12);
    drawIsoBox(
      ctx,
      m,
      Math.min(cx0, cx1),
      Math.min(cy0, cy1),
      Math.max(cx0, cx1),
      Math.max(cy0, cy1),
      deckH,
      deckH + 0.20,
      sunk ? '#1e293b' : '#38bdf8',
      sunk ? '#0f172a' : '#0284c7',
      sunk ? '#020617' : '#075985'
    );
  }

  ctx.restore();
}

export interface RenderOceanSceneOptions {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  size: number;
  timeSec: number;
  mode: 'own' | 'radar' | 'setup';
  ships: ShipInstance[];
  shots: number[];        // 0 unknown, 1 miss, 2 hit
  sunkShipIds: Set<number>;
  hoverCell: { r: number; c: number } | null;
  ghostShip?: { ship: ShipInstance; valid: boolean } | null;
  fx: NavalFXState;
  interactive: boolean;
}

/**
 * Full 60fps 3D Isometric Naval Ocean Renderer.
 */
export function renderOceanScene(opts: RenderOceanSceneOptions): IsoMetrics {
  const { ctx, width, height, size, timeSec, mode, ships, shots, sunkShipIds, hoverCell, ghostShip, fx, interactive } = opts;
  const m = computeIsoMetrics(width, height, size);

  ctx.save();
  // Apply subtle impact screen shake
  if (fx.shake > 0.1) {
    const sx = (Math.random() - 0.5) * fx.shake;
    const sy = (Math.random() - 0.5) * fx.shake;
    ctx.translate(sx, sy);
    fx.shake *= 0.87;
  } else {
    fx.shake = 0;
  }

  // 1. Deep Atmospheric Horizon Backdrop
  const bg = ctx.createRadialGradient(width * 0.5, height * 0.42, 10, width * 0.5, height * 0.5, width * 0.72);
  if (mode === 'radar') {
    bg.addColorStop(0, '#0c273b');
    bg.addColorStop(0.65, '#071726');
    bg.addColorStop(1, '#030a12');
  } else {
    bg.addColorStop(0, '#0f364e');
    bg.addColorStop(0.65, '#092032');
    bg.addColorStop(1, '#040d17');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(-16, -16, width + 32, height + 32);

  // 2. 3D Floating Ocean Platform Depth Sides (thick beveled sea slab!)
  const slabDepth = -0.62;
  const c00 = isoProject(m, 0, 0, 0);
  const c10 = isoProject(m, size, 0, 0);
  const c11 = isoProject(m, size, size, 0);
  const c01 = isoProject(m, 0, size, 0);
  const b10 = isoProject(m, size, 0, slabDepth);
  const b11 = isoProject(m, size, size, slabDepth);
  const b01 = isoProject(m, 0, size, slabDepth);

  // Soft drop shadow beneath the floating 3D sea table
  ctx.beginPath();
  ctx.moveTo(c01[0], b01[1] + 10);
  ctx.lineTo(b11[0], b11[1] + 14);
  ctx.lineTo(b10[0], b10[1] + 10);
  ctx.lineTo(c00[0], c00[1] + 18);
  ctx.closePath();
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fill();

  // Front-left slab wall
  ctx.beginPath();
  ctx.moveTo(c01[0], c01[1]);
  ctx.lineTo(c11[0], c11[1]);
  ctx.lineTo(b11[0], b11[1]);
  ctx.lineTo(b01[0], b01[1]);
  ctx.closePath();
  const leftSlab = ctx.createLinearGradient(0, c01[1], 0, b11[1]);
  leftSlab.addColorStop(0, mode === 'radar' ? '#0b3a53' : '#0e4c6b');
  leftSlab.addColorStop(1, '#04121f');
  ctx.fillStyle = leftSlab;
  ctx.fill();

  // Front-right slab wall
  ctx.beginPath();
  ctx.moveTo(c10[0], c10[1]);
  ctx.lineTo(c11[0], c11[1]);
  ctx.lineTo(b11[0], b11[1]);
  ctx.lineTo(b10[0], b10[1]);
  ctx.closePath();
  const rightSlab = ctx.createLinearGradient(0, c10[1], 0, b11[1]);
  rightSlab.addColorStop(0, mode === 'radar' ? '#07273a' : '#09354d');
  rightSlab.addColorStop(1, '#020a13');
  ctx.fillStyle = rightSlab;
  ctx.fill();

  // 3. Animated Shimmering 3D Ocean Grid Tiles
  const radarAngle = (timeSec * 1.15) % (Math.PI * 2);
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const idx = r * size + c;
      const shot = shots[idx] || 0;
      const wave = Math.sin(timeSec * 2.1 + r * 0.7 + c * 0.55);
      const isHovered = interactive && hoverCell && hoverCell.r === r && hoverCell.c === c;

      const p00 = isoProject(m, c, r, 0);
      const p10 = isoProject(m, c + 1, r, 0);
      const p11 = isoProject(m, c + 1, r + 1, 0);
      const p01 = isoProject(m, c, r + 1, 0);

      // Dynamic water lightness from sine swell + radar sweep beam
      let lightBoost = wave * 7;
      if (mode === 'radar') {
        const ang = Math.atan2(r + 0.5 - size / 2, c + 0.5 - size / 2);
        let diff = (radarAngle - ang) % (Math.PI * 2);
        if (diff < 0) diff += Math.PI * 2;
        if (diff < 0.7) {
          lightBoost += (1 - diff / 0.7) * 16;
        }
      }

      const checker = (r + c) % 2 === 0 ? 3 : 0;
      const baseHue = mode === 'radar' ? 196 : 199;
      const baseSat = mode === 'radar' ? 68 : 74;
      const baseLight = (mode === 'radar' ? 17 : 23) + checker + lightBoost * 0.35;

      ctx.beginPath();
      ctx.moveTo(p00[0], p00[1]);
      ctx.lineTo(p10[0], p10[1]);
      ctx.lineTo(p11[0], p11[1]);
      ctx.lineTo(p01[0], p01[1]);
      ctx.closePath();

      if (isHovered && shot === 0 && mode === 'radar') {
        ctx.fillStyle = 'rgba(250, 204, 21, 0.34)';
      } else {
        ctx.fillStyle = `hsl(${baseHue}, ${baseSat}%, ${Math.max(10, Math.min(44, baseLight))}%)`;
      }
      ctx.fill();

      // Subtle beveled ocean tile grid lines
      ctx.strokeStyle =
        isHovered && mode === 'radar' && shot === 0
          ? 'rgba(250, 204, 21, 0.95)'
          : mode === 'radar'
            ? 'rgba(56, 189, 248, 0.22)'
            : 'rgba(125, 211, 252, 0.20)';
      ctx.lineWidth = isHovered && mode === 'radar' && shot === 0 ? 1.8 : 0.75;
      ctx.stroke();

      // Subtle animated wave foam glint on calm tiles
      if (wave > 0.72 && shot === 0) {
        const [gx, gy] = isoProject(m, c + 0.5, r + 0.5, 0.01);
        ctx.strokeStyle = 'rgba(224, 242, 254, 0.26)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(gx - m.tileW * 0.14, gy);
        ctx.quadraticCurveTo(gx, gy - 2, gx + m.tileW * 0.14, gy);
        ctx.stroke();
      }
    }
  }

  // Outer metallic rim glow on top perimeter of the sea slab
  ctx.beginPath();
  ctx.moveTo(c00[0], c00[1]);
  ctx.lineTo(c10[0], c10[1]);
  ctx.lineTo(c11[0], c11[1]);
  ctx.lineTo(c01[0], c01[1]);
  ctx.closePath();
  ctx.strokeStyle = mode === 'radar' ? 'rgba(56, 189, 248, 0.65)' : 'rgba(125, 211, 252, 0.55)';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // 4. Visible 3D Ships sorted back-to-front (painter's algorithm: ascending r + c)
  const visibleShips = ships
    .filter((s) => mode !== 'radar' || sunkShipIds.has(s.id))
    .slice()
    .sort((a, b) => a.r + a.c - (b.r + b.c));

  for (const ship of visibleShips) {
    drawVessel3D(ctx, m, ship, timeSec, sunkShipIds.has(ship.id), 1);
  }

  // 5. Setup Holographic 3D Ghost Ship Preview
  if (mode === 'setup' && ghostShip) {
    // Highlight footprint cells underneath ghost ship
    for (let k = 0; k < ghostShip.ship.len; k++) {
      const rr = ghostShip.ship.horiz ? ghostShip.ship.r : ghostShip.ship.r + k;
      const cc = ghostShip.ship.horiz ? ghostShip.ship.c + k : ghostShip.ship.c;
      if (rr >= 0 && rr < size && cc >= 0 && cc < size) {
        fillIsoPoly(
          ctx,
          m,
          [
            [cc, rr, 0.02],
            [cc + 1, rr, 0.02],
            [cc + 1, rr + 1, 0.02],
            [cc, rr + 1, 0.02],
          ],
          ghostShip.valid ? 'rgba(52, 211, 153, 0.35)' : 'rgba(248, 113, 113, 0.42)',
          ghostShip.valid ? '#34d399' : '#f87171',
          1.4
        );
      }
    }
    if (ghostShip.valid) {
      drawVessel3D(ctx, m, ghostShip.ship, timeSec, false, 0.62);
    }
  }

  // 6. Persistent 3D Shot Markers: Bobbing Buoys (Miss) + Flickering 3D Fire & Smoke (Hit)
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const shot = shots[r * size + c] || 0;
      if (shot === 0) continue;

      if (shot === 1) {
        // Miss: expanding gentle ripple + 3D bobbing sonar buoy
        const bob = Math.sin(timeSec * 3.2 + r * 2.1 + c) * 0.04;
        const [bx, by] = isoProject(m, c + 0.5, r + 0.5, 0.05 + bob);
        const rip = (timeSec * 0.45 + (r * 3 + c) * 0.17) % 1;
        ctx.beginPath();
        ctx.ellipse(
          bx,
          by + 2,
          m.tileW * (0.1 + rip * 0.22),
          m.tileH * (0.1 + rip * 0.22),
          0,
          0,
          Math.PI * 2
        );
        ctx.strokeStyle = `rgba(186, 230, 253, ${(1 - rip) * 0.42})`;
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Buoy body
        ctx.fillStyle = '#e0f2fe';
        ctx.beginPath();
        ctx.arc(bx, by, Math.max(2.4, m.tileW * 0.075), 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0284c7';
        ctx.beginPath();
        ctx.arc(bx, by - 1, Math.max(1.3, m.tileW * 0.04), 0, Math.PI * 2);
        ctx.fill();
      } else if (shot === 2) {
        // Hit: glowing charred scorch + continuous flickering 3D fire flame + rising smoke puff!
        const [hx, hy] = isoProject(m, c + 0.5, r + 0.5, 0.30);
        const flicker = Math.sin(timeSec * 14 + r * 5 + c * 3) * 0.18 + 1;
        const flameR = Math.max(4, m.tileW * 0.15) * flicker;

        // Rising smoke wisp
        const smokePhase = (timeSec * 0.9 + (r + c * 2) * 0.31) % 1;
        ctx.fillStyle = `rgba(30, 41, 59, ${(1 - smokePhase) * 0.45})`;
        ctx.beginPath();
        ctx.arc(
          hx + Math.sin(timeSec * 2 + r) * 3,
          hy - 6 - smokePhase * 18,
          3.5 + smokePhase * 5,
          0,
          Math.PI * 2
        );
        ctx.fill();

        // Outer orange flame glow
        const fg = ctx.createRadialGradient(hx, hy - 2, 1, hx, hy - 2, flameR * 1.5);
        fg.addColorStop(0, '#fef08a');
        fg.addColorStop(0.45, '#f97316');
        fg.addColorStop(1, 'rgba(239, 68, 68, 0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(hx, hy - 2, flameR * 1.5, 0, Math.PI * 2);
        ctx.fill();

        // Crisp inner flame tongue
        ctx.fillStyle = '#fef9c3';
        ctx.beginPath();
        ctx.moveTo(hx - flameR * 0.45, hy + 2);
        ctx.quadraticCurveTo(hx, hy - flameR * 1.6, hx + flameR * 0.45, hy + 2);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  // 7. Radar Target Crosshair on hovered unshot enemy cell
  if (mode === 'radar' && interactive && hoverCell && (shots[hoverCell.r * size + hoverCell.c] || 0) === 0) {
    const [tx, ty] = isoProject(m, hoverCell.c + 0.5, hoverCell.r + 0.5, 0.08);
    const pulse = 1 + Math.sin(timeSec * 8) * 0.1;
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(tx, ty, m.tileW * 0.24 * pulse, m.tileH * 0.24 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(tx - 8, ty);
    ctx.lineTo(tx + 8, ty);
    ctx.moveTo(tx, ty - 5);
    ctx.lineTo(tx, ty + 5);
    ctx.stroke();
  }

  // 8. Flying 3D Parabolic Artillery Shells
  const nowMs = performance.now();
  const nextShells: ShellAnim[] = [];
  for (const sh of fx.shells) {
    const progress = (nowMs - sh.startTime) / sh.duration;
    if (progress >= 1) {
      if (!sh.impacted) {
        sh.impacted = true;
        spawnImpactParticles(fx, sh.targetR, sh.targetC, sh.hit, sh.sunk);
      }
      continue;
    }
    nextShells.push(sh);

    const startGx = sh.fromLeft ? -1.5 : size + 1.5;
    const startGy = sh.fromLeft ? size + 1.2 : -1.2;
    const endGx = sh.targetC + 0.5;
    const endGy = sh.targetR + 0.5;
    const gx = startGx + (endGx - startGx) * progress;
    const gy = startGy + (endGy - startGy) * progress;
    const arcZ = 4 * 3.8 * progress * (1 - progress);

    // Shadow on water
    const [shx, shy] = isoProject(m, gx, gy, 0.02);
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.beginPath();
    ctx.ellipse(shx, shy, 5, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Glowing tracer trail
    const prevT = Math.max(0, progress - 0.14);
    const pgx = startGx + (endGx - startGx) * prevT;
    const pgy = startGy + (endGy - startGy) * prevT;
    const pz = 4 * 3.8 * prevT * (1 - prevT);
    const pHead = isoProject(m, gx, gy, arcZ);
    const pTail = isoProject(m, pgx, pgy, pz);

    const trailGrad = ctx.createLinearGradient(pTail[0], pTail[1], pHead[0], pHead[1]);
    trailGrad.addColorStop(0, 'rgba(251, 146, 60, 0)');
    trailGrad.addColorStop(1, '#fef08a');
    ctx.strokeStyle = trailGrad;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pTail[0], pTail[1]);
    ctx.lineTo(pHead[0], pHead[1]);
    ctx.stroke();

    // Bright shell tip
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(pHead[0], pHead[1], 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  fx.shells = nextShells;

  // 9. Update & Render 3D Impact Particles (Explosions, Geysers, Shockwaves, Smoke)
  const dt = 1 / 60;
  const aliveParticles: Particle3D[] = [];
  for (const p of fx.particles) {
    p.life += dt;
    if (p.life >= p.maxLife) continue;
    aliveParticles.push(p);

    const t = p.life / p.maxLife;
    if (p.kind === 'ring') {
      const [rx, ry] = isoProject(m, p.gx, p.gy, p.z);
      const rad = p.size * (0.25 + t * 1.0);
      ctx.beginPath();
      ctx.ellipse(rx, ry, m.tileW * rad * 0.55, m.tileH * rad * 0.55, 0, 0, Math.PI * 2);
      ctx.strokeStyle = p.color;
      ctx.globalAlpha = (1 - t) * p.alpha;
      ctx.lineWidth = Math.max(1, 3.2 * (1 - t));
      ctx.stroke();
      ctx.globalAlpha = 1;
      continue;
    }

    p.gx += p.vx * dt;
    p.gy += p.vy * dt;
    p.z += p.vz * dt;
    if (p.kind === 'splash' || p.kind === 'spark') {
      p.vz -= 7.2 * dt; // 3D gravity!
      if (p.z < 0) p.z = 0;
    } else if (p.kind === 'fire') {
      p.vz -= 2.2 * dt;
    }

    const [px, py] = isoProject(m, p.gx, p.gy, p.z);
    ctx.globalAlpha = Math.max(0, (1 - t) * p.alpha);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(px, py, Math.max(1, p.size * (p.kind === 'smoke' ? 1 + t * 1.2 : 1 - t * 0.5)), 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  fx.particles = aliveParticles;

  ctx.restore();
  return m;
}
