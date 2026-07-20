/**
 * UVUnwrapPanel — Properties panel for the UV texture coordinate editor.
 */
class UVUnwrapPanel {
  constructor(container) {
    this.container = container;
    this.tool = null;
    this.render();

    this._onUVSelected = (data) => this._refreshProperties(data.faceId);
    this._onUVChanged = (data) => this._updateValues(data);
  }

  setToolInstance(tool) {
    this.tool = tool;
    if (this.tool) {
      this.tool.subscribe('uv-selected', this._onUVSelected);
      this.tool.subscribe('uv-changed', this._onUVChanged);
    }
  }

  render() {
    if (!this.container) return;

    this.container.innerHTML = `
      <div style="display: flex; flex-direction: column; gap: 6px; padding: 2px 0;">

        <!-- UV MAP PROPERTIES -->
        <div class="tp-card">
          <div class="tp-card-head">UV COORDINATES</div>
          <div class="tp-card-body" id="uv-values-area">
            <div class="tp-empty-state">Select a face fill on canvas to view UV map details</div>
          </div>
        </div>

        <!-- UV ADJUSTMENTS -->
        <div class="tp-card" id="uv-adjust-card" style="display: none;">
          <div class="tp-card-head">UV TRANSFORM</div>
          <div class="tp-card-body">
            <div class="tp-row">
              <label>Scale</label>
              <div class="tp-slider-group">
                <input type="range" class="tp-range" id="uv-scale" min="10" max="400" value="100" style="width: 80px;">
                <span id="uv-scale-val" class="tp-val">100%</span>
              </div>
            </div>
            <div class="tp-row">
              <label>Rotation</label>
              <div class="tp-slider-group">
                <input type="range" class="tp-range" id="uv-rot" min="0" max="360" value="0" style="width: 80px;">
                <span id="uv-rot-val" class="tp-val">0°</span>
              </div>
            </div>
          </div>
        </div>

        <!-- USAGE INFO -->
        <div class="tp-card">
          <div class="tp-card-body" style="padding: 6px 10px;">
            <div style="font-size: 9.5px; color: var(--text-muted); line-height: 1.5;">
              <strong>Click and drag</strong> on any face fill to offset its mapped 2D texture projection coordinates.
            </div>
          </div>
        </div>

      </div>
    `;

    this._bindEvents();
  }

  _bindEvents() {
    const scale = document.getElementById('uv-scale');
    const scaleVal = document.getElementById('uv-scale-val');
    const rot = document.getElementById('uv-rot');
    const rotVal = document.getElementById('uv-rot-val');

    if (scale) {
      scale.addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        if (scaleVal) scaleVal.textContent = val + '%';
        if (this.tool && this.tool._activeFace) {
          this.tool._activeFace.setAttribute('data-uv-scale', String(val / 100));
        }
      });
    }

    if (rot) {
      rot.addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        if (rotVal) rotVal.textContent = val + '°';
        if (this.tool && this.tool._activeFace) {
          this.tool._activeFace.setAttribute('data-uv-rotation', String(val));
        }
      });
    }
  }

  _refreshProperties(faceId) {
    const area = document.getElementById('uv-values-area');
    const adjust = document.getElementById('uv-adjust-card');
    if (!area) return;

    const face = document.getElementById(faceId);
    if (!face) {
      area.innerHTML = '<div class="tp-empty-state">Select a face fill on canvas to view UV map details</div>';
      if (adjust) adjust.style.display = 'none';
      return;
    }

    if (adjust) adjust.style.display = '';

    const u = parseFloat(face.getAttribute('data-uv-offset-x') || '0').toFixed(1);
    const v = parseFloat(face.getAttribute('data-uv-offset-y') || '0').toFixed(1);

    area.innerHTML = `
      <div class="tp-row">
        <label>Face ID</label>
        <span style="font-size: 11px; font-family: monospace; color: var(--text-main); font-weight: 600;">${faceId}</span>
      </div>
      <div class="tp-row">
        <label>U Coordinate</label>
        <span id="uv-u-coord" style="font-size: 11px; font-family: monospace; color: var(--text-main); font-weight: 600;">${u}</span>
      </div>
      <div class="tp-row">
        <label>V Coordinate</label>
        <span id="uv-v-coord" style="font-size: 11px; font-family: monospace; color: var(--text-main); font-weight: 600;">${v}</span>
      </div>
    `;

    // Sync transform sliders
    const scale = document.getElementById('uv-scale');
    const scaleVal = document.getElementById('uv-scale-val');
    const rot = document.getElementById('uv-rot');
    const rotVal = document.getElementById('uv-rot-val');

    if (scale && scaleVal) {
      const s = Math.round(parseFloat(face.getAttribute('data-uv-scale') || '1') * 100);
      scale.value = s;
      scaleVal.textContent = s + '%';
    }

    if (rot && rotVal) {
      const r = parseInt(face.getAttribute('data-uv-rotation') || '0', 10);
      rot.value = r;
      rotVal.textContent = r + '°';
    }
  }

  _updateValues(data) {
    const u = document.getElementById('uv-u-coord');
    const v = document.getElementById('uv-v-coord');
    if (u) u.textContent = data.u;
    if (v) v.textContent = data.v;
  }

  destroy() {
    if (this.container) this.container.innerHTML = '';
  }
}

window.UVUnwrapPanel = UVUnwrapPanel;
