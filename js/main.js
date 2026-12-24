// ============================================================================
// 3D Library — Wild Green Heaven Valley (Main Entry & Explorer Controller)
// Controls: WASD move • Arrow keys camera • Click to walk up & wave
// ============================================================================

import * as THREE from 'three';
import { buildHeavenValley } from './world.js?v=8';
import { getWalkableHeight, getDistrictName, WATER_Y } from './terrain.js?v=3';
import { StreamingLibraryManager } from './streaming.js?v=8';
import { CharacterForgeMachine, FORGE_POS } from './forge.js?v=7';
import { ForgePanelUI } from './forge-ui.js?v=7';
import { PortalGrove } from './portals.js?v=8';
import { ValleyAudio } from './audio.js?v=3';
import { LibraryUI } from './ui.js?v=8';

const isTouchDevice =
  'ontouchstart' in window ||
  navigator.maxTouchPoints > 0 ||
  window.matchMedia('(pointer: coarse)').matches;

const canvas = document.getElementById('world-canvas');
const loadingOverlay = document.getElementById('loading-overlay');
const loadStatus = document.getElementById('load-status');

// Renderer
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isTouchDevice ? 1.5 : 2.0));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.12, 620);

const audio = new ValleyAudio();
const valley = buildHeavenValley(scene, isTouchDevice);
const forgeMachine = new CharacterForgeMachine(scene);
const portalGrove = new PortalGrove(scene);
const btnForge = document.getElementById('btn-forge');
const warpOverlay = document.getElementById('warp-overlay');
const warpLabel = document.getElementById('warp-label');

// Player Explorer State (starts at Sanctuary Clearing looking north into the sunlit meadow)
const player = {
  pos: new THREE.Vector3(0, getWalkableHeight(0, 0), 2.5),
  velY: 0,
  grounded: true,
  eyeHeight: 1.72,
  camOffsetY: 0.0, // Scroll wheel zooms between first-person (0) and scenic float (+3.6m)
  yaw: 0.0,        // 0 looks along -Z straight toward the models
  pitch: -0.05,
};

let streamer = null;
let nearestAgent = null;
let nearestPortal = null;
let nearForge = false;
let warping = false;
let clockElapsed = 0;
let lastTime = performance.now();
let autoApproach = null; // { targetPos, agent, startPos, endPos, t, duration, frameCam, openPanel, isForge, isPortal }

