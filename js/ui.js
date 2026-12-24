// ============================================================================
// UI Manager: Inspector Modal, Book Catalog Drawer, Radar Minimap & Toasts
// ============================================================================

import { streamCenterX, streamHalfWidth } from './terrain.js?v=9';

function formatBytes(bytes) {
  if (!bytes || isNaN(bytes)) return '';
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(iso) {
  if (!iso) return 'Unknown';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export class LibraryUI {
  constructor(callbacks) {
    this.cb = callbacks;
    this.libraryBaseUrl = 'https://avalet.github.io/3d-library';
    this.toastTimer = null;
    this.isBookOpen = false;
    this.isInspectorOpen = false;
    this.currentAgent = null;
    this.bookRefreshTimer = 0;

    // Cache DOM elements
    this.zoneLabel = document.getElementById('zone-label');
    this.streamBadge = document.getElementById('stream-badge');
    this.bookCountBadge = document.getElementById('book-count');
    this.btnBook = document.getElementById('btn-book');
    this.btnAudio = document.getElementById('btn-audio');
    this.btnHelp = document.getElementById('btn-help');
    this.btnInteract = document.getElementById('btn-interact');
    this.toast = document.getElementById('toast');

    // Book Drawer
    this.bookDrawer = document.getElementById('book-drawer');
    this.bookClose = document.getElementById('book-close');
    this.bookSearch = document.getElementById('book-search');
    this.bookSort = document.getElementById('book-sort');
    this.bookList = document.getElementById('book-list');
    this.bookSubtitle = document.getElementById('book-subtitle');

    // Inspector Side Panel
    this.inspectorModal = document.getElementById('inspector-modal');
    this.inspectorClose = document.getElementById('inspector-close');
    this.insName = document.getElementById('ins-name');
    this.insAction = document.getElementById('ins-action');
    this.insDistrict = document.getElementById('ins-district');
    this.insMetaPills = document.getElementById('ins-meta-pills');
    this.insVideo = document.getElementById('ins-video');
    this.insVideoLink = document.getElementById('ins-video-link');
    this.insVideoCopy = document.getElementById('ins-video-copy');
    this.insOrigImg = document.getElementById('ins-orig-img');
    this.insOrigLink = document.getElementById('ins-orig-link');
    this.insDate = document.getElementById('ins-date');
    this.insIso = document.getElementById('ins-iso');
    this.insPaths = document.getElementById('ins-paths');
    this.insAgyPrompt = document.getElementById('ins-agy-prompt');
    this.insCopyPrompt = document.getElementById('ins-copy-prompt');
    this.insWalkTo = document.getElementById('ins-walk-to');

    // Help Modal
    this.helpModal = document.getElementById('help-modal');
    this.helpClose = document.getElementById('help-close');

    // Minimap
    this.minimapCanvas = document.getElementById('minimap');
    this.minimapCtx = this.minimapCanvas.getContext('2d');

    // Portal Panel
    this.portalPanel = document.getElementById('portal-panel');
    this.portalClose = document.getElementById('portal-close');
    this.portalTitle = document.getElementById('portal-title');
    this.portalSubtitle = document.getElementById('portal-subtitle');
    this.portalUrl = document.getElementById('portal-url');
    this.portalEnter = document.getElementById('portal-enter');
    this.portalNewTab = document.getElementById('portal-new-tab');
    this.portalBadge = document.getElementById('portal-badge');
    this.portalPreviewPill = document.getElementById('portal-preview-pill');
    this.isPortalOpen = false;
    this.currentPortal = null;

    this._bindEvents();
  }

  _bindEvents() {
    this.btnBook.addEventListener('click', () => this.toggleBook());
    this.bookClose.addEventListener('click', () => this.closeBook());
    this.bookSearch.addEventListener('input', () => this.renderBookList());
    this.bookSort.addEventListener('change', () => this.renderBookList());

    this.inspectorClose.addEventListener('click', () => this.closeInspector());

    this.btnInteract.addEventListener('click', () => {
      if (this.cb.onInteractNearest) this.cb.onInteractNearest();
    });

    this.btnAudio.addEventListener('click', () => {
      if (this.cb.onToggleAudio) {
        const on = this.cb.onToggleAudio();
        this.btnAudio.classList.toggle('active', on);
        this.btnAudio.setAttribute('aria-pressed', String(on));
        this.btnAudio.title = on ? 'Mute Valley Ambience' : 'Play Valley Ambience';
        this.btnAudio.querySelector('.icon-on').classList.toggle('hidden', !on);
        this.btnAudio.querySelector('.icon-off').classList.toggle('hidden', on);
      }
    });

    this.btnHelp.addEventListener('click', () => {
      this.helpModal.classList.toggle('hidden');
    });
    this.helpClose.addEventListener('click', () => {
      this.helpModal.classList.add('hidden');
    });
    this.helpModal.addEventListener('click', (e) => {
      if (e.target === this.helpModal) this.helpModal.classList.add('hidden');
    });

    this.insCopyPrompt.addEventListener('click', () => {
      if (this.currentAgent) this.copyText(this.currentAgent.meta.agyPrompt, 'AGY prompt copied!');
    });

    this.insVideoCopy.addEventListener('click', () => {
      if (this.currentAgent) {
        const url = `${this.libraryBaseUrl}/${this.currentAgent.meta.webPaths.video}`;
        this.copyText(url, 'Video link copied!');
      }
    });

    this.insWalkTo.addEventListener('click', () => {
      if (this.currentAgent && this.cb.onApproachAndInspect) {
        this.cb.onApproachAndInspect(this.currentAgent.meta.id, true);
      }
    });

    if (this.portalClose) {
      this.portalClose.addEventListener('click', () => this.closePortal());
    }
    if (this.portalEnter) {
      this.portalEnter.addEventListener('click', () => {
        if (this.currentPortal && this.cb.onWarpPortal) {
          this.cb.onWarpPortal(this.currentPortal);
        }
      });
    }
  }

  hasOpenOverlay() {
    return this.isBookOpen || !this.helpModal.classList.contains('hidden');
  }

  closeAllOverlays() {
    this.closeInspector();
    this.closeBook();
    this.closePortal();
    if (this.cb.onCloseForge) this.cb.onCloseForge();
    this.helpModal.classList.add('hidden');
  }

  openPortal(portal, isPreviewLive = false) {
    if (!portal || !this.portalPanel) return;
    this.closeBook();
    this.closeInspector();
    if (this.cb.onCloseForge) this.cb.onCloseForge();
    this.currentPortal = portal;
    this.isPortalOpen = true;
    const m = portal.meta;
    this.portalTitle.textContent = m.name;
    this.portalSubtitle.textContent = m.subtitle;
    this.portalUrl.textContent = m.url;
    this.portalNewTab.href = m.url;
    this.portalBadge.style.borderColor = m.accent;
    this.portalBadge.style.color = m.accent;
    if (this.portalPreviewPill) {
      this.portalPreviewPill.classList.toggle('hidden', !isPreviewLive);
    }
    this.portalPanel.classList.remove('hidden');
    if (this.cb.onPortalChange) this.cb.onPortalChange(m.id);
  }

  setPortalPreviewState(isPreviewLive) {
    if (this.portalPreviewPill) {
      this.portalPreviewPill.classList.toggle('hidden', !isPreviewLive);
    }
  }

  closePortal() {
    if (!this.isPortalOpen || !this.portalPanel) return;
    this.isPortalOpen = false;
    this.currentPortal = null;
    this.portalPanel.classList.add('hidden');
    if (this.cb.onPortalChange) this.cb.onPortalChange(null);
  }

  updateStats(stats) {
    this.bookCountBadge.textContent = String(stats.total);
    this.streamBadge.textContent = `Loaded ${stats.loaded} / ${stats.total}${stats.loading > 0 ? ` (+${stats.loading})` : ''}`;
    if (this.bookSubtitle) {
      this.bookSubtitle.textContent = `${stats.total} models in valley • ${stats.loaded} streamed nearby`;
    }
  }

  updateZone(name) {
    if (this.zoneLabel.textContent !== name) {
      this.zoneLabel.textContent = name;
    }
  }

  updateInteractPrompt(nearestAgent, nearForge = null, isForgeOpen = false, nearestPortal = null) {
    if (this.isInspectorOpen || isForgeOpen || this.isPortalOpen) {
      this.btnInteract.classList.add('hidden');
      return;
    }
    const candidates = [];
    if (nearestAgent) candidates.push({ dist: nearestAgent.distanceToPlayer, text: `E  Inspect ${nearestAgent.meta.name}` });
    if (nearForge) candidates.push({ dist: nearForge.dist, text: 'E  Open Character Forge' });
    if (nearestPortal) candidates.push({ dist: nearestPortal.distanceToPlayer, text: `E  Enter ${nearestPortal.meta.name}` });
    if (candidates.length === 0) {
      this.btnInteract.classList.add('hidden');
      return;
    }
    candidates.sort((a, b) => a.dist - b.dist);
    this.btnInteract.textContent = candidates[0].text;
    this.btnInteract.classList.remove('hidden');
  }

  showToast(msg) {
    this.toast.textContent = msg;
    this.toast.classList.remove('hidden');
    this.toast.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.toast.classList.remove('show');
      setTimeout(() => this.toast.classList.add('hidden'), 260);
    }, 2400);
  }

  async copyText(text, successMsg = 'Copied to clipboard!') {
    try {
      await navigator.clipboard.writeText(text);
      this.showToast(successMsg);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        this.showToast(successMsg);
      } catch {
        this.showToast('Copy failed — select manually');
      }
      document.body.removeChild(ta);
    }
  }

  // -------------------------------------------------------------------------
  // Book Drawer (Quick-Scrollable Model Compendium)
  // -------------------------------------------------------------------------
  toggleBook() {
    if (this.isBookOpen) this.closeBook();
    else this.openBook();
  }

  openBook() {
    this.closeInspector();
    this.closePortal();
    if (this.cb.onCloseForge) this.cb.onCloseForge();
    this.isBookOpen = true;
    this.bookDrawer.classList.add('open');
    this.bookDrawer.setAttribute('aria-hidden', 'false');
    this.renderBookList();
    setTimeout(() => this.bookSearch.focus(), 180);
  }

  closeBook() {
    this.isBookOpen = false;
    this.bookDrawer.classList.remove('open');
    this.bookDrawer.setAttribute('aria-hidden', 'true');
  }

  renderBookList() {
    if (!this.cb.getAgents) return;
    const query = (this.bookSearch.value || '').trim().toLowerCase();
    const sortBy = this.bookSort.value;
    let items = [...this.cb.getAgents()];

    if (query) {
      items = items.filter((ag) => {
        const m = ag.meta;
        const hay = `${m.name} ${m.action} ${m.createdAt} ${(m.tags || []).join(' ')} ${ag.home.district}`.toLowerCase();
        return hay.includes(query);
      });
    }

    if (sortBy === 'newest') {
      items.sort((a, b) => new Date(b.meta.createdAt) - new Date(a.meta.createdAt));
    } else if (sortBy === 'nearest') {
      items.sort((a, b) => a.distanceToPlayer - b.distanceToPlayer);
    } else if (sortBy === 'name') {
      items.sort((a, b) => a.meta.name.localeCompare(b.meta.name));
    }

    if (items.length === 0) {
      this.bookList.innerHTML = `<div class="book-empty">No 3D models match "<strong>${escapeHtml(query)}</strong>".</div>`;
      return;
    }

    this.bookList.innerHTML = items
      .map((ag) => {
        const m = ag.meta;
        const dist = isFinite(ag.distanceToPlayer) ? `${Math.round(ag.distanceToPlayer)}m` : '—';
        const isLoaded = ag.streamState === 'loaded';
        const badgeClass = isLoaded ? 'status-loaded' : 'status-distant';
        const badgeText = isLoaded ? `${dist} • Loaded` : `${dist} • Distant`;
        const thumb = m.webPaths.originalImage || m.webPaths.preview || '';

        return `
          <article class="book-card" data-id="${escapeHtml(m.id)}">
            <img class="book-thumb" src="${escapeHtml(thumb)}" alt="${escapeHtml(m.name)}" />
            <div class="book-card-body">
              <div class="book-card-top">
                <h3 class="book-card-name">${escapeHtml(m.name)}</h3>
                <span class="status-pill ${badgeClass}">${escapeHtml(badgeText)}</span>
              </div>
              <div class="book-card-meta">
                <span>${escapeHtml(m.action)}</span>
                <span>•</span>
                <span>${escapeHtml(formatDate(m.createdAt))}</span>
              </div>
              <div class="book-card-actions">
                <button class="chip-btn primary" data-act="inspect" data-id="${escapeHtml(m.id)}">Inspect</button>
                <button class="chip-btn" data-act="walk" data-id="${escapeHtml(m.id)}">Walk To</button>
                <button class="chip-btn" data-act="copy" data-id="${escapeHtml(m.id)}">Copy AGY</button>
              </div>
            </div>
          </article>
        `;
      })
      .join('');

    this.bookList.querySelectorAll('button[data-act]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const act = btn.dataset.act;
        const id = btn.dataset.id;
        const ag = this.cb.getAgentById(id);
        if (!ag) return;
        if (act === 'inspect') {
          this.closeBook();
          if (this.cb.onApproachAndInspect) this.cb.onApproachAndInspect(id, true);
          else this.openInspector(ag);
        } else if (act === 'walk') {
          this.closeBook();
          if (this.cb.onApproachAndInspect) this.cb.onApproachAndInspect(id, false);
          else if (this.cb.onTeleportTo) this.cb.onTeleportTo(id);
        } else if (act === 'copy') {
          this.copyText(ag.meta.agyPrompt, `Copied AGY prompt for ${ag.meta.name}`);
        }
      });
    });

    this.bookList.querySelectorAll('.book-card').forEach((card) => {
      card.addEventListener('click', () => {
        const id = card.dataset.id;
        const ag = this.cb.getAgentById(id);
        if (ag) {
          this.closeBook();
          if (this.cb.onApproachAndInspect) this.cb.onApproachAndInspect(id, true);
          else this.openInspector(ag);
        }
      });
    });
  }

  tick(dt) {
    if (this.isBookOpen) {
      this.bookRefreshTimer -= dt;
      if (this.bookRefreshTimer <= 0) {
        this.bookRefreshTimer = 0.85;
        // Update live distance badges without resetting scroll position
        this.bookList.querySelectorAll('.book-card').forEach((card) => {
          const ag = this.cb.getAgentById(card.dataset.id);
          if (!ag) return;
          const pill = card.querySelector('.status-pill');
          if (!pill) return;
          const dist = isFinite(ag.distanceToPlayer) ? `${Math.round(ag.distanceToPlayer)}m` : '—';
          const isLoaded = ag.streamState === 'loaded';
          pill.className = `status-pill ${isLoaded ? 'status-loaded' : 'status-distant'}`;
          pill.textContent = isLoaded ? `${dist} • Loaded` : `${dist} • Distant`;
        });
      }
    }
  }

  // -------------------------------------------------------------------------
  // Interactive 3D Model Inspector Modal
  // -------------------------------------------------------------------------
  openInspector(ag) {
    if (!ag) return;
    this.closeBook();
    this.closePortal();
    if (this.cb.onCloseForge) this.cb.onCloseForge();
    this.currentAgent = ag;
    this.isInspectorOpen = true;
    const m = ag.meta;

    this.insName.textContent = m.name;
    this.insAction.textContent = m.action || 'Autonomous Explorer';
    this.insDistrict.textContent = this.cb.getDistrict ? this.cb.getDistrict(ag) : ag.home.district;

    const pills = [];
    if (m.fileSizeBytes) pills.push(formatBytes(m.fileSizeBytes));
    if (m.polyCount) pills.push(`${m.polyCount.toLocaleString()} polys`);
    pills.push(ag.streamState === 'loaded' ? 'Streamed Live' : 'Distant Sector');
    this.insMetaPills.innerHTML = pills.map((p) => `<span class="meta-pill">${escapeHtml(p)}</span>`).join('');

    // Video player + direct link
    const videoUrl = m.webPaths.video;
    const fullVideoUrl = `${this.libraryBaseUrl}/${videoUrl}`;
    this.insVideo.src = videoUrl;
    this.insVideo.poster = m.webPaths.preview || m.webPaths.originalImage || '';
    this.insVideo.load();
    this.insVideo.play().catch(() => {});
    this.insVideoLink.href = fullVideoUrl;

    // Original source photo
    const origUrl = m.webPaths.originalImage;
    this.insOrigImg.src = origUrl;
    this.insOrigImg.alt = `${m.name} original reference photo`;
    this.insOrigLink.href = origUrl;

    // Creation Date
    this.insDate.textContent = formatDate(m.createdAt);
    this.insIso.textContent = m.createdAt || '';

    // File Locations (local + hosted)
    const lp = m.localPaths || {};
    const pathRows = [
      ['Local GLB', lp.glb],
      ['Local Blend', lp.blend],
      ['Local Video', lp.video],
      ['Hosted GLB', `${this.libraryBaseUrl}/${m.webPaths.glb}`],
    ].filter(([, val]) => Boolean(val));

    this.insPaths.innerHTML = pathRows
      .map(
        ([label, val], idx) => `
        <div class="path-row">
          <div class="path-meta">
            <span class="path-label">${escapeHtml(label)}</span>
            <code class="path-val" title="${escapeHtml(val)}">${escapeHtml(val)}</code>
          </div>
          <button class="path-copy-btn" data-pidx="${idx}">Copy</button>
        </div>
      `
      )
      .join('');

    this.insPaths.querySelectorAll('.path-copy-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [label, val] = pathRows[Number(btn.dataset.pidx)];
        this.copyText(val, `${label} path copied!`);
      });
    });

    // AGY Prompt snippet
    this.insAgyPrompt.value = m.agyPrompt || '';

    // Update URL hash for easy deep linking
    if (window.location.hash !== `#model=${m.id}`) {
      history.replaceState(null, '', `#model=${m.id}`);
    }

    this.inspectorModal.classList.remove('hidden');
    if (this.cb.onInspectorChange) this.cb.onInspectorChange(m.id);
    this.updateInteractPrompt(null);
  }

  closeInspector() {
    if (!this.isInspectorOpen) return;
    this.isInspectorOpen = false;
    this.currentAgent = null;
    this.insVideo.pause();
    this.inspectorModal.classList.add('hidden');
    if (window.location.hash.startsWith('#model=')) {
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    if (this.cb.onInspectorChange) this.cb.onInspectorChange(null);
  }

  // -------------------------------------------------------------------------
  // GTA-Style Circular Valley Radar Minimap
  // -------------------------------------------------------------------------
  renderMinimap(playerPos, camYaw, agents, loadRadius, forgePos = null, portalPositions = null, arenaInfo = null) {
    const ctx = this.minimapCtx;
    const w = this.minimapCanvas.width;
    const h = this.minimapCanvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const R = w * 0.46;
    const radarRange = 88; // meters radius shown on radar

    ctx.clearRect(0, 0, w, h);

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.clip();

    // Lush deep valley radar background
    const bg = ctx.createRadialGradient(cx, cy, 4, cx, cy, R);
    bg.addColorStop(0, '#2a5a3a');
    bg.addColorStop(1, '#142c1e');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle concentric distance rings
    ctx.strokeStyle = 'rgba(205, 240, 200, 0.14)';
    ctx.lineWidth = 1;
    for (const frac of [0.33, 0.66]) {
      ctx.beginPath();
      ctx.arc(cx, cy, R * frac, 0, Math.PI * 2);
      ctx.stroke();
    }

    // GTA Streaming Radius Ring (dashed emerald halo)
    const streamR = Math.min(R, (loadRadius / radarRange) * R);
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(130, 235, 165, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(cx, cy, streamR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    const toRadar = (wx, wz) => ({
      x: cx + ((wx - playerPos.x) / radarRange) * R,
      y: cy + ((wz - playerPos.z) / radarRange) * R,
    });

    // Winding Brook curve on minimap
    ctx.beginPath();
    for (let dz = -radarRange; dz <= radarRange; dz += 6) {
      const wz = playerPos.z + dz;
      const sx = streamCenterX(wz);
      const pt = toRadar(sx, wz);
      if (dz === -radarRange) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    }
    ctx.strokeStyle = 'rgba(92, 198, 224, 0.52)';
    ctx.lineWidth = Math.max(3, (streamHalfWidth(playerPos.z) * 2 / radarRange) * R);
    ctx.lineCap = 'round';
    ctx.stroke();

    // Central Sanctuary dot
    const sanc = toRadar(0, 0);
    ctx.strokeStyle = 'rgba(240, 222, 175, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(sanc.x, sanc.y, 4.5, 0, Math.PI * 2);
    ctx.stroke();

    // Character Forge diamond icon (glowing cyan-gold)
    if (forgePos) {
      const fp = toRadar(forgePos.x, forgePos.z);
      ctx.save();
      ctx.translate(fp.x, fp.y);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#56f5cc';
      ctx.fillRect(-4.2, -4.2, 8.4, 8.4);
      ctx.strokeStyle = '#f2cf6c';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-4.2, -4.2, 8.4, 8.4);
      ctx.restore();
    }

    // Website Portal Crescent dots
    if (Array.isArray(portalPositions)) {
      for (const p of portalPositions) {
        const pp = toRadar(p.x, p.z);
        ctx.fillStyle = p.accent || '#b78cff';
        ctx.beginPath();
        ctx.arc(pp.x, pp.y, 2.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(15, 25, 28, 0.85)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    // Paintball Arena rectangle & active bot blips
    if (arenaInfo && arenaInfo.bounds) {
      const b = arenaInfo.bounds;
      const tl = toRadar(b.minX, b.minZ);
      const br = toRadar(b.maxX, b.maxZ);
      ctx.fillStyle = 'rgba(255, 123, 44, 0.24)';
      ctx.strokeStyle = 'rgba(255, 148, 72, 0.85)';
      ctx.lineWidth = 1.5;
      ctx.fillRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
      ctx.strokeRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);

      if (Array.isArray(arenaInfo.bots)) {
        for (const bot of arenaInfo.bots) {
          const bp = toRadar(bot.x, bot.z);
          ctx.fillStyle = bot.tagged ? 'rgba(170, 178, 176, 0.7)' : '#ff6f22';
          ctx.beginPath();
          ctx.arc(bp.x, bp.y, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Model blips (emerald = loaded live, golden ring = distant/unloaded clamped to rim)
    for (const ag of agents) {
      const dx = ag.pos.x - playerPos.x;
      const dz = ag.pos.z - playerPos.z;
      const dist = Math.hypot(dx, dz);
      const clampedDist = Math.min(dist, radarRange * 0.92);
      const angle = Math.atan2(dz, dx);
      const px = cx + Math.cos(angle) * ((clampedDist / radarRange) * R);
      const py = cy + Math.sin(angle) * ((clampedDist / radarRange) * R);

      if (ag.streamState === 'loaded') {
        ctx.fillStyle = '#7dffb2';
        ctx.beginPath();
        ctx.arc(px, py, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0f2818';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      } else {
        ctx.fillStyle = '#f6d165';
        ctx.beginPath();
        ctx.arc(px, py, dist > radarRange ? 3.2 : 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Player heading wedge (looks toward -Z rotated by camYaw)
    const lookX = -Math.sin(camYaw);
    const lookZ = -Math.cos(camYaw);
    const heading = Math.atan2(lookZ, lookX);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(heading + Math.PI / 2);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -7.5);
    ctx.lineTo(5.2, 5.5);
    ctx.lineTo(0, 2.5);
    ctx.lineTo(-5.2, 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.restore();

    // Outer metallic-gold glass ring
    ctx.strokeStyle = 'rgba(242, 218, 150, 0.58)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.stroke();
  }
}
