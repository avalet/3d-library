// ============================================================================
// Stylized Sunlit 3D Explorer Hand (Depth-Cleared First-Person Overlay Pass)
// Tracks cursor position & velocity smoothly with hover-point, click-reach,
// and friendly wave-back gestures.
// ============================================================================

import * as THREE from 'three';

function makeFinger(skinMat, jointRadius, seg1Len, seg2Len, curlBase = 0.25) {
  const basePivot = new THREE.Group();

  const knuckle = new THREE.Mesh(new THREE.SphereGeometry(jointRadius, 12, 10), skinMat);
  basePivot.add(knuckle);

  const seg1Geo = new THREE.CapsuleGeometry(jointRadius * 0.9, seg1Len, 6, 10);
  seg1Geo.translate(0, seg1Len * 0.5, 0);
  const seg1 = new THREE.Mesh(seg1Geo, skinMat);
  basePivot.add(seg1);

  const midPivot = new THREE.Group();
  midPivot.position.set(0, seg1Len, 0);
  midPivot.rotation.x = curlBase * 0.85;
  basePivot.add(midPivot);

  const midJoint = new THREE.Mesh(new THREE.SphereGeometry(jointRadius * 0.86, 10, 8), skinMat);
  midPivot.add(midJoint);

  const seg2Geo = new THREE.CapsuleGeometry(jointRadius * 0.78, seg2Len, 6, 10);
  seg2Geo.translate(0, seg2Len * 0.5, 0);
  const seg2 = new THREE.Mesh(seg2Geo, skinMat);
  midPivot.add(seg2);

  const tip = new THREE.Group();
  tip.position.set(0, seg2Len + jointRadius * 0.65, 0);
  midPivot.add(tip);

  basePivot.rotation.x = curlBase;

  return { basePivot, midPivot, tip, curlBase };
}

export class ExplorerHand {
  constructor(width, height) {
    this.handScene = new THREE.Scene();
    this.handCamera = new THREE.PerspectiveCamera(48, width / Math.max(1, height), 0.05, 10);
    this.handCamera.position.set(0, 0, 0);

    // Warm sunlit lighting matching Wild Green Heaven Valley
    const hemi = new THREE.HemisphereLight(0xcceeff, 0x5a7d4a, 1.0);
    this.handScene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff3d4, 1.8);
    sun.position.set(2.2, 3.0, 2.5);
    this.handScene.add(sun);

    const rim = new THREE.DirectionalLight(0xdbeeff, 0.5);
    rim.position.set(-2.5, 1.2, -1.5);
    this.handScene.add(rim);

