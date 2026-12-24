// ============================================================================
// 3D Library — Wild Green Heaven Valley (Main Entry & Explorer Controller)
// ============================================================================

import * as THREE from 'three';
import { buildHeavenValley } from './world.js';
import { getWalkableHeight, getDistrictName, WATER_Y } from './terrain.js';
import { StreamingLibraryManager } from './streaming.js';
import { ValleyAudio } from './audio.js';
import { LibraryUI } from './ui.js';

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

// Player Explorer State (starts at Sanctuary Clearing looking north into the sunlit meadow)
const player = {
  pos: new THREE.Vector3(0, getWalkableHeight(0, 0), 2.5),
  velY: 0,
  grounded: true,
  eyeHeight: 1.72,
  camOffsetY: 0.0, // Scroll wheel zooms between first-person (0) and scenic float (+3.2m)
  yaw: 0.0,        // 0 looks along -Z straight toward the models
  pitch: -0.05,
};

let streamer = null;
let nearestAgent = null;
let clockElapsed = 0;
let lastTime = performance.now();

// UI Orchestrator
const ui = new LibraryUI({
  getAgents: () => (streamer ? streamer.getAllAgents() : []),
  getAgentById: (id) => (streamer ? streamer.getAgentById(id) : null),
  getDistrict: (ag) => (streamer ? streamer.getAgentDistrict(ag) : ag.home.district),
  onInteractNearest: () => {
    if (nearestAgent) {
      audio.playChime();
      ui.openInspector(nearestAgent);
    }
  },
  onInspectorChange: (id) => {
    if (streamer) streamer.setInspected(id);
  },
  onTeleportTo: (id) => teleportToModel(id, false),
  onToggleAudio: () => audio.toggle(),
});

function teleportToModel(id, openAfter = false) {
  if (!streamer) return;
  const ag = streamer.getAgentById(id);
  if (!ag) return;

  // Place player 4.4m in front of the character facing them directly
  const frontX = ag.pos.x + Math.sin(ag.yaw) * 4.4;
  const frontZ = ag.pos.z + Math.cos(ag.yaw) * 4.4;
  player.pos.set(frontX, getWalkableHeight(frontX, frontZ), frontZ);
  player.velY = 0;
  player.grounded = true;
  player.yaw = Math.atan2(player.pos.x - ag.pos.x, player.pos.z - ag.pos.z);
  player.pitch = -0.04;

  // Immediately trigger GTA proximity streaming at the destination
  streamer.forceStreamingSweep(player.pos);
  audio.playChime();
  ui.showToast(`Arrived near ${ag.meta.name}`);

  if (openAfter) {
    ui.openInspector(ag);
  }
}

// ---------------------------------------------------------------------------
// Input Handling (WASD / Arrows, Shift Sprint, Space Jump, Drag Look, Raycast Click)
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
  if (e.code === 'KeyE') {
    if (ui.isInspectorOpen) {
      ui.closeInspector();
    } else if (nearestAgent && !ui.isBookOpen) {
      audio.playChime();
      ui.openInspector(nearestAgent);
    }
    return;
  }

  if (ui.hasOpenOverlay()) return;

  keys.add(e.code);
  if (e.code === 'Space' && player.grounded) {
    player.velY = 6.2;
    player.grounded = false;
    e.preventDefault();
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
});

window.addEventListener('blur', () => keys.clear());

// Pointer Look & Click-to-Inspect (no mandatory pointer lock!)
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
    player.yaw -= dx * 0.0046;
    player.pitch = THREE.MathUtils.clamp(player.pitch - dy * 0.0038, -0.78, 0.72);
    return;
  }

  // Hover highlight on 3D models
  if (!streamer || ui.hasOpenOverlay()) return;
  ndc.x = (e.clientX / window.innerWidth) * 2 - 1;
  ndc.y = -(e.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects(streamer.getRaycastTargets(), false);
  if (hits.length > 0) {
    const ag = streamer.findAgentFromObject(hits[0].object);
    streamer.setHovered(ag ? ag.meta.id : null);
    canvas.style.cursor = 'pointer';
  } else {
    streamer.setHovered(null);
    canvas.style.cursor = 'grab';
  }
});

