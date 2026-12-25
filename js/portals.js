// ============================================================================
// Portal Crescent — 10 Glowing Stone Archway Portals to avalet's GitHub Pages
// Arranged in a sweeping southern meadow crescent facing the Sanctuary Clearing.
// Supports both walk-through teleportation and click / [E] inspection card.
// ============================================================================

import * as THREE from 'three';
import { getTerrainHeight, isPointDryAndWalkable, getWalkableHeight } from './terrain.js?v=9';

const PREVIEW_LOAD_DIST = 9.5;
const PREVIEW_UNLOAD_DIST = 12.5;
const DOOR_W_M = 2.18;
const DOOR_H_M = 3.04;
const IFRAME_W_PX = 540;
const IFRAME_H_PX = 752;
const CSS_SCALE = 100;

function cssEps(v) {
  const q = Math.round(v * 10000) / 10000;
  return Math.abs(q) < 1e-4 ? 0 : q;
}

function getCameraCSSMatrix(matrix, scale) {
  const e = matrix.elements;
  return (
    'matrix3d(' +
    cssEps(e[0]) + ',' + cssEps(-e[1]) + ',' + cssEps(e[2]) + ',' + cssEps(e[3]) + ',' +
    cssEps(e[4]) + ',' + cssEps(-e[5]) + ',' + cssEps(e[6]) + ',' + cssEps(e[7]) + ',' +
    cssEps(e[8]) + ',' + cssEps(-e[9]) + ',' + cssEps(e[10]) + ',' + cssEps(e[11]) + ',' +
    cssEps(e[12] * scale) + ',' + cssEps(-e[13] * scale) + ',' + cssEps(e[14] * scale) + ',' + cssEps(e[15]) +
    ')'
  );
}