    // Materials
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xf0c3a0,
      roughness: 0.72,
      metalness: 0.02,
    });
    const cuffMat = new THREE.MeshStandardMaterial({
      color: 0x224a31,
      roughness: 0.82,
      metalness: 0.05,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xe5c15f,
      roughness: 0.34,
      metalness: 0.55,
    });

    // Root -> Wrist Pivot
    this.handRoot = new THREE.Group();
    this.handRoot.position.set(0.22, -0.22, -0.68);
    this.handScene.add(this.handRoot);

    this.wristPivot = new THREE.Group();
    // Present palm angled slightly inward/forward so it reads clearly as player's right hand
    this.handRoot.add(this.wristPivot);

    // Forearm + deep forest explorer cuff + gold trim
    const armGeo = new THREE.CylinderGeometry(0.036, 0.044, 0.24, 16);
    armGeo.translate(0, -0.15, 0);
    const arm = new THREE.Mesh(armGeo, skinMat);
    arm.scale.set(1.06, 1.0, 0.82);
    this.wristPivot.add(arm);

    const cuffGeo = new THREE.CylinderGeometry(0.049, 0.056, 0.16, 18);
    cuffGeo.translate(0, -0.185, 0);
    const cuff = new THREE.Mesh(cuffGeo, cuffMat);
    cuff.scale.set(1.08, 1.0, 0.86);
    this.wristPivot.add(cuff);

    const trimGeo = new THREE.TorusGeometry(0.048, 0.005, 10, 24);
    trimGeo.rotateX(Math.PI / 2);
    const trim = new THREE.Mesh(trimGeo, goldMat);
    trim.scale.set(1.08, 1.0, 0.86);
    trim.position.set(0, -0.106, 0);
    this.wristPivot.add(trim);

    // Sculpted palm (soft flattened capsule/sphere blend)
    const palmGeo = new THREE.CapsuleGeometry(0.046, 0.038, 10, 16);
    const palm = new THREE.Mesh(palmGeo, skinMat);
    palm.scale.set(1.02, 1.06, 0.56);
    palm.position.set(0, 0.015, 0);
    this.wristPivot.add(palm);

    // Subtle thumb-side palm mound (thenar eminence)
    const mound = new THREE.Mesh(new THREE.SphereGeometry(0.030, 12, 10), skinMat);
    mound.scale.set(0.95, 1.15, 0.72);
    mound.position.set(-0.032, -0.008, 0.012);
    this.wristPivot.add(mound);

    // 4 articulated fingers (for a right hand facing away: index on left -X, pinky on right +X)
    this.fingers = {
      index: makeFinger(skinMat, 0.0115, 0.040, 0.034, 0.24),
      middle: makeFinger(skinMat, 0.0118, 0.046, 0.038, 0.28),
      ring: makeFinger(skinMat, 0.0110, 0.042, 0.034, 0.34),
      pinky: makeFinger(skinMat, 0.0095, 0.032, 0.026, 0.40),
    };

    this.fingers.index.basePivot.position.set(-0.034, 0.068, 0.002);
    this.fingers.index.basePivot.rotation.z = 0.09;

    this.fingers.middle.basePivot.position.set(-0.011, 0.074, 0.0);
    this.fingers.middle.basePivot.rotation.z = 0.02;

    this.fingers.ring.basePivot.position.set(0.012, 0.070, 0.001);
    this.fingers.ring.basePivot.rotation.z = -0.04;

    this.fingers.pinky.basePivot.position.set(0.033, 0.059, 0.004);
    this.fingers.pinky.basePivot.rotation.z = -0.11;

    for (const f of Object.values(this.fingers)) {
      this.wristPivot.add(f.basePivot);
    }

    // Thumb (on left -X side of right hand palm facing forward)
    this.thumb = makeFinger(skinMat, 0.0128, 0.034, 0.028, 0.22);
    this.thumb.basePivot.position.set(-0.046, 0.010, 0.014);
    this.thumb.basePivot.rotation.set(0.28, 0.35, 0.72);
    this.wristPivot.add(this.thumb.basePivot);

    // Subtle golden glow bead near index fingertip when hovering a clickable character
    this.glowMat = new THREE.MeshBasicMaterial({
      color: 0xfbe082,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    this.hoverGlow = new THREE.Mesh(new THREE.SphereGeometry(0.016, 12, 10), this.glowMat);
    this.fingers.index.tip.add(this.hoverGlow);

    // Cursor tracking & motion state
    this.targetNdcX = 0;
    this.targetNdcY = 0;
    this.smoothNdcX = 0;
    this.smoothNdcY = 0;
    this.prevSmoothX = 0;
    this.prevSmoothY = 0;
    this.tapTimer = 0;
    this.walkPhase = 0;
    this.curPos = this.handRoot.position.clone();
    this.curRot = new THREE.Euler(-0.32, 0.18, 0.06, 'XYZ');
    this.hoverFade = 0;
    this.greetFade = 0;
    this.bookFade = 0;
  }

  setCursor(ndcX, ndcY) {
    this.targetNdcX = Math.max(-1, Math.min(1, ndcX));
    this.targetNdcY = Math.max(-1, Math.min(1, ndcY));
  }

  triggerTap() {
    this.tapTimer = 0.26;
  }

  resize(width, height) {
    this.handCamera.aspect = width / Math.max(1, height);
    this.handCamera.updateProjectionMatrix();
  }

  update(dt, elapsed, state = {}) {
    const {
      isWalking = false,
      isSprinting = false,
      isHoveringModel = false,
      isGreeting = false,
      isDragging = false,
      isBookOpen = false,
    } = state;

    const damp = Math.min(1, dt * 11.5);
    this.prevSmoothX = this.smoothNdcX;
    this.prevSmoothY = this.smoothNdcY;
    this.smoothNdcX += (this.targetNdcX - this.smoothNdcX) * damp;
    this.smoothNdcY += (this.targetNdcY - this.smoothNdcY) * damp;

    const velX = (this.smoothNdcX - this.prevSmoothX) / Math.max(0.001, dt);
    const velY = (this.smoothNdcY - this.prevSmoothY) / Math.max(0.001, dt);
    const cursorSpeed = Math.hypot(velX, velY);

    if (this.tapTimer > 0) this.tapTimer = Math.max(0, this.tapTimer - dt);
    const tapPulse = this.tapTimer > 0 ? Math.sin((this.tapTimer / 0.26) * Math.PI) : 0;

    // Smooth mode fades
    this.hoverFade += ((isHoveringModel ? 1 : 0) - this.hoverFade) * Math.min(1, dt * 9);
    this.greetFade += ((isGreeting ? 1 : 0) - this.greetFade) * Math.min(1, dt * 6);
    this.bookFade += ((isBookOpen ? 1 : 0) - this.bookFade) * Math.min(1, dt * 8);

    // Subtle footstep bob when walking
    let bobX = 0;
    let bobY = Math.sin(elapsed * 2.1) * 0.006;
    if (isWalking) {
      const freq = isSprinting ? 12.5 : 8.2;
      this.walkPhase += dt * freq;
      bobX = Math.cos(this.walkPhase * 0.5) * 0.011;
      bobY = Math.abs(Math.sin(this.walkPhase)) * 0.016 - 0.008;
    }

    // Shift base resting X left during greeting so hand never overlaps right-side Inspector
    // Keep clamped comfortably inside the 48° FOV plane at z=-0.68 (half-h ≈ 0.303m)
    const baseX = THREE.MathUtils.lerp(0.14, -0.02, this.greetFade);
    const baseY = THREE.MathUtils.lerp(-0.14, -0.15, this.greetFade);
    const rangeX = THREE.MathUtils.lerp(0.22, 0.16, this.greetFade);
    const rangeY = THREE.MathUtils.lerp(0.14, 0.11, this.greetFade);

    const targetX = THREE.MathUtils.clamp(baseX + this.smoothNdcX * rangeX + bobX, -0.26, 0.28);
    const targetY = THREE.MathUtils.clamp(baseY + this.smoothNdcY * rangeY + bobY, -0.18, 0.12) - this.bookFade * 0.26 + this.hoverFade * 0.02;
    const targetZ = -0.68 - tapPulse * 0.10 - this.hoverFade * 0.03;

    this.curPos.x += (targetX - this.curPos.x) * Math.min(1, dt * 12);
    this.curPos.y += (targetY - this.curPos.y) * Math.min(1, dt * 12);
    this.curPos.z += (targetZ - this.curPos.z) * Math.min(1, dt * 14);
    this.handRoot.position.copy(this.curPos);

    // Friendly wave-back roll when greeting & cursor is relatively still
    const idleWave =
      this.greetFade *
      Math.max(0, 1 - cursorSpeed * 0.45) *
      Math.sin(elapsed * 6.4) *
      0.16;

    // Smooth wrist yaw, pitch & velocity banking roll
    const targetRotX =
      THREE.MathUtils.lerp(-0.32, -0.14, this.greetFade) +
      this.smoothNdcY * 0.28 -
      this.hoverFade * 0.28 -
      tapPulse * 0.22 +
      (isDragging ? -0.12 : 0);
    const targetRotY =
      THREE.MathUtils.lerp(0.18, 0.06, this.greetFade) -
      this.smoothNdcX * 0.42 +
      this.hoverFade * 0.08;
    const targetRotZ =
      0.06 -
      this.smoothNdcX * 0.14 +
      THREE.MathUtils.clamp(-velX * 0.045, -0.22, 0.22) +
      idleWave;

    const rDamp = Math.min(1, dt * 10);
    this.curRot.x += (targetRotX - this.curRot.x) * rDamp;
    this.curRot.y += (targetRotY - this.curRot.y) * rDamp;
    this.curRot.z += (targetRotZ - this.curRot.z) * rDamp;
    this.wristPivot.rotation.copy(this.curRot);

    // Finger articulation (default relaxed, hover point/interact, greet open wave)
    const breathe = Math.sin(elapsed * 2.3) * 0.03;

    const setCurl = (finger, baseVal, midScale = 0.85) => {
      finger.basePivot.rotation.x += (baseVal - finger.basePivot.rotation.x) * rDamp;
      finger.midPivot.rotation.x += (baseVal * midScale - finger.midPivot.rotation.x) * rDamp;
    };

    const idxTarget = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(0.24 + breathe, 0.06, this.greetFade),
      -0.06 - tapPulse * 0.25,
      this.hoverFade
    );
    const midTarget = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(0.28 + breathe, 0.08, this.greetFade),
      0.66,
      this.hoverFade
    );
    const ringTarget = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(0.34 + breathe, 0.10, this.greetFade),
      0.78,
      this.hoverFade
    );
    const pinkyTarget = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(0.40 + breathe, 0.12, this.greetFade),
      0.86,
      this.hoverFade
    );

    setCurl(this.fingers.index, idxTarget, 0.72);
    setCurl(this.fingers.middle, midTarget, 0.9);
    setCurl(this.fingers.ring, ringTarget, 0.95);
    setCurl(this.fingers.pinky, pinkyTarget, 0.98);

    // Subtle open-finger fan when waving back
    this.fingers.index.basePivot.rotation.z = THREE.MathUtils.lerp(0.09, 0.16, this.greetFade);
    this.fingers.ring.basePivot.rotation.z = THREE.MathUtils.lerp(-0.04, -0.10, this.greetFade);
    this.fingers.pinky.basePivot.rotation.z = THREE.MathUtils.lerp(-0.11, -0.20, this.greetFade);

    // Thumb tucks gently when pointing, opens when waving
    const thumbCurl = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(0.22, 0.06, this.greetFade),
      0.42,
      this.hoverFade
    );
    this.thumb.midPivot.rotation.x += (thumbCurl - this.thumb.midPivot.rotation.x) * rDamp;

    // Hover fingertip bead glow
    this.glowMat.opacity = this.hoverFade * (0.45 + Math.sin(elapsed * 7.5) * 0.18);
  }

  render(renderer) {
    renderer.clearDepth();
    renderer.render(this.handScene, this.handCamera);
  }
}