canvas.addEventListener('pointerup', (e) => {
  if (!isDragging) return;
  isDragging = false;
  if (canvas.hasPointerCapture(e.pointerId)) {
    canvas.releasePointerCapture(e.pointerId);
  }
  // Treat short tap/click as direct 3D model interaction!
  if (dragMoved < 8 && streamer && !ui.hasOpenOverlay()) {
    ndc.x = (e.clientX / window.innerWidth) * 2 - 1;
    ndc.y = -(e.clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(streamer.getRaycastTargets(), false);
    if (hits.length > 0) {
      const ag = streamer.findAgentFromObject(hits[0].object);
      if (ag) {
        audio.playChime();
        ui.openInspector(ag);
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

// Touch Joystick for Mobile Explorers
const touchLayer = document.getElementById('touch-controls');
const joyZone = document.getElementById('joy-zone');
const joyKnob = document.getElementById('joy-knob');
const btnJumpTouch = document.getElementById('tbtn-jump');
const joyState = { active: false, id: null, dx: 0, dy: 0, cx: 0, cy: 0 };

if (isTouchDevice) {
  touchLayer.classList.remove('hidden');
  joyZone.addEventListener(
    'touchstart',
    (e) => {
      const t = e.changedTouches[0];
      const rect = joyZone.getBoundingClientRect();
      joyState.active = true;
      joyState.id = t.identifier;
      joyState.cx = rect.left + rect.width / 2;
      joyState.cy = rect.top + rect.height / 2;
    },
    { passive: true }
  );
  joyZone.addEventListener(
    'touchmove',
    (e) => {
      if (!joyState.active) return;
      for (const t of e.changedTouches) {
        if (t.identifier !== joyState.id) continue;
        const maxR = 40;
        const rx = t.clientX - joyState.cx;
        const ry = t.clientY - joyState.cy;
        const d = Math.hypot(rx, ry);
        const s = d > maxR ? maxR / d : 1;
        joyState.dx = (rx * s) / maxR;
        joyState.dy = (ry * s) / maxR;
        joyKnob.style.transform = `translate(${rx * s}px, ${ry * s}px)`;
      }
    },
    { passive: true }
  );
  const endJoy = () => {
    joyState.active = false;
    joyState.dx = 0;
    joyState.dy = 0;
    joyKnob.style.transform = 'translate(0px, 0px)';
  };
  joyZone.addEventListener('touchend', endJoy, { passive: true });
  joyZone.addEventListener('touchcancel', endJoy, { passive: true });

  btnJumpTouch.addEventListener('touchstart', (e) => {
    e.preventDefault();
    if (player.grounded) {
      player.velY = 6.2;
      player.grounded = false;
    }
  });
}

// Resize handling
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------------------------------------------------------------------------
// Player Locomotion & Camera Update
// ---------------------------------------------------------------------------
function updatePlayer(dt) {
  let forward = 0;
  let right = 0;

  if (!ui.hasOpenOverlay()) {
    if (keys.has('KeyW') || keys.has('ArrowUp')) forward += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) forward -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) right += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) right -= 1;

    if (joyState.active) {
      forward -= joyState.dy;
      right += joyState.dx;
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
  }

  // Vertical ground clamping + jump physics (supports wading shallow brook edge!)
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

  // Update camera position & orientation
  const bob = len > 0.1 && player.grounded ? Math.sin(clockElapsed * (keys.has('ShiftLeft') ? 13 : 8.5)) * 0.045 : 0;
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
      getStats: () => streamer.getStats(),
      teleportToModel,
    };

    // Deep-link support: #model=<id>
    const hashMatch = window.location.hash.match(/^#model=([a-zA-Z0-9_-]+)$/);
    if (hashMatch && streamer.getAgentById(hashMatch[1])) {
      teleportToModel(hashMatch[1], true);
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

  if (streamer) {
    nearestAgent = streamer.update(dt, clockElapsed, player.pos);
    ui.updateInteractPrompt(nearestAgent);
    ui.updateZone(getDistrictName(player.pos.x, player.pos.z));
    ui.renderMinimap(player.pos, player.yaw, streamer.getAllAgents(), streamer.LOAD_RADIUS);
    ui.tick(dt);
  }

  renderer.render(scene, camera);
}

init();
requestAnimationFrame(animate);