function normalizeAngleDiff(angle) {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

// Hybrid Character Forge UI
const forgeUI = new ForgePanelUI({
  onToast: (msg) => ui.showToast(msg),
  onOpenChange: (isOpen) => {
    forgeMachine.setOpen(isOpen);
  },
  onForgingActiveChange: (active) => {
    forgeMachine.setForgingActive(active);
  },
  onModelsCatalogUpdate: (models) => {
    if (!streamer) return 0;
    let added = 0;
    for (const m of models) {
      if (streamer.addModelIfNew(m, forgeMachine.getPosition(), player.pos)) {
        added++;
      }
    }
    return added;
  },
});

if (btnForge) {
  btnForge.addEventListener('click', () => approachAndOpenForge());
}

// UI Orchestrator
const ui = new LibraryUI({
  getAgents: () => (streamer ? streamer.getAllAgents() : []),
  getAgentById: (id) => (streamer ? streamer.getAgentById(id) : null),
  getDistrict: (ag) => (streamer ? streamer.getAgentDistrict(ag) : ag.home.district),
  onCloseForge: () => forgeUI.close(),
  onPortalChange: (id) => portalGrove.setActive(id),
  onWarpPortal: (portal) => warpToPortal(portal),
  onInteractNearest: () => {
    const forgeDist = Math.hypot(FORGE_POS.x - player.pos.x, FORGE_POS.z - player.pos.z);
    const cands = [];
    if (nearestAgent) cands.push({ dist: nearestAgent.distanceToPlayer, run: () => approachAndInspect(nearestAgent.meta.id, true) });
    if (nearForge) cands.push({ dist: forgeDist, run: () => approachAndOpenForge() });
    if (nearestPortal) cands.push({ dist: nearestPortal.distanceToPlayer, run: () => approachAndInspectPortal(nearestPortal) });
    if (cands.length > 0) {
      cands.sort((a, b) => a.dist - b.dist);
      cands[0].run();
    }
  },
  onInspectorChange: (id) => {
    if (streamer) streamer.setInspected(id);
  },
  onApproachAndInspect: (id, openPanel = true) => approachAndInspect(id, openPanel),
  onTeleportTo: (id) => approachAndInspect(id, false),
  onToggleAudio: () => audio.toggle(),
});

function warpToPortal(portal) {
  if (!portal || warping) return;
  warping = true;
  audio.playChime();
  if (warpLabel) warpLabel.textContent = `Stepping into ${portal.meta.name}…`;
  if (warpOverlay) {
    warpOverlay.classList.remove('hidden');
    requestAnimationFrame(() => warpOverlay.classList.add('active'));
  }
  setTimeout(() => {
    window.location.href = portal.meta.url;
  }, 460);
}

function approachAndInspectPortal(portal) {
  if (!portal) return;
  ui.closeBook();
  ui.closeInspector();
  forgeUI.close();
  audio.playChime();

  const targetPos = portal.pos;
  const endPos = portalGrove.getInspectionAnchor(portal, 4.4);
  const dist = Math.hypot(endPos.x - player.pos.x, endPos.z - player.pos.z);

  if (dist < 0.25) {
    player.pos.copy(endPos);
    player.velY = 0;
    player.grounded = true;
    const lookYaw = Math.atan2(endPos.x - targetPos.x, endPos.z - targetPos.z);
    const isDesktop = window.innerWidth > 820;
    player.yaw = lookYaw - (isDesktop ? 0.22 : 0);
    player.pitch = isDesktop ? 0.04 : 0.10;
    autoApproach = null;
  } else {
    autoApproach = {
      isPortal: true,
      targetPos,
      startPos: player.pos.clone(),
      endPos,
      t: 0,
      duration: THREE.MathUtils.clamp(dist / 10.5, 0.45, 1.35),
      frameCam: true,
      openPanel: true,
    };
  }
  ui.openPortal(portal);
}

function approachAndOpenForge(instant = false) {
  ui.closeBook();
  ui.closeInspector();
  ui.closePortal();
  audio.playChime();

  const targetPos = forgeMachine.getPosition();
  const endPos = forgeMachine.getInspectionAnchor(5.4);
  const dist = Math.hypot(endPos.x - player.pos.x, endPos.z - player.pos.z);

  if (instant || dist < 0.25) {
    player.pos.copy(endPos);
    player.velY = 0;
    player.grounded = true;
    const lookYaw = Math.atan2(endPos.x - targetPos.x, endPos.z - targetPos.z);
    const isDesktop = window.innerWidth > 820;
    player.yaw = lookYaw - (isDesktop ? 0.24 : 0);
    player.pitch = isDesktop ? 0.04 : 0.14;
    autoApproach = null;
  } else {
    autoApproach = {
      isForge: true,
      targetPos,
      startPos: player.pos.clone(),
      endPos,
      t: 0,
      duration: THREE.MathUtils.clamp(dist / 10.5, 0.45, 1.35),
      frameCam: true,
      openPanel: true,
    };
  }
  forgeUI.open();
}

// Smoothly walk/glide player up to a character, frame them left of the side panel, and greet!
function approachAndInspect(id, openPanel = true, instant = false) {
  if (!streamer) return;
  const ag = streamer.getAgentById(id);
  if (!ag) return;

  // Immediately stop them & start their friendly wave
  streamer.setInspected(ag.meta.id);
  audio.playChime();

  const endPos = streamer.getInspectionAnchor(ag, player.pos, 3.1);
  // Pre-stream immediately so distant characters load while approaching
  streamer.forceStreamingSweep(endPos);

  const dist = Math.hypot(endPos.x - player.pos.x, endPos.z - player.pos.z);

  if (instant || dist < 0.25) {
    player.pos.copy(endPos);
    player.velY = 0;
    player.grounded = true;
    const lookYaw = Math.atan2(endPos.x - ag.pos.x, endPos.z - ag.pos.z);
    const isDesktop = window.innerWidth > 820;
    player.yaw = lookYaw - (openPanel && isDesktop ? 0.21 : 0);
    player.pitch = openPanel && !isDesktop ? 0.08 : -0.08;
    autoApproach = null;
  } else {
    autoApproach = {
      agent: ag,
      startPos: player.pos.clone(),
      endPos,
      t: 0,
      duration: THREE.MathUtils.clamp(dist / 10.0, 0.45, 1.35),
      frameCam: true,
      openPanel,
    };
  }

  if (openPanel) {
    forgeUI.close();
    ui.openInspector(ag);
  } else {
    ui.showToast(`Walking to ${ag.meta.name}`);
  }
}

// ---------------------------------------------------------------------------
// Input Handling (WASD Move, Arrow Keys Camera, Click-to-Meet)
// ---------------------------------------------------------------------------
const keys = new Set();

function isTypingInField() {
  const el = document.activeElement;
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape') {
    ui.closeAllOverlays();
    return;
  }
  if (isTypingInField()) return;

  if (e.code === 'KeyB') {
    e.preventDefault();
    ui.toggleBook();
    return;
  }
  if (e.code === 'KeyF') {
    e.preventDefault();
    if (forgeUI.isOpen) forgeUI.close();
    else approachAndOpenForge();
    return;
  }
  if (e.code === 'KeyE') {
    if (ui.isInspectorOpen) {
      ui.closeInspector();
    } else if (forgeUI.isOpen) {
      forgeUI.close();
    } else if (ui.isPortalOpen) {
      ui.closePortal();
    } else if (!ui.isBookOpen) {
      const forgeDist = Math.hypot(FORGE_POS.x - player.pos.x, FORGE_POS.z - player.pos.z);
      const cands = [];
      if (nearestAgent) cands.push({ dist: nearestAgent.distanceToPlayer, run: () => approachAndInspect(nearestAgent.meta.id, true) });
      if (nearForge) cands.push({ dist: forgeDist, run: () => approachAndOpenForge() });
      if (nearestPortal) cands.push({ dist: nearestPortal.distanceToPlayer, run: () => approachAndInspectPortal(nearestPortal) });
      if (cands.length > 0) {
        cands.sort((a, b) => a.dist - b.dist);
        cands[0].run();
      }
    }
    return;
  }

  // Only block world navigation for full Book drawer or Help modal (NOT side Inspector!)
  if (ui.hasOpenOverlay()) return;

  if (
    e.code === 'ArrowUp' ||
    e.code === 'ArrowDown' ||
    e.code === 'ArrowLeft' ||
    e.code === 'ArrowRight' ||
    e.code === 'Space'
  ) {
    e.preventDefault();
  }

  // Manual walking immediately cancels any auto-approach glide
  if (e.code === 'KeyW' || e.code === 'KeyA' || e.code === 'KeyS' || e.code === 'KeyD') {
    autoApproach = null;
  }

  keys.add(e.code);
  if (e.code === 'Space' && player.grounded) {
    player.velY = 6.2;
    player.grounded = false;
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
});

