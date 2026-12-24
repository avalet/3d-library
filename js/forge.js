// ============================================================================
// 3D Character Forge Machine (Wild Green Heaven Valley)
// Sculpted stone, brass & emerald-glass holographic chamber where users upload
// a photo and invoke /image-to-3d to spawn new living characters in the valley.
// ============================================================================

import * as THREE from 'three';
import { getTerrainHeight, isPointDryAndWalkable, getWalkableHeight } from './terrain.js';

export const FORGE_POS = { x: -10.5, z: -4.2 };
export const FORGE_CLEAR_RADIUS = 5.5;

function makeForgeSignSprite() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const x = 22;
  const y = 16;
  const w = canvas.width - 44;
  const h = 96;
  const r = 48;

  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();

  ctx.fillStyle = 'rgba(13, 35, 30, 0.80)';
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = 'rgba(116, 244, 210, 0.78)';
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f8fffc';
  ctx.font = '700 32px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Character Forge', canvas.width / 2, 50, w - 34);

  ctx.fillStyle = '#f2cf6c';
  ctx.font = '600 19px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Upload Photo → 3D Model', canvas.width / 2, 84, w - 36);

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
  sprite.scale.set(2.35, 0.59, 1);
  sprite.position.y = 4.35;
  return sprite;
}

