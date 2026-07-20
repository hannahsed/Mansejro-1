class SettingsPanel {
  constructor(parentContainer) {
    this.container = parentContainer;
    this.render();
    this.syncWithState();
    this.initEvents();
    this._bindNodeSizeSync();
  }

  render() {
    if (!this.container) return;

    this.container.innerHTML = `
      <div class="tp-section">
        <div class="tp-head">
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
          <span>SETTINGS</span>
        </div>

        <div class="tp-row">
          <label>Drag Sensitivity</label>
          <div class="tp-slider-group">
            <input type="range" class="tp-range" id="settings-drag-sensitivity" min="1" max="10" value="3">
            <span id="settings-drag-sens-val" class="tp-val">3</span>
          </div>
        </div>

        <div class="tp-row">
          <label>Node Size</label>
          <div class="tp-slider-group">
            <input type="range" class="tp-range" id="settings-node-size" min="2" max="14" value="5">
            <span id="settings-node-size-val" class="tp-val">5</span>
          </div>
        </div>

        <div class="tp-row">
          <label>Select Threshold</label>
          <div class="tp-slider-group">
            <input type="range" class="tp-range" id="settings-select-threshold" min="3" max="40" value="10">
            <span id="settings-select-threshold-val" class="tp-val">10</span>
          </div>
        </div>

        <div class="tp-row">
          <label>Zoom Speed</label>
          <div class="tp-slider-group">
            <input type="range" class="tp-range" id="settings-zoom-speed" min="1" max="10" value="5">
            <span id="settings-zoom-speed-val" class="tp-val">5</span>
          </div>
        </div>

        <div class="tp-row">
          <label>Snap to Grid</label>
          <label class="tp-toggle" style="margin: 0;">
            <input type="checkbox" id="settings-grid-snap">
            <span class="tp-toggle-track"></span>
          </label>
        </div>

        <div class="tp-divider"></div>

        <div class="tp-row">
          <label>Canvas Light</label>
          <div class="tp-slider-group">
            <input type="range" class="tp-range" id="adjust-canvas" min="50" max="98" value="91">
            <span id="val-canvas" class="tp-val">91%</span>
          </div>
        </div>

        <div class="tp-row">
          <label>Panel Light</label>
          <div class="tp-slider-group">
            <input type="range" class="tp-range" id="adjust-panel" min="40" max="98" value="81">
            <span id="val-panel" class="tp-val">81%</span>
          </div>
        </div>

        <div class="tp-row">
          <label>Glass Opacity</label>
          <div class="tp-slider-group">
            <input type="range" class="tp-range" id="adjust-opacity" min="20" max="98" value="93">
            <span id="val-opacity" class="tp-val">0.93</span>
          </div>
        </div>

        <div class="tp-divider"></div>

        <div class="tp-btn-row">
          <button class="tp-btn" id="settings-reset-view-btn" style="width: 100%;">Reset View</button>
        </div>
      </div>
    `;
  }

  syncWithState() {
    if (!window.AppState) return;

    const pairs = [
      ['settings-drag-sensitivity', 'settings-drag-sens-val', 'settings:drag-sensitivity'],
      ['settings-node-size', 'settings-node-size-val', 'settings:node-size-screen'],
      ['settings-zoom-speed', 'settings-zoom-speed-val', 'settings:zoom-speed'],
    ];

    pairs.forEach(([inputId, valId, stateKey]) => {
      const input = document.getElementById(inputId);
      const val = document.getElementById(valId);
      if (input) {
        const v = window.AppState.get(stateKey);
        input.value = v;
        if (val) val.textContent = v;
      }
    });

    const gridSnap = document.getElementById('settings-grid-snap');
    if (gridSnap) gridSnap.checked = window.AppState.get('settings:grid-snap');

    const adjustCanvas = document.getElementById('adjust-canvas');
    const valCanvas = document.getElementById('val-canvas');
    if (adjustCanvas) {
      const v = window.AppState.get('theme:canvas-lightness');
      adjustCanvas.value = v;
      if (valCanvas) valCanvas.textContent = v + '%';
      document.documentElement.style.setProperty('--canvas-lightness', v + '%');
    }

    const adjustPanel = document.getElementById('adjust-panel');
    const valPanel = document.getElementById('val-panel');
    if (adjustPanel) {
      const v = window.AppState.get('theme:panel-lightness');
      adjustPanel.value = v;
      if (valPanel) valPanel.textContent = v + '%';
      document.documentElement.style.setProperty('--panel-lightness', v + '%');
      const bgLightness = Math.max(v - 6, 20);
      document.documentElement.style.setProperty('--app-bg', `hsl(var(--panel-hue), var(--panel-sat), ${bgLightness}%)`);
    }

    const adjustOpacity = document.getElementById('adjust-opacity');
    const valOpacity = document.getElementById('val-opacity');
    if (adjustOpacity) {
      const v = window.AppState.get('theme:glass-opacity');
      adjustOpacity.value = v * 100;
      if (valOpacity) valOpacity.textContent = v.toFixed(2);
      document.documentElement.style.setProperty('--glass-opacity', v);
    }
  }

  _bindNodeSizeSync() {
    // Listen for node size changes and apply to all existing + future nodes
    if (!window.AppState) return;

    window.AppState.subscribe('settings:node-size-screen', (newSize) => {
      // Update all existing nodes
      if (window._nodeScaler) {
        const canvas = window.App?.managers?.['canvas']?.canvas || window.App?.managers?.['canvas'];
        if (canvas && canvas.mainLayer) {
          const selectors = '.geometry-node, .skeleton-node, .skeleton-parent-node, .geometry-parent-node';
          canvas.mainLayer.querySelectorAll(selectors).forEach(node => {
            window._nodeScaler.updateNode(node, newSize);
          });
        }
      }
    });
  }

  initEvents() {
    const updateTheme = (key, value, displayValue) => {
      if (window.AppState) window.AppState.set(key, value);
      const cssVar = '--' + key.replace('theme:', '');
      document.documentElement.style.setProperty(cssVar, displayValue || value);
    };

    // Drag sensitivity
    const dragSens = document.getElementById('settings-drag-sensitivity');
    const dragSensVal = document.getElementById('settings-drag-sens-val');
    if (dragSens && window.AppState) {
      dragSens.addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        window.AppState.set('settings:drag-sensitivity', val);
        if (dragSensVal) dragSensVal.textContent = val;
      });
    }

    // Node size
    const nodeSize = document.getElementById('settings-node-size');
    const nodeSizeVal = document.getElementById('settings-node-size-val');
    if (nodeSize && window.AppState) {
      nodeSize.addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        window.AppState.set('settings:node-size-screen', val);
        if (nodeSizeVal) nodeSizeVal.textContent = val;
      });
    }

    // Select threshold
    const selThreshold = document.getElementById('settings-select-threshold');
    const selThresholdVal = document.getElementById('settings-select-threshold-val');
    if (selThreshold && window.AppState) {
      selThreshold.addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        window.AppState.set('settings:select-threshold', val);
        if (selThresholdVal) selThresholdVal.textContent = val;
      });
      // Sync from state
      const saved = window.AppState.get('settings:select-threshold');
      if (saved !== undefined && saved !== null) {
        selThreshold.value = saved;
        if (selThresholdVal) selThresholdVal.textContent = saved;
      }
    }

    // Grid snap
    const gridSnap = document.getElementById('settings-grid-snap');
    if (gridSnap && window.AppState) {
      gridSnap.addEventListener('change', (e) => {
        window.AppState.set('settings:grid-snap', e.target.checked);
      });
    }

    // Zoom speed
    const zoomSpeed = document.getElementById('settings-zoom-speed');
    const zoomSpeedVal = document.getElementById('settings-zoom-speed-val');
    if (zoomSpeed && window.AppState) {
      zoomSpeed.addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        window.AppState.set('settings:zoom-speed', val);
        if (zoomSpeedVal) zoomSpeedVal.textContent = val;
      });
    }

    // Theme
    const adjustCanvas = document.getElementById('adjust-canvas');
    const valCanvas = document.getElementById('val-canvas');
    if (adjustCanvas) {
      adjustCanvas.addEventListener('input', (e) => {
        if (valCanvas) valCanvas.textContent = e.target.value + '%';
        updateTheme('theme:canvas-lightness', e.target.value, e.target.value + '%');
      });
    }
    const adjustPanel = document.getElementById('adjust-panel');
    const valPanel = document.getElementById('val-panel');
    if (adjustPanel) {
      adjustPanel.addEventListener('input', (e) => {
        if (valPanel) valPanel.textContent = e.target.value + '%';
        updateTheme('theme:panel-lightness', e.target.value, e.target.value + '%');
        const bgLightness = Math.max(e.target.value - 6, 20);
        document.documentElement.style.setProperty('--app-bg', `hsl(var(--panel-hue), var(--panel-sat), ${bgLightness}%)`);
      });
    }
    const adjustOpacity = document.getElementById('adjust-opacity');
    const valOpacity = document.getElementById('val-opacity');
    if (adjustOpacity) {
      adjustOpacity.addEventListener('input', (e) => {
        const v = e.target.value / 100;
        if (valOpacity) valOpacity.textContent = v.toFixed(2);
        updateTheme('theme:glass-opacity', v, v.toFixed(2));
      });
    }

    // Reset view
    const resetBtn = document.getElementById('settings-reset-view-btn');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        if (window.App && window.App.managers['canvas']) {
          const canvas = window.App.managers['canvas'];
          const rect = canvas.container.getBoundingClientRect();
          canvas.zoom = 1.0;
          canvas.panX = rect.width / 2;
          canvas.panY = rect.height / 2;
          canvas.updateTransform();
        }
      });
    }
  }
}

window.SettingsPanel = SettingsPanel;