window.addEventListener('blur', () => keys.clear());

// Pointer Drag Look & Click-to-Approach (no mandatory pointer lock!)
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
let isDragging = false;
let dragMoved = 0;
let lastPointerX = 0;
let lastPointerY = 0;

canvas.addEventListener('pointerdown', (e) => {
  isDragging = true;
  dragMoved = 0;
  lastPointerX = e.clientX;
  lastPointerY = e.clientY;
  canvas.setPointerCapture(e.pointerId);
});

canvas.addEventListener('pointermove', (e) => {
  if (isDragging) {
    const dx = e.clientX - lastPointerX;
    const dy = e.clientY - lastPointerY;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    dragMoved += Math.hypot(dx, dy);
    if (dragMoved > 4 && autoApproach) {
      autoApproach.frameCam = false;
    }
    player.yaw -= dx * 0.0046;
    player.pitch = THREE.MathUtils.clamp(player.pitch - dy * 0.0038, -0.78, 0.72);
    return;
  }

  // Hover highlight on 3D characters, Character Forge Machine & Website Portals
  if (!streamer || ui.hasOpenOverlay()) return;
  ndc.x = (e.clientX / window.innerWidth) * 2 - 1;
  ndc.y = -(e.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(ndc, camera);
  const targets = [
    ...streamer.getRaycastTargets(),
    ...forgeMachine.getRaycastTargets(),
    ...portalGrove.getRaycastTargets(),
  ];
  const hits = raycaster.intersectObjects(targets, false);
  if (hits.length > 0) {
    const obj = hits[0].object;
    if (obj.userData && obj.userData.isForgeMachine) {
      streamer.setHovered(null);
      portalGrove.setHovered(null);
      forgeMachine.setHovered(true);
      canvas.style.cursor = 'pointer';
    } else if (obj.userData && obj.userData.portalId) {
      streamer.setHovered(null);
      forgeMachine.setHovered(false);
      portalGrove.setHovered(obj.userData.portalId);
      canvas.style.cursor = 'pointer';
    } else {
      forgeMachine.setHovered(false);
      portalGrove.setHovered(null);
      const ag = streamer.findAgentFromObject(obj);
      streamer.setHovered(ag ? ag.meta.id : null);
      canvas.style.cursor = 'pointer';
    }
  } else {
    streamer.setHovered(null);
    forgeMachine.setHovered(false);
    portalGrove.setHovered(null);
    canvas.style.cursor = 'grab';
  }
});

canvas.addEventListener('pointerup', (e) => {
  if (!isDragging) return;
  isDragging = false;
  if (canvas.hasPointerCapture(e.pointerId)) {
    canvas.releasePointerCapture(e.pointerId);
  }
  // Treat short tap/click as walk-up & interact (characters, Forge Machine, or Website Portals!)
  if (dragMoved < 8 && streamer && !ui.hasOpenOverlay()) {
    ndc.x = (e.clientX / window.innerWidth) * 2 - 1;
    ndc.y = -(e.clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    const targets = [
      ...streamer.getRaycastTargets(),
      ...forgeMachine.getRaycastTargets(),
      ...portalGrove.getRaycastTargets(),
    ];
    const hits = raycaster.intersectObjects(targets, false);
    if (hits.length > 0) {
      const obj = hits[0].object;
      if (obj.userData && obj.userData.isForgeMachine) {
        approachAndOpenForge();
      } else if (obj.userData && obj.userData.portalId) {
        const portal = portalGrove.getPortalById(obj.userData.portalId);
        if (portal) approachAndInspectPortal(portal);
      } else {
        const ag = streamer.findAgentFromObject(obj);
        if (ag) {
          approachAndInspect(ag.meta.id, true);
        }
      }
    }
  }
});

canvas.addEventListener(
  'wheel',
  (e) => {
    if (ui.hasOpenOverlay()) return;
    player.camOffsetY = THREE.MathUtils.clamp(player.camOffsetY + e.deltaY * 0.0025, 0, 3.6);
  },
  { passive: true }
);

// Dual-Joystick Phone Controls (Left = Camera, Right = Movement)
// Uses Pointer Events so both joysticks work with multi-touch AND desktop mouse drag.
const btnPhone = document.getElementById('btn-phone');
const touchLayer = document.getElementById('touch-controls');
const joyCamZone = document.getElementById('joy-cam-zone');
const joyCamKnob = document.getElementById('joy-cam-knob');
const joyMoveZone = document.getElementById('joy-move-zone');
const joyMoveKnob = document.getElementById('joy-move-knob');
const btnJumpTouch = document.getElementById('tbtn-jump');

function bindVirtualJoystick(zoneEl, knobEl, onStart = null) {
  const state = { active: false, pointerId: null, dx: 0, dy: 0, cx: 0, cy: 0 };
  const maxR = 40;

  const updateFromEvent = (e) => {
    const rx = e.clientX - state.cx;
    const ry = e.clientY - state.cy;
    const d = Math.hypot(rx, ry);
    const s = d > maxR ? maxR / d : 1;
    state.dx = (rx * s) / maxR;
    state.dy = (ry * s) / maxR;
    knobEl.style.transform = `translate(${rx * s}px, ${ry * s}px)`;
  };

  const reset = (e) => {
    if (e && state.pointerId !== null && e.pointerId !== state.pointerId) return;
    if (state.pointerId !== null && zoneEl.hasPointerCapture(state.pointerId)) {
      try {
        zoneEl.releasePointerCapture(state.pointerId);
      } catch {}
    }
    state.active = false;
    state.pointerId = null;
    state.dx = 0;
    state.dy = 0;
    knobEl.style.transform = 'translate(0px, 0px)';
  };

  zoneEl.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    e.preventDefault();
    const rect = zoneEl.getBoundingClientRect();
    state.active = true;
    state.pointerId = e.pointerId;
    state.cx = rect.left + rect.width / 2;
    state.cy = rect.top + rect.height / 2;
    zoneEl.setPointerCapture(e.pointerId);
    if (onStart) onStart();
    updateFromEvent(e);
  });

  zoneEl.addEventListener('pointermove', (e) => {
    if (!state.active || e.pointerId !== state.pointerId) return;
    e.stopPropagation();
    e.preventDefault();
    updateFromEvent(e);
  });

  zoneEl.addEventListener('pointerup', (e) => {
    e.stopPropagation();
    reset(e);
  });
  zoneEl.addEventListener('pointercancel', (e) => {
    e.stopPropagation();
    reset(e);
  });

  return state;
}

