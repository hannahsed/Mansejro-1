/**
 * SelectPanel — Properties panel for the Edit Tool.
 *
 * Shows selection mode toggles and per-element properties.
 * The 4 selection modes (Node/Line/Stroke/Face) live HERE,
 * not in the right toolbar.
 *
 * When nothing is selected: shows "Nothing selected".
 * When nodes are selected: shows count, position, fill color.
 * When strokes are selected: shows count, length, stroke color/width, curve.
 */
class SelectPanel {
  constructor(container) {
    this.container = container;
    this.tool = null;

    this._extrudeAddon = null;

    this.render();
    this._bindModeButtons();
    this._bindExtrudeButton();

    this._onSelectionChanged = () => this.refresh();
    this._onModeChanged = () => this._updateModeButtons();
  }

  setToolInstance(tool) {
    this.tool = tool;
    if (this.tool) {
      this.tool.subscribe('selection-changed', this._onSelectionChanged);
      this.tool.subscribe('select-mode-changed', this._onModeChanged);
    }
    this._updateModeButtons();
    this.refresh();
  }

  render() {
    if (!this.container) return;

    this.container.innerHTML = `
      <div style="display:flex; flex-direction:column; gap:6px; padding:2px 0;">

        <!-- MODE TOGGLE -->
        <div class="tp-card">
          <div class="tp-card-head">MODE</div>
          <div class="tp-card-body" style="padding:4px 6px;">
            <div id="select-mode-buttons" style="display:grid; grid-template-columns:1fr 1fr; gap:3px;">
              <button class="tp-mode-btn active" data-mode="node" title="Edit and drag nodes">
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><circle cx="12" cy="12" r="4"/></svg>
                Node
              </button>
              <button class="tp-mode-btn" data-mode="line" title="Edit line segments">
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="5" y1="19" x2="19" y2="5"/></svg>
                Line
              </button>
              <button class="tp-mode-btn" data-mode="stroke" title="Edit entire strokes">
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20 C8 16, 12 12, 20 4"/></svg>
                Stroke
              </button>
              <button class="tp-mode-btn" data-mode="face" title="Edit face fills">
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 L20 8 L20 16 L12 21 L4 16 L4 8 Z"/></svg>
                Face
              </button>
            </div>
          </div>
        </div>

        <!-- ADD-ONS -->
        <div class="tp-card">
          <div class="tp-card-head">ADD-ONS</div>
          <div class="tp-card-body" style="padding:4px 6px;">
            <button id="select-extrude-btn" class="tp-mode-btn" style="width:100%; justify-content:center; gap:4px;" title="Drag to extrude new geometry from selection">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18M5 8h14"/><path d="M5 12l7 7 7-7"/></svg>
              Extrude
            </button>
            <div id="extrude-mode-row" style="display:none; margin-top:3px;">
              <div style="display:grid; grid-template-columns:1fr 1fr; gap:3px;">
                <button id="extrude-active-btn" class="tp-mode-btn active" style="font-size:9px; padding:3px 0; justify-content:center;" title="Extrude from selected elements">Active</button>
                <button id="extrude-passive-btn" class="tp-mode-btn" style="font-size:9px; padding:3px 0; justify-content:center;" title="Click any node to extrude from it">Passive</button>
              </div>
              <div class="tp-hint" style="margin-top:1px;" id="extrude-hint-text">Drag on canvas after activating</div>
            </div>
          </div>
        </div>

        <!-- SELECTION INFO -->
        <div class="tp-card">
          <div class="tp-card-head">SELECTION</div>
          <div class="tp-card-body">
            <div id="select-info"></div>
          </div>
        </div>

        <!-- HINTS -->
        <div id="select-hints" class="tp-card" style="display:none;">
          <div class="tp-card-body" style="padding:6px 10px;">
            <div style="font-size:9.5px; color:var(--text-muted); line-height:1.6;">
              Del — delete selected<br>
              Shift+click — add to selection<br>
              Ctrl+A — select all of current mode
            </div>
          </div>
        </div>

      </div>
    `;
  }

