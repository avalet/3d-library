// ============================================================================
// GTA-Style Proximity Streaming, Autonomous Wander AI & Procedural Rig Motion
// - Never downloads or mounts distant .glb files until the player approaches.
// - Automatically disposes geometries, materials & textures beyond UNLOAD_RADIUS.
// - Keeps lightweight golden sky-beacons visible over distant unloaded models.
// - Animates image-to-3d Blender rigs cleanly using rest-relative quaternions.
// ============================================================================

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  computeHomePosition,
  getWalkableHeight,
  isPointDryAndWalkable,
  getDistrictName,
} from './terrain.js?v=9';

const tmpEuler = new THREE.Euler(0, 0, 0, 'XYZ');
const tmpQuat = new THREE.Quaternion();
const tmpCharQ = new THREE.Quaternion();
const tmpRootInvQ = new THREE.Quaternion();
const tmpWorldDeltaQ = new THREE.Quaternion();
const tmpPosA = new THREE.Vector3();
const tmpPosB = new THREE.Vector3();
const tmpDirWorld = new THREE.Vector3();
const tmpDesired = new THREE.Vector3();
const tmpParentQ = new THREE.Quaternion();
const tmpBoneQ = new THREE.Quaternion();
const tmpDeltaQ = new THREE.Quaternion();

// Roll-independent & mirror-independent bone aiming in character-local space.
// Works identically whether a rig puts UpperArm.R on +X (Cafe Girl) or -X (Mayo Fan)!
function aimBoneInCharacterSpace(rootGroup, boneEntry, childEntry, desiredLocalDir) {
  if (!boneEntry || !childEntry || !rootGroup) return;
  const bone = boneEntry.bone;
  const child = childEntry.bone;

  // Start cleanly from rest pose so repeated frames never accumulate drift
  bone.quaternion.copy(boneEntry.restQuat);
  bone.updateWorldMatrix(false, true);

  bone.getWorldPosition(tmpPosA);
  child.getWorldPosition(tmpPosB);
  tmpPosB.sub(tmpPosA);
  if (tmpPosB.lengthSq() < 1e-6) return;
  tmpPosB.normalize(); // current rest direction in world space

  // Desired direction converted from character-local space into world space
  tmpDirWorld.copy(desiredLocalDir).normalize().applyQuaternion(rootGroup.quaternion);

  // Shortest world-space rotation from current rest direction to desired direction
  tmpDeltaQ.setFromUnitVectors(tmpPosB, tmpDirWorld);

  bone.getWorldQuaternion(tmpBoneQ);
  if (bone.parent) {
    bone.parent.getWorldQuaternion(tmpParentQ);
  } else {
    tmpParentQ.identity();
  }
  // newWorldQ = tmpDeltaQ * tmpBoneQ  =>  newLocalQ = inv(parentWorldQ) * newWorldQ
  tmpParentQ.invert();
  bone.quaternion.copy(tmpParentQ).multiply(tmpDeltaQ).multiply(tmpBoneQ);
  bone.updateWorldMatrix(false, true);
}

function disposeObjectTree(root) {
  root.traverse((obj) => {
    if (obj.geometry) {
      obj.geometry.dispose();
    }
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m) continue;
        for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap']) {
          if (m[key] && typeof m[key].dispose === 'function') {
            m[key].dispose();
          }
        }
        m.dispose();
      }
    }
  });
}

function makeNameplateSprite(text, actionText) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Rounded frosted glass pill
  const padX = 28;
  const pillW = canvas.width - padX * 2;
  const pillH = 92;
  const r = 46;
  const x = padX;
  const y = 18;

  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + pillW, y, x + pillW, y + pillH, r);
  ctx.arcTo(x + pillW, y + pillH, x, y + pillH, r);
  ctx.arcTo(x, y + pillH, x, y, r);
  ctx.arcTo(x, y, x + pillW, y, r);
  ctx.closePath();

  ctx.fillStyle = 'rgba(18, 34, 24, 0.72)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(244, 217, 138, 0.65)';
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fdfaf0';
  ctx.font = '700 34px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(text, canvas.width / 2, actionText ? 51 : 64, pillW - 36);

  if (actionText) {
    ctx.fillStyle = '#f2d479';
    ctx.font = '600 20px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(actionText, canvas.width / 2, 84, pillW - 44);
  }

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
  sprite.scale.set(1.42, 0.355, 1);
  sprite.position.y = 2.08;
  return sprite;
}

function makeBeaconGroup() {
  const grp = new THREE.Group();
  // Soft vertical golden light beam visible across the valley
  const beamGeo = new THREE.CylinderGeometry(0.18, 0.55, 16, 10, 1, true);
  beamGeo.translate(0, 8, 0);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xf7d774,
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const beam = new THREE.Mesh(beamGeo, beamMat);

  // Floating diamond marker
  const gemGeo = new THREE.OctahedronGeometry(0.62, 0);
  const gemMat = new THREE.MeshStandardMaterial({
    color: 0xfbe082,
    emissive: 0xdca532,
    emissiveIntensity: 0.65,
    roughness: 0.25,
    metalness: 0.55,
  });
  const gem = new THREE.Mesh(gemGeo, gemMat);
  gem.position.y = 3.2;

  grp.add(beam, gem);
  grp.userData.gem = gem;
  grp.userData.beam = beam;
  return grp;
}

