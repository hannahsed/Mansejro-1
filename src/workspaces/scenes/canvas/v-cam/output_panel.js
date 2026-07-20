/**
 * CameraOutputPanel — Render exporting and framing options for final asset creation.
 * Holds file output formats, background styles, and trigger buttons.
 */
class CameraOutputPanel {
  constructor(container) {
    this.container = container;
    this.render();
  }

  render() {
    if (!this.container) return;

    this.container.innerHTML = `
      <div style="display: flex; flex-direction: column; gap: 6px; padding: 2px 0;">

        <!-- EXPORT RENDER -->
        <div class="tp-card">
          <div class="tp-card-head">EXPORT RENDER</div>
          <div class="tp-card-body">
            <div class="tp-row">
              <label>Format</label>
              <div class="tp-btn-group">
                <button class="tp-seg active" id="export-format-png">PNG</button>
                <button class="tp-seg" id="export-format-svg">SVG</button>
                <button class="tp-seg" id="export-format-json">JSON</button>
              </div>
            </div>
            <div class="tp-row">
              <label>Background</label>
              <div class="tp-btn-group">
                <button class="tp-seg active" id="export-bg-trans">Transparent</button>
                <button class="tp-seg" id="export-bg-color">Solid Color</button>
              </div>
            </div>
            <div class="tp-row" id="export-solid-row" style="display: none;">
              <label>Color</label>
              <input type="color" class="tp-color" id="export-solid-color" value="#ffffff">
            </div>
          </div>
        </div>

        <!-- ACTIONS -->
        <div class="tp-btn-row">
          <button class="tp-btn tp-btn-accent" id="export-trigger-btn" style="width: 100%; height: 32px; font-size: 11px;">
            Export Viewport Image
          </button>
        </div>

      </div>
    `;

    this._bindEvents();
  }

  _bindEvents() {
    const formatPng = document.getElementById('export-format-png');
    const formatSvg = document.getElementById('export-format-svg');
    const formatJson = document.getElementById('export-format-json');

    const updateFormat = (activeBtn) => {
      [formatPng, formatSvg, formatJson].forEach(b => { if (b) b.classList.remove('active'); });
      if (activeBtn) activeBtn.classList.add('active');
    };

    if (formatPng) formatPng.addEventListener('click', () => updateFormat(formatPng));
    if (formatSvg) formatSvg.addEventListener('click', () => updateFormat(formatSvg));
    if (formatJson) formatJson.addEventListener('click', () => updateFormat(formatJson));

    const bgTrans = document.getElementById('export-bg-trans');
    const bgColor = document.getElementById('export-bg-color');
    const solidRow = document.getElementById('export-solid-row');

    if (bgTrans && bgColor) {
      bgTrans.addEventListener('click', () => {
        bgTrans.classList.add('active');
        bgColor.classList.remove('active');
        if (solidRow) solidRow.style.display = 'none';
      });
      bgColor.addEventListener('click', () => {
        bgColor.classList.add('active');
        bgTrans.classList.remove('active');
        if (solidRow) solidRow.style.display = '';
      });
    }

    const exportBtn = document.getElementById('export-trigger-btn');
    if (exportBtn) {
      exportBtn.addEventListener('click', () => this._triggerExport());
    }
  }

