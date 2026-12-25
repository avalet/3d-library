// ============================================================================
// Wild Green Heaven Valley — Scene Environment, Sky, Flora, Brook & Atmosphere
// Optimized with InstancedMesh draw calls for smooth 60 FPS on desktop & mobile.
// ============================================================================

import * as THREE from 'three';
import {
  WATER_Y,
  BRIDGE_Z,
  PAINTBALL_ARENA,
  getTerrainHeight,
  getFootpathFactor,
  streamCenterX,
  streamHalfWidth,
  distanceToStream,
  getBridgeBounds,
  getBridgeSurfaceHeight,
} from './terrain.js?v=9';
import { FORGE_POS, FORGE_CLEAR_RADIUS } from './forge.js?v=7';
import { getPortalPositions } from './portals.js?v=10';

const PORTAL_CLEAR_PTS = getPortalPositions();

function nearForgeAlcove(x, z, pad = 0) {
  return Math.hypot(x - FORGE_POS.x, z - FORGE_POS.z) < FORGE_CLEAR_RADIUS + pad;
}

function nearAnyPortal(x, z, radius = 3.2) {
  const r2 = radius * radius;
  for (const p of PORTAL_CLEAR_PTS) {
    const dx = x - p.x;
    const dz = z - p.z;
    if (dx * dx + dz * dz < r2) return true;
  }
  return false;
}

function nearPaintballArena(x, z, pad = 3.0) {
  return (
    x >= PAINTBALL_ARENA.minX - pad &&
    x <= PAINTBALL_ARENA.maxX + pad &&
    z >= PAINTBALL_ARENA.minZ - pad &&
    z <= PAINTBALL_ARENA.maxZ + pad
  );
}

