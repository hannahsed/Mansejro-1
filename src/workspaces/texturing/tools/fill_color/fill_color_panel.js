/**
 * FillColorPanel — Properties panel for the Paint Bucket tool.
 * Configures details: fill color, fill opacity.
 */
class FillColorPanel {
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

        <!-- COLOR BUCKET CONFIG -->
        <div class="tp-card">
          <div class="tp-card-head">PAINT BUCKET</div>
          <div class="tp-card-body">
            <div class="tp-row">
              <label>Fill Color</label>
              <input type="color" class="tp-color" id="fill-bucket-color" value="#3b82f6">
            </div>
            <div class="tp-row">
              <label>Fill Opacity</label>
              <div class="tp-slider-group">
                <input type="range" class="tp-range" id="fill-bucket-opacity" min="5" max="100" value="20" style="width: 80px;">
                <span id="fill-bucket-opacity-val" class="tp-val">20%</span>
              </div>
            </div>
            <div class="tp-row" style="margin-top: 4px; justify-content: flex-start;">
              <input type="checkbox" id="fill-bucket-solid" style="margin: 0 6px 0 0;">
              <label for="fill-bucket-solid" style="cursor: pointer;">Solid Fill (100% Opacity)</label>
            </div>
            <div class="tp-row" style="margin-top: 4px;">
              <label>Image Fill</label>
              <div style="display: flex; gap: 4px; align-items: center;">
                <button id="fill-bucket-image-btn" style="padding: 2px 6px; font-size: 10px; border-radius: 4px; border: 1px solid var(--border-light); background: var(--bg-card); cursor: pointer;">Select Image</button>
                <button id="fill-bucket-clear-btn" style="padding: 2px 6px; font-size: 10px; border-radius: 4px; border: 1px solid var(--border-light); background: var(--bg-card); cursor: pointer; display: none;">Clear</button>
                <input type="file" id="fill-bucket-image-input" accept="image/*" style="display: none;">
              </div>
            </div>
            <div id="fill-bucket-image-preview" style="display: none; margin-top: 4px; height: 40px; border-radius: 4px; border: 1px solid var(--border-light); background-size: cover; background-position: center;"></div>
          </div>
        </div>

        <!-- QUICK SWATCHES -->
        <div class="tp-card">
          <div class="tp-card-head">COLOR PALETTE</div>
          <div class="tp-card-body" style="padding: 6px 10px;">
            <div style="display: flex; gap: 6px; flex-wrap: wrap;">
              <button class="fill-swatch" style="width: 18px; height: 18px; border-radius: 4px; border: 1.5px solid white; box-shadow: 0 1px 3px rgba(0,0,0,0.15); background: #3b82f6; cursor: pointer;" data-color="#3b82f6"></button>
              <button class="fill-swatch" style="width: 18px; height: 18px; border-radius: 4px; border: 1.5px solid white; box-shadow: 0 1px 3px rgba(0,0,0,0.15); background: #ef4444; cursor: pointer;" data-color="#ef4444"></button>
              <button class="fill-swatch" style="width: 18px; height: 18px; border-radius: 4px; border: 1.5px solid white; box-shadow: 0 1px 3px rgba(0,0,0,0.15); background: #10b981; cursor: pointer;" data-color="#10b981"></button>
              <button class="fill-swatch" style="width: 18px; height: 18px; border-radius: 4px; border: 1.5px solid white; box-shadow: 0 1px 3px rgba(0,0,0,0.15); background: #f59e0b; cursor: pointer;" data-color="#f59e0b"></button>
              <button class="fill-swatch" style="width: 18px; height: 18px; border-radius: 4px; border: 1.5px solid white; box-shadow: 0 1px 3px rgba(0,0,0,0.15); background: #8b5cf6; cursor: pointer;" data-color="#8b5cf6"></button>
              <button class="fill-swatch" style="width: 18px; height: 18px; border-radius: 4px; border: 1.5px solid white; box-shadow: 0 1px 3px rgba(0,0,0,0.15); background: #6b7280; cursor: pointer;" data-color="#6b7280"></button>
              <button class="fill-swatch" style="width: 18px; height: 18px; border-radius: 4px; border: 1.5px solid white; box-shadow: 0 1px 3px rgba(0,0,0,0.15); background: #000000; cursor: pointer;" data-color="#000000"></button>
            </div>
          </div>
        </div>