  _bindModeButtons() {
    const container = document.getElementById('select-mode-buttons');
    if (!container) return;

    container.querySelectorAll('.tp-mode-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.mode;
        if (this.tool) {
          this.tool.setSelectMode(mode);
        }
        this._updateModeButtons();
      });
    });
  }

  _updateModeButtons() {
    const container = document.getElementById('select-mode-buttons');
    if (!container) return;

    const currentMode = this.tool ? this.tool.selectMode : 'node';
    container.querySelectorAll('.tp-mode-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.mode === currentMode);
    });
  }

  refresh() {
    const info = document.getElementById('select-info');
    const hints = document.getElementById('select-hints');
    if (!info || !this.tool) return;

    const sel = this.tool.selectedElements;
    const segCount = this.tool._selectedSegments?.length || 0;
    const total = sel.length + segCount;

    if (total === 0) {
      info.innerHTML = '<div class="tp-empty-state">Nothing selected</div>';
      if (hints) hints.style.display = 'none';
      return;
    }

    if (hints) hints.style.display = '';

    let html = '';

    if (total === 1) {
      html += `<div style="padding:2px 6px; font-size:11px; color:var(--text-main); font-weight:600;">1 element</div>`;
    } else {
      html += `<div style="padding:2px 6px; font-size:11px; color:var(--text-main); font-weight:600;">${total} elements</div>`;
    }

    // Line segments info
    if (segCount > 0) {
      html += '<div class="tp-divider"></div>';
      html += `<div style="padding:1px 6px 2px; font-size:9px; font-weight:800; letter-spacing:1.2px; color:rgba(30,41,59,0.4);">SEGMENTS (${segCount})</div>`;
    }

    const nodes = sel.filter(el => el.classList.contains('geometry-node') || el.classList.contains('skeleton-node'));
    const strokes = sel.filter(el => el.classList.contains('geometry-stroke') || el.classList.contains('skeleton-stroke'));
    const faces = sel.filter(el => el.classList.contains('geometry-face-fill'));

    // Nodes section
    if (nodes.length > 0) {
      html += '<div class="tp-divider"></div>';
      html += `<div style="padding:1px 6px 2px; font-size:9px; font-weight:800; letter-spacing:1.2px; color:rgba(30,41,59,0.4);">NODES (${nodes.length})</div>`;

      nodes.forEach(node => {
        const cx = parseFloat(node.getAttribute('cx')).toFixed(1);
        const cy = parseFloat(node.getAttribute('cy')).toFixed(1);
        const fill = node.getAttribute('fill') || '#3b82f6';

        html += `
          <div class="tp-row">
            <label style="font-size:10px; font-family:'SF Mono','Fira Code',monospace; opacity:0.55;">${node.id}</label>
            <div style="display:flex; align-items:center; gap:6px;">
              <input type="color" class="tp-color" data-node-id="${node.id}" data-attr="fill" value="${fill}">
              <span style="font-size:10px; color:var(--text-main); font-family:'SF Mono','Fira Code',monospace;">${cx}, ${cy}</span>
            </div>
          </div>
        `;
      });
    }

    // Strokes section
    if (strokes.length > 0) {
      html += '<div class="tp-divider"></div>';
      html += `<div style="padding:1px 6px 2px; font-size:9px; font-weight:800; letter-spacing:1.2px; color:rgba(30,41,59,0.4);">STROKES (${strokes.length})</div>`;

      strokes.forEach(stroke => {
        let length = '?';
        try { length = stroke.getTotalLength().toFixed(1); } catch (e) {}

        const strokeColor = stroke.getAttribute('stroke') || '#334155';
        const sw = stroke.getAttribute('stroke-width') || '2';
        const curve = parseFloat(stroke.getAttribute('data-curve') || '0');
        const isClosed = stroke.getAttribute('data-closed') === 'true';

        html += `
          <div class="tp-row">
            <label style="font-size:10px; font-family:'SF Mono','Fira Code',monospace; opacity:0.55;">${stroke.id}${isClosed ? ' [face]' : ''}</label>
            <span style="font-size:10px; color:var(--text-main); font-family:'SF Mono','Fira Code',monospace;">${length}px</span>
          </div>
          <div class="tp-row">
            <label>Color</label>
            <input type="color" class="tp-color" data-stroke-id="${stroke.id}" data-attr="stroke" value="${strokeColor}">
          </div>
          <div class="tp-row">
            <label>Width</label>
            <div class="tp-slider-group">
              <input type="range" class="tp-range" data-stroke-id="${stroke.id}" data-attr="stroke-width" min="1" max="8" value="${sw}" style="width:80px;">
              <span class="tp-val">${sw}</span>
            </div>
          </div>
          <div class="tp-row">
            <label>Curve</label>
            <div class="tp-slider-group">
              <input type="range" class="tp-range" data-stroke-id="${stroke.id}" data-attr="data-curve" min="0" max="100" value="${Math.round(curve * 100)}" style="width:80px;">
              <span class="tp-val">${Math.round(curve * 100)}%</span>
            </div>
          </div>
        `;
      });
    }

    // Faces section
    if (faces.length > 0) {
      html += '<div class="tp-divider"></div>';
      html += `<div style="padding:1px 6px 2px; font-size:9px; font-weight:800; letter-spacing:1.2px; color:rgba(30,41,59,0.4);">FACES (${faces.length})</div>`;

      faces.forEach(face => {
        const fill = face.getAttribute('fill') || '#3b82f6';
        const opac = face.getAttribute('fill-opacity') || '0.15';
        html += `
          <div class="tp-row">
            <label style="font-size:10px; font-family:'SF Mono','Fira Code',monospace; opacity:0.55;">${face.id}</label>
            <div style="display:flex; align-items:center; gap:6px;">
              <input type="color" class="tp-color" data-face-id="${face.id}" data-attr="fill" value="${fill}">
              <span style="font-size:10px; color:var(--text-main);">${Math.round(parseFloat(opac) * 100)}%</span>
            </div>
          </div>
        `;
      });
    }

    info.innerHTML = html;

    // Bind node color pickers
    info.querySelectorAll('input[data-node-id]').forEach(input => {
      input.addEventListener('input', (e) => {
        const node = document.getElementById(e.target.dataset.nodeId);
        if (node) node.setAttribute(e.target.dataset.attr, e.target.value);
        this._getCanvas()?.publish('graph-changed', {});
      });
    });

    // Bind stroke property editors
    info.querySelectorAll('input[data-stroke-id]').forEach(input => {
      input.addEventListener('input', (e) => {
        const stroke = document.getElementById(e.target.dataset.strokeId);
        if (!stroke) return;

        if (e.target.type === 'color') {
          stroke.setAttribute(e.target.dataset.attr, e.target.value);
        } else {
          const attr = e.target.dataset.attr;
          if (attr === 'data-curve') {
            stroke.setAttribute('data-curve', String(parseInt(e.target.value) / 100));
            if (typeof window.rebuildStrokePath === 'function') {
              window.rebuildStrokePath(stroke);
            }
          } else {
            stroke.setAttribute(attr, e.target.value);
          }
          const valSpan = e.target.parentElement.querySelector('.tp-val');
          if (valSpan) {
            valSpan.textContent = attr === 'data-curve' ? e.target.value + '%' : e.target.value;
          }
        }
        this._getCanvas()?.publish('graph-changed', {});
      });
    });

    // Bind face color pickers
    info.querySelectorAll('input[data-face-id]').forEach(input => {
      input.addEventListener('input', (e) => {
        const face = document.getElementById(e.target.dataset.faceId);
        if (face) face.setAttribute(e.target.dataset.attr, e.target.value);
        this._getCanvas()?.publish('graph-changed', {});
      });
    });
  }

  _bindExtrudeButton() {
    const btn = document.getElementById('select-extrude-btn');
    const modeRow = document.getElementById('extrude-mode-row');
    const activeBtn = document.getElementById('extrude-active-btn');
    const passiveBtn = document.getElementById('extrude-passive-btn');
    const hintText = document.getElementById('extrude-hint-text');
    if (!btn) return;

    btn.addEventListener('click', () => {
      if (!this.tool) return;

      if (!this._extrudeAddon) {
        if (typeof ExtrudeAddon === 'undefined') return;
        const canvas = window.App?.managers?.['canvas'];
        if (!canvas) return;
        this._extrudeAddon = new ExtrudeAddon(canvas, this.tool);
      }

      if (this._extrudeAddon.active) {
        this._extrudeAddon.deactivate();
        btn.classList.remove('active');
        if (modeRow) modeRow.style.display = 'none';
      } else {
        this._extrudeAddon.activate();
        btn.classList.add('active');
        if (modeRow) modeRow.style.display = '';
        this._updateExtrudeModeButtons();
      }
    });

    if (activeBtn) {
      activeBtn.addEventListener('click', () => {
        if (this._extrudeAddon) {
          this._extrudeAddon.setMode(false);
          this._updateExtrudeModeButtons();
        }
      });
    }
    if (passiveBtn) {
      passiveBtn.addEventListener('click', () => {
        if (this._extrudeAddon) {
          this._extrudeAddon.setMode(true);
          this._updateExtrudeModeButtons();
        }
      });
    }
  }

  _updateExtrudeModeButtons() {
    const activeBtn = document.getElementById('extrude-active-btn');
    const passiveBtn = document.getElementById('extrude-passive-btn');
    const hintText = document.getElementById('extrude-hint-text');
    if (!activeBtn || !passiveBtn) return;

    const isPassive = this._extrudeAddon && this._extrudeAddon._passive;
    activeBtn.classList.toggle('active', !isPassive);
    passiveBtn.classList.toggle('active', isPassive);
    if (hintText) {
      hintText.textContent = isPassive
        ? 'Click any node to extrude from it'
        : 'Drag on canvas after activating';
    }
  }

  _getCanvas() {
    return window.App?.managers?.['canvas'] || null;
  }

  destroy() {
    if (this._extrudeAddon) this._extrudeAddon.deactivate();
    if (this.container) this.container.innerHTML = '';
  }
}

window.SelectPanel = SelectPanel;
