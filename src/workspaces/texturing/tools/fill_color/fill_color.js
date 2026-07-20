/**
 * FillColorTool — Floods closed faces on the canvas with chosen colors.
 *
 * Mechanics:
 *   - Hovering highlights face fill elements with a subtle interactive outline.
 *   - Clicking sets the face element's `fill` and `fill-opacity` styles or attributes,
 *     pushing details directly to the Undo history.
 */
class FillColorTool {
  constructor(canvasManager) {
    this.canvas = canvasManager;
    this._listeners = {};

    this._hoveredFace = null;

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

  // ── Hit Testing ──────────────────────────────────────────────────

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
      if (window.AppState?.get('tool:active') !== 'PaintBucket') return;
      if (e.button !== 0) return; // Left click

      const hitFace = this._getFaceAt(e.clientX, e.clientY);
      if (hitFace) {
        e.preventDefault();
        e.stopPropagation();
        this._fillFace(hitFace);
      }
    };

    this._onMouseMove = (e) => {
      if (window.AppState?.get('tool:active') !== 'PaintBucket') return;

      const hitFace = this._getFaceAt(e.clientX, e.clientY);

      if (hitFace !== this._hoveredFace) {
        if (this._hoveredFace) {
          this._hoveredFace.classList.remove('hovered');
        }
        this._hoveredFace = hitFace;
        if (this._hoveredFace) {
          this._hoveredFace.classList.add('hovered');
        }
      }
    };

    this.canvas.svg.addEventListener('mousedown', this._onMouseDown);
    this.canvas.svg.addEventListener('mousemove', this._onMouseMove);
  }

  // ── Fill Operation ───────────────────────────────────────────────

  _fillFace(face) {
    let fillColor = window.AppState?.get('fillbucket:color') || '#3b82f6';
    let fillOpacity = window.AppState?.get('fillbucket:solid') ? '1' : String(window.AppState?.get('fillbucket:opacity') || 0.2);

    const fillImage = window.AppState?.get('fillbucket:image');
    let addedPattern = null;

    if (fillImage) {
      let defs = this.canvas.svg.querySelector('defs');
      if (!defs) {
        defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
        this.canvas.svg.insertBefore(defs, this.canvas.svg.firstChild);
      }

      const patternId = 'pattern-' + face.id + '-' + Date.now().toString(36);
      addedPattern = document.createElementNS('http://www.w3.org/2000/svg', 'pattern');
      addedPattern.setAttribute('id', patternId);
      addedPattern.setAttribute('patternUnits', 'userSpaceOnUse');
      addedPattern.setAttribute('width', '500');
      addedPattern.setAttribute('height', '500');

      const image = document.createElementNS('http://www.w3.org/2000/svg', 'image');
      image.setAttribute('href', fillImage);
      image.setAttribute('width', '500');
      image.setAttribute('height', '500');
      image.setAttribute('preserveAspectRatio', 'xMidYMid slice');
      addedPattern.appendChild(image);
      defs.appendChild(addedPattern);

      fillColor = `url(#${patternId})`;
      
      // Inherit previous UV offsets if any
      const ox = parseFloat(face.getAttribute('data-uv-offset-x') || '0');
      const oy = parseFloat(face.getAttribute('data-uv-offset-y') || '0');
      if (ox !== 0 || oy !== 0) {
        addedPattern.setAttribute('patternTransform', `translate(${ox}, ${oy})`);
      }
    }

    const oldColor = face.getAttribute('fill');
    const oldOpacity = face.getAttribute('fill-opacity') || '0.15';

    // Apply inline style directly so it overrides CSS styles,
    // and store as attributes so serializers can extract them.
    face.style.fill = fillColor;
    face.style.fillOpacity = fillOpacity;
    face.setAttribute('fill', fillColor);
    face.setAttribute('fill-opacity', fillOpacity);

    // Undo/Redo support for paint bucket
    if (window.AppHistory) {
      const faceId = face.id;
      const c = fillColor;
      const o = fillOpacity;
      const oc = oldColor;
      const oo = oldOpacity;
      const pid = addedPattern ? addedPattern.id : null;

      window.AppHistory.execute({
        name: 'Flood Fill Color',
        execute: () => {},
        undo: () => {
          const el = document.getElementById(faceId);
          if (el) {
            el.style.fill = oc || '';
            el.style.fillOpacity = oo || '';
            if (oc) el.setAttribute('fill', oc);
            else el.removeAttribute('fill');
            el.setAttribute('fill-opacity', oo);
          }
          if (pid) {
             const pat = document.getElementById(pid);
             if (pat) pat.remove();
          }
          this.canvas.publish('graph-changed', {});
        }
      });
    }

    this.canvas.publish('graph-changed', {});
    this.publish('filled', { faceId: face.id, color: fillColor, opacity: fillOpacity });
  }

  // ── Public API ───────────────────────────────────────────────────

  cancel() {
    if (this._hoveredFace) {
      this._hoveredFace.classList.remove('hovered');
      this._hoveredFace = null;
    }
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

window.FillColorTool = FillColorTool;