function findBoneMap(root) {
  const names = {
    hips: ['hips', 'pelvis', 'root'],
    spine: ['spine'],
    chest: ['chest', 'upperchest', 'spine2', 'spine1'],
    neck: ['neck'],
    head: ['head'],
    upperArmL: ['upperarm.l', 'upperarm_l', 'leftupperarm', 'arm.l', 'lupperarm'],
    lowerArmL: ['lowerarm.l', 'lowerarm_l', 'leftlowerarm', 'forearm.l', 'lforearm'],
    handL: ['hand.l', 'hand_l', 'lefthand', 'lhand'],
    upperArmR: ['upperarm.r', 'upperarm_r', 'rightupperarm', 'arm.r', 'rupperarm'],
    lowerArmR: ['lowerarm.r', 'lowerarm_r', 'rightlowerarm', 'forearm.r', 'rforearm'],
    handR: ['hand.r', 'hand_r', 'righthand', 'rhand'],
    upperLegL: ['upperleg.l', 'upperleg_l', 'leftupperleg', 'thigh.l', 'lthigh'],
    lowerLegL: ['lowerleg.l', 'lowerleg_l', 'leftlowerleg', 'shin.l', 'calf.l', 'lcalf'],
    footL: ['foot.l', 'foot_l', 'leftfoot', 'lfoot'],
    upperLegR: ['upperleg.r', 'upperleg_r', 'rightupperleg', 'thigh.r', 'rthigh'],
    lowerLegR: ['lowerleg.r', 'lowerleg_r', 'rightlowerleg', 'shin.r', 'calf.r', 'rcalf'],
    footR: ['foot.r', 'foot_r', 'rightfoot', 'rfoot'],
  };

  const allBones = [];
  root.traverse((obj) => {
    if (obj.isBone) allBones.push(obj);
  });

  // Normalize away dots, underscores, spaces & leading Bip01/Bip02 prefixes
  // (Three.js GLTFLoader sanitizes names like "UpperArm.R" -> "UpperArmR" and "Bip01 L UpperArm" -> "Bip01_L_UpperArm").
  const norm = (s) => s.toLowerCase().replace(/^bip\d+/, '').replace(/[._\s-]/g, '');

  const found = {};
  for (const [key, candidates] of Object.entries(names)) {
    const normCands = candidates.map(norm);
    let match = null;
    for (const cand of normCands) {
      match = allBones.find((b) => norm(b.name) === cand);
      if (match) break;
    }
    if (match) {
      found[key] = {
        bone: match,
        restQuat: match.quaternion.clone(),
        restPos: match.position.clone(),
      };
    }
  }
  return { bones: found, count: Object.keys(found).length };
}

// Axis-independent bone rotation in character-local space (+X left, +Y up, +Z forward).
// Works identically on standard Blender/Mixamo rigs AND 3ds Max Biped (Bip01/Bip02) rigs!
function applyBoneRotInCharacterSpace(rootGroup, entry, rxDeg, ryDeg, rzDeg) {
  if (!entry || !rootGroup) return;
  const bone = entry.bone;
  bone.quaternion.copy(entry.restQuat);
  bone.updateWorldMatrix(false, false);

  if (rxDeg === 0 && ryDeg === 0 && rzDeg === 0) {
    bone.updateWorldMatrix(false, true);
    return;
  }

  tmpEuler.set(
    THREE.MathUtils.degToRad(rxDeg),
    THREE.MathUtils.degToRad(ryDeg),
    THREE.MathUtils.degToRad(rzDeg),
    'XYZ'
  );
  tmpCharQ.setFromEuler(tmpEuler);

  // Convert character-local delta rotation into world space: rootQ * charQ * inv(rootQ)
  tmpRootInvQ.copy(rootGroup.quaternion).invert();
  tmpWorldDeltaQ.copy(rootGroup.quaternion).multiply(tmpCharQ).multiply(tmpRootInvQ);

  bone.getWorldQuaternion(tmpBoneQ);
  if (bone.parent) {
    bone.parent.getWorldQuaternion(tmpParentQ);
  } else {
    tmpParentQ.identity();
  }
  tmpParentQ.invert();
  bone.quaternion.copy(tmpParentQ).multiply(tmpWorldDeltaQ).multiply(tmpBoneQ);
  bone.updateWorldMatrix(false, true);
}

