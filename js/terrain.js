// ============================================================================
// Wild Green Heaven Valley — Deterministic Terrain, Stream, Paths & Districts
// ============================================================================

export const WORLD_RADIUS = 330;
export const WATER_Y = -0.35;
export const BRIDGE_Z = 2.0;
export const GOLDEN_ANGLE = 2.399963229728653;

// Flat tournament meadow just east of the arched wooden footbridge
export const PAINTBALL_ARENA = {
  minX: 33,
  maxX: 59,
  minZ: -16,
  maxZ: 8,
  cx: 46,
  cz: -4,
  floorY: 1.15,
};

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// Winding emerald brook passing east of the central sanctuary clearing
export function streamCenterX(z) {
  return 21.5 + 16.5 * Math.sin(z * 0.017 + 0.25) + 6.5 * Math.sin(z * 0.039 - 0.9);
}

export function streamHalfWidth(z) {
  return 3.2 + 0.85 * Math.sin(z * 0.029 + 1.1);
}

export function distanceToStream(x, z) {
  return Math.abs(x - streamCenterX(z)) - streamHalfWidth(z);
}

// Bridge spans straight along X across the brook at z = BRIDGE_Z
export function getBridgeBounds() {
  const cx = streamCenterX(BRIDGE_Z);
  const hw = streamHalfWidth(BRIDGE_Z);
  return {
    centerX: cx,
    halfLen: hw + 2.9,
    centerZ: BRIDGE_Z,
    halfWidth: 2.05,
    minX: cx - (hw + 2.9),
    maxX: cx + (hw + 2.9),
    minZ: BRIDGE_Z - 2.05,
    maxZ: BRIDGE_Z + 2.05,
  };
}

export function getBridgeSurfaceHeight(x, z) {
  const b = getBridgeBounds();
  if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) return null;
  const t = (x - b.minX) / (b.maxX - b.minX); // 0..1 across bridge
  const arch = Math.sin(t * Math.PI) * 1.15;
  const baseLeft = getRawGroundHeight(b.minX, BRIDGE_Z);
  const baseRight = getRawGroundHeight(b.maxX, BRIDGE_Z);
  const base = baseLeft * (1 - t) + baseRight * t;
  return Math.max(WATER_Y + 0.85, base) + arch;
}

// Layered organic trigonometric noise (deterministic, zero external deps)
function fbmHills(x, z) {
  let h = 0;
  h += Math.sin(x * 0.021 + 0.4) * Math.cos(z * 0.019 - 0.3) * 3.8;
  h += Math.sin(x * 0.043 - z * 0.031 + 1.2) * 1.85;
  h += Math.cos(x * 0.068 + z * 0.052 - 0.7) * 0.85;
  h += Math.sin(x * 0.115 - z * 0.097 + 2.3) * 0.34;
  return h;
}

