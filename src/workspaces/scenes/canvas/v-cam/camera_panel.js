/**
 * CameraPanel — Properties panel for the Virtual Camera Tool.
 * Configures details: aspect ratios, zoom scales, scene cropping, centering.
 */
class CameraPanel {
  constructor(container) {
    this.container = container;
    this.tool = null;
    this.render();

    this._onCameraChanged = (bounds) => this._updateOutputs(bounds);
  }

  setToolInstance(tool) {
    this.tool = tool;
    if (this.tool) {
      this.tool.subscribe('camera-changed', this._onCameraChanged);
    }
  }

  render() {
    if (!this.container) return;

    this.container.innerHTML = `
      <div style="display: flex; flex-direction: column; gap: 6px; padding: 2px 0;">

        <!-- CAMERA ASPECT RATIO -->
        <div class="tp-card">
          <div class="tp-card-head">ASPECT RATIO</div>
          <div class="tp-card-body" style="padding: 4px 6px;">
            <div id="cam-aspect-group" style="display: grid; grid-template-columns: 1fr 1fr; gap: 3px;">
              <button class="tp-mode-btn active" data-aspect="free">Freeform</button>
              <button class="tp-mode-btn" data-aspect="16-9">16:9 HD</button>
              <button class="tp-mode-btn" data-aspect="1-1">1:1 Square</button>
              <button class="tp-mode-btn" data-aspect="4-3">4:3 Retro</button>
            </div>
          </div>
        </div>

        <!-- CAMERA RESOLUTION -->
        <div class="tp-card">
          <div class="tp-card-head">RESOLUTION</div>
          <div class="tp-card-body">
            <div class="tp-row">
              <label>Output Width</label>
              <input type="number" class="tp-num" id="cam-res-w" value="1920" step="10">
            </div>
            <div class="tp-row">
              <label>Output Height</label>
              <input type="number" class="tp-num" id="cam-res-h" value="1080" step="10">
            </div>
          </div>
        </div>

        <!-- CAMERA LIVE VIEWPORT DATA -->
        <div class="tp-card">
          <div class="tp-card-head">VIEWPORT FRAME</div>
          <div class="tp-card-body" id="cam-output-area">
            <div class="tp-empty-state">Draw camera frame on canvas</div>
          </div>
        </div>

        <!-- INSTRUCTIONS -->
        <div class="tp-card">
          <div class="tp-card-body" style="padding: 6px 10px;">
            <div style="font-size: 9.5px; color: var(--text-muted); line-height: 1.5;">
              <strong>Click and drag</strong> to define a camera crop zone.<br>
              <strong>Drag within green card</strong> to move camera viewport.<br>
              Use aspect ratios to lock layout framing.
            </div>
          </div>
        </div>

      </div>
    `;

    this._bindEvents();
  }

  _bindEvents() {
    // Aspect ratio locking
    const aspectBtns = document.getElementById('cam-aspect-group');
    if (aspectBtns) {
      aspectBtns.querySelectorAll('.tp-mode-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          aspectBtns.querySelectorAll('.tp-mode-btn').forEach(b => b.classList.remove('active'));
          btn.classList.add('active');

          const aspect = btn.dataset.aspect;
          if (window.AppState) window.AppState.set('camera:aspect-ratio', aspect);

          // Force apply aspect lock if we have a current rectangle on canvas
          this._applyAspectLock(aspect);
        });
      });
    }

    // Resolution change bindings
    const rw = document.getElementById('cam-res-w');
    const rh = document.getElementById('cam-res-h');

    const updateRes = () => {
      if (!window.AppState || !rw || !rh) return;
      window.AppState.set('camera:resolution', {
        width: parseInt(rw.value, 10),
        height: parseInt(rh.value, 10)
      });
    };

    if (rw) rw.addEventListener('input', updateRes);
    if (rh) rh.addEventListener('input', updateRes);
  }

  _applyAspectLock(aspect) {
    if (!this.tool || !this.tool._cameraRect) return;

    const rect = this.tool._cameraRect;
    const rx = parseFloat(rect.getAttribute('x'));
    const ry = parseFloat(rect.getAttribute('y'));
    let rw = parseFloat(rect.getAttribute('width'));
    let rh = parseFloat(rect.getAttribute('height'));

    if (aspect === '16-9') {
      rh = rw * (9 / 16);
    } else if (aspect === '1-1') {
      rh = rw;
    } else if (aspect === '4-3') {
      rh = rw * (3 / 4);
    }

    rect.setAttribute('height', rh);

    this.tool._saveCamera();
    this._updateOutputs({ x: rx, y: ry, width: rw, height: rh });
  }

  _updateOutputs(bounds) {
    const area = document.getElementById('cam-output-area');
    if (!area) return;

    area.innerHTML = `
      <div class="tp-row">
        <label>Origin</label>
        <span style="font-size: 11px; font-family: monospace; color: var(--text-main); font-weight: 600;">${bounds.x.toFixed(0)}, ${bounds.y.toFixed(0)}</span>
      </div>
      <div class="tp-row">
        <label>Size</label>
        <span style="font-size: 11px; font-family: monospace; color: var(--text-main); font-weight: 600;">${bounds.width.toFixed(0)} x ${bounds.height.toFixed(0)}</span>
      </div>
    `;

    // Try auto-updating resolution inputs matching aspect ratio
    const rw = document.getElementById('cam-res-w');
    const rh = document.getElementById('cam-res-h');
    const aspect = window.AppState?.get('camera:aspect-ratio') || 'free';

    if (rw && rh && aspect !== 'free') {
      const w = parseInt(rw.value, 10);
      if (aspect === '16-9') rh.value = Math.round(w * (9 / 16));
      else if (aspect === '1-1') rh.value = w;
      else if (aspect === '4-3') rh.value = Math.round(w * (3 / 4));
    }
  }

  destroy() {
    if (this.container) this.container.innerHTML = '';
  }
}

window.CameraPanel = CameraPanel;
