// ============================================================================
// Paintball Arena — Outdoor Tournament Field, First-Person Marker & Bot AI
// Placed east of the Arched Wooden Footbridge at PAINTBALL_ARENA.
// Walking inside automatically equips the depth-cleared 3D paintball gun.
// ============================================================================

import * as THREE from 'three';
import { PAINTBALL_ARENA, BRIDGE_Z } from './terrain.js?v=9';

export const PAINT_COLORS = [
  { id: 'pink', name: 'Neon Pink', hex: '#ff3b9a', glow: '#ff8ec6' },
  { id: 'cyan', name: 'Electric Cyan', hex: '#14d8ff', glow: '#89ecff' },
  { id: 'yellow', name: 'Solar Yellow', hex: '#ffe227', glow: '#fff08c' },
  { id: 'lime', name: 'Acid Lime', hex: '#63ff2e', glow: '#b4ff99' },
  { id: 'tangerine', name: 'Tangerine', hex: '#ff6f22', glow: '#ffaa78' },
  { id: 'rainbow', name: 'Rainbow', hex: 'rainbow', glow: '#ffffff' },
];

const RAINBOW_HEX = ['#ff3b9a', '#ff6f22', '#ffe227', '#63ff2e', '#14d8ff', '#a855f7'];
const MAX_WORLD_SPLATS = 60;
const ARCH_Z_CENTER = BRIDGE_Z; // 2.0
const ARCH_HALF_WIDTH = 3.2;    // wide 6.4m entrance straight from the bridge footpath

function createSplatTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  ctx.fillStyle = '#ffffff';

  // Organic irregular paint blob with satellite droplets
  ctx.beginPath();
  const lobes = 11;
  for (let i = 0; i <= lobes * 4; i++) {
    const a = (i / (lobes * 4)) * Math.PI * 2;
    const r = 34 + Math.sin(a * 5 + 0.6) * 8 + Math.cos(a * 8 - 0.9) * 5;
    const x = 64 + Math.cos(a) * r;
    const y = 64 + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();

  const drops = [
    [16, 36, 7], [112, 48, 6], [26, 98, 8], [102, 94, 7],
    [60, 14, 5], [76, 114, 6], [14, 68, 4.5], [114, 72, 4.5],
    [38, 22, 4], [92, 24, 5],
  ];
  for (const [dx, dy, dr] of drops) {
    ctx.beginPath();
    ctx.arc(dx, dy, dr, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTurfTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  // Crisp mowed tournament stripes
  const stripes = 8;
  const sw = c.width / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#3f9946' : '#4bae4e';
    ctx.fillRect(i * sw, 0, sw, c.height);
  }

  // Subtle organic turf speckles
  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,220,0.06)' : 'rgba(20,60,25,0.07)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Field boundary & tactical lines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.86)';
  ctx.lineWidth = 8;
  ctx.strokeRect(18, 18, c.width - 36, c.height - 36);

  // Center line & circle
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(c.width / 2, 18);
  ctx.lineTo(c.width / 2, c.height - 18);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(c.width / 2, c.height / 2, 54, 0, Math.PI * 2);
  ctx.stroke();

  // Start / break-out boxes
  ctx.strokeStyle = 'rgba(255, 210, 120, 0.78)';
  ctx.lineWidth = 5;
  ctx.strokeRect(24, c.height / 2 - 70, 38, 140);
  ctx.strokeRect(c.width - 62, c.height / 2 - 70, 38, 140);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createPalletTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#a07243';
  ctx.fillRect(0, 0, 256, 128);
  for (let y = 0; y < 128; y += 26) {
    ctx.fillStyle = y % 52 === 0 ? '#b2824f' : '#96693d';
    ctx.fillRect(0, y + 2, 256, 20);
    ctx.fillStyle = '#5f3f21';
    ctx.fillRect(0, y + 22, 256, 4);
  }
  // Diagonal hazard stripe accent at bottom edge
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 102, 256, 26);
  ctx.clip();
  ctx.fillStyle = '#f5be2c';
  ctx.fillRect(0, 102, 256, 26);
  ctx.fillStyle = '#1f2326';
  for (let x = -40; x < 300; x += 36) {
    ctx.beginPath();
    ctx.moveTo(x, 128);
    ctx.lineTo(x + 18, 128);
    ctx.lineTo(x + 36, 102);
    ctx.lineTo(x + 18, 102);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSignboardTexture() {
  const c = document.createElement('canvas');
  c.width = 768;
  c.height = 192;
  const ctx = c.getContext('2d');

  // Deep slate rounded banner with orange rim & playful paint splatters
  ctx.fillStyle = 'rgba(18, 32, 26, 0.94)';
  ctx.beginPath();
  ctx.roundRect(12, 16, 744, 160, 28);
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#ff7b2c';
  ctx.stroke();

  // Accent paint splashes
  const splats = [
    [68, 68, 22, '#ff3b9a'],
    [94, 126, 14, '#14d8ff'],
    [704, 66, 20, '#63ff2e'],
    [678, 124, 15, '#ffe227'],
  ];
  for (const [sx, sy, sr, col] of splats) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fffdf5';
  ctx.font = '800 58px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('PAINTBALL ARENA', 384, 78);

  ctx.fillStyle = '#ffca6b';
  ctx.font = '700 28px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Step Inside to Equip Marker', 384, 134);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeTaggedSprite() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(20, 12, 22, 0.86)';
  ctx.beginPath();
  ctx.roundRect(6, 6, 244, 52, 26);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#ff5a52';
  ctx.stroke();
  ctx.fillStyle = '#ffe169';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 28px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('TAGGED OUT!', 128, 33);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(1.35, 0.34, 1);
  sp.position.y = 2.42;
  sp.visible = false;
  return sp;
}

export class PaintballArena {
  constructor(scene, callbacks = {}) {
    this.scene = scene;
    this.cb = callbacks;
    this.bounds = { ...PAINTBALL_ARENA };
    this.floorY = this.bounds.floorY;

    this.colorIndex = 0;
    this.rainbowCounter = 0;
    this.isInside = false;
    this.equipBlend = 0;
    this.fireCooldown = 0;
    this.recoil = 0;
    this.flashTimer = 0;
    this.bobPhase = 0;
    this.hits = 0;
    this.streak = 0;
    this.tagged = 0;
    this.playerHitCooldown = 0;

    this.group = new THREE.Group();
    this.group.name = 'PaintballArena';
    this.scene.add(this.group);

    this.splatTex = createSplatTexture();
    this.bunkers = [];       // { minX, maxX, minZ, maxZ, height, mesh, meshes }
    this.bunkerMeshes = [];
    this.bots = [];
    this._botHitMeshes = [];
    this.projectiles = [];
    this.droplets = [];
    this.worldSplats = [];
    this._botSleepAccum = 0;

    // Shared reusable geometries & material caches (zero per-shot allocations/GC!)
    this._projPlayerGeo = new THREE.SphereGeometry(0.075, 7, 5);
    this._projBotGeo = new THREE.SphereGeometry(0.095, 7, 5);
    this._dropletGeo = new THREE.SphereGeometry(0.052, 5, 4);
    this._splatGeo = new THREE.PlaneGeometry(1, 1);
    this._projMatCache = new Map();
    this._dropMatCache = new Map();
    this._splatMatCache = new Map();

    this._raycaster = new THREE.Raycaster();
    this._tmpVecA = new THREE.Vector3();
    this._tmpVecB = new THREE.Vector3();
    this._tmpDir = new THREE.Vector3();
    this._tmpPrev = new THREE.Vector3();
    this._tmpNormal = new THREE.Vector3();
    this._tmpLook = new THREE.Vector3();

    this._buildField();
    this._buildBunkers();
    this._buildBots();
    this._buildFirstPersonMarker();
  }