function getRawGroundHeight(x, z) {
  const r = Math.hypot(x, z);

  // Soft sanctuary clearing around origin so spawn is flat & welcoming
  const clearBlend = smoothstep(8.5, 30.0, r);
  const meadow = fbmHills(x, z) * clearBlend;
  const gentleRise = smoothstep(32.0, 195.0, r) * 11.5;

  // Sweeping heavenly alpine peaks framing the horizon (r = 175..345)
  const rimBlend = smoothstep(168.0, 325.0, r);
  const angle = Math.atan2(z, x);
  const ridgeWave =
    0.58 +
    0.26 * Math.sin(angle * 7.0 + 0.5) +
    0.16 * Math.cos(angle * 13.0 - 0.9) +
    0.14 * Math.sin(r * 0.045 + angle * 4.0);
  const mountains = rimBlend * rimBlend * (62.0 * ridgeWave + 12.0 * Math.abs(Math.sin(x * 0.032 + z * 0.028)));

  let y = 0.42 + meadow * 0.72 + gentleRise * 0.65 + mountains;

  // Prevent deep dips inside the inner sanctuary meadow
  if (r < 42) {
    const safeMin = 0.28 + 0.14 * (1 - clearBlend);
    y = Math.max(y, safeMin);
  }

  // Smoothly lower ground around bridge approaches so the path stays flat into the bridge
  const b = getBridgeBounds();
  const distBridge = Math.hypot((x - b.centerX) * 0.5, z - b.centerZ);
  if (distBridge < 14 && Math.abs(x - b.centerX) > b.halfLen - 0.5) {
    const approachBlend = 1 - smoothstep(b.halfLen, b.halfLen + 7.5, Math.abs(x - b.centerX));
    const zBlend = 1 - smoothstep(1.5, 7.5, Math.abs(z - b.centerZ));
    y = y * (1 - approachBlend * zBlend * 0.6) + 0.52 * (approachBlend * zBlend * 0.6);
  }

  // Smoothly flatten the Paintball Arena plateau east of the footbridge
  const pbDx = Math.max(0, PAINTBALL_ARENA.minX - x, x - PAINTBALL_ARENA.maxX);
  const pbDz = Math.max(0, PAINTBALL_ARENA.minZ - z, z - PAINTBALL_ARENA.maxZ);
  const pbDistOut = Math.hypot(pbDx, pbDz);
  if (pbDistOut < 7.5) {
    const pbBlend = 1 - smoothstep(0.5, 7.5, pbDistOut);
    y = y * (1 - pbBlend) + PAINTBALL_ARENA.floorY * pbBlend;
  }

  return y;
}

export function getTerrainHeight(x, z) {
  let y = getRawGroundHeight(x, z);

  // Carve winding brook channel (fade out before outer mountain rim so horizon stays smooth)
  const r = Math.hypot(x, z);
  const rimFade = 1.0 - smoothstep(130.0, 172.0, r);
  const sx = streamCenterX(z);
  const hw = streamHalfWidth(z);
  const dx = Math.abs(x - sx);
  if (rimFade > 0.001 && dx < hw + 6.5) {
    const channelFactor = (1.0 - smoothstep(hw * 0.65, hw + 6.0, dx)) * rimFade;
    const bedDepth = 1.15 * Math.cos(Math.min(1, dx / (hw + 0.8)) * Math.PI * 0.5);
    const targetBed = WATER_Y - 0.65 - bedDepth * 0.35;
    y = y * (1.0 - channelFactor) + targetBed * channelFactor;
  }

  return y;
}

export function getWalkableHeight(x, z) {
  const bridgeH = getBridgeSurfaceHeight(x, z);
  const terrainH = getTerrainHeight(x, z);
  if (bridgeH !== null) return Math.max(bridgeH, terrainH);
  return terrainH;
}

// Footpath intensity (0..1) for sunlit cream-stone trails through the valley
export function getFootpathFactor(x, z) {
  const r = Math.hypot(x, z);
  if (r < 5.6) return 0.9; // Sanctuary circle

  // Path 1: Main east-west trail from sanctuary across the wooden bridge into eastern hills
  const bridgeZ = BRIDGE_Z + Math.sin(x * 0.032) * (x < 0 ? 3.2 : 1.1);
  const eastFade = 1.0 - smoothstep(130, 175, Math.abs(x));
  const dEast = Math.abs(z - bridgeZ) / (1.85 + 0.35 * Math.sin(x * 0.09));
  const pEast = (1.0 - smoothstep(0.6, 1.35, dEast)) * eastFade;

  // Path 2: Gentle curved northern garden trail
  const northX = Math.sin(z * 0.028) * 14.0 - 4.0;
  const northFade = z < 4 ? 1.0 - smoothstep(100, 150, -z) : 0;
  const dNorth = Math.abs(x - northX) / 1.75;
  const pNorth = (1.0 - smoothstep(0.55, 1.3, dNorth)) * northFade;

  // Path 3: Curved southern meadow trail
  const southX = Math.sin(z * 0.033 + 0.6) * 11.0 - 3.0;
  const southFade = z > -4 ? 1.0 - smoothstep(85, 130, z) : 0;
  const dSouth = Math.abs(x - southX) / 1.65;
  const pSouth = (1.0 - smoothstep(0.55, 1.3, dSouth)) * southFade;

  // Subtle fade over water so bed stays sandy/pebbly
  const waterGuard = smoothstep(-0.3, 1.6, distanceToStream(x, z));
  const bridgeKeep = getBridgeSurfaceHeight(x, z) !== null ? 0.0 : 1.0;

  return Math.max(pEast * waterGuard * bridgeKeep, pNorth * waterGuard, pSouth * waterGuard);
}