// Deterministic PRNG so the valley layout looks handcrafted & repeatable
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildHeavenValley(scene, isTouchDevice = false) {
  const rand = mulberry32(20261224);
  const sunDirection = new THREE.Vector3(0.46, 0.56, 0.68).normalize();

  // Soft sunlit atmospheric haze
  scene.fog = new THREE.FogExp2(0xcfe8e6, 0.00205);

  // -------------------------------------------------------------------------
  // 1. Custom Gradient Heaven SkyDome with warm glowing sun halo
  // -------------------------------------------------------------------------
  const skyGeo = new THREE.SphereGeometry(520, 40, 24);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uSunDir: { value: sunDirection.clone() },
      uZenithColor: { value: new THREE.Color('#2c83de') },
      uMidColor: { value: new THREE.Color('#86d2f4') },
      uHorizonColor: { value: new THREE.Color('#fef0c7') },
      uGroundColor: { value: new THREE.Color('#a6d8b5') },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uZenithColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uGroundColor;
      varying vec3 vWorldDir;
      void main() {
        vec3 d = normalize(vWorldDir);
        float h = d.y;
        vec3 col;
        if (h >= 0.0) {
          float t1 = smoothstep(0.0, 0.28, h);
          float t2 = smoothstep(0.22, 0.88, h);
          col = mix(uHorizonColor, uMidColor, t1);
          col = mix(col, uZenithColor, t2);
        } else {
          col = mix(uHorizonColor, uGroundColor, smoothstep(0.0, -0.35, h));
        }
        float sunAmt = max(dot(d, normalize(uSunDir)), 0.0);
        col += vec3(1.0, 0.94, 0.78) * pow(sunAmt, 14.0) * 0.34;
        col += vec3(1.0, 0.98, 0.90) * pow(sunAmt, 180.0) * 0.9;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  scene.add(skyDome);

  // -------------------------------------------------------------------------
  // 2. Lush Daylight Lighting (Hemisphere + Player-Tracking Sun Shadows)
  // -------------------------------------------------------------------------
  const hemiLight = new THREE.HemisphereLight(0xbbe7ff, 0x4b7e3c, 0.92);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff4d4, 2.25);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(isTouchDevice ? 768 : 1024, isTouchDevice ? 768 : 1024);
  sunLight.shadow.camera.near = 4;
  sunLight.shadow.camera.far = 165;
  const shadowSpan = 40;
  sunLight.shadow.camera.left = -shadowSpan;
  sunLight.shadow.camera.right = shadowSpan;
  sunLight.shadow.camera.top = shadowSpan;
  sunLight.shadow.camera.bottom = -shadowSpan;
  sunLight.shadow.bias = -0.00045;
  sunLight.shadow.normalBias = 0.035;
  sunLight.position.copy(sunDirection).multiplyScalar(82);
  scene.add(sunLight);
  scene.add(sunLight.target);

  // Subtle cool sky bounce fill from opposite side so backs of models never go dark
  const bounceLight = new THREE.DirectionalLight(0xc2e6ff, 0.55);
  bounceLight.position.set(-45, 28, -50);
  scene.add(bounceLight);

  // -------------------------------------------------------------------------
  // 3. Rolling Emerald Valley Terrain Mesh with Rich Vertex Coloring
  // -------------------------------------------------------------------------
  const terrainSize = 720;
  const terrainSegs = isTouchDevice ? 130 : 168;
  const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegs, terrainSegs);
  terrainGeo.rotateX(-Math.PI / 2);

  const pos = terrainGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  const colDeepGrass = new THREE.Color('#2f8543');
  const colBrightMeadow = new THREE.Color('#5fb34d');
  const colSunlitGold = new THREE.Color('#95ca56');
  const colPathSand = new THREE.Color('#d8c69a');
  const colBrookBank = new THREE.Color('#6f8e56');
  const colRiverBed = new THREE.Color('#8f8465');
  const colAlpineRock = new THREE.Color('#697c6d');
  const colSnowMist = new THREE.Color('#e8f2ee');
  const tmpCol = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = getTerrainHeight(x, z);
    pos.setY(i, y);

    const pathF = getFootpathFactor(x, z);
    const dStream = distanceToStream(x, z);
    const patch = 0.5 + 0.5 * Math.sin(x * 0.048 + Math.cos(z * 0.041) * 1.4);
    const warmPatch = 0.5 + 0.5 * Math.cos(z * 0.036 - x * 0.029);

    // Base lush meadow mix
    tmpCol.copy(colDeepGrass).lerp(colBrightMeadow, patch * 0.78);
    tmpCol.lerp(colSunlitGold, warmPatch * 0.32 * Math.max(0, 1 - y / 28));

    // Highland rock & subtle snow tips on far peaks
    if (y > 22) {
      const rockT = Math.min(1, (y - 22) / 34);
      tmpCol.lerp(colAlpineRock, rockT * 0.62);
    }
    if (y > 54) {
      const snowT = Math.min(1, (y - 54) / 26);
      tmpCol.lerp(colSnowMist, snowT * 0.72);
    }

    // Stream bank & pebbled bed
    if (dStream < 2.2) {
      const bankT = Math.max(0, Math.min(1, 1 - dStream / 2.2));
      tmpCol.lerp(colBrookBank, bankT * 0.65);
    }
    if (y < WATER_Y + 0.18) {
      const bedT = Math.max(0, Math.min(1, (WATER_Y + 0.18 - y) / 0.85));
      tmpCol.lerp(colRiverBed, bedT * 0.9);
    }

    // Sunlit footpath trail
    if (pathF > 0.05) {
      tmpCol.lerp(colPathSand, pathF * 0.82);
    }

    // Tiny micro-variation so hills feel organic and painterly
    const jitter = (Math.sin(x * 1.7 + z * 2.3) * 0.022);
    colors[i * 3] = Math.max(0, Math.min(1, tmpCol.r + jitter));
    colors[i * 3 + 1] = Math.max(0, Math.min(1, tmpCol.g + jitter));
    colors[i * 3 + 2] = Math.max(0, Math.min(1, tmpCol.b + jitter * 0.6));
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.0,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  scene.add(terrainMesh);

  // -------------------------------------------------------------------------
  // 4. Sparkling Crystal Brook Ribbon (Shader-Animated Shimmer)
  // -------------------------------------------------------------------------
  const streamLen = 480;
  const streamZSteps = 180;
  const waterVerts = [];
  const waterUvs = [];
  const waterIndices = [];

  for (let i = 0; i <= streamZSteps; i++) {
    const v = i / streamZSteps;
    const z = -streamLen * 0.5 + v * streamLen;
    const cx = streamCenterX(z);
    const hw = streamHalfWidth(z) + 1.5;
    waterVerts.push(cx - hw, WATER_Y, z);
    waterVerts.push(cx + hw, WATER_Y, z);
    waterUvs.push(0, v * 28);
    waterUvs.push(1, v * 28);
    if (i < streamZSteps) {
      const a = i * 2;
      waterIndices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const waterGeo = new THREE.BufferGeometry();
  waterGeo.setAttribute('position', new THREE.Float32BufferAttribute(waterVerts, 3));
  waterGeo.setAttribute('uv', new THREE.Float32BufferAttribute(waterUvs, 2));
  waterGeo.setIndex(waterIndices);
  waterGeo.computeVertexNormals();

  const waterUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: sunDirection.clone() },
  };
  const waterMat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: waterUniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      uniform float uTime;
      void main() {
        vUv = uv;
        vec3 p = position;
        p.y += sin(p.z * 0.45 + uTime * 1.9 + p.x * 0.8) * 0.032;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      uniform float uTime;
      uniform vec3 uSunDir;
      void main() {
        float flow1 = sin(vUv.y * 5.2 - uTime * 2.1 + sin(vUv.x * 6.0) * 1.5);
        float flow2 = cos(vUv.y * 8.4 - uTime * 2.8 - vUv.x * 5.5);
        float shimmer = smoothstep(0.55, 0.98, 0.5 + 0.28 * flow1 + 0.22 * flow2);

        float edgeFade = sin(clamp(vUv.x, 0.0, 1.0) * 3.14159);
        vec3 deepCol = vec3(0.16, 0.58, 0.72);
        vec3 shallowCol = vec3(0.38, 0.82, 0.86);
        vec3 col = mix(shallowCol, deepCol, edgeFade);

        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        vec3 halfVec = normalize(normalize(uSunDir) + viewDir);
        float spec = pow(max(halfVec.y, 0.0), 42.0);
        col += vec3(0.95, 0.99, 1.0) * (shimmer * 0.24 + spec * 0.55);

        float foam = smoothstep(0.14, 0.0, abs(vUv.x - 0.14)) + smoothstep(0.14, 0.0, abs(vUv.x - 0.86));
        col = mix(col, vec3(0.92, 0.98, 1.0), clamp(foam * 0.28, 0.0, 0.45));

        float alpha = clamp(0.68 + edgeFade * 0.22, 0.0, 0.92);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  scene.add(waterMesh);

  // -------------------------------------------------------------------------
  // 5. Handcrafted Arched Wooden Footbridge Over the Brook
  // -------------------------------------------------------------------------
  const bridgeGroup = new THREE.Group();
  const b = getBridgeBounds();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x9b6e44, roughness: 0.86 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x6f4b2c, roughness: 0.9 });
  const plankCount = 26;
  for (let i = 0; i <= plankCount; i++) {
    const t = i / plankCount;
    const x = b.minX + t * (b.maxX - b.minX);
    const y = getBridgeSurfaceHeight(x, BRIDGE_Z);
    const nextX = x + 0.15;
    const nextY = getBridgeSurfaceHeight(Math.min(b.maxX, nextX), BRIDGE_Z);
    const slope = Math.atan2((nextY ?? y) - y, 0.15);

    const plank = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.13, b.halfWidth * 2), woodMat);
    plank.position.set(x, y - 0.06, BRIDGE_Z);
    plank.rotation.z = slope * 0.85;
    plank.castShadow = true;
    plank.receiveShadow = true;
    bridgeGroup.add(plank);

    // Posts & rails every 5th plank
    if (i % 5 === 0) {
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.05, 0.14), darkWoodMat);
        post.position.set(x, y + 0.48, BRIDGE_Z + side * (b.halfWidth - 0.14));
        post.castShadow = true;
        bridgeGroup.add(post);
      }
    }
  }
  // Curved handrails
  for (const side of [-1, 1]) {
    const pts = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      const x = b.minX + t * (b.maxX - b.minX);
      const y = getBridgeSurfaceHeight(x, BRIDGE_Z) + 0.94;
      pts.push(new THREE.Vector3(x, y, BRIDGE_Z + side * (b.halfWidth - 0.14)));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const rail = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.058, 8, false), darkWoodMat);
    rail.castShadow = true;
    bridgeGroup.add(rail);
  }
  scene.add(bridgeGroup);

  // -------------------------------------------------------------------------
  // 6. Central Sanctuary Stone Compass Ring at (0, 0)
  // -------------------------------------------------------------------------
  const sanctuaryY = getTerrainHeight(0, 0);
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xe6dec9, roughness: 0.9 });
  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: 0xd9b35a,
    roughness: 0.45,
    metalness: 0.35,
  });

  const patio = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 6.2, 0.24, 36), stoneMat);
  patio.position.set(0, sanctuaryY - 0.05, 0);
  patio.receiveShadow = true;
  scene.add(patio);

  const innerRing = new THREE.Mesh(new THREE.TorusGeometry(4.15, 0.08, 10, 48), goldTrimMat);
  innerRing.rotation.x = Math.PI / 2;
  innerRing.position.set(0, sanctuaryY + 0.075, 0);
  scene.add(innerRing);

  const centerSeal = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.06, 8, 36), goldTrimMat);
  centerSeal.rotation.x = Math.PI / 2;
  centerSeal.position.set(0, sanctuaryY + 0.078, 0);
  scene.add(centerSeal);

  // 4 sculpted limestone garden bollards marking cardinal directions
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const px = Math.cos(a) * 5.2;
    const pz = Math.sin(a) * 5.2;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.29, 1.05, 10), stoneMat);
    post.position.set(px, sanctuaryY + 0.45, pz);
    post.castShadow = true;
    post.receiveShadow = true;
    scene.add(post);

    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), goldTrimMat);
    cap.position.set(px, sanctuaryY + 1.08, pz);
    scene.add(cap);
  }

  // -------------------------------------------------------------------------
  // 7. Instanced Stylized Valley Trees (Pines + Broadleafs)
  // -------------------------------------------------------------------------
  const treeCount = isTouchDevice ? 115 : 175;
  const pinePositions = [];
  const leafPositions = [];

  let attempts = 0;
  while (pinePositions.length + leafPositions.length < treeCount && attempts < 2400) {
    attempts++;
    const r = 17 + Math.pow(rand(), 0.72) * 238;
    const a = rand() * Math.PI * 2;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;

    // Keep sanctuary, forge alcove, portal crescent, paintball arena, paths, front arrival corridor, and stream clear
    if (Math.abs(x) < 11 && z < 4 && z > -24) continue;
    if (nearForgeAlcove(x, z, 2.5)) continue;
    if (nearAnyPortal(x, z, 4.4)) continue;
    if (nearPaintballArena(x, z, 3.0)) continue;
    if (getFootpathFactor(x, z) > 0.22) continue;
    if (distanceToStream(x, z) < 3.6) continue;
    if (getBridgeSurfaceHeight(x, z) !== null) continue;
    const y = getTerrainHeight(x, z);
    if (y < WATER_Y + 0.35 || y > 40) continue;

    // Keep cozy spacing between trees
    let tooClose = false;
    for (const p of pinePositions) {
      if ((p.x - x) ** 2 + (p.z - z) ** 2 < 24) {
        tooClose = true;
        break;
      }
    }
    if (!tooClose) {
      for (const p of leafPositions) {
        if ((p.x - x) ** 2 + (p.z - z) ** 2 < 24) {
          tooClose = true;
          break;
        }
      }
    }
    if (tooClose) continue;

    const scale = 0.85 + rand() * 0.78;
    const rotY = rand() * Math.PI * 2;
    const isPine = r > 58 ? rand() < 0.68 : rand() < 0.38;
    (isPine ? pinePositions : leafPositions).push({ x, y, z, scale, rotY, tint: rand() });
  }

  const dummy = new THREE.Object3D();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6f4d34, roughness: 0.96 });
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.32, 3.2, 7);
  trunkGeo.translate(0, 1.4, 0);

  // Broadleaf Trees (Rounded layered canopies)
  if (leafPositions.length > 0) {
    const leafTrunks = new THREE.InstancedMesh(trunkGeo, trunkMat, leafPositions.length);
    const leafGeo = new THREE.IcosahedronGeometry(1.95, 1);
    const leafMat = new THREE.MeshStandardMaterial({ roughness: 0.88, metalness: 0.0 });
    const leafCanopy = new THREE.InstancedMesh(leafGeo, leafMat, leafPositions.length * 2);
    leafTrunks.castShadow = true;
    leafTrunks.receiveShadow = true;
    leafCanopy.castShadow = true;
    leafCanopy.receiveShadow = true;

    const palette = [
      new THREE.Color('#3c9347'),
      new THREE.Color('#4ca84a'),
      new THREE.Color('#64ba52'),
      new THREE.Color('#2f7f44'),
    ];
    let cIdx = 0;
    leafPositions.forEach((t, i) => {
      dummy.position.set(t.x, t.y - 0.15, t.z);
      dummy.rotation.set(0, t.rotY, 0);
      dummy.scale.set(t.scale, t.scale, t.scale);
      dummy.updateMatrix();
      leafTrunks.setMatrixAt(i, dummy.matrix);

      const baseCol = palette[Math.floor(t.tint * palette.length) % palette.length];
      dummy.position.set(t.x, t.y + 3.45 * t.scale, t.z);
      dummy.scale.set(t.scale * 1.18, t.scale * 0.92, t.scale * 1.08);
      dummy.updateMatrix();
      leafCanopy.setMatrixAt(cIdx, dummy.matrix);
      leafCanopy.setColorAt(cIdx, baseCol);
      cIdx++;

      dummy.position.set(t.x + Math.sin(t.rotY) * 0.85 * t.scale, t.y + 4.35 * t.scale, t.z + Math.cos(t.rotY) * 0.85 * t.scale);
      dummy.scale.set(t.scale * 0.78, t.scale * 0.72, t.scale * 0.78);
      dummy.updateMatrix();
      leafCanopy.setMatrixAt(cIdx, dummy.matrix);
      leafCanopy.setColorAt(cIdx, baseCol.clone().offsetHSL(0.018, 0.04, 0.06));
      cIdx++;
    });
    leafCanopy.instanceColor.needsUpdate = true;
    scene.add(leafTrunks);
    scene.add(leafCanopy);
  }

  // Alpine Pine Trees (3-tier conical foliage)
  if (pinePositions.length > 0) {
    const pineTrunks = new THREE.InstancedMesh(trunkGeo, trunkMat, pinePositions.length);
    const coneGeo = new THREE.ConeGeometry(1.75, 3.0, 7);
    const pineMat = new THREE.MeshStandardMaterial({ roughness: 0.9 });
    const pineCrowns = new THREE.InstancedMesh(coneGeo, pineMat, pinePositions.length * 3);
    pineTrunks.castShadow = true;
    pineCrowns.castShadow = true;
    pineCrowns.receiveShadow = true;

    const pPalette = [
      new THREE.Color('#236b45'),
      new THREE.Color('#2b7d4c'),
      new THREE.Color('#1f5e3e'),
    ];
    let idx = 0;
    pinePositions.forEach((t, i) => {
      dummy.position.set(t.x, t.y - 0.15, t.z);
      dummy.rotation.set(0, t.rotY, 0);
      dummy.scale.set(t.scale * 0.82, t.scale * 1.15, t.scale * 0.82);
      dummy.updateMatrix();
      pineTrunks.setMatrixAt(i, dummy.matrix);

      const baseCol = pPalette[Math.floor(t.tint * pPalette.length) % pPalette.length];
      for (let tier = 0; tier < 3; tier++) {
        const s = t.scale * (1.25 - tier * 0.28);
        dummy.position.set(t.x, t.y + (2.75 + tier * 1.65) * t.scale, t.z);
        dummy.rotation.set(0, t.rotY + tier * 0.55, 0);
        dummy.scale.set(s, t.scale * (1.12 - tier * 0.12), s);
        dummy.updateMatrix();
        pineCrowns.setMatrixAt(idx, dummy.matrix);
        pineCrowns.setColorAt(idx, baseCol.clone().offsetHSL(0.01 * tier, 0.02, tier * 0.045));
        idx++;
      }
    });
    pineCrowns.instanceColor.needsUpdate = true;
    scene.add(pineTrunks);
    scene.add(pineCrowns);
  }

  // -------------------------------------------------------------------------
  // 8. Wind-Swaying Instanced Grass Tufts
  // -------------------------------------------------------------------------
  const grassCount = isTouchDevice ? 2200 : 3800;
  const grassGeo = new THREE.ConeGeometry(0.11, 0.62, 3);
  grassGeo.translate(0, 0.28, 0);
  const windUniform = { value: 0 };
  const grassMat = new THREE.MeshStandardMaterial({
    roughness: 0.88,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  grassMat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windUniform;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWindTime;')
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        float swayH = max(0.0, transformed.y);
        float worldPhase = 0.0;
        #ifdef USE_INSTANCING
          worldPhase = instanceMatrix[3][0] * 0.21 + instanceMatrix[3][2] * 0.17;
        #endif
        float gust = sin(uWindTime * 1.8 + worldPhase) * 0.12 + sin(uWindTime * 3.1 + worldPhase * 1.7) * 0.04;
        transformed.x += gust * swayH;
        `
      );
  };
  const grassMesh = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
  grassMesh.receiveShadow = false;
  const gColors = [
    new THREE.Color('#47a246'),
    new THREE.Color('#64ba4e'),
    new THREE.Color('#7fcb56'),
    new THREE.Color('#3d9043'),
  ];
  let placedGrass = 0;
  for (let i = 0; i < grassCount * 2 && placedGrass < grassCount; i++) {
    const r = 6.2 + Math.pow(rand(), 0.78) * 145;
    const a = rand() * Math.PI * 2;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (getFootpathFactor(x, z) > 0.35) continue;
    if (nearForgeAlcove(x, z, -0.5)) continue;
    if (nearAnyPortal(x, z, 2.4)) continue;
    if (nearPaintballArena(x, z, 3.0)) continue;
    const y = getTerrainHeight(x, z);
    if (y < WATER_Y + 0.18) continue;

    const s = 0.75 + rand() * 0.85;
    dummy.position.set(x, y - 0.05, z);
    dummy.rotation.set((rand() - 0.5) * 0.18, rand() * Math.PI * 2, (rand() - 0.5) * 0.18);
    dummy.scale.set(s, s * (0.8 + rand() * 0.75), s);
    dummy.updateMatrix();
    grassMesh.setMatrixAt(placedGrass, dummy.matrix);
    grassMesh.setColorAt(placedGrass, gColors[Math.floor(rand() * gColors.length)]);
    placedGrass++;
  }
  grassMesh.count = placedGrass;
  grassMesh.instanceColor.needsUpdate = true;
  scene.add(grassMesh);

  // -------------------------------------------------------------------------
  // 9. Meadow Wildflowers (Buttercups, Daisies, Lavender, Coral Poppies)
  // -------------------------------------------------------------------------
  const flowerCount = isTouchDevice ? 850 : 1650;
  const flowerGeo = new THREE.DodecahedronGeometry(0.14, 0);
  const flowerMat = new THREE.MeshStandardMaterial({
    roughness: 0.72,
    emissive: new THREE.Color(0x161408),
    emissiveIntensity: 0.25,
  });
  const flowerMesh = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerCount);
  const fPalette = [
    new THREE.Color('#ffd84d'), // buttercup
    new THREE.Color('#fff9ed'), // daisy
    new THREE.Color('#b697f7'), // lavender
    new THREE.Color('#ff8474'), // meadow poppy
    new THREE.Color('#8cd3ff'), // skybell
  ];
  let placedFlowers = 0;
  for (let i = 0; i < flowerCount * 2 && placedFlowers < flowerCount; i++) {
    const r = 6.5 + Math.pow(rand(), 0.72) * 128;
    const a = rand() * Math.PI * 2;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (getFootpathFactor(x, z) > 0.28) continue;
    if (nearForgeAlcove(x, z, -0.3)) continue;
    if (nearAnyPortal(x, z, 2.4)) continue;
    if (nearPaintballArena(x, z, 3.0)) continue;
    const y = getTerrainHeight(x, z);
    if (y < WATER_Y + 0.28) continue;

    const s = 0.75 + rand() * 0.75;
    dummy.position.set(x, y + 0.32 * s, z);
    dummy.rotation.set(rand() * 0.5, rand() * Math.PI * 2, rand() * 0.5);
    dummy.scale.set(s * 1.1, s * 0.62, s * 1.1);
    dummy.updateMatrix();
    flowerMesh.setMatrixAt(placedFlowers, dummy.matrix);
    flowerMesh.setColorAt(placedFlowers, fPalette[Math.floor(rand() * fPalette.length)]);
    placedFlowers++;
  }
  flowerMesh.count = placedFlowers;
  flowerMesh.instanceColor.needsUpdate = true;
  scene.add(flowerMesh);

  // -------------------------------------------------------------------------
  // 10. Mossy Valley Boulders & Brook Stones
  // -------------------------------------------------------------------------
  const rockCount = 72;
  const rockGeo = new THREE.DodecahedronGeometry(1.0, 1);
  const rockMat = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0.02 });
  const rockMesh = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rockMesh.castShadow = true;
  rockMesh.receiveShadow = true;
  const rCols = [new THREE.Color('#8f958d'), new THREE.Color('#7b8679'), new THREE.Color('#a4a89d')];
  let placedRocks = 0;
  for (let i = 0; i < 320 && placedRocks < rockCount; i++) {
    const nearBrook = i < 24;
    let x, z;
    if (nearBrook) {
      z = (rand() - 0.5) * 190;
      const side = rand() < 0.5 ? -1 : 1;
      x = streamCenterX(z) + side * (streamHalfWidth(z) + 0.8 + rand() * 1.8);
    } else {
      const r = 15 + rand() * 180;
      const a = rand() * Math.PI * 2;
      x = Math.cos(a) * r;
      z = Math.sin(a) * r;
    }
    if (getFootpathFactor(x, z) > 0.35) continue;
    if (nearForgeAlcove(x, z, 1.5)) continue;
    if (nearAnyPortal(x, z, 3.6)) continue;
    if (nearPaintballArena(x, z, 3.0)) continue;
    if (getBridgeSurfaceHeight(x, z) !== null) continue;
    const y = getTerrainHeight(x, z);
    const sx = 0.65 + rand() * 1.4;
    const sy = 0.42 + rand() * 0.72;
    const sz = 0.65 + rand() * 1.3;
    dummy.position.set(x, y + sy * 0.25, z);
    dummy.rotation.set(rand() * 0.5, rand() * Math.PI * 2, rand() * 0.5);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    rockMesh.setMatrixAt(placedRocks, dummy.matrix);
    rockMesh.setColorAt(placedRocks, rCols[Math.floor(rand() * rCols.length)]);
    placedRocks++;
  }
  rockMesh.count = placedRocks;
  rockMesh.instanceColor.needsUpdate = true;
  scene.add(rockMesh);

  // -------------------------------------------------------------------------
  // 11. Drifting Fluffy Heavenly Clouds
  // -------------------------------------------------------------------------
  const clouds = [];
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.98,
    metalness: 0.0,
    emissive: 0xffeef4,
    emissiveIntensity: 0.14,
  });
  const puffGeo = new THREE.SphereGeometry(1, 10, 8);
  for (let i = 0; i < 22; i++) {
    const cg = new THREE.Group();
    const puffs = 3 + Math.floor(rand() * 3);
    for (let p = 0; p < puffs; p++) {
      const m = new THREE.Mesh(puffGeo, cloudMat);
      const s = 6.5 + rand() * 7.5;
      m.position.set((p - puffs * 0.45) * 9.5, (rand() - 0.3) * 3.2, (rand() - 0.5) * 6.5);
      m.scale.set(s * 1.45, s * 0.68, s * 1.05);
      cg.add(m);
    }
    const baseAngle = rand() * Math.PI * 2;
    const dist = 55 + rand() * 210;
    cg.position.set(Math.cos(baseAngle) * dist, 62 + rand() * 36, Math.sin(baseAngle) * dist);
    scene.add(cg);
    clouds.push({ group: cg, speed: 1.4 + rand() * 1.8 });
  }

  // -------------------------------------------------------------------------
  // 12. Floating Sunlit Golden Pollen Motes & Fluttering Butterflies
  // -------------------------------------------------------------------------
  const pollenCount = 240;
  const pPos = new Float32Array(pollenCount * 3);
  for (let i = 0; i < pollenCount; i++) {
    const r = rand() * 68;
    const a = rand() * Math.PI * 2;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    pPos[i * 3] = x;
    pPos[i * 3 + 1] = getTerrainHeight(x, z) + 0.8 + rand() * 7.0;
    pPos[i * 3 + 2] = z;
  }
  const pollenGeo = new THREE.BufferGeometry();
  pollenGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  const pollenMat = new THREE.PointsMaterial({
    color: 0xfff3b5,
    size: 0.22,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const pollen = new THREE.Points(pollenGeo, pollenMat);
  scene.add(pollen);

  // Butterflies
  const butterflies = [];
  const wingGeo = new THREE.PlaneGeometry(0.18, 0.14);
  wingGeo.translate(0.09, 0, 0);
  const bfColors = [0xffdc5e, 0x8de0ff, 0xffa6c9, 0xffffff];
  for (let i = 0; i < 16; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: bfColors[i % bfColors.length],
      side: THREE.DoubleSide,
    });
    const grp = new THREE.Group();
    const lw = new THREE.Mesh(wingGeo, mat);
    const rw = new THREE.Mesh(wingGeo, mat);
    rw.rotation.y = Math.PI;
    grp.add(lw, rw);
    const cx = (rand() - 0.5) * 42;
    const cz = (rand() - 0.5) * 42 - 8;
    scene.add(grp);
    butterflies.push({
      group: grp,
      lw,
      rw,
      cx,
      cz,
      radius: 2.2 + rand() * 4.5,
      speed: 0.45 + rand() * 0.55,
      phase: rand() * Math.PI * 2,
      heightOffset: 1.0 + rand() * 1.6,
    });
  }

  // -------------------------------------------------------------------------
  // Per-frame World Animation & Dynamic Sun Shadow Tracking
  // -------------------------------------------------------------------------
  let lastSunX = Infinity;
  let lastSunZ = Infinity;

  function updateWorld(dt, elapsed, playerPos) {
    waterUniforms.uTime.value = elapsed;
    windUniform.value = elapsed;

    // Quantize shadow frustum updates so stationary/slow motion skips redundant shadow camera shifts
    if (Math.hypot(playerPos.x - lastSunX, playerPos.z - lastSunZ) > 0.75) {
      lastSunX = playerPos.x;
      lastSunZ = playerPos.z;
      sunLight.target.position.set(playerPos.x, playerPos.y, playerPos.z);
      sunLight.position.set(
        playerPos.x + sunDirection.x * 82,
        playerPos.y + sunDirection.y * 82,
        playerPos.z + sunDirection.z * 82
      );
    }

    // Keep skyDome centered around player so horizon never tilts
    skyDome.position.set(playerPos.x, 0, playerPos.z);

    // Gentle cloud drift
    for (const c of clouds) {
      c.group.position.x += c.speed * dt;
      if (c.group.position.x > 290) c.group.position.x = -290;
    }

    // Gentle drifting pollen field centered near player
    pollen.position.set(
      playerPos.x * 0.6 + Math.sin(elapsed * 0.25) * 2.5,
      Math.sin(elapsed * 0.6) * 0.4,
      playerPos.z * 0.6 + Math.cos(elapsed * 0.22) * 2.5
    );

    // Butterflies
    for (const bf of butterflies) {
      const t = elapsed * bf.speed + bf.phase;
      const x = bf.cx + Math.cos(t) * bf.radius;
      const z = bf.cz + Math.sin(t * 1.3) * bf.radius * 0.85;
      const y = getTerrainHeight(x, z) + bf.heightOffset + Math.sin(t * 4.2) * 0.3;
      const nx = bf.cx + Math.cos(t + 0.05) * bf.radius;
      const nz = bf.cz + Math.sin((t + 0.05) * 1.3) * bf.radius * 0.85;
      bf.group.position.set(x, y, z);
      bf.group.rotation.y = Math.atan2(nx - x, nz - z);
      const flap = Math.sin(elapsed * 18.0 + bf.phase * 5.0) * 0.95;
      bf.lw.rotation.z = flap;
      bf.rw.rotation.z = -flap;
    }
  }

  return { updateWorld, sunDirection };
}
