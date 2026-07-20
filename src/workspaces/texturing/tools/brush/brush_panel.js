/**
 * BrushPanel — Properties panel for the Texture Brush Tool.
 * Configures details: brush size, brush opacity, color palette.
 */
class BrushPanel {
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

        <!-- BRUSH CONFIG -->
        <div class="tp-card">
          <div class="tp-card-head">BRUSH CONFIG</div>
          <div class="tp-card-body">
            <div class="tp-row">
              <label>Size</label>
              <div class="tp-slider-group">
                <input type="range" class="tp-range" id="brush-size" min="2" max="60" value="8" style="width: 80px;">
                <span id="brush-size-val" class="tp-val">8px</span>
              </div>
            </div>
            <div class="tp-row">
              <label>Opacity</label>
              <div class="tp-slider-group">
                <input type="range" class="tp-range" id="brush-opacity" min="10" max="100" value="80" style="width: 80px;">
                <span id="brush-opacity-val" class="tp-val">80%</span>
              </div>
            </div>
            <div class="tp-row">
              <label>Color</label>
              <input type="color" class="tp-color" id="brush-color" value="#e11d48">
            </div>
          </div>
        </div>

        <!-- QUICK SWATCHES -->
        <div class="tp-card">
          <div class="tp-card-head">PALETTE PRESETS</div>
          <div class="tp-card-body" style="padding: 6px 10px;">
            <div style="display: flex; gap: 6px; flex-wrap: wrap;">
              <button class="brush-swatch" style="width: 18px; height: 18px; border-radius: 50%; border: 1.5px solid white; box-shadow: 0 1px 3px rgba(0,0,0,0.15); background: #e11d48; cursor: pointer;" data-color="#e11d48"></button>
              <button class="brush-swatch" style="width: 18px; height: 18px; border-radius: 50%; border: 1.5px solid white; box-shadow: 0 1px 3px rgba(0,0,0,0.15); background: #2563eb; cursor: pointer;" data-color="#2563eb"></button>
              <button class="brush-swatch" style="width: 18px; height: 18px; border-radius: 50%; border: 1.5px solid white; box-shadow: 0 1px 3px rgba(0,0,0,0.15); background: #16a34a; cursor: pointer;" data-color="#16a34a"></button>
              <button class="brush-swatch" style="width: 18px; height: 18px; border-radius: 50%; border: 1.5px solid white; box-shadow: 0 1px 3px rgba(0,0,0,0.15); background: #ca8a04; cursor: pointer;" data-color="#ca8a04"></button>
              <button class="brush-swatch" style="width: 18px; height: 18px; border-radius: 50%; border: 1.5px solid white; box-shadow: 0 1px 3px rgba(0,0,0,0.15); background: #7c3aed; cursor: pointer;" data-color="#7c3aed"></button>
              <button class="brush-swatch" style="width: 18px; height: 18px; border-radius: 50%; border: 1.5px solid white; box-shadow: 0 1px 3px rgba(0,0,0,0.15); background: #1f2937; cursor: pointer;" data-color="#1f2937"></button>
              <button class="brush-swatch" style="width: 18px; height: 18px; border-radius: 50%; border: 1.5px solid white; box-shadow: 0 1px 3px rgba(0,0,0,0.15); background: #ffffff; cursor: pointer;" data-color="#ffffff"></button>
            </div>
          </div>
        </div>

        <!-- USAGE INFO -->
        <div class="tp-card">
          <div class="tp-card-body" style="padding: 6px 10px;">
            <div style="font-size: 9.5px; color: var(--text-muted); line-height: 1.5;">
              <strong>Click and drag</strong> inside any closed <strong>Face area</strong> to draw clipped vector-contained textures.<br>
              Brush strokes cannot bleed out of the face lines.
            </div>
          </div>
        </div>

      </div>
    `;

    this._bindEvents();
  }

  _bindEvents() {
    const size = document.getElementById('brush-size');
    const sizeVal = document.getElementById('brush-size-val');
    if (size && window.AppState) {
      size.addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        window.AppState.set('brush:size', val);
        if (sizeVal) sizeVal.textContent = val + 'px';
      });
      // Set initial
      const saved = window.AppState.get('brush:size') || 8;
      size.value = saved;
      if (sizeVal) sizeVal.textContent = saved + 'px';
    }

    const opacity = document.getElementById('brush-opacity');
    const opacityVal = document.getElementById('brush-opacity-val');
    if (opacity && window.AppState) {
      opacity.addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        window.AppState.set('brush:opacity', val / 100);
        if (opacityVal) opacityVal.textContent = val + '%';
      });
      // Set initial
      const saved = window.AppState.get('brush:opacity') || 0.80;
      opacity.value = Math.round(saved * 100);
      if (opacityVal) opacityVal.textContent = Math.round(saved * 100) + '%';
    }

    const color = document.getElementById('brush-color');
    if (color && window.AppState) {
      color.addEventListener('input', (e) => {
        window.AppState.set('brush:color', e.target.value);
      });
      // Set initial
      color.value = window.AppState.get('brush:color') || '#e11d48';
    }

    // Swatches selection
    const container = this.container;
    container.querySelectorAll('.brush-swatch').forEach(sw => {
      sw.addEventListener('click', () => {
        const c = sw.dataset.color;
        if (color) color.value = c;
        if (window.AppState) window.AppState.set('brush:color', c);
      });
    });
  }

  destroy() {
    if (this.container) this.container.innerHTML = '';
  }
}

window.BrushPanel = BrushPanel;