  // -------------------------------------------------------------------------
  // Arena Field, Netting, Archway & Bunting
  // -------------------------------------------------------------------------
  _buildField() {
    const b = this.bounds;
    const width = b.maxX - b.minX;
    const depth = b.maxZ - b.minZ;
    const y = this.floorY;

    // Tournament turf mat
    const turfTex = createTurfTexture();
    const turfMat = new THREE.MeshStandardMaterial({
      map: turfTex,
      roughness: 0.92,
      metalness: 0.0,
    });
    const turf = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), turfMat);
    turf.rotation.x = -Math.PI / 2;
    turf.position.set(b.cx, y + 0.025, b.cz);
    turf.receiveShadow = true;
    this.group.add(turf);

    // Timber entrance threshold pad connecting bridge footpath to archway
    const padMat = new THREE.MeshStandardMaterial({ color: 0xc9b78e, roughness: 0.95 });
    const pad = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.06, 5.2), padMat);
    pad.position.set(b.minX - 2.6, y - 0.01, ARCH_Z_CENTER);
    pad.receiveShadow = true;
    this.group.add(pad);

    // Perimeter posts & translucent safety netting
    const postMat = new THREE.MeshStandardMaterial({ color: 0x5c4028, roughness: 0.9 });
    const capMat = new THREE.MeshStandardMaterial({ color: 0xff7b2c, roughness: 0.5 });
    const netMat = new THREE.MeshBasicMaterial({
      color: 0x22362a,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const netH = 3.2;
    const postPositions = [];

    const addPost = (px, pz, h = netH + 0.35) => {
      postPositions.push({ px, pz, h });
    };

    const addNetSegment = (x1, z1, x2, z2) => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      if (len < 0.2) return;
      const net = new THREE.Mesh(new THREE.PlaneGeometry(len, netH), netMat);
      net.position.set((x1 + x2) / 2, y + netH / 2, (z1 + z2) / 2);
      net.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
      this.group.add(net);
      // Top crossbar rope
      const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.09, 0.09), postMat);
      rail.position.set((x1 + x2) / 2, y + netH, (z1 + z2) / 2);
      rail.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
      this.group.add(rail);
    };

    // North wall (z = minZ)
    for (let x = b.minX; x <= b.maxX + 0.01; x += 6.5) addPost(Math.min(x, b.maxX), b.minZ);
    addNetSegment(b.minX, b.minZ, b.maxX, b.minZ);

    // South wall (z = maxZ)
    for (let x = b.minX; x <= b.maxX + 0.01; x += 6.5) addPost(Math.min(x, b.maxX), b.maxZ);
    addNetSegment(b.minX, b.maxZ, b.maxX, b.maxZ);

    // East wall (x = maxX)
    for (let z = b.minZ + 6; z <= b.maxZ - 0.5; z += 6) addPost(b.maxX, z);
    addNetSegment(b.maxX, b.minZ, b.maxX, b.maxZ);

    // West wall (x = minX) with wide open Entrance Archway at z = ARCH_Z_CENTER
    const gapMin = ARCH_Z_CENTER - ARCH_HALF_WIDTH;
    const gapMax = ARCH_Z_CENTER + ARCH_HALF_WIDTH;
    addPost(b.minX, (b.minZ + gapMin) / 2);
    addNetSegment(b.minX, b.minZ, b.minX, gapMin);
    addNetSegment(b.minX, gapMax, b.minX, b.maxZ);

    // Instanced perimeter posts & orange caps (2 draw calls instead of 34)
    const dummy = new THREE.Object3D();
    const postGeo = new THREE.CylinderGeometry(0.11, 0.14, netH + 0.35, 8);
    const capGeo = new THREE.SphereGeometry(0.13, 8, 6);
    const postsInst = new THREE.InstancedMesh(postGeo, postMat, postPositions.length);
    const capsInst = new THREE.InstancedMesh(capGeo, capMat, postPositions.length);
    postsInst.castShadow = false;
    capsInst.castShadow = false;
    postPositions.forEach((p, idx) => {
      dummy.position.set(p.px, y + p.h / 2, p.pz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postsInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(p.px, y + p.h + 0.06, p.pz);
      dummy.updateMatrix();
      capsInst.setMatrixAt(idx, dummy.matrix);
    });
    postsInst.instanceMatrix.needsUpdate = true;
    capsInst.instanceMatrix.needsUpdate = true;
    this.group.add(postsInst, capsInst);

    // Western Entrance Archway (facing bridge footpath along -X)
    const archH = 4.3;
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x4b3320, roughness: 0.85 });
    for (const pz of [gapMin, gapMax]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.46, archH, 0.46), pillarMat);
      p.position.set(b.minX, y + archH / 2, pz);
      p.castShadow = true;
      this.group.add(p);

      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.28, 0.56), capMat);
      trim.position.set(b.minX, y + archH + 0.14, pz);
      this.group.add(trim);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.44, ARCH_HALF_WIDTH * 2 + 1.0), pillarMat);
    lintel.position.set(b.minX, y + archH + 0.22, ARCH_Z_CENTER);
    lintel.castShadow = true;
    this.group.add(lintel);

    // Double-sided floating signboard mounted on top of the archway
    const signTex = makeSignboardTexture();
    const signMat = new THREE.MeshBasicMaterial({ map: signTex, transparent: true, side: THREE.DoubleSide });
    const signBoard = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 1.4), signMat);
    signBoard.position.set(b.minX - 0.34, y + archH + 1.25, ARCH_Z_CENTER);
    signBoard.rotation.y = -Math.PI / 2;
    this.group.add(signBoard);
    const signBack = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 1.4), signMat);
    signBack.position.set(b.minX + 0.34, y + archH + 1.25, ARCH_Z_CENTER);
    signBack.rotation.y = Math.PI / 2;
    this.group.add(signBack);

    // Instanced tournament bunting along North, South, and East top rails (1 draw call!)
    const flagColors = [
      new THREE.Color(0xff3b9a),
      new THREE.Color(0x14d8ff),
      new THREE.Color(0xffe227),
      new THREE.Color(0x63ff2e),
      new THREE.Color(0xff6f22),
    ];
    const flagEntries = [];
    const collectBunting = (x1, z1, x2, z2, count) => {
      for (let i = 1; i < count; i++) {
        const t = i / count;
        const sag = Math.sin(t * Math.PI) * 0.28;
        flagEntries.push({
          x: THREE.MathUtils.lerp(x1, x2, t),
          y: y + netH - 0.22 - sag,
          z: THREE.MathUtils.lerp(z1, z2, t),
          color: flagColors[i % flagColors.length],
        });
      }
    };
    collectBunting(b.minX, b.minZ, b.maxX, b.minZ, 18);
    collectBunting(b.minX, b.maxZ, b.maxX, b.maxZ, 18);
    collectBunting(b.maxX, b.minZ, b.maxX, b.maxZ, 16);

    const flagGeo = new THREE.ConeGeometry(0.28, 0.55, 3);
    flagGeo.rotateX(Math.PI);
    const flagMat = new THREE.MeshBasicMaterial();
    const buntingInst = new THREE.InstancedMesh(flagGeo, flagMat, flagEntries.length);
    flagEntries.forEach((fe, idx) => {
      dummy.position.set(fe.x, fe.y, fe.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      buntingInst.setMatrixAt(idx, dummy.matrix);
      buntingInst.setColorAt(idx, fe.color);
    });
    buntingInst.instanceMatrix.needsUpdate = true;
    buntingInst.instanceColor.needsUpdate = true;
    this.group.add(buntingInst);
  }

  // -------------------------------------------------------------------------
  // 9 Tactical Cover Bunkers (Center X-Hub + 4 Inflatables + 4 Pallets)
  // -------------------------------------------------------------------------
  _buildBunkers() {
    const y = this.floorY;
    const palletTex = createPalletTexture();
    const palletMat = new THREE.MeshStandardMaterial({ map: palletTex, roughness: 0.88 });
    const orangeMat = new THREE.MeshStandardMaterial({ color: 0xff6d22, roughness: 0.42, metalness: 0.08 });
    const cyanMat = new THREE.MeshStandardMaterial({ color: 0x16a8d6, roughness: 0.44, metalness: 0.08 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xf4c42a, roughness: 0.44, metalness: 0.06 });
    const limeMat = new THREE.MeshStandardMaterial({ color: 0x52cc3a, roughness: 0.46, metalness: 0.06 });

    const registerBunker = (cx, cz, hw, hd, height, mesh) => {
      const meshes = [];
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.traverse((child) => {
        if (child.isMesh) {
          child.castShadow = true;
          child.receiveShadow = true;
          this.bunkerMeshes.push(child);
          meshes.push(child);
        }
      });
      this.group.add(mesh);
      this.bunkers.push({
        cx,
        cz,
        minX: cx - hw,
        maxX: cx + hw,
        minZ: cz - hd,
        maxZ: cz + hd,
        height,
        mesh,
        meshes,
      });
    };

    // 1. Centerpiece Orange X-Hub / Pyramid Bunker at (46, -4)
    const hub = new THREE.Group();
    const wallA = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.85, 0.95), orangeMat);
    wallA.position.y = 0.925;
    const wallB = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.85, 4.4), orangeMat);
    wallB.position.y = 0.925;
    const crown = new THREE.Mesh(new THREE.ConeGeometry(1.45, 1.1, 4), yellowMat);
    crown.rotation.y = Math.PI / 4;
    crown.position.y = 2.3;
    hub.add(wallA, wallB, crown);
    hub.position.set(this.bounds.cx, y, this.bounds.cz);
    registerBunker(this.bounds.cx, this.bounds.cz, 1.85, 1.85, 2.75, hub);

    // 2-5. Four Inflatable Tournament Cylinders / Doritos
    const inflatables = [
      { x: 40.0, z: -10.5, mat: cyanMat, type: 'dorito' },
      { x: 40.0, z: 2.8, mat: yellowMat, type: 'cyl' },
      { x: 52.0, z: -10.5, mat: limeMat, type: 'cyl' },
      { x: 52.0, z: 2.8, mat: cyanMat, type: 'dorito' },
    ];
    for (const inf of inflatables) {
      let mesh;
      if (inf.type === 'cyl') {
        mesh = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.22, 2.05, 14), inf.mat);
        mesh.position.set(inf.x, y + 1.025, inf.z);
      } else {
        mesh = new THREE.Mesh(new THREE.ConeGeometry(1.65, 2.25, 4), inf.mat);
        mesh.rotation.y = Math.PI / 4;
        mesh.position.set(inf.x, y + 1.125, inf.z);
      }
      registerBunker(inf.x, inf.z, 1.25, 1.25, 2.2, mesh);
    }

    // 6-9. Four Wooden Pallet Barricades
    const pallets = [
      { x: 37.8, z: -4.2, w: 0.72, d: 3.4 },
      { x: 54.4, z: -4.2, w: 0.72, d: 3.4 },
      { x: 46.0, z: -11.6, w: 3.6, d: 0.72 },
      { x: 46.0, z: 3.6, w: 3.6, d: 0.72 },
    ];
    for (const p of pallets) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(p.w, 1.55, p.d), palletMat);
      m.position.set(p.x, y + 0.775, p.z);
      registerBunker(p.x, p.z, p.w * 0.5 + 0.08, p.d * 0.5 + 0.08, 1.55, m);
    }

    // Tactical waypoints behind cover where bots dash between
    this.waypoints = [
      { x: 42.2, z: -12.6, crouch: false },
      { x: 42.2, z: -8.3, crouch: true },
      { x: 49.8, z: -12.6, crouch: false },
      { x: 49.8, z: -8.3, crouch: true },
      { x: 42.2, z: 0.6, crouch: true },
      { x: 42.2, z: 5.2, crouch: false },
      { x: 49.8, z: 0.6, crouch: true },
      { x: 49.8, z: 5.2, crouch: false },
      { x: 56.2, z: -6.8, crouch: false },
      { x: 56.2, z: -1.6, crouch: false },
      { x: 46.0, z: -8.6, crouch: true },
      { x: 46.0, z: 0.4, crouch: true },
      { x: 49.2, z: -4.0, crouch: true },
    ];
  }

  // -------------------------------------------------------------------------
  // 6 Articulated Humanoid Paintball Bots
  // -------------------------------------------------------------------------
  _buildBots() {
    const botDefs = [
      { name: 'Maya', jersey: '#e84364', visor: '#ffca3a', x: 52.8, z: -7.5 },
      { name: 'Leo', jersey: '#2d7ff9', visor: '#42f5e6', x: 56.0, z: -2.0 },
      { name: 'Zoe', jersey: '#ff7b24', visor: '#fff275', x: 48.0, z: -13.0 },
      { name: 'Kai', jersey: '#1ec997', visor: '#ff70a6', x: 48.0, z: 4.8 },
      { name: 'Nina', jersey: '#9b5de5', visor: '#00f5d4', x: 43.2, z: -11.5 },
      { name: 'Sam', jersey: '#f15bb5', visor: '#fee440', x: 54.0, z: 5.2 },
    ];

    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x2a2f34, roughness: 0.85 });
    const vestMat = new THREE.MeshStandardMaterial({ color: 0x1a1e22, roughness: 0.72 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xe9c4a6, roughness: 0.78 });
    const gunMat = new THREE.MeshStandardMaterial({ color: 0x262c30, roughness: 0.45, metalness: 0.55 });

    // Share all 11 bot geometries + 1 tagged sprite texture across all 6 bots
    const legGeo = new THREE.BoxGeometry(0.19, 0.76, 0.21);
    legGeo.translate(0, -0.38, 0);
    const bootGeo = new THREE.BoxGeometry(0.21, 0.14, 0.28);
    bootGeo.translate(0, -0.78, 0.04);
    const torsoGeo = new THREE.BoxGeometry(0.52, 0.64, 0.30);
    const vestGeo = new THREE.BoxGeometry(0.55, 0.44, 0.34);
    const headGeo = new THREE.SphereGeometry(0.22, 10, 8);
    const helmetGeo = new THREE.SphereGeometry(0.245, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.56);
    const maskGeo = new THREE.BoxGeometry(0.32, 0.18, 0.22);
    const visorGeo = new THREE.BoxGeometry(0.30, 0.11, 0.10);
    const armGeo = new THREE.BoxGeometry(0.16, 0.58, 0.16);
    armGeo.translate(0, -0.24, 0);
    const miniGunGeo = new THREE.BoxGeometry(0.08, 0.12, 0.46);
    const miniHopperGeo = new THREE.SphereGeometry(0.075, 7, 5);
    const sharedTaggedSprite = makeTaggedSprite();
    const sharedTaggedMat = sharedTaggedSprite.material;

    botDefs.forEach((def, idx) => {
      const root = new THREE.Group();
      root.position.set(def.x, this.floorY, def.z);

      const jerseyMat = new THREE.MeshStandardMaterial({ color: def.jersey, roughness: 0.72 });
      const visorMat = new THREE.MeshStandardMaterial({
        color: def.visor,
        roughness: 0.18,
        metalness: 0.65,
        emissive: def.visor,
        emissiveIntensity: 0.16,
      });

      const bodyPivot = new THREE.Group();
      root.add(bodyPivot);

      // Legs (striding pivots at hip y = 0.9)
      const legL = new THREE.Mesh(legGeo, pantsMat);
      legL.position.set(-0.14, 0.88, 0);
      const legR = new THREE.Mesh(legGeo, pantsMat);
      legR.position.set(0.14, 0.88, 0);
      bodyPivot.add(legL, legR);

      // Boots (no shadow cast)
      const bootL = new THREE.Mesh(bootGeo, vestMat);
      const bootR = new THREE.Mesh(bootGeo, vestMat);
      legL.add(bootL);
      legR.add(bootR);

      // Torso + tactical vest
      const torso = new THREE.Mesh(torsoGeo, jerseyMat);
      torso.position.set(0, 1.22, 0);
      bodyPivot.add(torso);

      const vest = new THREE.Mesh(vestGeo, vestMat);
      vest.position.set(0, 1.20, 0);
      bodyPivot.add(vest);

      // Head + protective paintball mask + glowing visor
      const headGroup = new THREE.Group();
      headGroup.position.set(0, 1.72, 0);
      const headMesh = new THREE.Mesh(headGeo, skinMat);
      const helmet = new THREE.Mesh(helmetGeo, jerseyMat);
      helmet.position.y = 0.02;
      const mask = new THREE.Mesh(maskGeo, vestMat);
      mask.position.set(0, -0.08, 0.11);
      const visor = new THREE.Mesh(visorGeo, visorMat);
      visor.position.set(0, 0.01, 0.19);
      headGroup.add(headMesh, helmet, mask, visor);
      bodyPivot.add(headGroup);

      // Arms (pivots at shoulder y = 1.46)
      const armL = new THREE.Mesh(armGeo, jerseyMat);
      armL.position.set(-0.36, 1.46, 0);
      const armR = new THREE.Mesh(armGeo, jerseyMat);
      armR.position.set(0.36, 1.46, 0);
      bodyPivot.add(armL, armR);

      // Mini paintball marker carried by right arm (no shadow cast)
      const miniGun = new THREE.Mesh(miniGunGeo, gunMat);
      miniGun.position.set(0.0, -0.44, 0.24);
      const miniHopper = new THREE.Mesh(miniHopperGeo, visorMat);
      miniHopper.position.set(0.0, -0.32, 0.14);
      armR.add(miniGun, miniHopper);

      // Floating "TAGGED OUT!" indicator sprite (shared material)
      const taggedSprite = idx === 0 ? sharedTaggedSprite : new THREE.Sprite(sharedTaggedMat);
      taggedSprite.scale.set(1.35, 0.34, 1);
      taggedSprite.position.y = 2.42;
      taggedSprite.visible = false;
      root.add(taggedSprite);

      // Tag hit meshes with bot index & headshot flag; cast shadows ONLY on core body
      const hitMeshes = [];
      const tagMesh = (m, isHead, castsShadow) => {
        m.castShadow = castsShadow;
        m.receiveShadow = castsShadow;
        m.userData.pbBotIdx = idx;
        m.userData.pbHead = isHead;
        hitMeshes.push(m);
        this._botHitMeshes.push(m);
      };
      tagMesh(torso, false, true);
      tagMesh(legL, false, true);
      tagMesh(legR, false, true);
      tagMesh(headMesh, true, true);
      [vest, armL, armR].forEach((m) => tagMesh(m, false, false));
      [helmet, mask, visor].forEach((m) => tagMesh(m, true, false));

      this.group.add(root);
      this.bots.push({
        index: idx,
        name: def.name,
        jersey: def.jersey,
        root,
        bodyPivot,
        torso,
        headGroup,
        legL,
        legR,
        armL,
        armR,
        taggedSprite,
        hitMeshes,
        splats: [],
        pos: new THREE.Vector3(def.x, this.floorY, def.z),
        yaw: Math.PI,
        targetWp: this.waypoints[(idx * 2) % this.waypoints.length],
        state: 'cover', // cover | peek | tagged
        stateTimer: 1.5 + Math.random() * 2.5,
        shootTimer: 1.4 + Math.random() * 2.0,
        walkPhase: Math.random() * Math.PI * 2,
        speed: 2.85 + Math.random() * 1.15,
        hp: 3,
        maxHp: 3,
        respawnTimer: 0,
        hitFlash: 0,
      });
    });
  }

  // -------------------------------------------------------------------------
  // Depth-Cleared 3D First-Person Paintball Marker (Gun)
  // -------------------------------------------------------------------------
  _buildFirstPersonMarker() {
    this.gunScene = new THREE.Scene();
    this.gunCamera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.05, 10);

    const gHemi = new THREE.HemisphereLight(0xeef9ff, 0x3b5c3e, 1.35);
    const gKey = new THREE.DirectionalLight(0xfff4d4, 1.9);
    gKey.position.set(1.5, 2.2, 1.2);
    const gRim = new THREE.DirectionalLight(0x9ce2ff, 0.85);
    gRim.position.set(-1.8, 0.8, -1.5);
    this.gunScene.add(gHemi, gKey, gRim);

    this.gunPivot = new THREE.Group();
    this.gunScene.add(this.gunPivot);

    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x262d31, roughness: 0.42, metalness: 0.55 });
    const gripMat = new THREE.MeshStandardMaterial({ color: 0x2a543c, roughness: 0.78, metalness: 0.12 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xe6be54, roughness: 0.28, metalness: 0.82 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x7a858c, roughness: 0.35, metalness: 0.72 });

    // Receiver
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.095, 0.30), bodyMat);
    receiver.position.set(0, 0, -0.02);
    this.gunPivot.add(receiver);

    // Forest-green side accent strips
    for (const s of [-1, 1]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.04, 0.24), gripMat);
      strip.position.set(s * 0.044, 0.005, -0.03);
      this.gunPivot.add(strip);
    }

    // Vented anodized gold barrel pointing toward -Z
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.021, 0.34, 12), goldMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.012, -0.32);
    this.gunPivot.add(barrel);

    // Muzzle tip ring
    const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.022, 0.045, 12), bodyMat);
    muzzle.rotation.x = Math.PI / 2;
    muzzle.position.set(0, 0.012, -0.49);
    this.gunPivot.add(muzzle);

    // Ergonomic grip & trigger guard
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.145, 0.068), gripMat);
    grip.position.set(0, -0.098, 0.055);
    grip.rotation.x = 0.28;
    this.gunPivot.add(grip);

    const guard = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.006, 6, 12, Math.PI), bodyMat);
    guard.rotation.z = Math.PI;
    guard.rotation.y = Math.PI / 2;
    guard.position.set(0, -0.05, -0.015);
    this.gunPivot.add(guard);

    // Foregrip regulator
    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.020, 0.115, 10), gripMat);
    fore.position.set(0, -0.088, -0.155);
    this.gunPivot.add(fore);

    // Rear HPA compressed air tank
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.21, 12), steelMat);
    tank.rotation.x = Math.PI / 2;
    tank.position.set(0, -0.062, 0.195);
    this.gunPivot.add(tank);
    const tankCap = new THREE.Mesh(new THREE.SphereGeometry(0.044, 12, 8), bodyMat);
    tankCap.position.set(0, -0.062, 0.30);
    this.gunPivot.add(tankCap);

    // Top Picatinny sight rail + open reflex sight frame
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.016, 0.16), steelMat);
    rail.position.set(0, 0.055, -0.03);
    this.gunPivot.add(rail);
    const sightRing = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.0045, 8, 20), bodyMat);
    sightRing.position.set(0, 0.086, -0.03);
    this.gunPivot.add(sightRing);
    this.sightDotMat = new THREE.MeshBasicMaterial({ color: this.getActiveHex() });
    const sightDot = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 8, 6), this.sightDotMat);
    sightDot.position.set(0, 0.086, -0.03);
    this.gunPivot.add(sightDot);

    // Feedneck + translucent paintball hopper tinted in active paint color
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.06, 10), bodyMat);
    neck.position.set(0.034, 0.052, -0.085);
    neck.rotation.z = -0.35;
    this.gunPivot.add(neck);

    this.hopperShellMat = new THREE.MeshStandardMaterial({
      color: this.getActiveHex(),
      roughness: 0.25,
      metalness: 0.08,
      transparent: true,
      opacity: 0.72,
      emissive: this.getActiveHex(),
      emissiveIntensity: 0.22,
    });
    const hopper = new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 12), this.hopperShellMat);
    hopper.scale.set(0.88, 0.92, 1.38);
    hopper.position.set(0.055, 0.105, -0.085);
    this.gunPivot.add(hopper);

    // Visible paintball beads glowing gently inside hopper
    this.hopperBeadMat = new THREE.MeshStandardMaterial({
      color: this.getActiveHex(),
      roughness: 0.2,
      emissive: this.getActiveHex(),
      emissiveIntensity: 0.35,
    });
    for (let i = 0; i < 4; i++) {
      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), this.hopperBeadMat);
      bead.position.set(0.048 + (i % 2) * 0.016, 0.088 + Math.floor(i / 2) * 0.022, -0.06 - i * 0.02);
      this.gunPivot.add(bead);
    }

    // Muzzle flash burst puff
    this.flashMat = new THREE.MeshBasicMaterial({
      color: this.getActiveHex(),
      transparent: true,
      opacity: 0.0,
    });
    this.flashMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.058, 0), this.flashMat);
    this.flashMesh.position.set(0, 0.012, -0.54);
    this.gunPivot.add(this.flashMesh);

    this.gunPivot.position.set(0.26, -0.45, -0.48);
  }

  // -------------------------------------------------------------------------
  // Public API & Helpers
  // -------------------------------------------------------------------------
  getBounds() {
    return this.bounds;
  }

  getBotPositions() {
    return this.bots.map((b) => ({
      x: b.pos.x,
      z: b.pos.z,
      tagged: b.state === 'tagged',
      jersey: b.jersey,
    }));
  }

  getActiveColor() {
    return PAINT_COLORS[this.colorIndex];
  }

  getActiveHex(advanceRainbow = false) {
    const c = PAINT_COLORS[this.colorIndex];
    if (c.hex === 'rainbow') {
      const hex = RAINBOW_HEX[this.rainbowCounter % RAINBOW_HEX.length];
      if (advanceRainbow) this.rainbowCounter++;
      return hex;
    }
    return c.hex;
  }

  cycleColor() {
    this.colorIndex = (this.colorIndex + 1) % PAINT_COLORS.length;
    const c = this.getActiveColor();
    const previewHex = this.getActiveHex(false);
    this.hopperShellMat.color.set(previewHex);
    this.hopperShellMat.emissive.set(previewHex);
    this.hopperBeadMat.color.set(previewHex);
    this.hopperBeadMat.emissive.set(previewHex);
    this.sightDotMat.color.set(previewHex);
    if (this.cb.onColorChange) this.cb.onColorChange(c, previewHex);
    return c;
  }

  isPointInside(x, z, pad = 0) {
    const b = this.bounds;
    return (
      x >= b.minX + pad &&
      x <= b.maxX - pad &&
      z >= b.minZ + pad &&
      z <= b.maxZ - pad
    );
  }

  getEntryAnchor() {
    return new THREE.Vector3(this.bounds.minX + 3.2, this.floorY, ARCH_Z_CENTER);
  }

  getScoreboard() {
    return { hits: this.hits, streak: this.streak, tagged: this.tagged };
  }

  resize(width, height) {
    this.gunCamera.aspect = width / Math.max(1, height);
    this.gunCamera.updateProjectionMatrix();
  }

  resolvePlayerCollision(pos) {
    const b = this.bounds;
    const r = 0.58;

    // Collide player smoothly with the 9 tactical bunkers
    if (pos.y < this.floorY + 2.2) {
      for (const bk of this.bunkers) {
        if (pos.y >= this.floorY + bk.height - 0.15) continue;
        const cx = Math.max(bk.minX, Math.min(pos.x, bk.maxX));
        const cz = Math.max(bk.minZ, Math.min(pos.z, bk.maxZ));
        const dx = pos.x - cx;
        const dz = pos.z - cz;
        const dist = Math.hypot(dx, dz);
        if (dist < r) {
          if (dist > 0.0001) {
            pos.x = cx + (dx / dist) * r;
            pos.z = cz + (dz / dist) * r;
          } else {
            // Inside box — push out nearest face
            const dl = Math.abs(pos.x - bk.minX);
            const dr = Math.abs(bk.maxX - pos.x);
            const dt = Math.abs(pos.z - bk.minZ);
            const db = Math.abs(bk.maxZ - pos.z);
            const m = Math.min(dl, dr, dt, db);
            if (m === dl) pos.x = bk.minX - r;
            else if (m === dr) pos.x = bk.maxX + r;
            else if (m === dt) pos.z = bk.minZ - r;
            else pos.z = bk.maxZ + r;
          }
        }
      }
    }

    // Keep player inside safety netting walls when inside (walk out freely through western archway!)
    const inArchZ = pos.z > ARCH_Z_CENTER - ARCH_HALF_WIDTH + 0.4 && pos.z < ARCH_Z_CENTER + ARCH_HALF_WIDTH - 0.4;
    if (this.isInside && pos.y < this.floorY + 3.0) {
      if (pos.x > b.maxX - r) pos.x = b.maxX - r;
      if (pos.z < b.minZ + r) pos.z = b.minZ + r;
      if (pos.z > b.maxZ - r) pos.z = b.maxZ - r;
      if (!inArchZ && pos.x < b.minX + r) pos.x = b.minX + r;
    }
  }

  _resolveBotCollision(pos, r = 0.55) {
    const b = this.bounds;
    pos.x = THREE.MathUtils.clamp(pos.x, b.minX + 1.2, b.maxX - 1.2);
    pos.z = THREE.MathUtils.clamp(pos.z, b.minZ + 1.2, b.maxZ - 1.2);
    for (const bk of this.bunkers) {
      const cx = Math.max(bk.minX, Math.min(pos.x, bk.maxX));
      const cz = Math.max(bk.minZ, Math.min(pos.z, bk.maxZ));
      const dx = pos.x - cx;
      const dz = pos.z - cz;
      const dist = Math.hypot(dx, dz);
      if (dist < r) {
        if (dist > 0.0001) {
          pos.x = cx + (dx / dist) * r;
          pos.z = cz + (dz / dist) * r;
        } else {
          pos.x = bk.maxX + r;
        }
      }
    }
  }

  // -------------------------------------------------------------------------
  // Ballistics, Splats & Impact FX
  // -------------------------------------------------------------------------
  fire(camera, aimNdc = { x: 0, y: 0 }) {
    if (!this.isInside || this.fireCooldown > 0) return false;
    this.fireCooldown = 0.155;
    this.recoil = 1.0;
    this.flashTimer = 0.055;

    const hex = this.getActiveHex(true);
    if (this.getActiveColor().hex === 'rainbow') {
      this.hopperShellMat.color.set(hex);
      this.hopperShellMat.emissive.set(hex);
      this.hopperBeadMat.color.set(hex);
      this.hopperBeadMat.emissive.set(hex);
      this.sightDotMat.color.set(hex);
    }
    this.flashMat.color.set(hex);

    this._raycaster.setFromCamera(aimNdc, camera);
    const ray = this._raycaster.ray;

    // Slight convergence toward closest target under crosshair (or 32m ahead)
    const hits = this._raycaster.intersectObjects([...this._botHitMeshes, ...this.bunkerMeshes], false);
    const aimPoint = hits.length > 0
      ? hits[0].point.clone()
      : ray.origin.clone().addScaledVector(ray.direction, 32);

    const right = this._tmpVecA.set(1, 0, 0).applyQuaternion(camera.quaternion);
    const up = this._tmpVecB.set(0, 1, 0).applyQuaternion(camera.quaternion);
    const spawnPos = camera.position
      .clone()
      .addScaledVector(right, 0.18)
      .addScaledVector(up, -0.14)
      .addScaledVector(ray.direction, 0.55);

    const vel = aimPoint.sub(spawnPos).normalize().multiplyScalar(36.0);
    this._spawnProjectile(spawnPos, vel, hex, 'player');

    if (this.cb.onFire) this.cb.onFire();
    return true;
  }

  _getProjMat(owner, hex) {
    const key = `${owner}:${hex}`;
    let mat = this._projMatCache.get(key);
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({
        color: hex,
        emissive: hex,
        emissiveIntensity: owner === 'player' ? 0.48 : 0.72,
        roughness: 0.25,
      });
      this._projMatCache.set(key, mat);
    }
    return mat;
  }

  _getDropMat(hex) {
    let mat = this._dropMatCache.get(hex);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({ color: hex });
      this._dropMatCache.set(hex, mat);
    }
    return mat;
  }

  _getSplatMat(hex, doubleSide) {
    const key = `${doubleSide ? 1 : 0}:${hex}`;
    let mat = this._splatMatCache.get(key);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({
        map: this.splatTex,
        color: hex,
        transparent: true,
        opacity: 0.94,
        depthWrite: false,
        polygonOffset: !doubleSide,
        polygonOffsetFactor: doubleSide ? 0 : -1,
        side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
      });
      this._splatMatCache.set(key, mat);
    }
    return mat;
  }

  _spawnProjectile(pos, vel, hex, owner) {
    const geo = owner === 'player' ? this._projPlayerGeo : this._projBotGeo;
    const mat = this._getProjMat(owner, hex);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(pos);
    this.scene.add(mesh);
    this.projectiles.push({
      mesh,
      pos: pos.clone(),
      vel: vel.clone(),
      hex,
      owner,
      life: owner === 'player' ? 2.4 : 2.8,
      gravity: owner === 'player' ? -9.5 : -6.5,
    });
  }

  _spawnSplashDroplets(pos, hex) {
    const mat = this._getDropMat(hex);
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(this._dropletGeo, mat);
      const baseScale = 0.78 + Math.random() * 0.55;
      m.position.copy(pos);
      m.scale.setScalar(baseScale);
      this.scene.add(m);
      this.droplets.push({
        mesh: m,
        baseScale,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 6.5,
          1.4 + Math.random() * 3.8,
          (Math.random() - 0.5) * 6.5
        ),
        life: 0.32 + Math.random() * 0.18,
        maxLife: 0.5,
      });
    }
  }

  _addWorldSplat(pos, normal, hex, scale = 0.52) {
    const mat = this._getSplatMat(hex, false);
    const mesh = new THREE.Mesh(this._splatGeo, mat);
    mesh.scale.set(scale, scale, 1);
    mesh.position.copy(pos).addScaledVector(normal, 0.032);
    this._tmpLook.copy(mesh.position).add(normal);
    mesh.lookAt(this._tmpLook);
    mesh.rotateZ(Math.random() * Math.PI * 2);
    this.scene.add(mesh);
    this.worldSplats.push(mesh);

    if (this.worldSplats.length > MAX_WORLD_SPLATS) {
      const oldest = this.worldSplats.shift();
      this.scene.remove(oldest);
    }
  }

  _attachBotSplat(bot, hitObj, worldPos, hex, isHead, hitFaceNormal = null) {
    const localPos = hitObj.worldToLocal(worldPos.clone());
    const localNormal = hitFaceNormal
      ? this._tmpNormal.copy(hitFaceNormal).normalize()
      : localPos.lengthSq() > 1e-6
        ? this._tmpNormal.copy(localPos).normalize()
        : this._tmpNormal.set(0, 0, 1);
    const size = isHead ? 0.24 : 0.32;
    const mat = this._getSplatMat(hex, true);
    const disc = new THREE.Mesh(this._splatGeo, mat);
    disc.scale.set(size, size, 1);
    disc.position.copy(localPos).addScaledVector(localNormal, 0.028);
    this._tmpLook.copy(localPos).addScaledVector(localNormal, 1.0);
    disc.lookAt(this._tmpLook);
    disc.rotateZ(Math.random() * Math.PI * 2);
    hitObj.add(disc);
    bot.splats.push({ parent: hitObj, mesh: disc });
  }

  _clearBotSplats(bot) {
    for (const s of bot.splats) {
      s.parent.remove(s.mesh);
    }
    bot.splats = [];
  }

  _checkSegmentBunkerHit(p0, p1) {
    const minX = Math.min(p0.x, p1.x) - 0.12;
    const maxX = Math.max(p0.x, p1.x) + 0.12;
    const minZ = Math.min(p0.z, p1.z) - 0.12;
    const maxZ = Math.max(p0.z, p1.z) + 0.12;
    const minY = Math.min(p0.y, p1.y);

    let candidates = null;
    for (const bk of this.bunkers) {
      if (minY > this.floorY + bk.height + 0.2) continue;
      if (maxX < bk.minX || minX > bk.maxX || maxZ < bk.minZ || minZ > bk.maxZ) continue;
      if (!candidates) candidates = [];
      candidates.push(...bk.meshes);
    }
    if (!candidates) return null;

    const dir = this._tmpDir.copy(p1).sub(p0);
    const dist = dir.length();
    if (dist < 1e-5) return null;
    dir.normalize();
    this._raycaster.set(p0, dir);
    this._raycaster.far = dist;
    const hits = this._raycaster.intersectObjects(candidates, false);
    this._raycaster.far = Infinity;
    return hits.length > 0 ? hits[0] : null;
  }

  // -------------------------------------------------------------------------
  // Per-Frame Update
  // -------------------------------------------------------------------------
  update(dt, elapsed, playerPos, camera, moveState = { moving: false, sprinting: false }) {
    const insideNow = this.isPointInside(playerPos.x, playerPos.z, -0.15);
    if (insideNow !== this.isInside) {
      this.isInside = insideNow;
      if (this.cb.onEquipChange) this.cb.onEquipChange(this.isInside);
    }

    // Smooth equip / stow transition & recoil recovery
    const equipTarget = this.isInside ? 1 : 0;
    this.equipBlend += (equipTarget - this.equipBlend) * Math.min(1, dt * 8.5);
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    this.playerHitCooldown = Math.max(0, this.playerHitCooldown - dt);
    this.recoil = Math.max(0, this.recoil - dt * 7.8);
    this.flashTimer = Math.max(0, this.flashTimer - dt);

    if (this.equipBlend >= 0.005) {
      if (moveState.moving) {
        this.bobPhase += dt * (moveState.sprinting ? 13.5 : 8.5);
      }

      // Animate first-person paintball marker
      const bobX = moveState.moving ? Math.cos(this.bobPhase) * 0.011 : Math.sin(elapsed * 1.4) * 0.002;
      const bobY = moveState.moving ? Math.abs(Math.sin(this.bobPhase)) * 0.014 : Math.sin(elapsed * 2.1) * 0.003;
      const stowY = (1 - this.equipBlend) * -0.42;
      const kickZ = this.recoil * 0.065;
      const kickPitch = this.recoil * 0.14;
      this.gunPivot.position.set(0.255 + bobX, -0.215 + bobY + stowY, -0.47 + kickZ);
      this.gunPivot.rotation.set(kickPitch, -0.05, (1 - this.equipBlend) * -0.42);
      this.flashMat.opacity = this.flashTimer > 0 ? 0.92 : 0.0;
      if (this.flashTimer > 0) {
        this.flashMesh.scale.setScalar(0.85 + Math.random() * 0.55);
      }
    }

    // Distance-throttle distant bots when far outside arena & nothing is flying
    const dxA = playerPos.x - this.bounds.cx;
    const dzA = playerPos.z - this.bounds.cz;
    const distSq = dxA * dxA + dzA * dzA;
    if (!this.isInside && distSq > 48 * 48 && this.projectiles.length === 0 && this.droplets.length === 0) {
      this._botSleepAccum += dt;
      if (this._botSleepAccum >= 0.12) {
        this._updateBots(this._botSleepAccum, elapsed, playerPos);
        this._botSleepAccum = 0;
      }
    } else {
      this._botSleepAccum = 0;
      this._updateBots(dt, elapsed, playerPos);
    }

    // Update projectiles (fast-exits when empty)
    this._updateProjectiles(dt, camera);

    // Update splash droplets
    for (let i = this.droplets.length - 1; i >= 0; i--) {
      const d = this.droplets[i];
      d.life -= dt;
      if (d.life <= 0) {
        this.scene.remove(d.mesh);
        this.droplets.splice(i, 1);
        continue;
      }
      d.vel.y -= 13.5 * dt;
      d.mesh.position.addScaledVector(d.vel, dt);
      const s = Math.max(0.15, (d.life / d.maxLife) * d.baseScale);
      d.mesh.scale.setScalar(s);
    }
  }

  _updateBots(dt, elapsed, playerPos) {
    for (const bot of this.bots) {
      bot.hitFlash = Math.max(0, bot.hitFlash - dt * 5.0);

      if (bot.state === 'tagged') {
        bot.respawnTimer -= dt;
        // Surrender pose: arms straight up!
        bot.armL.rotation.x = THREE.MathUtils.lerp(bot.armL.rotation.x, -Math.PI * 0.88, Math.min(1, dt * 8));
        bot.armR.rotation.x = THREE.MathUtils.lerp(bot.armR.rotation.x, -Math.PI * 0.88, Math.min(1, dt * 8));
        bot.legL.rotation.x *= 0.9;
        bot.legR.rotation.x *= 0.9;
        bot.bodyPivot.position.y = Math.sin(elapsed * 8 + bot.index) * 0.03;

        // Drift back toward eastern respawn line
        const rx = this.bounds.maxX - 2.6;
        const rz = -12 + bot.index * 3.8;
        const dx = rx - bot.pos.x;
        const dz = rz - bot.pos.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.6) {
          bot.pos.x += (dx / d) * 2.2 * dt;
          bot.pos.z += (dz / d) * 2.2 * dt;
          bot.yaw = Math.atan2(dx, dz);
          this._resolveBotCollision(bot.pos, 0.55);
        }

        if (bot.respawnTimer <= 0) {
          this._clearBotSplats(bot);
          bot.hp = bot.maxHp;
          bot.state = 'cover';
          bot.taggedSprite.visible = false;
          bot.targetWp = this.waypoints[Math.floor(Math.random() * this.waypoints.length)];
          bot.stateTimer = 2.0 + Math.random() * 2.0;
        }
      } else {
        bot.stateTimer -= dt;
        const wp = bot.targetWp;
        const dx = wp.x - bot.pos.x;
        const dz = wp.z - bot.pos.z;
        const distWp = Math.hypot(dx, dz);

        if (bot.state === 'cover') {
          if (distWp > 0.55) {
            bot.pos.x += (dx / distWp) * bot.speed * dt;
            bot.pos.z += (dz / distWp) * bot.speed * dt;
            this._resolveBotCollision(bot.pos, 0.55);
            const targetYaw = Math.atan2(dx, dz);
            bot.yaw += Math.atan2(Math.sin(targetYaw - bot.yaw), Math.cos(targetYaw - bot.yaw)) * Math.min(1, dt * 8);
            bot.walkPhase += dt * 10.5;
            bot.legL.rotation.x = Math.sin(bot.walkPhase) * 0.68;
            bot.legR.rotation.x = -Math.sin(bot.walkPhase) * 0.68;
            bot.armL.rotation.x = -Math.sin(bot.walkPhase) * 0.52;
            bot.armR.rotation.x = -0.85 + Math.sin(bot.walkPhase) * 0.14;
            bot.bodyPivot.position.y = Math.abs(Math.sin(bot.walkPhase)) * 0.06;
          } else {
            bot.state = 'peek';
            bot.stateTimer = 2.2 + Math.random() * 2.6;
          }
        } else {
          // Peek & aim at player inside arena (or playfully scan meadow)
          const pdx = playerPos.x - bot.pos.x;
          const pdz = playerPos.z - bot.pos.z;
          const faceYaw = this.isInside ? Math.atan2(pdx, pdz) : Math.atan2(this.bounds.cx - bot.pos.x, this.bounds.cz - bot.pos.z);
          bot.yaw += Math.atan2(Math.sin(faceYaw - bot.yaw), Math.cos(faceYaw - bot.yaw)) * Math.min(1, dt * 6);
          const crouchY = wp.crouch ? -0.18 + Math.sin(elapsed * 2.4 + bot.index) * 0.08 : 0;
          bot.bodyPivot.position.y = THREE.MathUtils.lerp(bot.bodyPivot.position.y, crouchY, Math.min(1, dt * 7));
          bot.legL.rotation.x *= 0.85;
          bot.legR.rotation.x *= 0.85;
          bot.armL.rotation.x = THREE.MathUtils.lerp(bot.armL.rotation.x, -0.55, Math.min(1, dt * 6));
          bot.armR.rotation.x = THREE.MathUtils.lerp(bot.armR.rotation.x, -1.35, Math.min(1, dt * 6));

          if (this.isInside) {
            bot.shootTimer -= dt;
            if (bot.shootTimer <= 0) {
              bot.shootTimer = 2.2 + Math.random() * 2.6;
              const start = new THREE.Vector3(bot.pos.x, this.floorY + 1.38, bot.pos.z);
              const aim = new THREE.Vector3(
                playerPos.x + (Math.random() - 0.5) * 2.4,
                playerPos.y + 1.25 + (Math.random() - 0.5) * 0.7,
                playerPos.z + (Math.random() - 0.5) * 2.4
              );
              const vel = aim.sub(start).normalize().multiplyScalar(17.0);
              this._spawnProjectile(start, vel, bot.jersey, 'bot');
            }
          }

          if (bot.stateTimer <= 0) {
            bot.state = 'cover';
            bot.targetWp = this.waypoints[Math.floor(Math.random() * this.waypoints.length)];
          }
        }
      }

      bot.root.position.set(bot.pos.x, this.floorY, bot.pos.z);
      bot.root.rotation.y = bot.yaw;
    }
  }

  _updateProjectiles(dt, camera) {
    if (this.projectiles.length === 0) return;

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this._removeProjectile(i);
        continue;
      }

      const prev = this._tmpPrev.copy(p.pos);
      p.vel.y += p.gravity * dt;
      p.pos.addScaledVector(p.vel, dt);
      p.mesh.position.copy(p.pos);

      let impacted = false;

      // 1. Player projectile hits bot (2D proximity broadphase avoids testing all 60 meshes!)
      if (p.owner === 'player') {
        let nearMeshes = null;
        for (const bot of this.bots) {
          if (bot.state === 'tagged') continue;
          if (Math.abs(p.pos.x - bot.pos.x) < 1.15 && Math.abs(p.pos.z - bot.pos.z) < 1.15) {
            if (!nearMeshes) nearMeshes = [];
            nearMeshes.push(...bot.hitMeshes);
          }
        }
        if (nearMeshes) {
          const dir = this._tmpDir.copy(p.pos).sub(prev);
          const segLen = dir.length();
          if (segLen > 1e-4) {
            this._raycaster.set(prev, dir.normalize());
            this._raycaster.far = segLen + 0.14;
            const bHits = this._raycaster.intersectObjects(nearMeshes, false);
            this._raycaster.far = Infinity;
            if (bHits.length > 0) {
              const hit = bHits[0];
              const bot = this.bots[hit.object.userData.pbBotIdx];
              const isHead = Boolean(hit.object.userData.pbHead);
              if (bot && bot.state !== 'tagged') {
                this._attachBotSplat(bot, hit.object, hit.point, p.hex, isHead, hit.face ? hit.face.normal : null);
                this._spawnSplashDroplets(hit.point, p.hex);
                bot.hp -= isHead ? 2 : 1;
                bot.hitFlash = 1.0;
                this.hits++;
                this.streak++;
                let taggedOut = false;
                if (bot.hp <= 0) {
                  bot.state = 'tagged';
                  bot.respawnTimer = 4.2;
                  bot.taggedSprite.visible = true;
                  this.tagged++;
                  taggedOut = true;
                } else {
                  // Scare bot into diving for fresh cover
                  bot.state = 'cover';
                  bot.targetWp = this.waypoints[Math.floor(Math.random() * this.waypoints.length)];
                }
                if (this.cb.onHit) {
                  this.cb.onHit({
                    isHeadshot: isHead,
                    taggedOut,
                    botName: bot.name,
                    colorHex: p.hex,
                    scoreboard: this.getScoreboard(),
                  });
                }
                impacted = true;
              }
            }
          }
        }
      }

      // 2. Bot projectile hits player
      if (!impacted && p.owner === 'bot' && this.isInside && this.playerHitCooldown <= 0) {
        const dPlayer = p.pos.distanceTo(camera.position);
        if (dPlayer < 0.72) {
          this.playerHitCooldown = 0.9;
          this.streak = 0;
          if (this.cb.onPlayerSplatted) this.cb.onPlayerSplatted(p.hex, this.getScoreboard());
          this._spawnSplashDroplets(p.pos, p.hex);
          impacted = true;
        }
      }

      // 3. Hit tactical cover bunkers
      if (!impacted) {
        const bkHit = this._checkSegmentBunkerHit(prev, p.pos);
        if (bkHit) {
          const normal = bkHit.face
            ? bkHit.face.normal.clone().transformDirection(bkHit.object.matrixWorld).normalize()
            : new THREE.Vector3(0, 1, 0);
          this._addWorldSplat(bkHit.point, normal, p.hex, 0.56);
          this._spawnSplashDroplets(bkHit.point, p.hex);
          if (this.cb.onSplat) this.cb.onSplat();
          impacted = true;
        }
      }

      // 4. Hit ground floor
      if (!impacted && p.pos.y <= this.floorY + 0.04) {
        p.pos.y = this.floorY + 0.04;
        this._addWorldSplat(p.pos, new THREE.Vector3(0, 1, 0), p.hex, 0.62);
        this._spawnSplashDroplets(p.pos, p.hex);
        if (this.cb.onSplat) this.cb.onSplat();
        impacted = true;
      }

      // 5. Hit outer safety netting bounds (just splash off)
      if (
        !impacted &&
        (p.pos.x < this.bounds.minX - 6 ||
          p.pos.x > this.bounds.maxX + 6 ||
          p.pos.z < this.bounds.minZ - 6 ||
          p.pos.z > this.bounds.maxZ + 6)
      ) {
        impacted = true;
      }

      if (impacted) this._removeProjectile(i);
    }
  }

  _removeProjectile(idx) {
    const p = this.projectiles[idx];
    this.scene.remove(p.mesh);
    this.projectiles.splice(idx, 1);
  }

  // Render first-person marker cleanly over the main 3D scene
  renderGun(renderer) {
    if (this.equipBlend < 0.01) return;
    renderer.clearDepth();
    renderer.render(this.gunScene, this.gunCamera);
  }
}