function getObjectCSSMatrix(matrix, sx, sy, sz, posScale) {
  const e = matrix.elements;
  return (
    'translate3d(-50%,-50%,0) matrix3d(' +
    cssEps(e[0] * sx) + ',' + cssEps(e[1] * sx) + ',' + cssEps(e[2] * sx) + ',' + cssEps(e[3] * sx) + ',' +
    cssEps(-e[4] * sy) + ',' + cssEps(-e[5] * sy) + ',' + cssEps(-e[6] * sy) + ',' + cssEps(-e[7] * sy) + ',' +
    cssEps(e[8] * sz) + ',' + cssEps(e[9] * sz) + ',' + cssEps(e[10] * sz) + ',' + cssEps(e[11] * sz) + ',' +
    cssEps(e[12] * posScale) + ',' + cssEps(e[13] * posScale) + ',' + cssEps(e[14] * posScale) + ',' + cssEps(e[15]) +
    ')'
  );
}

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
      uPreviewMix: { value: 0 },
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
      uniform float uPreviewMix;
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
        col += vec3(0.96, 0.98, 1.0) * core * (0.55 + uBoost * 0.35) * (1.0 - uPreviewMix * 0.9);

        // Glowing inner rim matching the archway edge
        float edge = smoothstep(0.98, 0.72, r);
        float rimGlow = smoothstep(0.55, 0.86, r) * smoothstep(1.0, 0.84, r);
        col += uColA * rimGlow * (0.7 + uBoost * 0.5 + uPreviewMix * 0.65);

        float alpha = edge * (0.68 + 0.22 * wave + core * 0.25 + uBoost * 0.14);
        alpha *= mix(1.0, 0.08, uPreviewMix * smoothstep(0.92, 0.52, r));
        alpha = max(alpha, rimGlow * uPreviewMix * 0.78);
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
    this.previewPortal = null;
    this.previewMix = 0;
    this.doorLoaded = false;
    this._unloadTimer = null;
    this._tmpCamPos = new THREE.Vector3();
    this._lastFov = '';
    this._lastCamCss = '';
    this._lastObjCss = '';
    this._layerVisible = false;

    // Self-contained CSS3D live website door preview layer (single reusable iframe)
    this.doorLayer = document.getElementById('portal-door-layer');
    this.doorCamera = document.getElementById('portal-door-camera');
    this.doorFrame = null;
    this.doorLoadingEl = null;
    this.doorLoadingTitle = null;
    this.doorIframe = null;
    if (this.doorLayer) {
      this.doorLayer.classList.add('hidden');
    }
    if (this.doorCamera) {
      const frame = document.createElement('div');
      frame.className = 'portal-door-frame hidden';

      const loading = document.createElement('div');
      loading.className = 'portal-door-loading';
      loading.innerHTML = '<div class="portal-door-spinner"></div><strong class="portal-door-title">Loading…</strong><span>Live Portal Preview</span>';

      const iframe = document.createElement('iframe');
      iframe.className = 'portal-door-iframe';
      iframe.title = 'Portal Website Preview';
      iframe.setAttribute('referrerpolicy', 'no-referrer');
      iframe.setAttribute('tabindex', '-1');
      iframe.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups');
      iframe.addEventListener('load', () => {
        if (!this.previewPortal || iframe.src === 'about:blank') return;
        this.doorLoaded = true;
        iframe.classList.add('loaded');
      });

      frame.appendChild(loading);
      frame.appendChild(iframe);
      this.doorCamera.appendChild(frame);

      this.doorFrame = frame;
      this.doorLoadingEl = loading;
      this.doorLoadingTitle = loading.querySelector('.portal-door-title');
      this.doorIframe = iframe;
    }

    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xe6dec9, roughness: 0.88, metalness: 0.03 });
    const stoneTrimMat = new THREE.MeshStandardMaterial({ color: 0x627068, roughness: 0.82, metalness: 0.12 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xdcb455, roughness: 0.34, metalness: 0.62 });

    // Shared geometries across all 10 portals to cut memory & draw overhead
    const baseGeo = new THREE.BoxGeometry(3.45, 0.24, 1.35);
    const plinthGeo = new THREE.BoxGeometry(0.72, 0.28, 0.72);
    const keystoneGeo = new THREE.OctahedronGeometry(0.24, 0);
    const ringGeo = new THREE.RingGeometry(1.55, 1.82, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const beadGeo = new THREE.SphereGeometry(0.09, 8, 6);
    const hitBoxGeo = new THREE.BoxGeometry(3.1, 3.8, 0.9);
    const hitBoxMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      colorWrite: false,
    });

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
      const base = tag(new THREE.Mesh(baseGeo, stoneMat));
      base.position.y = 0.04;
      base.receiveShadow = true;
      base.castShadow = false;

      // Twin stone pillars + bases + capitals
      for (const side of [-1, 1]) {
        const plinth = tag(new THREE.Mesh(plinthGeo, stoneTrimMat));
        plinth.position.set(side * 1.35, 0.28, 0);
        plinth.castShadow = false;
        plinth.receiveShadow = true;

        const pillar = tag(new THREE.Mesh(pillarGeo, stoneMat));
        pillar.position.set(side * 1.35, 1.50, 0);
        pillar.castShadow = true;
        pillar.receiveShadow = true;

        const cap = tag(new THREE.Mesh(capGeo, stoneTrimMat));
        cap.position.set(side * 1.35, 2.66, 0);
        cap.castShadow = false;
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
      const keystone = tag(new THREE.Mesh(keystoneGeo, gemMat));
      keystone.position.set(0, 3.68, 0.02);

      // Anchor centered inside the 2.18m × 3.04m archway doorway for CSS3D front-layer alignment
      const doorAnchor = new THREE.Object3D();
      doorAnchor.position.set(0, 0.16 + DOOR_H_M * 0.5, 0.05);
      grp.add(doorAnchor);

      // Swirling GLSL vortex membrane centered in archway
      const vortexMat = makeVortexMaterial(info.accent, info.accent2);
      const vortex = tag(new THREE.Mesh(vortexGeo, vortexMat));
      vortex.position.set(0, 0.16, 0);
      vortex.renderOrder = 2;

      // Subtle glowing ring on ground in front of threshold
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
      const beadL = new THREE.Mesh(beadGeo, goldMat);
      const beadR = new THREE.Mesh(beadGeo, goldMat);
      beadL.position.set(-1.35, 2.95, 0.46);
      beadR.position.set(1.35, 2.95, 0.46);
      grp.add(beadL, beadR);

      // Floating frosted-glass signboard
      const sign = makePortalSignSprite(info.name, info.subtitle, info.accent);
      sign.userData.portalId = info.id;
      grp.add(sign);

      // Lightweight invisible hit box covering full archway + sign
      const hitBox = new THREE.Mesh(hitBoxGeo, hitBoxMat);
      hitBox.position.y = 1.9;
      hitBox.userData.portalId = info.id;
      grp.add(hitBox);

      this.hitMeshes.push(hitBox, sign);

      this.portals.push({
        index: idx,
        meta: info,
        pos: new THREE.Vector3(info.x, info.y, info.z),
        yaw: info.yaw,
        forward: new THREE.Vector3(Math.sin(info.yaw), 0, Math.cos(info.yaw)),
        group: grp,
        vortexMat,
        doorAnchor,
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

  getPreviewPortal() {
    return this.previewPortal;
  }

  _setDoorVisible(visible) {
    if (this._layerVisible === visible) return;
    this._layerVisible = visible;
    if (this.doorLayer) this.doorLayer.classList.toggle('hidden', !visible);
    if (this.doorFrame) this.doorFrame.classList.toggle('hidden', !visible);
    if (!visible) {
      this._lastFov = '';
      this._lastCamCss = '';
      this._lastObjCss = '';
    }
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
    let closestAny = null;
    let closestAnyDist = Infinity;
    let entered = null;

    for (const p of this.portals) {
      const dist = Math.hypot(p.pos.x - playerPos.x, p.pos.z - playerPos.z);
      p.distanceToPlayer = dist;

      if (dist < closestAnyDist) {
        closestAnyDist = dist;
        closestAny = p;
      }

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

    // Select single active portal for live website doorway preview with hysteresis (front side only)
    let targetPreview = null;
    const isFront = (p) =>
      (playerPos.x - p.pos.x) * p.forward.x + (playerPos.z - p.pos.z) * p.forward.z > 0.1;

    const activePortal = this.activeId ? this.getPortalById(this.activeId) : null;
    if (activePortal && activePortal.distanceToPlayer <= PREVIEW_UNLOAD_DIST) {
      targetPreview = activePortal;
    } else if (
      this.previewPortal &&
      this.previewPortal.distanceToPlayer <= PREVIEW_UNLOAD_DIST &&
      isFront(this.previewPortal) &&
      (!closestAny || closestAny === this.previewPortal || closestAnyDist >= this.previewPortal.distanceToPlayer - 2.5)
    ) {
      targetPreview = this.previewPortal;
    } else if (closestAny && closestAnyDist <= PREVIEW_LOAD_DIST && isFront(closestAny)) {
      targetPreview = closestAny;
    }

    if (targetPreview !== this.previewPortal) {
      this.previewPortal = targetPreview;
      this.doorLoaded = false;
      if (this._unloadTimer) {
        clearTimeout(this._unloadTimer);
        this._unloadTimer = null;
      }
      if (this.doorIframe && this.doorFrame) {
        this.doorIframe.classList.remove('loaded');
        if (targetPreview) {
          if (this.doorLoadingTitle) {
            this.doorLoadingTitle.textContent = `Loading ${targetPreview.meta.name}…`;
          }
          if (this.doorLoadingEl) {
            this.doorLoadingEl.style.setProperty('--portal-accent', targetPreview.meta.accent);
          }
          this.doorFrame.style.borderColor = targetPreview.meta.accent;
          this.doorIframe.src = targetPreview.meta.url;
        } else {
          this._setDoorVisible(false);
          this._unloadTimer = setTimeout(() => {
            if (!this.previewPortal && this.doorIframe) {
              this.doorIframe.src = 'about:blank';
            }
            this._unloadTimer = null;
          }, 300);
        }
      }
    }

    // Smoothly open the swirling aurora membrane around the live website window
    for (const p of this.portals) {
      const mixTarget =
        p === this.previewPortal ? (this.doorLoaded ? 1.0 : 0.55) : 0.0;
      const cur = p.vortexMat.uniforms.uPreviewMix.value;
      p.vortexMat.uniforms.uPreviewMix.value = cur + (mixTarget - cur) * Math.min(1, dt * 5.0);
    }

    return { nearest, entered };
  }

  renderDoorPreview(camera) {
    if (!this.doorLayer || !this.doorCamera || !this.doorFrame) return;
    const p = this.previewPortal;
    if (!p) {
      this._setDoorVisible(false);
      return;
    }

    p.doorAnchor.updateWorldMatrix(true, false);
    p.doorAnchor.getWorldPosition(this._tmpCamPos);
    this._tmpCamPos.applyMatrix4(camera.matrixWorldInverse);

    // Hide cleanly when doorway is behind, too close, or outside horizontal view frustum
    if (this._tmpCamPos.z > -0.55 || Math.abs(this._tmpCamPos.x / -this._tmpCamPos.z) > 1.35) {
      this._setDoorVisible(false);
      return;
    }

    this._setDoorVisible(true);

    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    const fovPx = `${Math.round(camera.projectionMatrix.elements[5] * (h * 0.5) * 100) / 100}px`;
    if (fovPx !== this._lastFov) {
      this.doorLayer.style.perspective = fovPx;
      this._lastFov = fovPx;
    }

    const camCss = `translateZ(${fovPx}) ${getCameraCSSMatrix(camera.matrixWorldInverse, CSS_SCALE)} translate(${w * 0.5}px,${h * 0.5}px)`;
    if (camCss !== this._lastCamCss) {
      this.doorCamera.style.transform = camCss;
      this._lastCamCss = camCss;
    }

    const sx = (DOOR_W_M / IFRAME_W_PX) * CSS_SCALE;
    const sy = (DOOR_H_M / IFRAME_H_PX) * CSS_SCALE;
    const objCss = getObjectCSSMatrix(p.doorAnchor.matrixWorld, sx, sy, CSS_SCALE, CSS_SCALE);
    if (objCss !== this._lastObjCss) {
      this.doorFrame.style.transform = objCss;
      this._lastObjCss = objCss;
    }
  }
}
