/**
 * BrushTool — Freehand raster texture brush.
 *
 * Mechanics:
 *   - Allows freehand drawing directly on selected closed face fill elements.
 *   - Draws colored strokes that are clipped to the face boundaries using SVG clipPath tags,
 *     ensuring clean texturing boundaries (vector-contained texturing).
 */
class BrushTool {
  constructor(canvasManager) {
    this.canvas = canvasManager;
    this._listeners = {};

    this._isDragging = false;
    this._brushStroke = null;
    this._activePoints = [];

    this._bindEvents();
  }

  // ── Coordinates ──────────────────────────────────────────────────

  _screenToWorld(e) {
    const rect = this.canvas.svg.getBoundingClientRect();
    return {
      cx: (e.clientX - rect.left - this.canvas.panX) / this.canvas.zoom,
      cy: (e.clientY - rect.top - this.canvas.panY) / this.canvas.zoom
    };
  }

  // ── Face Boundary Resolution ─────────────────────────────────────

  /**
   * Find if cursor is over any face fill element.
   * If over a face, we can clip brush strokes inside it.
   */
  _getFaceAt(screenX, screenY) {
    const faces = this.canvas.mainLayer.querySelectorAll('.geometry-face-fill');
    let hit = null;

    faces.forEach(face => {
      const prev = face.style.pointerEvents;
      face.style.pointerEvents = 'fill';
      const el = document.elementFromPoint(screenX, screenY);
      face.style.pointerEvents = prev;
      if (el === face) hit = face;
    });

    return hit;
  }

  // ── Events ───────────────────────────────────────────────────────

  _bindEvents() {
    this._onMouseDown = (e) => {
      if (window.AppState?.get('tool:active') !== 'Brush') return;
      if (e.button !== 0) return; // Left click only

      const hitFace = this._getFaceAt(e.clientX, e.clientY);
      if (!hitFace) {
        // Only allow painting when over a closed face area
        return;
      }

      e.preventDefault();
      e.stopPropagation();

      const { cx, cy } = this._screenToWorld(e);
      this._isDragging = true;
      this._activePoints = [{ x: cx, y: cy }];

      this._startBrushStroke(cx, cy, hitFace);
    };

    this._onMouseMove = (e) => {
      if (!this._isDragging || !this._brushStroke) return;

      const { cx, cy } = this._screenToWorld(e);
      this._activePoints.push({ x: cx, y: cy });

      this._updateBrushStroke();
    };

    this._onMouseUp = (e) => {
      if (!this._isDragging) return;
      this._isDragging = false;

      this._finalizeBrushStroke();
    };

    this.canvas.svg.addEventListener('mousedown', this._onMouseDown);
    window.addEventListener('mousemove', this._onMouseMove);
    window.addEventListener('mouseup', this._onMouseUp);
  }

  // ── Draw Operations ──────────────────────────────────────────────

  _startBrushStroke(x, y, targetFace) {
    const strokeId = 'br' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    this._brushStroke = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    this._brushStroke.setAttribute('id', strokeId);
    this._brushStroke.setAttribute('class', 'texture-brush-stroke');

    const brushColor = window.AppState?.get('brush:color') || '#e11d48'; // Rich rose color
    const brushWidth = window.AppState?.get('brush:size') || '8';
    const brushOpacity = window.AppState?.get('brush:opacity') || '0.8';

    this._brushStroke.setAttribute('stroke', brushColor);
    this._brushStroke.setAttribute('stroke-width', brushWidth);
    this._brushStroke.setAttribute('stroke-opacity', brushOpacity);
    this._brushStroke.setAttribute('stroke-linecap', 'round');
    this._brushStroke.setAttribute('stroke-linejoin', 'round');
    this._brushStroke.setAttribute('fill', 'none');
    this._brushStroke.setAttribute('d', `M ${x.toFixed(1)} ${y.toFixed(1)}`);
    this._brushStroke.style.pointerEvents = 'none';

    // ── Vector Contained Clipping ──────────────────────────────────
    // Create or reuse an SVG clipPath for the target face
    let clipId = 'clip_' + targetFace.id;
    let clipPath = this.canvas.svg.querySelector('#' + clipId);

    if (!clipPath) {
      // Find defs layer or create it
      let defs = this.canvas.svg.querySelector('defs');
      if (!defs) {
        defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
        this.canvas.svg.insertBefore(defs, this.canvas.svg.firstChild);
      }

      clipPath = document.createElementNS('http://www.w3.org/2000/svg', 'clipPath');
      clipPath.setAttribute('id', clipId);

      const faceClone = targetFace.cloneNode(true);
      faceClone.removeAttribute('id');
      faceClone.removeAttribute('fill');
      faceClone.removeAttribute('fill-opacity');
      faceClone.removeAttribute('stroke');
      faceClone.style.pointerEvents = 'none';

      clipPath.appendChild(faceClone);
      defs.appendChild(clipPath);
    }

    // Apply clipping mask to the brush stroke
    this._brushStroke.setAttribute('clip-path', `url(#${clipId})`);
    this._brushStroke.setAttribute('data-target-face', targetFace.id);

    // Insert brush stroke directly after the target face fill so it stays within the face layer hierarchy
    targetFace.parentNode.insertBefore(this._brushStroke, targetFace.nextSibling);

    this.publish('brush-start', { strokeId, color: brushColor, size: brushWidth });
  }

  _updateBrushStroke() {
    if (!this._brushStroke || this._activePoints.length === 0) return;

    // Convert drawn points list into smooth path
    const points = this._activePoints;
    let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;

    if (points.length === 2) {
      d += ` L ${points[1].x.toFixed(1)} ${points[1].y.toFixed(1)}`;
    } else {
      // Midpoint-quadratic bezier smoothing
      for (let i = 1; i < points.length - 1; i++) {
        const xc = (points[i].x + points[i + 1].x) / 2;
        const yc = (points[i].y + points[i + 1].y) / 2;
        d += ` Q ${points[i].x.toFixed(1)} ${points[i].y.toFixed(1)}, ${xc.toFixed(1)} ${yc.toFixed(1)}`;
      }
      // Connect to final point
      const last = points[points.length - 1];
      d += ` L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;
    }

    this._brushStroke.setAttribute('d', d);
  }

  _finalizeBrushStroke() {
    if (!this._brushStroke) return;

    // Undo/Redo support for texturing
    if (window.AppHistory) {
      const strokeId = this._brushStroke.id;
      const strokeEl = this._brushStroke;

      window.AppHistory.execute({
        name: 'Texture Paint Brush',
        execute: () => {},
        undo: () => {
          const s = document.getElementById(strokeId);
          if (s) s.remove();
        }
      });
    }

    this._brushStroke = null;
    this._activePoints = [];
    this.canvas.publish('graph-changed', {});
  }

  // ── Public API ───────────────────────────────────────────────────

  cancel() {
    if (this._brushStroke) {
      this._brushStroke.remove();
      this._brushStroke = null;
    }
    this._activePoints = [];
    this._isDragging = false;
  }

  subscribe(event, callback) {
    if (!this._listeners[event]) this._listeners[event] = [];
    this._listeners[event].push(callback);
  }

  publish(event, data) {
    if (!this._listeners[event]) return;
    this._listeners[event].forEach(cb => cb(data));
  }
}

window.BrushTool = BrushTool;
