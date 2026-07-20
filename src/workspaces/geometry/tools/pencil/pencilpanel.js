/**
 * PencilPanel — Properties panel for the Pencil (Path Drawing) Tool.
 *
 * Configures drawing defaults:
 *   - Auto-Face Fill color & opacity (applied when path closes)
 *   - Default segment interpolation (Straight vs Smooth Catmull-Rom)
 */
class PencilPanel {
  constructor(container) {
    this.container = container;
    this.tool = null;
    this.render();
  }

  setToolInstance(tool) {
    this.tool = tool;
  }

  render() {
    if (!this.container) return;

    this.container.innerHTML = `
      <div style="display: flex; flex-direction: column; gap: 6px; padding: 2px 0;">

        <!-- DRAWING CONFIG -->
        <div class="tp-card">
          <div class="tp-card-head">DRAWING CONFIG</div>
          <div class="tp-card-body">
            <div class="tp-row">
              <label>Auto Node Count</label>
              <label class="tp-toggle">
                <input type="checkbox" id="pencil-auto-node-count" checked>
                <span class="tp-toggle-track"></span>
              </label>
            </div>
            <div class="tp-row" id="pencil-node-count-row" style="display: none;">
              <label>Node Count</label>
              <div class="tp-slider-group">
                <input type="range" class="tp-range" id="pencil-node-count" min="2" max="50" value="8" style="width: 80px;">
                <span id="pencil-node-count-val" class="tp-val">8</span>
              </div>
            </div>
            <div class="tp-row">
              <label>Evenness</label>
              <div class="tp-slider-group">
                <input type="range" class="tp-range" id="pencil-evenness" min="0" max="100" value="50" style="width: 80px;">
                <span id="pencil-evenness-val" class="tp-val">50%</span>
              </div>
            </div>
            <div class="tp-row">
              <label>Smoothness</label>
              <div class="tp-slider-group">
                <input type="range" class="tp-range" id="pencil-smoothness" min="0" max="100" value="50" style="width: 80px;">
                <span id="pencil-smoothness-val" class="tp-val">50%</span>
              </div>
            </div>
            <div class="tp-row">
              <label>Auto Face Fill</label>
              <label class="tp-toggle">
                <input type="checkbox" id="pencil-auto-fill" checked>
                <span class="tp-toggle-track"></span>
              </label>
            </div>
          </div>
        </div>

        <!-- STYLE PRESETS -->
        <div class="tp-card">
          <div class="tp-card-head">STYLE PRESETS</div>
          <div class="tp-card-body">
            <div class="tp-row">
              <label>Stroke Color</label>
              <input type="color" class="tp-color" id="pencil-stroke-color" value="#334155">
            </div>
            <div class="tp-row">
              <label>Fill Color</label>
              <input type="color" class="tp-color" id="pencil-fill-color" value="#3b82f6">
            </div>
            <div class="tp-row">
              <label>Fill Opacity</label>
              <div class="tp-slider-group">
                <input type="range" class="tp-range" id="pencil-fill-opacity" min="5" max="95" value="15" style="width: 80px;">
                <span id="pencil-fill-opacity-val" class="tp-val">15%</span>
              </div>
            </div>
          </div>
        </div>

        <!-- HINT CARD -->
        <div class="tp-card">
          <div class="tp-card-body" style="padding: 6px 10px;">
            <div style="font-size: 9.5px; color: var(--text-muted); line-height: 1.5;">
              <strong>Click and drag</strong> on canvas to draw a freehand stroke.<br>
              <strong>Release mouse/touch</strong> to generate nodes and spline curve automatically based on settings.
            </div>
          </div>
        </div>

      </div>
    `;

    this._bindEvents();
  }