  /**
   * High-fidelity SVG/Raster Canvas exporter.
   * Clips the canvas SVG content matching the camera viewport bounds,
   * adds selected backgrounds, and compiles into download packages.
   */
  _triggerExport() {
    const canvas = window.App?.managers?.['canvas'];
    if (!canvas) return;

    const bounds = window.AppState?.get('camera:viewport-bounds');
    if (!bounds || bounds.width <= 0 || bounds.height <= 0) {
      alert('Please define a green Camera viewport on canvas first!');
      return;
    }

    const isPng = document.getElementById('export-format-png')?.classList.contains('active');
    const isSvg = document.getElementById('export-format-svg')?.classList.contains('active');
    const isJson = document.getElementById('export-format-json')?.classList.contains('active');

    if (isJson) {
      this._exportJSON();
      return;
    }

    // Prepare SVG string cloned from main layer (excluding UI/guides)
    const clone = canvas.svg.cloneNode(true);

    // Remove overlay, grids, etc from export clone
    const overlay = clone.querySelector('#overlay-layer');
    if (overlay) overlay.remove();
    const grid = clone.querySelector('.grid-pattern-el');
    if (grid) grid.remove();

    // Adjust width/height matching viewport bounds
    clone.setAttribute('width', bounds.width);
    clone.setAttribute('height', bounds.height);
    clone.setAttribute('viewBox', `${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}`);

    // Set background fill if solid color selected
    const isSolidBg = document.getElementById('export-bg-color')?.classList.contains('active');
    if (isSolidBg) {
      const color = document.getElementById('export-solid-color')?.value || '#ffffff';
      const bgRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      bgRect.setAttribute('x', bounds.x);
      bgRect.setAttribute('y', bounds.y);
      bgRect.setAttribute('width', bounds.width);
      bgRect.setAttribute('height', bounds.height);
      bgRect.setAttribute('fill', color);
      // Insert as first element in svg clone
      clone.insertBefore(bgRect, clone.firstChild);
    }

    const serializer = new XMLSerializer();
    const svgStr = serializer.serializeToString(clone);

    if (isSvg) {
      this._downloadFile(svgStr, 'image/svg+xml', 'render_export.svg');
    } else if (isPng) {
      this._renderToPNG(svgStr, bounds.width, bounds.height);
    }
  }

  _renderToPNG(svgStr, w, h) {
    const img = new Image();
    const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);

    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0);
        canvas.toBlob((blob) => {
          if (blob) {
            this._downloadFile(blob, 'image/png', 'render_export.png');
          }
          URL.revokeObjectURL(url);
        }, 'image/png');
      }
    };

    img.src = url;
  }

  _exportJSON() {
    const canvas = window.App?.managers?.['canvas'];
    if (!canvas) return;

    // Export a structured format of nodes and connections for rig-texturing engines
    const data = {
      version: '1.0',
      rigName: 'MANNSEJRO_RIG',
      nodes: [],
      strokes: [],
      faces: []
    };

    canvas.mainLayer.querySelectorAll('.geometry-node, .skeleton-node').forEach(node => {
      data.nodes.push({
        id: node.id,
        x: parseFloat(node.getAttribute('cx')),
        y: parseFloat(node.getAttribute('cy')),
        parent: node.getAttribute('data-parent') || null,
        isParent: node.classList.contains('geometry-parent-node') || node.classList.contains('skeleton-parent-node')
      });
    });

    canvas.mainLayer.querySelectorAll('.geometry-stroke, .skeleton-stroke').forEach(stroke => {
      data.strokes.push({
        id: stroke.id,
        vertices: stroke.getAttribute('data-vertices') || null,
        startNode: stroke.getAttribute('data-node-start') || null,
        endNode: stroke.getAttribute('data-node-end') || null,
        curve: parseFloat(stroke.getAttribute('data-curve') || '0'),
        closed: stroke.getAttribute('data-closed') === 'true',
        strokeColor: stroke.getAttribute('stroke'),
        strokeWidth: parseFloat(stroke.getAttribute('stroke-width') || '2')
      });
    });

    canvas.mainLayer.querySelectorAll('.geometry-face-fill').forEach(face => {
      data.faces.push({
        id: face.id,
        vertices: face.getAttribute('data-vertices') || null,
        strokeId: face.getAttribute('data-stroke-id') || null,
        fillColor: face.getAttribute('fill'),
        fillOpacity: parseFloat(face.getAttribute('fill-opacity') || '0.2')
      });
    });

    this._downloadFile(JSON.stringify(data, null, 2), 'application/json', 'rig_export.json');
  }

  _downloadFile(content, mimeType, filename) {
    const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 100);
  }

  destroy() {
    if (this.container) this.container.innerHTML = '';
  }
}

window.CameraOutputPanel = CameraOutputPanel;
