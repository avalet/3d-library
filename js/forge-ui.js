// ============================================================================
// Hybrid Character Forge Panel Controller
// Supports 3 seamless modes:
//   1. Local PC Bridge (http://127.0.0.1:48321) — instant upload to your PC
//   2. Phone / GitHub Queue — commits photo + job.json using browser-local PAT
//   3. Copy Prompt — zero-setup fallback for pasting straight into AGY
// ============================================================================

const BRIDGE_BASE = 'http://127.0.0.1:48321';
const GITHUB_REPO = 'avalet/3d-library';
const TOKEN_KEY = 'forge_gh_token';

const ACTION_OPTIONS = [
  { id: 'random', label: 'Random Action (Surprise Me!)' },
  { id: 'disco_dance', label: 'Disco Fever Groove' },
  { id: 'karate_kata', label: 'Karate Master Kata' },
  { id: 'victory_star_jump', label: 'Victory Star-Jump' },
  { id: 'smooth_spin_bow', label: 'Smooth Spin & Bow' },
  { id: 'orchestra_conductor', label: 'Symphony Conductor' },
  { id: 'salsa_groove', label: 'Energetic Salsa Groove' },
  { id: 'superhero_powerup', label: 'Superhero Power Pose' },
  { id: 'yoga_tree_pose', label: 'Zen Tree Pose' },
  { id: 'air_guitar_solo', label: 'Air Guitar Solo' },
  { id: 'wave_and_twirl', label: 'Cheerful Wave & Twirl' },
];

function slugify(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'character';
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function arrayBufferToBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

async function compressImageFile(file, maxDim = 1280, quality = 0.9) {
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read image file'));
    reader.readAsDataURL(file);
  });

  // Resize large photos gently via offscreen canvas for fast local/mobile uploads
  const img = await new Promise((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Invalid image file'));
    el.src = dataUrl;
  });

  let { width, height } = img;
  if (width > maxDim || height > maxDim) {
    const s = maxDim / Math.max(width, height);
    width = Math.max(1, Math.round(width * s));
    height = Math.max(1, Math.round(height * s));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, width, height);

  const jpegUrl = canvas.toDataURL('image/jpeg', quality);
  return {
    dataUrl: jpegUrl,
    base64: jpegUrl.replace(/^data:image\/jpeg;base64,/, ''),
    width,
    height,
    filename: `${slugify(file.name.replace(/\.[^.]+$/, ''))}.jpg`,
  };
}

export class ForgePanelUI {
  constructor(callbacks) {
    this.cb = callbacks;
    this.isOpen = false;
    this.mode = 'local'; // local | github | prompt
    this.bridgeOnline = false;
    this.selectedImage = null; // { dataUrl, base64, filename, width, height }
    this.jobs = [];
    this.submitting = false;
    this.pollTimer = null;

    // Cache DOM elements
    this.panel = document.getElementById('forge-panel');
    this.btnClose = document.getElementById('forge-close');
    this.statusPill = document.getElementById('forge-status-pill');
    this.tabs = Array.from(document.querySelectorAll('.forge-tab'));
    this.dropzone = document.getElementById('forge-dropzone');
    this.fileInput = document.getElementById('forge-file-input');
    this.dropEmpty = document.getElementById('forge-drop-empty');
    this.previewImg = document.getElementById('forge-preview-img');
    this.clearImgBtn = document.getElementById('forge-clear-img');
    this.nameInput = document.getElementById('forge-name');
    this.actionSelect = document.getElementById('forge-action');
    this.sectionLocal = document.getElementById('forge-mode-local');
    this.sectionGithub = document.getElementById('forge-mode-github');
    this.sectionPrompt = document.getElementById('forge-mode-prompt');
    this.tokenInput = document.getElementById('forge-gh-token');
    this.btnSaveToken = document.getElementById('forge-save-token');
    this.btnForgetToken = document.getElementById('forge-forget-token');
    this.tokenStatus = document.getElementById('forge-token-status');
    this.promptTextarea = document.getElementById('forge-prompt-text');
    this.btnSubmit = document.getElementById('forge-submit');
    this.jobsList = document.getElementById('forge-jobs-list');
    this.btnRefreshJobs = document.getElementById('forge-refresh-jobs');

    this._populateActions();
    this._loadSavedToken();
    this._bindEvents();
    this._updatePromptPreview();
    this.probeBridge(true);
  }

