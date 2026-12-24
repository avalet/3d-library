// ============================================================================
// Portal Crescent — 10 Glowing Stone Archway Portals to avalet's GitHub Pages
// Arranged in a sweeping southern meadow crescent facing the Sanctuary Clearing.
// Supports both walk-through teleportation and click / [E] inspection card.
// ============================================================================

import * as THREE from 'three';
import { getTerrainHeight, isPointDryAndWalkable, getWalkableHeight } from './terrain.js';

export const PORTAL_SITES = [
  {
    id: 'villiers-charlemagne-previews',
    name: 'Villiers-Charlemagne',
    subtitle: 'Mayenne Previews',
    url: 'https://avalet.github.io/villiers-charlemagne-previews/',
    accent: '#e1be7d',
    accent2: '#87a0dc',
  },
  {
    id: 'ninh-thi-hoa-portfolio',
    name: 'Ninh Thi Hoa',
    subtitle: 'Portfolio Showcase',
    url: 'https://avalet.github.io/ninh-thi-hoa-portfolio/',
    accent: '#73b2ff',
    accent2: '#d7be91',
  },
  {
    id: 'daw',
    name: 'Symphonia DAW',
    subtitle: 'Orchestral Web DAW',
    url: 'https://avalet.github.io/daw/',
    accent: '#60dec6',
    accent2: '#829cff',
  },
  {
    id: 'heliniere-site',
    name: 'La Hélinière',
    subtitle: 'French Countryside Gîte',
    url: 'https://avalet.github.io/heliniere-site/',
    accent: '#82cda0',
    accent2: '#e1c382',
  },
  {
    id: 'index',
    name: 'Avalet Index',
    subtitle: 'Project Hub & Directory',
    url: 'https://avalet.github.io/index/',
    accent: '#78afff',
    accent2: '#d7b47d',
  },
  {
    id: 'henrystreetv2',
    name: 'Henry Street V2',
    subtitle: 'Next-Gen Dublin Runner',
    url: 'https://avalet.github.io/henrystreetv2/',
    accent: '#9e84ff',
    accent2: '#ffb876',
  },
  {
    id: 'henry-street-dash',
    name: 'Henry Street Dash',
    subtitle: '2.5D Dublin Runner',
    url: 'https://avalet.github.io/henry-street-dash/',
    accent: '#c480ff',
    accent2: '#ffa569',
  },
  {
    id: 'san-mateu-house-gta',
    name: 'San Mateu House GTA',
    subtitle: '3D Spanish Village',
    url: 'https://avalet.github.io/san-mateu-house-gta/',
    accent: '#ff945c',
    accent2: '#6eb4ff',
  },
  {
    id: 'looper',
    name: 'Looper',
    subtitle: 'Live Audio Loop Station',
    url: 'https://avalet.github.io/looper/',
    accent: '#ff7aa8',
    accent2: '#78c3ff',
  },
  {
    id: 'henrystreetv1',
    name: 'Henry Street V1',
    subtitle: 'Classic Dublin Edition',
    url: 'https://avalet.github.io/henrystreetv1/',
    accent: '#ffaa69',
    accent2: '#8298eb',
  },
];

// Sweeping southern meadow crescent (well clear of brook on +X and Forge at (-10.5,-4.2))
const CRESCENT_RADIUS = 22.5;
const START_DEG = 34;
const STEP_DEG = 16;

export function getPortalPositions() {
  return PORTAL_SITES.map((site, idx) => {
    const rad = ((START_DEG + idx * STEP_DEG) * Math.PI) / 180;
    const x = Math.cos(rad) * CRESCENT_RADIUS;
    const z = Math.sin(rad) * CRESCENT_RADIUS;
    const y = getTerrainHeight(x, z);
    // Face inward toward Sanctuary Clearing (0, 0)
    const yaw = Math.atan2(-x, -z);
    return { ...site, x, y, z, yaw };
  });
}

function makePortalSignSprite(title, subtitle, accentHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const x = 18;
  const y = 16;
  const w = canvas.width - 36;
  const h = 96;
  const r = 48;

  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();

  ctx.fillStyle = 'rgba(14, 28, 28, 0.80)';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = accentHex;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fdfcf6';
  ctx.font = '700 30px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(title, canvas.width / 2, 50, w - 40);

  ctx.fillStyle = accentHex;
  ctx.font = '600 18px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(subtitle, canvas.width / 2, 84, w - 44);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.55, 0.64, 1);
  sprite.position.y = 4.45;
  return sprite;
}