export function getDistrictName(x, z) {
  if (
    x >= PAINTBALL_ARENA.minX - 1.5 &&
    x <= PAINTBALL_ARENA.maxX + 1.5 &&
    z >= PAINTBALL_ARENA.minZ - 1.5 &&
    z <= PAINTBALL_ARENA.maxZ + 1.5
  ) {
    return 'Paintball Arena';
  }
  const r = Math.hypot(x, z);
  if (r < 12.5) return 'Sanctuary Clearing';
  if (Math.abs(x - streamCenterX(z)) < streamHalfWidth(z) + 5.5) return 'Clover Brook';
  const deg = (Math.atan2(z, x) * 180) / Math.PI;
  if (r < 52) {
    if (deg >= -135 && deg < -45) return 'Sunlit Meadow';
    if (deg >= -45 && deg < 45) return 'Bridgeway Gardens';
    if (deg >= 45 && deg < 135) return 'Wildflower Hollow';
    return 'Whispering Pines';
  }
  if (r < 115) {
    if (deg >= -180 && deg < -90) return 'Emerald Terrace';
    if (deg >= -90 && deg < 0) return 'Golden Ridge';
    if (deg >= 0 && deg < 90) return 'Skybloom Slope';
    return 'Breezeway Orchards';
  }
  return 'Cloudcrest Highlands';
}

// Deterministic Vogel / Golden-Angle phyllotaxis spiral:
// Keeps initial models close to spawn in the welcoming meadow, and smoothly spreads
// larger libraries outward across the valley so GTA-style proximity streaming scales effortlessly.
export function computeHomePosition(index, totalCount = 1) {
  let x, z;

  if (index === 0) {
    // First model greets the player directly in the sunlit meadow ahead
    x = -3.8;
    z = -10.5;
  } else if (index === 1) {
    // Second model strolls gently to the right-ahead near the flower garden
    x = 4.6;
    z = -12.8;
  } else {
    const k = index + 0.5;
    // Scale density smoothly: cozy nearby ring for first ~8, expanding across the hills as library grows
    const spreadBoost = totalCount > 18 ? 13.5 : 11.2;
    const baseRadius = 11.5 + spreadBoost * Math.sqrt(k);
    const radius = Math.min(238, baseRadius);
    const angle = k * GOLDEN_ANGLE + 0.9;
    x = Math.cos(angle) * radius;
    z = Math.sin(angle) * radius;
  }

  // Nudge out of the winding brook channel so no character spawns in deep water
  const sx = streamCenterX(z);
  const minClear = streamHalfWidth(z) + 4.8;
  if (Math.abs(x - sx) < minClear) {
    x = x >= sx ? sx + minClear : sx - minClear;
  }

  // Nudge out of the Paintball Arena so friendly library models don't wander into crossfire
  if (
    x >= PAINTBALL_ARENA.minX - 4 &&
    x <= PAINTBALL_ARENA.maxX + 4 &&
    z >= PAINTBALL_ARENA.minZ - 4 &&
    z <= PAINTBALL_ARENA.maxZ + 4
  ) {
    z = PAINTBALL_ARENA.minZ - 6;
  }

  const y = getTerrainHeight(x, z);
  const wanderRadius = index < 6 ? 8.5 : 11.5;

  return {
    x,
    z,
    y,
    wanderRadius,
    district: getDistrictName(x, z),
  };
}

export function isPointDryAndWalkable(x, z) {
  if (Math.hypot(x, z) > 255) return false;
  if (getBridgeSurfaceHeight(x, z) !== null) return true;
  return getTerrainHeight(x, z) > WATER_Y + 0.35;
}