const camJoy = bindVirtualJoystick(joyCamZone, joyCamKnob, () => {
  if (autoApproach) autoApproach.frameCam = false;
});
const moveJoy = bindVirtualJoystick(joyMoveZone, joyMoveKnob, () => {
  autoApproach = null;
});

btnJumpTouch.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  e.preventDefault();
  if (player.grounded) {
    player.velY = 6.2;
    player.grounded = false;
  }
});

let phoneControlsOpen = false;
function setPhoneControlsOpen(on, announce = false) {
  phoneControlsOpen = Boolean(on);
  touchLayer.classList.toggle('hidden', !phoneControlsOpen);
  document.body.classList.toggle('phone-controls-open', phoneControlsOpen);
  if (btnPhone) {
    btnPhone.classList.toggle('active', phoneControlsOpen);
    btnPhone.setAttribute('aria-pressed', String(phoneControlsOpen));
  }
  if (announce) {
    ui.showToast(phoneControlsOpen ? 'Phone controls enabled' : 'Phone controls hidden');
  }
}

setPhoneControlsOpen(isTouchDevice, false);
if (btnPhone) {
  btnPhone.addEventListener('click', () => {
    setPhoneControlsOpen(!phoneControlsOpen, true);
  });
}

// Resize handling
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------------------------------------------------------------------------
// Player Locomotion, Arrow-Key Camera & Smooth Click-to-Approach
// ---------------------------------------------------------------------------
function updatePlayer(dt) {
  let bob = 0;

  // Arrow keys & Left joystick control camera rotation smoothly (independent of movement)
  if (!ui.hasOpenOverlay()) {
    const yawSpeed = 1.9;
    const pitchSpeed = 1.35;
    let camTurned = false;
    if (keys.has('ArrowLeft')) {
      player.yaw += yawSpeed * dt;
      camTurned = true;
    }
    if (keys.has('ArrowRight')) {
      player.yaw -= yawSpeed * dt;
      camTurned = true;
    }
    if (keys.has('ArrowUp')) {
      player.pitch = THREE.MathUtils.clamp(player.pitch + pitchSpeed * dt, -0.78, 0.72);
      camTurned = true;
    }
    if (keys.has('ArrowDown')) {
      player.pitch = THREE.MathUtils.clamp(player.pitch - pitchSpeed * dt, -0.78, 0.72);
      camTurned = true;
    }
    if (camJoy.active) {
      player.yaw -= camJoy.dx * 2.15 * dt;
      player.pitch = THREE.MathUtils.clamp(player.pitch - camJoy.dy * 1.45 * dt, -0.78, 0.72);
      camTurned = true;
    }
    if (camTurned && autoApproach) {
      autoApproach.frameCam = false;
    }
  }

  // Smooth click-to-approach glide
  if (autoApproach) {
    autoApproach.t = Math.min(1, autoApproach.t + dt / autoApproach.duration);
    const e = easeInOutCubic(autoApproach.t);

    player.pos.x = THREE.MathUtils.lerp(autoApproach.startPos.x, autoApproach.endPos.x, e);
    player.pos.z = THREE.MathUtils.lerp(autoApproach.startPos.z, autoApproach.endPos.z, e);
    const groundY = Math.max(WATER_Y - 0.15, getWalkableHeight(player.pos.x, player.pos.z));
    player.pos.y = groundY;
    player.grounded = true;
    player.velY = 0;
    bob = Math.sin(autoApproach.t * Math.PI * 5) * 0.032;

    if (autoApproach.frameCam && (autoApproach.agent || autoApproach.isForge || autoApproach.isPortal)) {
      const tgt = (autoApproach.isForge || autoApproach.isPortal) ? autoApproach.targetPos : autoApproach.agent.pos;
      const lookYaw = Math.atan2(player.pos.x - tgt.x, player.pos.z - tgt.z);
      const isDesktop = window.innerWidth > 820;
      const yawOff = autoApproach.isForge ? 0.24 : autoApproach.isPortal ? 0.22 : 0.21;
      const targetYaw = lookYaw - (autoApproach.openPanel && isDesktop ? yawOff : 0);
      const targetPitch = (autoApproach.isForge || autoApproach.isPortal)
        ? (isDesktop ? 0.04 : 0.12)
        : (autoApproach.openPanel && !isDesktop ? 0.08 : -0.08);
      const diff = normalizeAngleDiff(targetYaw - player.yaw);
      player.yaw += diff * Math.min(1, dt * 6.5);
      player.pitch += (targetPitch - player.pitch) * Math.min(1, dt * 6.5);
    }

    if (autoApproach.t >= 1) {
      if (autoApproach.frameCam && (autoApproach.agent || autoApproach.isForge || autoApproach.isPortal)) {
        const tgt = (autoApproach.isForge || autoApproach.isPortal) ? autoApproach.targetPos : autoApproach.agent.pos;
        const lookYaw = Math.atan2(player.pos.x - tgt.x, player.pos.z - tgt.z);
        const isDesktop = window.innerWidth > 820;
        const yawOff = autoApproach.isForge ? 0.24 : autoApproach.isPortal ? 0.22 : 0.21;
        const targetYaw = lookYaw - (autoApproach.openPanel && isDesktop ? yawOff : 0);
        const targetPitch = (autoApproach.isForge || autoApproach.isPortal)
          ? (isDesktop ? 0.04 : 0.12)
          : (autoApproach.openPanel && !isDesktop ? 0.08 : -0.08);
        player.yaw = targetYaw;
        player.pitch = targetPitch;
      }
      autoApproach = null;
    }
  } else {
    // Manual WASD-only movement relative to camera yaw
    let forward = 0;
    let right = 0;

    if (!ui.hasOpenOverlay()) {
      if (keys.has('KeyW')) forward += 1;
      if (keys.has('KeyS')) forward -= 1;
      if (keys.has('KeyD')) right += 1;
      if (keys.has('KeyA')) right -= 1;

      if (moveJoy.active) {
        forward -= moveJoy.dy;
        right += moveJoy.dx;
      }
    }

    const len = Math.hypot(forward, right);
    if (len > 0.01) {
      forward /= Math.max(1, len);
      right /= Math.max(1, len);
      const sprinting = keys.has('ShiftLeft') || keys.has('ShiftRight');
      const speed = sprinting ? 11.2 : 5.4;

      const sinY = Math.sin(player.yaw);
      const cosY = Math.cos(player.yaw);
      const mx = (-sinY * forward + cosY * right) * speed * dt;
      const mz = (-cosY * forward - sinY * right) * speed * dt;

      const nx = player.pos.x + mx;
      const nz = player.pos.z + mz;
      // Keep player inside valley basin rim
      if (Math.hypot(nx, nz) < 252) {
        player.pos.x = nx;
        player.pos.z = nz;
      }
      if (player.grounded) {
        bob = Math.sin(clockElapsed * (sprinting ? 13 : 8.5)) * 0.045;
      }
    }

    // Vertical ground clamping + jump physics (supports wading shallow brook edge)
    const groundY = Math.max(WATER_Y - 0.15, getWalkableHeight(player.pos.x, player.pos.z));
    if (!player.grounded || player.pos.y > groundY + 0.04) {
      player.velY -= 16.5 * dt;
      player.pos.y += player.velY * dt;
      if (player.pos.y <= groundY) {
        player.pos.y = groundY;
        player.velY = 0;
        player.grounded = true;
      }
    } else {
      player.pos.y += (groundY - player.pos.y) * Math.min(1, dt * 16);
      player.velY = 0;
    }

    // If user walks far away from an inspected character or forge, close side panel smoothly
    if (ui.isInspectorOpen && ui.currentAgent) {
      const d = Math.hypot(
        ui.currentAgent.pos.x - player.pos.x,
        ui.currentAgent.pos.z - player.pos.z
      );
      if (d > 9.5) {
        ui.closeInspector();
      }
    }
    if (forgeUI.isOpen) {
      const fd = Math.hypot(FORGE_POS.x - player.pos.x, FORGE_POS.z - player.pos.z);
      if (fd > 10.5) {
        forgeUI.close();
      }
    }
    if (ui.isPortalOpen && ui.currentPortal) {
      const pd = Math.hypot(ui.currentPortal.pos.x - player.pos.x, ui.currentPortal.pos.z - player.pos.z);
      if (pd > 9.5) {
        ui.closePortal();
      }
    }
  }

  // Update camera position & orientation
  const pullBack = player.camOffsetY * 1.15;
  camera.position.set(
    player.pos.x + Math.sin(player.yaw) * pullBack,
    player.pos.y + player.eyeHeight + player.camOffsetY + bob,
    player.pos.z + Math.cos(player.yaw) * pullBack
  );

  const euler = new THREE.Euler(player.pitch, player.yaw, 0, 'YXZ');
  camera.quaternion.setFromEuler(euler);
}

