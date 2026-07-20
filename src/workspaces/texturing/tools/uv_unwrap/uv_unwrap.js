/**
 * UVUnwrapTool — Texture coordinate layout editor.
 *
 * Mechanics:
 *   - Allows rotating, translating, and scaling texture coordinates mapped inside face fills.
 *   - Simulates 2D UV mapping coordinates on a planar projection.
 */
class UVUnwrapTool {
  constructor(canvasManager) {
    this.canvas = canvasManager;
    this._listeners = {};

    this._activeFace = null;
    this._isDragging = false;
    this._startWorld = null;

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
      if (window.AppState?.get('tool:active') !== 'UVUnwrap') return;
      if (e.button !== 0) return; // Left click

      const face = this._getFaceAt(e.clientX, e.clientY);
      if (face) {
        e.preventDefault();
        e.stopPropagation();
        this._activeFace = face;
        this._isDragging = true;
        this._startWorld = this._screenToWorld(e);

        this.publish('uv-selected', { faceId: face.id });
      }
    };

    this._onMouseMove = (e) => {
      if (!this._isDragging || !this._activeFace || !this._startWorld) return;

      const { cx, cy } = this._screenToWorld(e);
      const dx = cx - this._startWorld.cx;
      const dy = cy - this._startWorld.cy;

      this._adjustUVOffsets(dx, dy);

      this._startWorld = { cx, cy };
    };

    this._onMouseUp = () => {
      this._isDragging = false;
      this._startWorld = null;
    };

    this.canvas.svg.addEventListener('mousedown', this._onMouseDown);
    window.addEventListener('mousemove', this._onMouseMove);
    window.addEventListener('mouseup', this._onMouseUp);
  }

  _adjustUVOffsets(dx, dy) {
    if (!this._activeFace) return;

    // UV Translation simulated via visual texture offset attributes
    const ox = parseFloat(this._activeFace.getAttribute('data-uv-offset-x') || '0');
    const oy = parseFloat(this._activeFace.getAttribute('data-uv-offset-y') || '0');

    const nx = ox + dx;
    const ny = oy + dy;

    this._activeFace.setAttribute('data-uv-offset-x', String(nx));
    this._activeFace.setAttribute('data-uv-offset-y', String(ny));

    // Update pattern transform if the face has an image pattern fill
    const fillAttr = this._activeFace.getAttribute('fill');
    if (fillAttr && fillAttr.startsWith('url(#')) {
      const patternId = fillAttr.slice(5, -1);
      const pattern = document.getElementById(patternId);
      if (pattern) {
        pattern.setAttribute('patternTransform', `translate(${nx}, ${ny})`);
      }
    }

    this.publish('uv-changed', {
      faceId: this._activeFace.id,
      u: nx.toFixed(1),
      v: ny.toFixed(1)
    });

    this.canvas.publish('graph-changed', {});
  }

  // ── Public API ───────────────────────────────────────────────────

  cancel() {
    this._isDragging = false;
    this._activeFace = null;
    this._startWorld = null;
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

window.UVUnwrapTool = UVUnwrapTool;