  _populateActions() {
    this.actionSelect.innerHTML = ACTION_OPTIONS.map(
      (a) => `<option value="${escapeHtml(a.id)}">${escapeHtml(a.label)}</option>`
    ).join('');
  }

  _loadSavedToken() {
    const saved = localStorage.getItem(TOKEN_KEY) || '';
    if (saved) {
      this.tokenInput.value = saved;
      this.tokenStatus.textContent = 'Token saved in this browser only.';
      this.btnForgetToken.classList.remove('hidden');
    } else {
      this.tokenStatus.textContent = 'Paste a fine-grained GitHub PAT with Contents: Read & Write on avalet/3d-library.';
      this.btnForgetToken.classList.add('hidden');
    }
  }

  _bindEvents() {
    this.btnClose.addEventListener('click', () => this.close());

    this.tabs.forEach((tab) => {
      tab.addEventListener('click', () => this.setMode(tab.dataset.mode));
    });

    // Dropzone click & drag-drop
    this.dropzone.addEventListener('click', (e) => {
      if (e.target === this.clearImgBtn) return;
      this.fileInput.click();
    });
    this.dropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      this.dropzone.classList.add('dragover');
    });
    this.dropzone.addEventListener('dragleave', () => {
      this.dropzone.classList.remove('dragover');
    });
    this.dropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      this.dropzone.classList.remove('dragover');
      const file = e.dataTransfer?.files?.[0];
      if (file) this._handleFile(file);
    });
    this.fileInput.addEventListener('change', () => {
      const file = this.fileInput.files?.[0];
      if (file) this._handleFile(file);
    });
    this.clearImgBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.selectedImage = null;
      this.fileInput.value = '';
      this.previewImg.src = '';
      this.previewImg.classList.add('hidden');
      this.clearImgBtn.classList.add('hidden');
      this.dropEmpty.classList.remove('hidden');
      this._updatePromptPreview();
    });

    this.nameInput.addEventListener('input', () => this._updatePromptPreview());
    this.actionSelect.addEventListener('change', () => this._updatePromptPreview());

    this.btnSaveToken.addEventListener('click', () => {
      const t = (this.tokenInput.value || '').trim();
      if (!t) {
        this._toast('Paste a GitHub token first');
        return;
      }
      localStorage.setItem(TOKEN_KEY, t);
      this._loadSavedToken();
      this._updateStatusPill();
      this._toast('GitHub token saved locally');
    });
    this.btnForgetToken.addEventListener('click', () => {
      localStorage.removeItem(TOKEN_KEY);
      this.tokenInput.value = '';
      this._loadSavedToken();
      this._updateStatusPill();
      this._toast('Saved token removed');
    });

    this.btnSubmit.addEventListener('click', () => this._submit());
    this.btnRefreshJobs.addEventListener('click', () => this.refreshAll(true));
  }

  _toast(msg) {
    if (this.cb.onToast) this.cb.onToast(msg);
  }

  async _handleFile(file) {
    if (!file.type.startsWith('image/')) {
      this._toast('Please choose an image file (JPG, PNG, WebP)');
      return;
    }
    try {
      this.selectedImage = await compressImageFile(file);
      this.previewImg.src = this.selectedImage.dataUrl;
      this.previewImg.classList.remove('hidden');
      this.clearImgBtn.classList.remove('hidden');
      this.dropEmpty.classList.add('hidden');
      if (!this.nameInput.value.trim()) {
        const nice = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
        if (nice && nice.length <= 36) this.nameInput.value = nice.replace(/\b\w/g, (c) => c.toUpperCase());
      }
      this._updatePromptPreview();
      this._toast(`Photo ready (${this.selectedImage.width}×${this.selectedImage.height})`);
    } catch (err) {
      this._toast(err.message || 'Could not load photo');
    }
  }

  setMode(mode) {
    this.mode = mode;
    this.tabs.forEach((t) => {
      const active = t.dataset.mode === mode;
      t.classList.toggle('active', active);
      t.setAttribute('aria-selected', String(active));
    });
    this.sectionLocal.classList.toggle('hidden', mode !== 'local');
    this.sectionGithub.classList.toggle('hidden', mode !== 'github');
    this.sectionPrompt.classList.toggle('hidden', mode !== 'prompt');

    if (mode === 'local') {
      this.btnSubmit.textContent = 'Forge 3D Character (Local PC)';
    } else if (mode === 'github') {
      this.btnSubmit.textContent = 'Queue on Phone / GitHub';
    } else {
      this.btnSubmit.textContent = 'Copy /image-to-3d Prompt';
    }
    this._updatePromptPreview();
  }

  _updatePromptPreview() {
    const name = this.nameInput.value.trim() || 'My Character';
    const slug = slugify(name);
    const actionId = this.actionSelect.value || 'random';
    const actionLabel = ACTION_OPTIONS.find((a) => a.id === actionId)?.label || 'Random Action';
    const fileNote = this.selectedImage ? this.selectedImage.filename : '<attach your photo here>';

    this.promptTextarea.value =
      `/image-to-3d\n` +
      `Create a rigged 3D character named "${name}" from the attached photo (${fileNote}).\n` +
      `- Random action video: ${actionId === 'random' ? 'pick any random action' : `${actionLabel} (${actionId})`}\n` +
      `- Save outputs in C:\\Users\\user\\.gemini\\antigravity\\scratch\\forge_${slug}\n` +
      `- Publish automatically to https://avalet.github.io/3d-library/#model=${slug}`;
  }

  _updateStatusPill() {
    const hasToken = Boolean(localStorage.getItem(TOKEN_KEY));
    if (this.bridgeOnline) {
      this.statusPill.className = 'bridge-pill online';
      this.statusPill.textContent = 'Local PC Online';
    } else if (hasToken) {
      this.statusPill.className = 'bridge-pill remote';
      this.statusPill.textContent = 'Remote Queue Ready';
    } else {
      this.statusPill.className = 'bridge-pill offline';
      this.statusPill.textContent = 'Bridge Offline';
    }
  }

  async probeBridge(autoPickMode = false) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 1600);
      const res = await fetch(`${BRIDGE_BASE}/health`, { signal: ctrl.signal });
      clearTimeout(timer);
      this.bridgeOnline = res.ok;
    } catch {
      this.bridgeOnline = false;
    }
    this._updateStatusPill();

    if (autoPickMode) {
      if (this.bridgeOnline) this.setMode('local');
      else if (localStorage.getItem(TOKEN_KEY)) this.setMode('github');
      else this.setMode('local');
    }
  }

  async open() {
    if (this.isOpen) return;
    this.isOpen = true;
    this.panel.classList.remove('hidden');
    if (this.cb.onOpenChange) this.cb.onOpenChange(true);
    await this.probeBridge(true);
    this.refreshAll(false);
    clearInterval(this.pollTimer);
    this.pollTimer = setInterval(() => this.refreshAll(false), 15000);
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.panel.classList.add('hidden');
    clearInterval(this.pollTimer);
    this.pollTimer = null;
    if (this.cb.onOpenChange) this.cb.onOpenChange(false);
  }

  async refreshAll(showFeedback = false) {
    let anyActive = false;

    if (this.bridgeOnline) {
      try {
        const res = await fetch(`${BRIDGE_BASE}/api/jobs`, { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          this.jobs = Array.isArray(data.jobs) ? data.jobs : [];
          anyActive = this.jobs.some((j) => j.status === 'queued' || j.status === 'forging');
        }
      } catch {}
    }

    // Check models.json for newly published forged models so they walk right out into the valley!
    try {
      const res = await fetch(`./data/models.json?t=${Date.now()}`, { cache: 'no-store' });
      if (res.ok) {
        const catalog = await res.json();
        const models = Array.isArray(catalog.models) ? catalog.models : [];
        let added = 0;
        if (this.cb.onModelsCatalogUpdate) {
          added = this.cb.onModelsCatalogUpdate(models);
        }
        if (showFeedback && added > 0) {
          this._toast(`${added} new character${added > 1 ? 's' : ''} arrived!`);
        } else if (showFeedback) {
          this._toast('Forge status refreshed');
        }
      }
    } catch {}

    if (this.cb.onForgingActiveChange) {
      this.cb.onForgingActiveChange(anyActive);
    }
    this._renderJobs();
  }

  _renderJobs() {
    if (!this.jobs || this.jobs.length === 0) {
      this.jobsList.innerHTML = `<div class="jobs-empty">No recent forge jobs yet. Upload a photo above to create a new character!</div>`;
      return;
    }

    this.jobsList.innerHTML = this.jobs
      .slice(0, 6)
      .map((j) => {
        const st = String(j.status || 'queued');
        const label =
          st === 'forging'
            ? 'Forging…'
            : st === 'completed'
            ? 'Ready'
            : st === 'failed'
            ? 'Failed'
            : 'Queued';
        return `
          <div class="job-row">
            <div class="job-meta">
              <strong>${escapeHtml(j.name || j.id)}</strong>
              <span>${escapeHtml(j.source === 'github' ? 'Phone / GitHub' : 'Local PC')} &bull; ${escapeHtml(j.action || 'random')}</span>
            </div>
            <span class="job-badge job-${escapeHtml(st)}">${escapeHtml(label)}</span>
          </div>
        `;
      })
      .join('');
  }

  async _submit() {
    if (this.submitting) return;
    const name = this.nameInput.value.trim();
    const action = this.actionSelect.value || 'random';

    if (this.mode === 'prompt') {
      this._updatePromptPreview();
      try {
        await navigator.clipboard.writeText(this.promptTextarea.value);
        this._toast('Copied /image-to-3d prompt!');
      } catch {
        this.promptTextarea.select();
        document.execCommand('copy');
        this._toast('Copied /image-to-3d prompt!');
      }
      return;
    }

    if (!this.selectedImage) {
      this._toast('Upload a photo first!');
      return;
    }
    if (!name) {
      this._toast('Give your character a name!');
      this.nameInput.focus();
      return;
    }

    this.submitting = true;
    const prevLabel = this.btnSubmit.textContent;
    this.btnSubmit.disabled = true;
    this.btnSubmit.textContent = 'Sending to Forge…';

    try {
      if (this.mode === 'local') {
        await this.probeBridge(false);
        if (!this.bridgeOnline) {
          throw new Error('Local bridge is offline. Start start_forge_bridge.cmd or use Phone / Copy Prompt.');
        }
        const res = await fetch(`${BRIDGE_BASE}/api/forge`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name,
            action,
            filename: this.selectedImage.filename,
            imageBase64: this.selectedImage.dataUrl,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          throw new Error(data.error || `HTTP ${res.status}`);
        }
        this.jobs.unshift(data.job);
        this._renderJobs();
        if (this.cb.onForgingActiveChange) this.cb.onForgingActiveChange(true);
        this._toast(`"${name}" sent to Character Forge!`);
      } else if (this.mode === 'github') {
        const token = (localStorage.getItem(TOKEN_KEY) || this.tokenInput.value || '').trim();
        if (!token) {
          throw new Error('Save a fine-grained GitHub token first.');
        }
        const slug = slugify(name);
        const now = new Date();
        const pad = (n) => String(n).padStart(2, '0');
        const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
        const jobId = `${stamp}-${slug}`;
        const basePath = `forge-queue/pending/${jobId}`;

        // 1. Upload photo.jpg
        const putPhoto = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/contents/${basePath}/photo.jpg`, {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/vnd.github+json',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            message: `Forge queue photo: ${name}`,
            content: this.selectedImage.base64,
          }),
        });
        if (!putPhoto.ok) {
          throw new Error(`GitHub photo upload failed (HTTP ${putPhoto.status})`);
        }

        // 2. Upload job.json
        const jobObj = {
          id: jobId,
          name,
          slug,
          action,
          photoFile: 'photo.jpg',
          createdAt: now.toISOString(),
          status: 'queued',
          source: 'github',
        };
        const jsonBytes = new TextEncoder().encode(JSON.stringify(jobObj, null, 2) + '\n');
        const putJob = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/contents/${basePath}/job.json`, {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/vnd.github+json',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            message: `Forge queue job: ${name}`,
            content: arrayBufferToBase64(jsonBytes),
          }),
        });
        if (!putJob.ok) {
          throw new Error(`GitHub job upload failed (HTTP ${putJob.status})`);
        }

        this.jobs.unshift(jobObj);
        this._renderJobs();
        if (this.cb.onForgingActiveChange) this.cb.onForgingActiveChange(true);
        this._toast(`"${name}" queued on GitHub!`);
      }
    } catch (err) {
      this._toast(err.message || 'Forge submission failed');
    } finally {
      this.submitting = false;
      this.btnSubmit.disabled = false;
      this.btnSubmit.textContent = prevLabel;
    }
  }
}