export class StreamingLibraryManager {
  constructor(scene, models, isTouchDevice = false, onStatsChange = null) {
    this.scene = scene;
    this.loader = new GLTFLoader();
    this.isTouchDevice = isTouchDevice;
    this.onStatsChange = onStatsChange;

    // GTA-style streaming budget & hysteresis radii
    this.MAX_LOADED_MODELS = isTouchDevice ? 8 : 12;
    this.LOAD_RADIUS = 58;
    this.UNLOAD_RADIUS = 78;
    this.MAX_CONCURRENT_LOADS = 2;
    this.BEACON_VISIBLE_RADIUS = 240;

    this.streamTimer = 0;
    this.activeLoads = 0;
    this.inspectedId = null;
    this.hoveredId = null;
    this.nearestId = null;

    const total = models.length;
    this.agents = models.map((meta, index) => {
      const home = computeHomePosition(index, total);
      const beaconGroup = makeBeaconGroup();
      beaconGroup.position.set(home.x, home.y, home.z);
      beaconGroup.visible = false;
      this.scene.add(beaconGroup);

      return {
        index,
        meta,
        home,
        pos: new THREE.Vector3(home.x, home.y, home.z),
        yaw: Math.random() * Math.PI * 2,
        targetPos: new THREE.Vector3(home.x, home.y, home.z),
        aiState: 'walking',
        stateTimer: 1.5 + Math.random() * 4.5,
        walkSpeed: 1.15 + Math.random() * 0.45,
        walkPhase: Math.random() * Math.PI * 2,
        walkBlend: 1.0,
        distanceToPlayer: Infinity,
        // Streaming state
        streamState: 'unloaded', // unloaded | loading | loaded
        loadFade: 0,
        loadError: null,
        rootGroup: null,
        modelWrap: null,
        nameSprite: null,
        ringMesh: null,
        beaconGroup,
        bones: {},
        boneCount: 0,
        mixer: null,
        hitMeshes: [],
      };
    });

    this.pickInitialTargets();
    this._emitStats();
  }

  pickInitialTargets() {
    for (const ag of this.agents) {
      this._pickNextWanderTarget(ag);
    }
  }

  _pickNextWanderTarget(ag) {
    for (let attempt = 0; attempt < 12; attempt++) {
      const a = Math.random() * Math.PI * 2;
      const r = 1.5 + Math.random() * ag.home.wanderRadius;
      const tx = ag.home.x + Math.cos(a) * r;
      const tz = ag.home.z + Math.sin(a) * r;
      if (isPointDryAndWalkable(tx, tz)) {
        ag.targetPos.set(tx, getWalkableHeight(tx, tz), tz);
        return;
      }
    }
    ag.targetPos.set(ag.home.x, ag.home.y, ag.home.z);
  }

  getAgentById(id) {
    return this.agents.find((a) => a.meta.id === id) || null;
  }

  getAllAgents() {
    return this.agents;
  }

  getStats() {
    let loaded = 0;
    let loading = 0;
    for (const a of this.agents) {
      if (a.streamState === 'loaded') loaded++;
      else if (a.streamState === 'loading') loading++;
    }
    return {
      total: this.agents.length,
      loaded,
      loading,
      maxLoaded: this.MAX_LOADED_MODELS,
      loadRadius: this.LOAD_RADIUS,
      unloadRadius: this.UNLOAD_RADIUS,
    };
  }

  _emitStats() {
    if (this.onStatsChange) this.onStatsChange(this.getStats());
  }

  setInspected(id) {
    this.inspectedId = id;
    for (const ag of this.agents) {
      if (ag.meta.id === id) {
        ag.aiState = 'inspecting';
        ag.stateTimer = 999;
      } else if (ag.aiState === 'inspecting') {
        ag.aiState = 'idle';
        ag.stateTimer = 1.5 + Math.random() * 2.0;
      }
    }
  }

  setHovered(id) {
    this.hoveredId = id;
  }

  getRaycastTargets() {
    const meshes = [];
    for (const ag of this.agents) {
      if (ag.streamState === 'loaded' && ag.hitMeshes.length > 0) {
        meshes.push(...ag.hitMeshes);
      }
    }
    return meshes;
  }

  findAgentFromObject(obj) {
    let cur = obj;
    while (cur) {
      if (cur.userData && cur.userData.modelId) {
        return this.getAgentById(cur.userData.modelId);
      }
      cur = cur.parent;
    }
    return null;
  }

  // Trigger immediate GTA proximity sweep (e.g. right after teleporting via Book drawer)
  forceStreamingSweep(playerPos) {
    this._runStreamingSweep(playerPos);
  }