  _bindEvents() {
    const autoNodeCount = document.getElementById('pencil-auto-node-count');
    const nodeCountRow = document.getElementById('pencil-node-count-row');
    if (autoNodeCount && window.AppState) {
      autoNodeCount.addEventListener('change', (e) => {
        const checked = e.target.checked;
        window.AppState.set('pencil:auto-node-count', checked);
        if (nodeCountRow) {
          nodeCountRow.style.display = checked ? 'none' : 'flex';
        }
      });
      // Set initial
      const saved = window.AppState.get('pencil:auto-node-count') !== false;
      autoNodeCount.checked = saved;
      if (nodeCountRow) {
        nodeCountRow.style.display = saved ? 'none' : 'flex';
      }
    }

    const nodeCount = document.getElementById('pencil-node-count');
    const nodeCountVal = document.getElementById('pencil-node-count-val');
    if (nodeCount && window.AppState) {
      nodeCount.addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        window.AppState.set('pencil:node-count', val);
        if (nodeCountVal) nodeCountVal.textContent = val;
      });
      // Set initial
      const saved = window.AppState.get('pencil:node-count') || 8;
      nodeCount.value = saved;
      if (nodeCountVal) nodeCountVal.textContent = saved;
    }

    const evenness = document.getElementById('pencil-evenness');
    const evennessVal = document.getElementById('pencil-evenness-val');
    if (evenness && window.AppState) {
      evenness.addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        window.AppState.set('pencil:evenness', val / 100);
        if (evennessVal) evennessVal.textContent = val + '%';
      });
      // Set initial
      const saved = window.AppState.get('pencil:evenness') !== undefined ? window.AppState.get('pencil:evenness') : 0.5;
      evenness.value = Math.round(saved * 100);
      if (evennessVal) evennessVal.textContent = Math.round(saved * 100) + '%';
    }

    const smoothness = document.getElementById('pencil-smoothness');
    const smoothnessVal = document.getElementById('pencil-smoothness-val');
    if (smoothness && window.AppState) {
      smoothness.addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        window.AppState.set('pencil:smoothness', val / 100);
        if (smoothnessVal) smoothnessVal.textContent = val + '%';
      });
      // Set initial
      const saved = window.AppState.get('pencil:smoothness') !== undefined ? window.AppState.get('pencil:smoothness') : 0.5;
      smoothness.value = Math.round(saved * 100);
      if (smoothnessVal) smoothnessVal.textContent = Math.round(saved * 100) + '%';
    }

    const autoFill = document.getElementById('pencil-auto-fill');
    if (autoFill && window.AppState) {
      autoFill.addEventListener('change', (e) => {
        window.AppState.set('pencil:auto-fill', e.target.checked);
      });
      autoFill.checked = window.AppState.get('pencil:auto-fill') !== false;
    }

    const fillOpacity = document.getElementById('pencil-fill-opacity');
    const fillOpacityVal = document.getElementById('pencil-fill-opacity-val');
    if (fillOpacity && window.AppState) {
      fillOpacity.addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        window.AppState.set('pencil:fill-opacity', val / 100);
        if (fillOpacityVal) fillOpacityVal.textContent = val + '%';
      });
      // Set initial
      const saved = window.AppState.get('pencil:fill-opacity') || 0.15;
      fillOpacity.value = Math.round(saved * 100);
      if (fillOpacityVal) fillOpacityVal.textContent = Math.round(saved * 100) + '%';
    }

    const strokeColor = document.getElementById('pencil-stroke-color');
    if (strokeColor && window.AppState) {
      strokeColor.addEventListener('input', (e) => {
        window.AppState.set('pencil:stroke-color', e.target.value);
      });
      strokeColor.value = window.AppState.get('pencil:stroke-color') || '#334155';
    }

    const fillColor = document.getElementById('pencil-fill-color');
    if (fillColor && window.AppState) {
      fillColor.addEventListener('input', (e) => {
        window.AppState.set('pencil:fill-color', e.target.value);
      });
      fillColor.value = window.AppState.get('pencil:fill-color') || '#3b82f6';
    }
  }

  destroy() {
    if (this.container) this.container.innerHTML = '';
  }
}

window.PencilPanel = PencilPanel;
