/**
 * CameraTool — Controls virtual scene camera framing zones.
 *
 * Mechanics:
 *   - Allows defining camera viewports directly on the canvas as bounding rectangular cards.
 *   - Supports dragging camera bounds, zooming within camera areas, and framing scenes.
 */
class CameraTool {
  constructor(canvasManager) {
    this.canvas = canvasManager;
    this._listeners = {};

    this._startWorld = null;
    this._cameraRect = null;
    this._isDragging = false;
    this._isMoving = false;
    this._moveOffset = null;

    this._bindEvents();
    this._loadSavedCamera();
  }

  // ── Coordinates ──────────────────────────────────────────────────

  _screenToWorld(e) {
    const rect = this.canvas.svg.getBoundingClientRect();
    return {
      cx: (e.clientX - rect.left - this.canvas.panX) / this.canvas.zoom,
      cy: (e.clientY - rect.top - this.canvas.panY) / this.canvas.zoom
    };
  }

  _getRectAt(cx, cy) {
    if (!this._cameraRect) return null;
    const rx = parseFloat(this._cameraRect.getAttribute('x'));
    const ry = parseFloat(this._cameraRect.getAttribute('y'));
    const rw = parseFloat(this._cameraRect.getAttribute('width'));
    const rh = parseFloat(this._cameraRect.getAttribute('height'));

    // Test inside boundaries (with simple padding)
    if (cx >= rx && cx <= rx + rw && cy >= ry && cy <= ry + rh) {
      return this._cameraRect;
    }
    return null;
  }

  // ── Events ───────────────────────────────────────────────────────

  _bindEvents() {
    this._onMouseDown = (e) => {
      if (window.AppState?.get('tool:active') !== 'Camera') return;
      if (e.button !== 0) return; // Left click

      const { cx, cy } = this._screenToWorld(e);
      const hit = this._getRectAt(cx, cy);

      if (hit) {
        // Drag existing camera viewport
        e.preventDefault();
        e.stopPropagation();
        this._isMoving = true;
        this._moveOffset = {
          dx: cx - parseFloat(hit.getAttribute('x')),
          dy: cy - parseFloat(hit.getAttribute('y'))
        };
      } else {
        // Draw new camera viewport bounding box
        e.preventDefault();
        e.stopPropagation();
        this._isDragging = true;
        this._startWorld = { cx, cy };
        this._createCameraRect(cx, cy);
      }
    };

    this._onMouseMove = (e) => {
      if (window.AppState?.get('tool:active') !== 'Camera') return;

      const { cx, cy } = this._screenToWorld(e);

      if (this._isDragging && this._startWorld) {
        const x = Math.min(this._startWorld.cx, cx);
        const y = Math.min(this._startWorld.cy, cy);
        const w = Math.abs(cx - this._startWorld.cx);
        const h = Math.abs(cy - this._startWorld.cy);

        this._cameraRect.setAttribute('x', x);
        this._cameraRect.setAttribute('y', y);
        this._cameraRect.setAttribute('width', w);
        this._cameraRect.setAttribute('height', h);

        this.publish('camera-changed', { x, y, width: w, height: h });
      }

      if (this._isMoving && this._cameraRect && this._moveOffset) {
        const nx = cx - this._moveOffset.dx;
        const ny = cy - this._moveOffset.dy;

        this._cameraRect.setAttribute('x', nx);
        this._cameraRect.setAttribute('y', ny);

        this.publish('camera-changed', {
          x: nx,
          y: ny,
          width: parseFloat(this._cameraRect.getAttribute('width')),
          height: parseFloat(this._cameraRect.getAttribute('height'))
        });
      }
    };

    this._onMouseUp = (e) => {
      if (window.AppState?.get('tool:active') !== 'Camera') return;

      if (this._isDragging) {
        this._isDragging = false;
        this._saveCamera();
      }

      if (this._isMoving) {
        this._isMoving = false;
        this._moveOffset = null;
        this._saveCamera();
      }

      this._startWorld = null;
    };

    this.canvas.svg.addEventListener('mousedown', this._onMouseDown);
    window.addEventListener('mousemove', this._onMouseMove);
    window.addEventListener('mouseup', this._onMouseUp);
  }

  // ── Camera Rect ──────────────────────────────────────────────────

  _createCameraRect(x, y) {
    if (this._cameraRect) this._cameraRect.remove();

    this._cameraRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    this._cameraRect.setAttribute('x', x);
    this._cameraRect.setAttribute('y', y);
    this._cameraRect.setAttribute('width', 0);
    this._cameraRect.setAttribute('height', 0);
    this._cameraRect.setAttribute('fill', 'rgba(16, 185, 129, 0.04)'); // Soft emerald green
    this._cameraRect.setAttribute('stroke', '#10b981');
    this._cameraRect.setAttribute('stroke-width', '1.5');
    this._cameraRect.setAttribute('stroke-dasharray', '6 4');
    this._cameraRect.style.cursor = 'move';
    this.canvas.overlayLayer.appendChild(this._cameraRect);
  }

  _loadSavedCamera() {
    if (!window.AppState) return;
    const bounds = window.AppState.get('camera:viewport-bounds');
    if (bounds) {
      this._createCameraRect(bounds.x, bounds.y);
      this._cameraRect.setAttribute('width', bounds.width);
      this._cameraRect.setAttribute('height', bounds.height);
      setTimeout(() => {
        this.publish('camera-changed', bounds);
      }, 50);
    }
  }

  _saveCamera() {
    if (!this._cameraRect || !window.AppState) return;
    const bounds = {
      x: parseFloat(this._cameraRect.getAttribute('x')),
      y: parseFloat(this._cameraRect.getAttribute('y')),
      width: parseFloat(this._cameraRect.getAttribute('width')),
      height: parseFloat(this._cameraRect.getAttribute('height'))
    };
    window.AppState.set('camera:viewport-bounds', bounds);
  }

  // ── Public API ───────────────────────────────────────────────────

  cancel() {}

  subscribe(event, callback) {
    if (!this._listeners[event]) this._listeners[event] = [];
    this._listeners[event].push(callback);
  }

  publish(event, data) {
    if (!this._listeners[event]) return;
    this._listeners[event].forEach(cb => cb(data));
  }
}

window.CameraTool = CameraTool;
