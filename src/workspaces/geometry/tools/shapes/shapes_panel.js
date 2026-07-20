/**
 * ShapesPanel — Properties panel for the Shapes (Primitives generator) Tool.
 *
 * Configures details such as:
 *   - Primitive type (Rectangle, Circle, Ellipse, Regular Polygon, Star)
 *   - Star points / Polygon sides counts
 *   - Star inner radius ratios
 */
class ShapesPanel {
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

        <!-- PRIMITIVE TYPE -->
        <div class="tp-card">
          <div class="tp-card-head">SHAPE TYPE</div>
          <div class="tp-card-body" style="padding: 4px 6px;">
            <div id="shapes-type-group" style="display: grid; grid-template-columns: 1fr 1fr; gap: 3px;">
              <button class="tp-mode-btn active" data-type="rectangle" title="Rectangle">Rect</button>
              <button class="tp-mode-btn" data-type="circle" title="Circle">Circle</button>
              <button class="tp-mode-btn" data-type="ellipse" title="Ellipse">Ellipse</button>
              <button class="tp-mode-btn" data-type="polygon" title="Regular Polygon">Polygon</button>
              <button class="tp-mode-btn" data-type="star" title="Star">Star</button>
            </div>
          </div>
        </div>

        <!-- PARAMETERS -->
        <div class="tp-card" id="shapes-params-card" style="display: none;">
          <div class="tp-card-head">PARAMETERS</div>
          <div class="tp-card-body">
            <div class="tp-row" id="shapes-sides-row" style="display: none;">
              <label id="shapes-sides-label">Sides</label>
              <div class="tp-slider-group">
                <input type="range" class="tp-range" id="shapes-sides" min="3" max="24" value="5" style="width: 80px;">
                <span id="shapes-sides-val" class="tp-val">5</span>
              </div>
            </div>
            <div class="tp-row" id="shapes-star-row" style="display: none;">
              <label>Inner Radius</label>
              <div class="tp-slider-group">
                <input type="range" class="tp-range" id="shapes-star-ratio" min="10" max="90" value="40" style="width: 80px;">
                <span id="shapes-star-ratio-val" class="tp-val">40%</span>
              </div>
            </div>
          </div>
        </div>

        <!-- STYLE & FILL -->
        <div class="tp-card">
          <div class="tp-card-head">STYLE & AUTO-FILL</div>
          <div class="tp-card-body">
            <div class="tp-row">
              <label>Auto-Face Fill</label>
              <label class="tp-toggle">
                <input type="checkbox" id="shapes-auto-fill" checked>
                <span class="tp-toggle-track"></span>
              </label>
            </div>
          </div>
        </div>

        <!-- USAGE INSTRUCTIONS -->
        <div class="tp-card">
          <div class="tp-card-body" style="padding: 6px 10px;">
            <div style="font-size: 9.5px; color: var(--text-muted); line-height: 1.5;">
              <strong>Click and drag</strong> on canvas to draw.<br>
              Shapes generate complete spline-node structures.<br>
              Switch to <strong>Edit Mode (Toolbar Left)</strong> to drag any individual node and sculpt custom geometry from the template!
            </div>
          </div>
        </div>

      </div>
    `;

    this._bindEvents();
    this._syncState();
  }

  _bindEvents() {
    // Shape type selection
    const group = document.getElementById('shapes-type-group');
    if (group) {
      group.querySelectorAll('.tp-mode-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const type = btn.dataset.type;
          if (window.AppState) window.AppState.set('shapes:type', type);
          this._syncState();
        });
      });
    }

    // Regular polygon sides / Star points
    const sides = document.getElementById('shapes-sides');
    const sidesVal = document.getElementById('shapes-sides-val');
    if (sides) {
      sides.addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        if (window.AppState) window.AppState.set('shapes:sides', val);
        if (sidesVal) sidesVal.textContent = val;
      });
    }

    // Star inner-to-outer ratio
    const ratio = document.getElementById('shapes-star-ratio');
    const ratioVal = document.getElementById('shapes-star-ratio-val');
    if (ratio) {
      ratio.addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        if (window.AppState) window.AppState.set('shapes:inner-radius-ratio', val / 100);
        if (ratioVal) ratioVal.textContent = val + '%';
      });
    }

    // Auto-fill toggle
    const autofill = document.getElementById('shapes-auto-fill');
    if (autofill) {
      autofill.addEventListener('change', (e) => {
        if (window.AppState) window.AppState.set('shapes:auto-fill', e.target.checked);
      });
    }
  }

  _syncState() {
    if (!window.AppState) return;

    const type = window.AppState.get('shapes:type') || 'rectangle';

    // Update buttons active class
    const group = document.getElementById('shapes-type-group');
    if (group) {
      group.querySelectorAll('.tp-mode-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.type === type);
      });
    }

    // Show/hide relevant parameter controls
    const paramsCard = document.getElementById('shapes-params-card');
    const sidesRow = document.getElementById('shapes-sides-row');
    const sidesLabel = document.getElementById('shapes-sides-label');
    const starRow = document.getElementById('shapes-star-row');

    if (type === 'polygon' || type === 'star') {
      if (paramsCard) paramsCard.style.display = '';
      if (sidesRow) sidesRow.style.display = '';
      if (sidesLabel) sidesLabel.textContent = type === 'star' ? 'Points' : 'Sides';

      if (type === 'star') {
        if (starRow) starRow.style.display = '';
      } else {
        if (starRow) starRow.style.display = 'none';
      }
    } else {
      if (paramsCard) paramsCard.style.display = 'none';
    }

    // Sync input values
    const sides = document.getElementById('shapes-sides');
    const sidesVal = document.getElementById('shapes-sides-val');
    if (sides) {
      const v = window.AppState.get('shapes:sides') || 5;
      sides.value = v;
      if (sidesVal) sidesVal.textContent = v;
    }

    const ratio = document.getElementById('shapes-star-ratio');
    const ratioVal = document.getElementById('shapes-star-ratio-val');
    if (ratio) {
      const v = window.AppState.get('shapes:inner-radius-ratio') || 0.4;
      ratio.value = Math.round(v * 100);
      if (ratioVal) ratioVal.textContent = Math.round(v * 100) + '%';
    }

    const autofill = document.getElementById('shapes-auto-fill');
    if (autofill) {
      autofill.checked = window.AppState.get('shapes:auto-fill') !== false;
    }
  }

  destroy() {
    if (this.container) this.container.innerHTML = '';
  }
}

window.ShapesPanel = ShapesPanel;