export class CharacterForgeMachine {
  constructor(scene) {
    this.scene = scene;
    this.hovered = false;
    this.open = false;
    this.forgingActive = false;
    this.hitMeshes = [];

    const y = getTerrainHeight(FORGE_POS.x, FORGE_POS.z);
    this.pos = new THREE.Vector3(FORGE_POS.x, y, FORGE_POS.z);
    this.yaw = Math.atan2(-FORGE_POS.x, -FORGE_POS.z); // Face Sanctuary Clearing

    this.group = new THREE.Group();
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.yaw;
    this.group.userData.isForgeMachine = true;
    scene.add(this.group);

    // Materials
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xe6dec9, roughness: 0.88, metalness: 0.04 });
    const stoneDarkMat = new THREE.MeshStandardMaterial({ color: 0x516058, roughness: 0.84, metalness: 0.14 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xdcb455, roughness: 0.36, metalness: 0.62 });
    this.glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x72f5d4,
      transparent: true,
      opacity: 0.22,
      roughness: 0.14,
      metalness: 0.05,
      emissive: new THREE.Color(0x1f8e76),
      emissiveIntensity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.crystalMat = new THREE.MeshStandardMaterial({
      color: 0x93ffe4,
      emissive: new THREE.Color(0x2ce8b5),
      emissiveIntensity: 1.15,
      roughness: 0.18,
      metalness: 0.35,
    });
    this.screenMat = new THREE.MeshStandardMaterial({
      color: 0x76ffd9,
      emissive: new THREE.Color(0x20d6a7),
      emissiveIntensity: 0.9,
      roughness: 0.25,
    });

    const addPart = (mesh) => {
      mesh.userData.isForgeMachine = true;
      this.group.add(mesh);
      return mesh;
    };

    // 1. Two-tier octagonal limestone pedestal with brass trim rings
    const base1 = addPart(new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.65, 0.28, 8), stoneMat));
    base1.position.y = 0.08;
    base1.receiveShadow = true;
    base1.castShadow = true;

    const base2 = addPart(new THREE.Mesh(new THREE.CylinderGeometry(1.62, 1.88, 0.32, 8), stoneDarkMat));
    base2.position.y = 0.36;
    base2.receiveShadow = true;
    base2.castShadow = true;

    const rimLow = addPart(new THREE.Mesh(new THREE.TorusGeometry(1.64, 0.055, 10, 48), goldMat));
    rimLow.rotation.x = Math.PI / 2;
    rimLow.position.y = 0.52;

    const capRim = addPart(new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.06, 10, 48), goldMat));
    capRim.rotation.x = Math.PI / 2;
    capRim.position.y = 2.86;

    // 2. Translucent emerald-cyan holographic chamber
    const chamber = addPart(new THREE.Mesh(new THREE.CylinderGeometry(1.14, 1.14, 2.34, 32, 1, true), this.glassMat));
    chamber.position.y = 1.69;

    const discFloor = addPart(
      new THREE.Mesh(
        new THREE.CircleGeometry(1.12, 32),
        new THREE.MeshBasicMaterial({ color: 0x3ef0be, transparent: true, opacity: 0.35 })
      )
    );
    discFloor.rotation.x = -Math.PI / 2;
    discFloor.position.y = 0.535;

    // Floating crystal core inside chamber
    this.core = addPart(new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), this.crystalMat));
    this.core.position.y = 1.72;

    // Subtle inner glow light
    this.coreLight = new THREE.PointLight(0x52ffd0, 2.2, 11, 1.6);
    this.coreLight.position.set(0, 1.75, 0);
    this.group.add(this.coreLight);

    // 3. Counter-rotating golden gyroscopic rings
    this.gyro1 = addPart(new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.042, 10, 48), goldMat));
    this.gyro1.position.y = 1.72;
    this.gyro1.rotation.x = 0.55;

    this.gyro2 = addPart(new THREE.Mesh(new THREE.TorusGeometry(1.56, 0.032, 10, 48), goldMat));
    this.gyro2.position.y = 1.72;
    this.gyro2.rotation.z = 0.65;

    // 4. Sculpted overhead scanner arch & downward camera prism
    const archCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.58, 0.42, 0),
      new THREE.Vector3(-1.76, 2.15, 0),
      new THREE.Vector3(-1.05, 3.38, 0),
      new THREE.Vector3(0, 3.68, 0),
      new THREE.Vector3(1.05, 3.38, 0),
      new THREE.Vector3(1.76, 2.15, 0),
      new THREE.Vector3(1.58, 0.42, 0),
    ]);
    const archMesh = addPart(new THREE.Mesh(new THREE.TubeGeometry(archCurve, 36, 0.13, 10, false), stoneDarkMat));
    archMesh.castShadow = true;

    const lensCone = addPart(new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.44, 16), goldMat));
    lensCone.rotation.x = Math.PI;
    lensCone.position.set(0, 3.36, 0);

    // 5. Front interactive console lectern with holographic screen
    const stand = addPart(new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.05, 0.24), stoneDarkMat));
    stand.position.set(0, 0.56, 2.02);
    stand.castShadow = true;

    const frame = addPart(new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.62, 0.10), stoneDarkMat));
    frame.position.set(0, 1.14, 2.08);
    frame.rotation.x = -0.45;
    frame.castShadow = true;

    const screen = addPart(new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.48), this.screenMat));
    screen.position.set(0, 1.16, 2.13);
    screen.rotation.x = -0.45;

    // 6. Ascending sparkle motes inside chamber
    const moteCount = 34;
    const mPos = new Float32Array(moteCount * 3);
    this.moteMeta = [];
    for (let i = 0; i < moteCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 0.2 + Math.random() * 0.82;
      const h = Math.random() * 2.15;
      mPos[i * 3] = Math.cos(a) * r;
      mPos[i * 3 + 1] = 0.58 + h;
      mPos[i * 3 + 2] = Math.sin(a) * r;
      this.moteMeta.push({ a, r, speed: 0.45 + Math.random() * 0.65 });
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
    this.moteMat = new THREE.PointsMaterial({
      color: 0xbaffea,
      size: 0.12,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.motes = new THREE.Points(moteGeo, this.moteMat);
    this.group.add(this.motes);

    // 7. Ground selection ring & floating signboard
    const ringGeo = new THREE.RingGeometry(2.58, 2.86, 48);
    ringGeo.rotateX(-Math.PI / 2);
    this.ringMat = new THREE.MeshBasicMaterial({
      color: 0x56f5cc,
      transparent: true,
      opacity: 0.25,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.ringMesh = new THREE.Mesh(ringGeo, this.ringMat);
    this.ringMesh.position.y = 0.04;
    this.group.add(this.ringMesh);

    this.signSprite = makeForgeSignSprite();
    this.signSprite.userData.isForgeMachine = true;
    this.group.add(this.signSprite);

    // Forgiving invisible hit cylinder for effortless click/tap interaction
    const hitCyl = new THREE.Mesh(
      new THREE.CylinderGeometry(2.1, 2.1, 3.8, 12),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.0, depthWrite: false })
    );
    hitCyl.position.y = 1.9;
    hitCyl.userData.isForgeMachine = true;
    this.group.add(hitCyl);
    this.hitMeshes.push(hitCyl, base1, base2, archMesh, frame, this.signSprite);
  }

  getPosition() {
    return this.pos;
  }

  getRaycastTargets() {
    return this.hitMeshes;
  }

  setHovered(on) {
    this.hovered = Boolean(on);
  }

  setOpen(on) {
    this.open = Boolean(on);
  }

  setForgingActive(on) {
    this.forgingActive = Boolean(on);
  }

  getInspectionAnchor(standDist = 5.4) {
    // Stand in front of the console lectern facing the glowing chamber
    const tx = this.pos.x + Math.sin(this.yaw) * standDist;
    const tz = this.pos.z + Math.cos(this.yaw) * standDist;
    if (isPointDryAndWalkable(tx, tz)) {
      return new THREE.Vector3(tx, getWalkableHeight(tx, tz), tz);
    }
    return new THREE.Vector3(this.pos.x + standDist, getWalkableHeight(this.pos.x + standDist, this.pos.z), this.pos.z);
  }

  update(dt, elapsed, playerPos) {
    const speedMult = this.forgingActive ? 3.2 : this.open || this.hovered ? 1.7 : 1.0;

    // Spin core & gyroscopic rings
    this.core.rotation.y += dt * 1.1 * speedMult;
    this.core.rotation.x += dt * 0.45 * speedMult;
    this.core.position.y = 1.72 + Math.sin(elapsed * (this.forgingActive ? 4.2 : 1.9)) * 0.14;

    this.gyro1.rotation.y += dt * 0.72 * speedMult;
    this.gyro1.rotation.x = 0.55 + Math.sin(elapsed * 0.9) * 0.18;
    this.gyro2.rotation.y -= dt * 0.58 * speedMult;
    this.gyro2.rotation.z = 0.65 + Math.cos(elapsed * 0.8) * 0.22;

    // Pulse emissive glow when hovered, open, or actively forging
    const targetGlow = this.forgingActive ? 1.95 : this.open || this.hovered ? 1.45 : 0.95;
    this.crystalMat.emissiveIntensity += (targetGlow - this.crystalMat.emissiveIntensity) * Math.min(1, dt * 6);
    this.coreLight.intensity = 1.8 + targetGlow * (0.9 + Math.sin(elapsed * 4.5) * 0.22);
    this.glassMat.emissiveIntensity = this.forgingActive ? 0.72 + Math.sin(elapsed * 8) * 0.18 : 0.38;

    // Rising sparkle motes inside chamber
    const posAttr = this.motes.geometry.attributes.position;
    for (let i = 0; i < this.moteMeta.length; i++) {
      const m = this.moteMeta[i];
      let y = posAttr.getY(i) + m.speed * speedMult * dt;
      if (y > 2.75) y = 0.58;
      const swirl = m.a + elapsed * 0.65 * speedMult;
      posAttr.setXYZ(i, Math.cos(swirl) * m.r, y, Math.sin(swirl) * m.r);
    }
    posAttr.needsUpdate = true;

    // Selection ring opacity & sign distance fade
    const dist = Math.hypot(this.pos.x - playerPos.x, this.pos.z - playerPos.z);
    const ringTarget = this.open || this.hovered || dist < 6.8 ? 0.68 + Math.sin(elapsed * 4.5) * 0.18 : 0.20;
    this.ringMat.opacity += (ringTarget - this.ringMat.opacity) * Math.min(1, dt * 8);

    const signOp = THREE.MathUtils.clamp((48 - dist) / 14, 0, 1);
    this.signSprite.material.opacity = signOp;
    this.signSprite.visible = signOp > 0.03;

    return dist < 6.8;
  }
}