        <!-- USAGE INFO -->
        <div class="tp-card">
          <div class="tp-card-body" style="padding: 6px 10px;">
            <div style="font-size: 9.5px; color: var(--text-muted); line-height: 1.5;">
              <strong>Click</strong> inside any closed <strong>Face area</strong> to fill it with color.<br>
              Faces are highlighted with a subtle glow when hovered.
            </div>
          </div>
        </div>

      </div>
    `;

    this._bindEvents();
  }

  _bindEvents() {
    const color = document.getElementById('fill-bucket-color');
    if (color && window.AppState) {
      color.addEventListener('input', (e) => {
        window.AppState.set('fillbucket:color', e.target.value);
      });
      color.value = window.AppState.get('fillbucket:color') || '#3b82f6';
    }

    const opacity = document.getElementById('fill-bucket-opacity');
    const opacityVal = document.getElementById('fill-bucket-opacity-val');
    if (opacity && window.AppState) {
      opacity.addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        window.AppState.set('fillbucket:opacity', val / 100);
        if (opacityVal) opacityVal.textContent = val + '%';
      });
      // Set initial
      const saved = window.AppState.get('fillbucket:opacity') || 0.20;
      opacity.value = Math.round(saved * 100);
      if (opacityVal) opacityVal.textContent = Math.round(saved * 100) + '%';
    }

    // Solid toggle
    const solid = document.getElementById('fill-bucket-solid');
    if (solid && window.AppState) {
      solid.addEventListener('change', (e) => {
        window.AppState.set('fillbucket:solid', e.target.checked);
        if (opacity) opacity.disabled = e.target.checked;
      });
      const savedSolid = window.AppState.get('fillbucket:solid') || false;
      solid.checked = savedSolid;
      if (opacity) opacity.disabled = savedSolid;
    }

    // Image Fill
    const imgBtn = document.getElementById('fill-bucket-image-btn');
    const imgClear = document.getElementById('fill-bucket-clear-btn');
    const imgInput = document.getElementById('fill-bucket-image-input');
    const imgPreview = document.getElementById('fill-bucket-image-preview');

    const updateImageUI = () => {
      const savedImg = window.AppState?.get('fillbucket:image');
      if (savedImg) {
        imgPreview.style.backgroundImage = `url(${savedImg})`;
        imgPreview.style.display = 'block';
        imgClear.style.display = 'block';
        imgBtn.textContent = 'Change';
      } else {
        imgPreview.style.display = 'none';
        imgPreview.style.backgroundImage = 'none';
        imgClear.style.display = 'none';
        imgBtn.textContent = 'Select Image';
      }
    };

    if (imgBtn && imgInput && imgClear) {
      imgBtn.addEventListener('click', () => imgInput.click());
      imgClear.addEventListener('click', () => {
        window.AppState?.set('fillbucket:image', null);
        imgInput.value = '';
        updateImageUI();
      });

      imgInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (event) => {
          const dataUrl = event.target.result;
          window.AppState?.set('fillbucket:image', dataUrl);
          updateImageUI();
        };
        reader.readAsDataURL(file);
      });

      updateImageUI();
    }

    // Swatches selection
    const container = this.container;
    container.querySelectorAll('.fill-swatch').forEach(sw => {
      sw.addEventListener('click', () => {
        const c = sw.dataset.color;
        if (color) color.value = c;
        if (window.AppState) window.AppState.set('fillbucket:color', c);
      });
    });
  }

  destroy() {
    if (this.container) this.container.innerHTML = '';
  }
}

window.FillColorPanel = FillColorPanel;