  _loadAgent(ag) {
    if (ag.streamState !== 'unloaded') return;
    ag.streamState = 'loading';
    ag.loadError = null;
    this.activeLoads++;
    this._emitStats();

    const url = ag.meta.webPaths.glb;
    this.loader.load(
      url,
      (gltf) => {
        this.activeLoads = Math.max(0, this.activeLoads - 1);

        // Player might have moved far away while downloading -> discard cleanly
        if (ag.distanceToPlayer > this.UNLOAD_RADIUS + 18 && ag.meta.id !== this.inspectedId) {
          disposeObjectTree(gltf.scene);
          ag.streamState = 'unloaded';
          this._emitStats();
          return;
        }

        const rootGroup = new THREE.Group();
        rootGroup.userData.modelId = ag.meta.id;

        const modelWrap = new THREE.Group();
        modelWrap.userData.modelId = ag.meta.id;

        const raw = gltf.scene;
        raw.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(raw);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        const targetHeight =
          typeof ag.meta.targetHeight === 'number' && ag.meta.targetHeight > 0.4
            ? ag.meta.targetHeight
            : 1.78;
        const scale = size.y > 0.05 ? targetHeight / size.y : 1.0;
        raw.scale.setScalar(scale);
        raw.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);

        const hitMeshes = [];
        raw.traverse((child) => {
          child.userData.modelId = ag.meta.id;
          if (child.isMesh) {
            child.castShadow = true;
            child.receiveShadow = true;
            const mats = Array.isArray(child.material) ? child.material : [child.material];
            for (const m of mats) {
              if (!m) continue;
              if (m.map) m.map.colorSpace = THREE.SRGBColorSpace;
              // Prevent grazing-angle plastic shine on matte characters
              if (typeof m.roughness === 'number' && m.roughness < 0.65) m.roughness = 0.78;
              m.needsUpdate = true;
            }
          }
        });

        modelWrap.add(raw);
        rootGroup.add(modelWrap);

        // Floating nameplate sprite
        const nameSprite = makeNameplateSprite(ag.meta.name, ag.meta.action);
        nameSprite.position.y = targetHeight + 0.30;
        nameSprite.userData.modelId = ag.meta.id;
        rootGroup.add(nameSprite);

        // Soft glowing selection ring underneath feet
        const ringGeo = new THREE.RingGeometry(0.68, 0.84, 36);
        ringGeo.rotateX(-Math.PI / 2);
        const ringMat = new THREE.MeshBasicMaterial({
          color: 0xf7d774,
          transparent: true,
          opacity: 0.0,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const ringMesh = new THREE.Mesh(ringGeo, ringMat);
        ringMesh.position.y = 0.04;
        rootGroup.add(ringMesh);

        // Invisible forgiving hit cylinder for effortless click/tap interaction
        const hitCyl = new THREE.Mesh(
          new THREE.CylinderGeometry(0.55, 0.55, 1.9, 10),
          new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.0, depthWrite: false })
        );
        hitCyl.position.y = 0.95;
        hitCyl.userData.modelId = ag.meta.id;
        rootGroup.add(hitCyl);
        hitMeshes.push(hitCyl);

        rootGroup.position.copy(ag.pos);
        rootGroup.rotation.y = ag.yaw;
        modelWrap.scale.setScalar(0.01);

        // Detect rig bones or embedded animation clips
        const rig = findBoneMap(raw);
        ag.bones = rig.bones;
        ag.boneCount = rig.count;

        // Detect which character-local X side (+1 or -1) the right arm lives on
        // (computed in rootGroup-local space so character yaw never flips the sign!)
        ag.rightArmSide = -1;
        if (ag.bones.upperArmR && ag.bones.hips) {
          rootGroup.updateMatrixWorld(true);
          const armW = new THREE.Vector3();
          const hipW = new THREE.Vector3();
          ag.bones.upperArmR.bone.getWorldPosition(armW);
          ag.bones.hips.bone.getWorldPosition(hipW);
          const diffLocal = armW.sub(hipW).applyQuaternion(rootGroup.quaternion.clone().invert());
          ag.rightArmSide = diffLocal.x >= 0 ? 1 : -1;
        }

        // Ignore 1-frame dummy FBX export takes (e.g. Rocketbox "Take 001" ~0.03s) so procedural walk/wave drives the rig
        const validClip = (gltf.animations || []).find((clip) => clip && clip.duration > 0.2);
        if (validClip) {
          ag.mixer = new THREE.AnimationMixer(raw);
          const clipAction = ag.mixer.clipAction(validClip);
          clipAction.play();
        } else {
          ag.mixer = null;
        }

        ag.rootGroup = rootGroup;
        ag.modelWrap = modelWrap;
        ag.nameSprite = nameSprite;
        ag.ringMesh = ringMesh;
        ag.hitMeshes = hitMeshes;
        ag.loadFade = 0;
        ag.streamState = 'loaded';
        ag.beaconGroup.visible = false;

        this.scene.add(rootGroup);
        this._emitStats();
      },
      undefined,
      (err) => {
        this.activeLoads = Math.max(0, this.activeLoads - 1);
        ag.streamState = 'unloaded';
        ag.loadError = err?.message || 'Failed to load GLB';
        console.warn(`[3D Library] Failed to load ${ag.meta.name}:`, err);
        this._emitStats();
      }
    );
  }

  _unloadAgent(ag) {
    if (ag.streamState !== 'loaded' || !ag.rootGroup) return;
    if (ag.mixer) {
      ag.mixer.stopAllAction();
      ag.mixer = null;
    }
    this.scene.remove(ag.rootGroup);
    disposeObjectTree(ag.rootGroup);
    ag.rootGroup = null;
    ag.modelWrap = null;
    ag.nameSprite = null;
    ag.ringMesh = null;
    ag.hitMeshes = [];
    ag.bones = {};
    ag.boneCount = 0;
    ag.streamState = 'unloaded';
    this._emitStats();
  }

  _runStreamingSweep(playerPos) {
    for (const ag of this.agents) {
      ag.distanceToPlayer = Math.hypot(ag.pos.x - playerPos.x, ag.pos.z - playerPos.z);
    }

    // 1. Evict agents beyond UNLOAD_RADIUS (never evicting currently inspected agent)
    const loadedAgents = this.agents.filter((a) => a.streamState === 'loaded');
    for (const ag of loadedAgents) {
      if (ag.meta.id !== this.inspectedId && ag.distanceToPlayer > this.UNLOAD_RADIUS) {
        this._unloadAgent(ag);
      }
    }

    // 2. Enforce MAX_LOADED_MODELS budget by evicting farthest loaded agents
    const stillLoaded = this.agents
      .filter((a) => a.streamState === 'loaded' && a.meta.id !== this.inspectedId)
      .sort((a, b) => b.distanceToPlayer - a.distanceToPlayer);
    while (
      this.agents.filter((a) => a.streamState === 'loaded').length > this.MAX_LOADED_MODELS &&
      stillLoaded.length > 0
    ) {
      this._unloadAgent(stillLoaded.shift());
    }

    // 3. Stream in nearest unloaded agents inside LOAD_RADIUS
    const candidates = this.agents
      .filter((a) => a.streamState === 'unloaded' && a.distanceToPlayer <= this.LOAD_RADIUS)
      .sort((a, b) => a.distanceToPlayer - b.distanceToPlayer);

    for (const ag of candidates) {
      const currentTotal = this.agents.filter((a) => a.streamState !== 'unloaded').length;
      if (currentTotal >= this.MAX_LOADED_MODELS) break;
      if (this.activeLoads >= this.MAX_CONCURRENT_LOADS) break;
      this._loadAgent(ag);
    }
  }

  _animateRig(ag, dt, elapsed) {
    const b = ag.bones;
    const t = ag.walkPhase;
    const isWalking = ag.aiState === 'walking';
    const isInspecting = ag.aiState === 'inspecting';

    // Run embedded animation clips while strolling/idle, EXCEPT override when waving to greet player!
    if (ag.mixer && !isInspecting) {
      ag.mixer.update(dt);
      return;
    }

    // Smooth blend factor between idle (0) and walking (1) for silky transitions
    if (typeof ag.walkBlend !== 'number') ag.walkBlend = isWalking ? 1 : 0;
    const targetWalk = isWalking ? 1 : 0;
    ag.walkBlend += (targetWalk - ag.walkBlend) * Math.min(1, dt * 6.0);
    const w = ag.walkBlend;

    if (ag.boneCount >= 4) {
      const rSide = ag.rightArmSide || -1; // +1 if UpperArm.R is on +X, -1 if on -X
      const lSide = -rSide;

      if (isInspecting) {
        // Reset torso & legs cleanly upright (important when pausing an embedded Walk clip)
        if (ag.modelWrap) ag.modelWrap.position.set(0, 0, 0);
        if (b.hips) b.hips.bone.position.copy(b.hips.restPos);
        ag.rootGroup.updateMatrixWorld(true);
        applyBoneRotInCharacterSpace(ag.rootGroup, b.hips, 0, 0, 0);
        applyBoneRotInCharacterSpace(ag.rootGroup, b.spine, 0, 0, 0);
        applyBoneRotInCharacterSpace(ag.rootGroup, b.chest, -2 + Math.sin(elapsed * 2.4 + ag.index) * 1.4, 0, -rSide * 2.5);
        applyBoneRotInCharacterSpace(ag.rootGroup, b.neck, 0, 0, 0);
        applyBoneRotInCharacterSpace(ag.rootGroup, b.head, -3, Math.sin(elapsed * 1.9) * 5.0, rSide * 3.0);
        applyBoneRotInCharacterSpace(ag.rootGroup, b.upperLegL, 0, 0, 0);
        applyBoneRotInCharacterSpace(ag.rootGroup, b.lowerLegL, 0, 0, 0);
        applyBoneRotInCharacterSpace(ag.rootGroup, b.footL, 0, 0, 0);
        applyBoneRotInCharacterSpace(ag.rootGroup, b.upperLegR, 0, 0, 0);
        applyBoneRotInCharacterSpace(ag.rootGroup, b.lowerLegR, 0, 0, 0);
        applyBoneRotInCharacterSpace(ag.rootGroup, b.footR, 0, 0, 0);
        ag.rootGroup.updateMatrixWorld(true);

        // Relax non-waving left arm naturally down alongside torso (roll-independent!)
        if (b.upperArmL && b.lowerArmL) {
          aimBoneInCharacterSpace(
            ag.rootGroup,
            b.upperArmL,
            b.lowerArmL,
            tmpDesired.set(lSide * 0.18, -0.97, 0.05)
          );
          if (b.handL) {
            aimBoneInCharacterSpace(
              ag.rootGroup,
              b.lowerArmL,
              b.handL,
              tmpDesired.set(lSide * 0.11, -0.93, 0.20)
            );
          }
        }

        // Raise right upper arm outward & up, and wave forearm enthusiastically!
        const wave = Math.sin(elapsed * 7.6);
        if (b.upperArmR && b.lowerArmR) {
          aimBoneInCharacterSpace(
            ag.rootGroup,
            b.upperArmR,
            b.lowerArmR,
            tmpDesired.set(rSide * 0.84, 0.44 + wave * 0.06, 0.26)
          );
          if (b.handR) {
            aimBoneInCharacterSpace(
              ag.rootGroup,
              b.lowerArmR,
              b.handR,
              tmpDesired.set(rSide * (0.28 + wave * 0.44), 0.90, 0.24)
            );
          }
        }
      } else {
        // Natural biomechanical walk + idle blending using roll-independent character-space aiming.
        // Eliminates Blender/Biped bone-roll A-pose stretching (~60° -> relaxed ~10°-12° beside torso!).
        const s = Math.sin(t);
        const c = Math.cos(t);
        const breath = Math.sin(elapsed * 2.0 + ag.index * 1.3);
        const lookY = Math.sin(elapsed * 0.65 + ag.index * 2.1) * 12.0;

        // Subtle pelvis walk bob & lateral sway applied uniformly in character space on modelWrap
        if (ag.modelWrap) {
          ag.modelWrap.position.set(s * 0.014 * w, -Math.cos(2 * t) * 0.024 * w, 0);
        }
        if (b.hips) b.hips.bone.position.copy(b.hips.restPos);
        ag.rootGroup.updateMatrixWorld(true);

        // Pelvis twist, subtle spine/chest counter-twist, gentle breathing & curious head look-around
        applyBoneRotInCharacterSpace(ag.rootGroup, b.hips, 1.5 * w, s * 4.5 * w, c * 2.0 * w);
        applyBoneRotInCharacterSpace(ag.rootGroup, b.spine, 1.5 * w + breath * 0.6 * (1 - w), -s * 2.8 * w, -c * 1.0 * w);
        applyBoneRotInCharacterSpace(ag.rootGroup, b.chest, 2.0 * w + breath * 1.5 * (1 - w), -s * 5.2 * w, -c * 1.2 * w);
        applyBoneRotInCharacterSpace(ag.rootGroup, b.neck, 0, 0, 0);
        applyBoneRotInCharacterSpace(
          ag.rootGroup,
          b.head,
          -1.5 * w + breath * 0.8 * (1 - w),
          s * 2.5 * w + lookY * (1 - w),
          0
        );

        // Legs: aim forward/back along +Z/-Z with backward-only knee flexion
        const thighLZ = s * 0.38 * w;
        const thighRZ = -s * 0.38 * w;
        const kneeL = Math.max(0.03, -c * 0.44 + 0.18) * w;
        const kneeR = Math.max(0.03, c * 0.44 + 0.18) * w;

        if (b.upperLegL && b.lowerLegL) {
          aimBoneInCharacterSpace(
            ag.rootGroup,
            b.upperLegL,
            b.lowerLegL,
            tmpDesired.set(lSide * 0.03, -0.95, thighLZ)
          );
          if (b.footL) {
            aimBoneInCharacterSpace(
              ag.rootGroup,
              b.lowerLegL,
              b.footL,
              tmpDesired.set(lSide * 0.02, -0.94, thighLZ - kneeL)
            );
          }
        }
        if (b.upperLegR && b.lowerLegR) {
          aimBoneInCharacterSpace(
            ag.rootGroup,
            b.upperLegR,
            b.lowerLegR,
            tmpDesired.set(rSide * 0.03, -0.95, thighRZ)
          );
          if (b.footR) {
            aimBoneInCharacterSpace(
              ag.rootGroup,
              b.lowerLegR,
              b.footR,
              tmpDesired.set(rSide * 0.02, -0.94, thighRZ - kneeR)
            );
          }
        }
        applyBoneRotInCharacterSpace(ag.rootGroup, b.footL, -kneeL * 14.0, 0, 0);
        applyBoneRotInCharacterSpace(ag.rootGroup, b.footR, -kneeR * 14.0, 0, 0);

        // Arms: hang naturally beside torso (~10° outward) and swing opposite to legs
        const leftArmZ = (-s * 0.34 + 0.04) * w + (0.04 + breath * 0.015) * (1 - w);
        const rightArmZ = (s * 0.34 + 0.04) * w + (0.04 + breath * 0.015) * (1 - w);
        const leftElbowBend = (0.24 + Math.max(0, -s) * 0.28) * w + 0.16 * (1 - w);
        const rightElbowBend = (0.24 + Math.max(0, s) * 0.28) * w + 0.16 * (1 - w);

        if (b.upperArmL && b.lowerArmL) {
          aimBoneInCharacterSpace(
            ag.rootGroup,
            b.upperArmL,
            b.lowerArmL,
            tmpDesired.set(lSide * 0.18, -0.97, leftArmZ)
          );
          if (b.handL) {
            aimBoneInCharacterSpace(
              ag.rootGroup,
              b.lowerArmL,
              b.handL,
              tmpDesired.set(lSide * 0.11, -0.92, leftArmZ + leftElbowBend)
            );
          }
        }
        if (b.upperArmR && b.lowerArmR) {
          aimBoneInCharacterSpace(
            ag.rootGroup,
            b.upperArmR,
            b.lowerArmR,
            tmpDesired.set(rSide * 0.18, -0.97, rightArmZ)
          );
          if (b.handR) {
            aimBoneInCharacterSpace(
              ag.rootGroup,
              b.lowerArmR,
              b.handR,
              tmpDesired.set(rSide * 0.11, -0.92, rightArmZ + rightElbowBend)
            );
          }
        }
      }
    } else if (ag.modelWrap) {
      // Fallback playful motion for static non-rigged GLBs
      if (isInspecting) {
        ag.modelWrap.position.y = Math.abs(Math.sin(elapsed * 5.2)) * 0.08;
        ag.modelWrap.rotation.z = Math.sin(elapsed * 6.4) * 0.09;
      } else if (isWalking) {
        ag.modelWrap.position.y = Math.abs(Math.sin(t * 2)) * 0.06;
        ag.modelWrap.rotation.z = Math.sin(t) * 0.055;
      } else {
        ag.modelWrap.position.y = Math.sin(elapsed * 2.0 + ag.index) * 0.025;
        ag.modelWrap.rotation.z = 0;
      }
    }
  }

  update(dt, elapsed, playerPos) {
    // Run periodic GTA proximity sweep every 0.25s
    this.streamTimer -= dt;
    if (this.streamTimer <= 0) {
      this.streamTimer = 0.25;
      this._runStreamingSweep(playerPos);
    }

    let closest = null;
    let closestDist = 6.5;

    for (const ag of this.agents) {
      ag.distanceToPlayer = Math.hypot(ag.pos.x - playerPos.x, ag.pos.z - playerPos.z);

      // Autonomous walking AI (runs even while unloaded so radar & beacons feel alive!)
      if (ag.aiState === 'inspecting') {
        const dx = playerPos.x - ag.pos.x;
        const dz = playerPos.z - ag.pos.z;
        const desiredYaw = Math.atan2(dx, dz);
        let diff = desiredYaw - ag.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        ag.yaw += diff * Math.min(1, dt * 5.0);
      } else {
        ag.stateTimer -= dt;
        if (ag.aiState === 'walking') {
          const dx = ag.targetPos.x - ag.pos.x;
          const dz = ag.targetPos.z - ag.pos.z;
          const dist = Math.hypot(dx, dz);

          // Soft separation from player & other nearby agents
          let sepX = 0;
          let sepZ = 0;
          if (ag.distanceToPlayer < 2.2 && ag.distanceToPlayer > 0.01) {
            sepX += ((ag.pos.x - playerPos.x) / ag.distanceToPlayer) * 1.4;
            sepZ += ((ag.pos.z - playerPos.z) / ag.distanceToPlayer) * 1.4;
          }
          for (const other of this.agents) {
            if (other === ag) continue;
            const ox = ag.pos.x - other.pos.x;
            const oz = ag.pos.z - other.pos.z;
            const od = Math.hypot(ox, oz);
            if (od > 0.01 && od < 2.4) {
              sepX += (ox / od) * 1.2;
              sepZ += (oz / od) * 1.2;
            }
          }

          if (dist < 0.7 || ag.stateTimer <= 0) {
            ag.aiState = 'idle';
            ag.stateTimer = 2.0 + Math.random() * 4.0;
          } else {
            const nx = dx / dist + sepX * 0.5;
            const nz = dz / dist + sepZ * 0.5;
            const nLen = Math.hypot(nx, nz) || 1;
            const vx = (nx / nLen) * ag.walkSpeed;
            const vz = (nz / nLen) * ag.walkSpeed;
            const nextX = ag.pos.x + vx * dt;
            const nextZ = ag.pos.z + vz * dt;
            if (isPointDryAndWalkable(nextX, nextZ)) {
              ag.pos.x = nextX;
              ag.pos.z = nextZ;
            } else {
              this._pickNextWanderTarget(ag);
            }
            const desiredYaw = Math.atan2(vx, vz);
            let diff = desiredYaw - ag.yaw;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            ag.yaw += diff * Math.min(1, dt * 4.5);
            ag.walkPhase += dt * ag.walkSpeed * 3.8;
          }
        } else {
          // Idle pause before picking a fresh stroll waypoint
          if (ag.stateTimer <= 0) {
            this._pickNextWanderTarget(ag);
            ag.aiState = 'walking';
            ag.stateTimer = 5.0 + Math.random() * 7.0;
          }
        }
      }

      ag.pos.y = getWalkableHeight(ag.pos.x, ag.pos.z);

      // Track closest interactable loaded character
      if (ag.streamState === 'loaded' && ag.distanceToPlayer < closestDist) {
        closestDist = ag.distanceToPlayer;
        closest = ag;
      }

      // Update distant golden beacon visibility
      const showBeacon = ag.streamState !== 'loaded' && ag.distanceToPlayer <= this.BEACON_VISIBLE_RADIUS;
      ag.beaconGroup.visible = showBeacon;
      if (showBeacon) {
        ag.beaconGroup.position.copy(ag.pos);
        const gem = ag.beaconGroup.userData.gem;
        gem.position.y = 3.2 + Math.sin(elapsed * 2.2 + ag.index) * 0.45;
        gem.rotation.y = elapsed * 1.6 + ag.index;
      }

      // Update mounted 3D mesh
      if (ag.streamState === 'loaded' && ag.rootGroup) {
        ag.rootGroup.position.copy(ag.pos);
        ag.rootGroup.rotation.y = ag.yaw;

        // Smooth pop-in scale transition when streamed in
        if (ag.loadFade < 1) {
          ag.loadFade = Math.min(1, ag.loadFade + dt * 2.4);
          const ease = 1 - Math.pow(1 - ag.loadFade, 3);
          ag.modelWrap.scale.setScalar(Math.max(0.01, ease));
        }

        // Fade nameplate smoothly with distance
        if (ag.nameSprite) {
          const op = THREE.MathUtils.clamp((26 - ag.distanceToPlayer) / 9, 0, 1);
          ag.nameSprite.material.opacity = op;
          ag.nameSprite.visible = op > 0.03;
        }

        // Selection / proximity ring glow
        if (ag.ringMesh) {
          const active =
            ag.meta.id === this.hoveredId ||
            ag.meta.id === this.inspectedId ||
            ag.meta.id === this.nearestId;
          const targetOp = active ? 0.65 + Math.sin(elapsed * 5) * 0.18 : 0.0;
          ag.ringMesh.material.opacity += (targetOp - ag.ringMesh.material.opacity) * Math.min(1, dt * 10);
          ag.ringMesh.visible = ag.ringMesh.material.opacity > 0.02;
        }

        this._animateRig(ag, dt, elapsed);
      }
    }

    this.nearestId = closest ? closest.meta.id : null;
    return closest;
  }

  getAgentDistrict(ag) {
    return getDistrictName(ag.pos.x, ag.pos.z);
  }

  addModelIfNew(meta, spawnNearPos = null, playerPos = null) {
    if (!meta || !meta.id) return null;
    if (this.getAgentById(meta.id)) return null;

    const index = this.agents.length;
    let home = computeHomePosition(index, index + 1);
    if (spawnNearPos) {
      const a = Math.random() * Math.PI * 2;
      const sx = spawnNearPos.x + Math.cos(a) * 3.2;
      const sz = spawnNearPos.z + Math.sin(a) * 3.2;
      if (isPointDryAndWalkable(sx, sz)) {
        home = {
          x: sx,
          z: sz,
          y: getWalkableHeight(sx, sz),
          wanderRadius: 8.5,
          district: getDistrictName(sx, sz),
        };
      }
    }

    const beaconGroup = makeBeaconGroup();
    beaconGroup.position.set(home.x, home.y, home.z);
    beaconGroup.visible = false;
    this.scene.add(beaconGroup);

    const ag = {
      index,
      meta,
      home,
      pos: new THREE.Vector3(home.x, home.y, home.z),
      yaw: Math.random() * Math.PI * 2,
      targetPos: new THREE.Vector3(home.x, home.y, home.z),
      aiState: 'walking',
      stateTimer: 1.5 + Math.random() * 3.5,
      walkSpeed: 1.15 + Math.random() * 0.45,
      walkPhase: Math.random() * Math.PI * 2,
      walkBlend: 1.0,
      distanceToPlayer: Infinity,
      streamState: 'unloaded',
      loadFade: 0,
      loadError: null,
      rootGroup: null,
      modelWrap: null,
      nameSprite: null,
      ringMesh: null,
      beaconGroup,
      bones: {},
      boneCount: 0,
      rightArmSide: -1,
      mixer: null,
      hitMeshes: [],
    };
    this._pickNextWanderTarget(ag);
    this.agents.push(ag);
    if (playerPos) this.forceStreamingSweep(playerPos);
    this._emitStats();
    return ag;
  }

  getInspectionAnchor(ag, fromPos = null, standDist = 3.1) {
    // Prefer approaching from the player's side when nearby; otherwise stand directly in front
    let baseAngle = ag.yaw;
    if (fromPos) {
      const dx = fromPos.x - ag.pos.x;
      const dz = fromPos.z - ag.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.4 && d < 35) {
        baseAngle = Math.atan2(dx, dz);
      }
    }

    const offsets = [0, 0.45, -0.45, 0.9, -0.9, 1.4, -1.4, Math.PI];
    for (const off of offsets) {
      const a = baseAngle + off;
      const tx = ag.pos.x + Math.sin(a) * standDist;
      const tz = ag.pos.z + Math.cos(a) * standDist;
      if (isPointDryAndWalkable(tx, tz)) {
        return new THREE.Vector3(tx, getWalkableHeight(tx, tz), tz);
      }
    }
    const tx = ag.pos.x + Math.sin(baseAngle) * standDist;
    const tz = ag.pos.z + Math.cos(baseAngle) * standDist;
    return new THREE.Vector3(tx, getWalkableHeight(tx, tz), tz);
  }
}