// ---------------------------------------------------------------------------
// Load Library Manifest & Launch
// ---------------------------------------------------------------------------
async function init() {
  try {
    loadStatus.textContent = 'Reading valley catalog…';
    const res = await fetch('./data/models.json', { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status} loading data/models.json`);
    const catalog = await res.json();
    const models = Array.isArray(catalog.models) ? catalog.models : [];

    if (catalog.libraryUrl) {
      ui.libraryBaseUrl = catalog.libraryUrl.replace(/\/+$/, '');
    }

    streamer = new StreamingLibraryManager(scene, models, isTouchDevice, (stats) => {
      ui.updateStats(stats);
    });

    // Expose read-only debug handle for inspection
    window.__THREE_LIBRARY__ = {
      player,
      streamer,
      scene,
      ui,
      forgeMachine,
      forgeUI,
      portalGrove,
      getStats: () => streamer.getStats(),
      approachAndInspect,
      approachAndOpenForge,
      approachAndInspectPortal,
      teleportToModel: (id, openAfter = false) => approachAndInspect(id, openAfter, false),
    };

    // Deep-link support: #model=<id>
    const hashMatch = window.location.hash.match(/^#model=([a-zA-Z0-9_-]+)$/);
    if (hashMatch && streamer.getAgentById(hashMatch[1])) {
      approachAndInspect(hashMatch[1], true, true);
    } else {
      streamer.forceStreamingSweep(player.pos);
    }

    loadingOverlay.classList.add('fade-out');
    setTimeout(() => loadingOverlay.remove(), 650);
  } catch (err) {
    console.error('[3D Library Init Error]', err);
    loadStatus.textContent = `Could not load valley catalog: ${err.message}`;
  }
}

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;
  clockElapsed += dt;

  updatePlayer(dt);
  valley.updateWorld(dt, clockElapsed, player.pos);
  audio.update(dt);

  nearForge = forgeMachine.update(dt, clockElapsed, player.pos);
  const portalRes = portalGrove.update(dt, clockElapsed, player.pos);
  nearestPortal = portalRes.nearest;

  // Walk straight into any glowing archway to teleport after a brief spawn grace period
  if (portalRes.entered && clockElapsed > 2.0 && !autoApproach && !warping) {
    warpToPortal(portalRes.entered);
  }

  if (streamer) {
    nearestAgent = streamer.update(dt, clockElapsed, player.pos);
    const forgeDist = Math.hypot(FORGE_POS.x - player.pos.x, FORGE_POS.z - player.pos.z);
    ui.updateInteractPrompt(
      nearestAgent,
      nearForge ? { dist: forgeDist } : null,
      forgeUI.isOpen,
      nearestPortal
    );
    ui.updateZone(getDistrictName(player.pos.x, player.pos.z));
    ui.renderMinimap(
      player.pos,
      player.yaw,
      streamer.getAllAgents(),
      streamer.LOAD_RADIUS,
      FORGE_POS,
      portalGrove.getPortalPositions()
    );
    ui.tick(dt);
  }

  renderer.render(scene, camera);
}

init();
requestAnimationFrame(animate);