function makeVortexMaterial(accentHex, accent2Hex) {
  return new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uColA: { value: new THREE.Color(accentHex) },
      uColB: { value: new THREE.Color(accent2Hex) },
      uBoost: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColA;
      uniform vec3 uColB;
      uniform float uBoost;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        p.x *= 0.85;
        float r = length(p);
        float a = atan(p.y, p.x);

        // Soft swirling aurora ribbons
        float swirl = sin(a * 3.0 + r * 8.5 - uTime * 2.4) * 0.5 + 0.5;
        float rings = cos(r * 13.0 - uTime * 3.1 + sin(a * 2.0 + uTime) * 1.1) * 0.5 + 0.5;
        float wave = mix(swirl, rings, 0.45);

        vec3 col = mix(uColA, uColB, wave);
        // Luminous white-gold vortex center
        float core = exp(-r * r * 5.2);
        col += vec3(0.96, 0.98, 1.0) * core * (0.55 + uBoost * 0.35);

        // Glowing inner rim matching the archway edge
        float edge = smoothstep(0.98, 0.72, r);
        float rimGlow = smoothstep(0.55, 0.86, r) * smoothstep(1.0, 0.84, r);
        col += uColA * rimGlow * (0.7 + uBoost * 0.5);

        float alpha = edge * (0.68 + 0.22 * wave + core * 0.25 + uBoost * 0.14);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.94));
      }
    `,
  });
}

function makeArchGeometry() {
  // Arched portal inner shape matching the twin pillars (inner width ~2.3m, height ~3.4m)
  const shape = new THREE.Shape();
  const hw = 1.15;
  const hStraight = 2.0;
  shape.moveTo(-hw, 0);
  shape.lineTo(-hw, hStraight);
  shape.absarc(0, hStraight, hw, Math.PI, 0, true);
  shape.lineTo(hw, 0);
  shape.closePath();
  return new THREE.ShapeGeometry(shape, 32);
}

export class PortalGrove {
  constructor(scene) {
    this.scene = scene;
    this.hoveredId = null;
    this.activeId = null;
    this.portals = [];
    this.hitMeshes = [];

    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xe6dec9, roughness: 0.88, metalness: 0.03 });
    const stoneTrimMat = new THREE.MeshStandardMaterial({ color: 0x627068, roughness: 0.82, metalness: 0.12 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xdcb455, roughness: 0.34, metalness: 0.62 });

    const vortexGeo = makeArchGeometry();
    const pillarGeo = new THREE.CylinderGeometry(0.24, 0.29, 2.35, 10);
    const capGeo = new THREE.BoxGeometry(0.68, 0.18, 0.68);
    const archCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.35, 2.05, 0),
      new THREE.Vector3(-1.30, 2.95, 0),
      new THREE.Vector3(-0.75, 3.45, 0),
      new THREE.Vector3(0, 3.60, 0),
      new THREE.Vector3(0.75, 3.45, 0),
      new THREE.Vector3(1.30, 2.95, 0),
      new THREE.Vector3(1.35, 2.05, 0),
    ]);
    const archGeo = new THREE.TubeGeometry(archCurve, 28, 0.25, 10, false);

    const positions = getPortalPositions();

    positions.forEach((info, idx) => {
      const grp = new THREE.Group();
      grp.position.set(info.x, info.y, info.z);
      grp.rotation.y = info.yaw;
      grp.userData.portalId = info.id;
      scene.add(grp);

      const tag = (mesh) => {
        mesh.userData.portalId = info.id;
        grp.add(mesh);
        return mesh;
      };

      // Stepped limestone threshold base
      const base = tag(new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.24, 1.35), stoneMat));
      base.position.y = 0.04;
      base.receiveShadow = true;
      base.castShadow = true;

      // Twin stone pillars + bases + capitals
      for (const side of [-1, 1]) {
        const plinth = tag(new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.28, 0.72), stoneTrimMat));
        plinth.position.set(side * 1.35, 0.28, 0);
        plinth.castShadow = true;
        plinth.receiveShadow = true;

        const pillar = tag(new THREE.Mesh(pillarGeo, stoneMat));
        pillar.position.set(side * 1.35, 1.50, 0);
        pillar.castShadow = true;
        pillar.receiveShadow = true;

        const cap = tag(new THREE.Mesh(capGeo, stoneTrimMat));
        cap.position.set(side * 1.35, 2.66, 0);
        cap.castShadow = true;
      }

      // Sculpted stone arch & glowing keystone crystal
      const archMesh = tag(new THREE.Mesh(archGeo, stoneMat));
      archMesh.castShadow = true;
      archMesh.receiveShadow = true;

      const accentCol = new THREE.Color(info.accent);
      const gemMat = new THREE.MeshStandardMaterial({
        color: accentCol,
        emissive: accentCol,
        emissiveIntensity: 0.95,
        roughness: 0.2,
        metalness: 0.4,
      });
      const keystone = tag(new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), gemMat));
      keystone.position.set(0, 3.68, 0.02);

      // Swirling GLSL vortex membrane centered in archway
      const vortexMat = makeVortexMaterial(info.accent, info.accent2);
      const vortex = tag(new THREE.Mesh(vortexGeo, vortexMat));
      vortex.position.set(0, 0.16, 0);

      // Subtle glowing ring on ground in front of threshold
      const ringGeo = new THREE.RingGeometry(1.55, 1.82, 36);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: accentCol,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = 0.05;
      grp.add(ring);

      // Floating gold accent beads flanking pillars
      const beadL = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), goldMat);
      const beadR = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), goldMat);
      beadL.position.set(-1.35, 2.95, 0.46);
      beadR.position.set(1.35, 2.95, 0.46);
      grp.add(beadL, beadR);

      // Floating frosted-glass signboard
      const sign = makePortalSignSprite(info.name, info.subtitle, info.accent);
      sign.userData.portalId = info.id;
      grp.add(sign);

      // Invisible forgiving hit box covering full archway + sign
      const hitBox = new THREE.Mesh(
        new THREE.BoxGeometry(3.1, 3.8, 0.9),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.0, depthWrite: false })
      );
      hitBox.position.y = 1.9;
      hitBox.userData.portalId = info.id;
      grp.add(hitBox);

      this.hitMeshes.push(hitBox, vortex, archMesh, sign, base);

      this.portals.push({
        index: idx,
        meta: info,
        pos: new THREE.Vector3(info.x, info.y, info.z),
        yaw: info.yaw,
        group: grp,
        vortexMat,
        gemMat,
        keystone,
        ringMat,
        sign,
        distanceToPlayer: Infinity,
      });
    });
  }

  getPortalPositions() {
    return this.portals.map((p) => ({
      id: p.meta.id,
      x: p.pos.x,
      z: p.pos.z,
      accent: p.meta.accent,
    }));
  }

  getPortalById(id) {
    return this.portals.find((p) => p.meta.id === id) || null;
  }

  getRaycastTargets() {
    return this.hitMeshes;
  }

  setHovered(id) {
    this.hoveredId = id;
  }

  setActive(id) {
    this.activeId = id;
  }

  getInspectionAnchor(portal, standDist = 4.4) {
    const tx = portal.pos.x + Math.sin(portal.yaw) * standDist;
    const tz = portal.pos.z + Math.cos(portal.yaw) * standDist;
    if (isPointDryAndWalkable(tx, tz)) {
      return new THREE.Vector3(tx, getWalkableHeight(tx, tz), tz);
    }
    return new THREE.Vector3(tx, getWalkableHeight(tx, tz), tz);
  }

  update(dt, elapsed, playerPos) {
    let nearest = null;
    let nearestDist = 5.4;
    let entered = null;

    for (const p of this.portals) {
      const dist = Math.hypot(p.pos.x - playerPos.x, p.pos.z - playerPos.z);
      p.distanceToPlayer = dist;

      const isHot = p.meta.id === this.hoveredId || p.meta.id === this.activeId;
      p.vortexMat.uniforms.uTime.value = elapsed + p.index * 0.7;
      const boostTarget = isHot ? 1.0 : dist < 6.0 ? 0.45 : 0.0;
      p.vortexMat.uniforms.uBoost.value += (boostTarget - p.vortexMat.uniforms.uBoost.value) * Math.min(1, dt * 6);

      p.keystone.rotation.y = elapsed * 1.4 + p.index;
      p.keystone.position.y = 3.68 + Math.sin(elapsed * 2.3 + p.index) * 0.08;
      p.gemMat.emissiveIntensity = isHot ? 1.65 : 0.9;

      const ringTarget = isHot || dist < 5.4 ? 0.65 + Math.sin(elapsed * 4.5) * 0.16 : 0.22;
      p.ringMat.opacity += (ringTarget - p.ringMat.opacity) * Math.min(1, dt * 8);

      const signOp = THREE.MathUtils.clamp((44 - dist) / 14, 0, 1);
      p.sign.material.opacity = signOp;
      p.sign.visible = signOp > 0.03;

      if (dist < nearestDist) {
        nearestDist = dist;
        nearest = p;
      }
      if (dist < 1.38 && Math.abs(playerPos.y - p.pos.y) < 2.2) {
        entered = p;
      }
    }

    return { nearest, entered };
  }
}
