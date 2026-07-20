/**
 * ShapesTool — High-fidelity primitive shape generator.
 *
 * Drawing Mechanics:
 *   - Click and drag on canvas to draw geometric shapes.
 *   - Supports Rectangle, Circle, Ellipse, Regular Polygon, and Star shapes.
 *   - Generates fully interactive spline-node structures that integrate perfectly with the editor.
 *
 * Configures details via AppState (shapes:type, shapes:sides, etc).
 */
class ShapesTool {
  constructor(canvasManager) {
    this.canvas = canvasManager;
    this._listeners = {};

    this._startWorld = null;
    this._previewShape = null;
    this._isDragging = false;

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

  // ── Events ───────────────────────────────────────────────────────

  _bindEvents() {
    this._onMouseDown = (e) => {
      if (window.AppState?.get('tool:active') !== 'Shapes') return;
      if (e.button !== 0) return; // Left-click only

      const { cx, cy } = this._screenToWorld(e);
      this._startWorld = { cx, cy };
      this._isDragging = true;

      this._createPreviewElement(cx, cy);
    };

    this._onMouseMove = (e) => {
      if (!this._isDragging || !this._startWorld) return;

      const { cx, cy } = this._screenToWorld(e);
      this._updatePreviewElement(cx, cy);
    };

    this._onMouseUp = (e) => {
      if (!this._isDragging || !this._startWorld) return;
      this._isDragging = false;

      const { cx, cy } = this._screenToWorld(e);
      this._removePreviewElement();

      // Only build if we dragged at least a tiny bit
      const dx = cx - this._startWorld.cx;
      const dy = cy - this._startWorld.cy;
      if (Math.hypot(dx, dy) > 2 / this.canvas.zoom) {
        this._buildShape(cx, cy);
      }

      this._startWorld = null;
    };

    this.canvas.svg.addEventListener('mousedown', this._onMouseDown);
    window.addEventListener('mousemove', this._onMouseMove);
    window.addEventListener('mouseup', this._onMouseUp);
  }

  // ── Previews ─────────────────────────────────────────────────────

  _createPreviewElement(x, y) {
    this._previewShape = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    this._previewShape.setAttribute('fill', 'rgba(37, 99, 235, 0.05)');
    this._previewShape.setAttribute('stroke', '#2563eb');
    this._previewShape.setAttribute('stroke-width', '1.5');
    this._previewShape.setAttribute('stroke-dasharray', '4 3');
    this._previewShape.style.pointerEvents = 'none';
    this.canvas.overlayLayer.appendChild(this._previewShape);
  }

  _updatePreviewElement(cx, cy) {
    if (!this._previewShape || !this._startWorld) return;

    const type = window.AppState?.get('shapes:type') || 'rectangle';
    const x1 = this._startWorld.cx;
    const y1 = this._startWorld.cy;
    const w = cx - x1;
    const h = cy - y1;

    let d = '';

    if (type === 'rectangle') {
      d = `M ${x1} ${y1} L ${cx} ${y1} L ${cx} ${cy} L ${x1} ${cy} Z`;
    } else if (type === 'circle' || type === 'ellipse') {
      const rx = Math.abs(w);
      const ry = type === 'circle' ? rx : Math.abs(h);
      // SVG path approximation of an ellipse
      d = `M ${x1 - rx} ${y1}
           A ${rx} ${ry} 0 1 0 ${x1 + rx} ${y1}
           A ${rx} ${ry} 0 1 0 ${x1 - rx} ${y1} Z`;
    } else if (type === 'polygon') {
      const sides = window.AppState?.get('shapes:sides') || 5;
      const r = Math.hypot(w, h);
      d = this._getPolygonPathD(x1, y1, r, sides);
    } else if (type === 'star') {
      const points = window.AppState?.get('shapes:sides') || 5;
      const rOuter = Math.hypot(w, h);
      const rInner = rOuter * (window.AppState?.get('shapes:inner-radius-ratio') || 0.4);
      d = this._getStarPathD(x1, y1, rInner, rOuter, points);
    }

    this._previewShape.setAttribute('d', d);
  }

  _removePreviewElement() {
    if (this._previewShape) {
      this._previewShape.remove();
      this._previewShape = null;
    }
  }

  // ── Path Math Helpers ───────────────────────────────────────────

  _getPolygonPathD(cx, cy, r, sides) {
    const pts = [];
    for (let i = 0; i < sides; i++) {
      const angle = (i * 2 * Math.PI) / sides - Math.PI / 2;
      pts.push({
        x: cx + r * Math.cos(angle),
        y: cy + r * Math.sin(angle)
      });
    }
    return pts.map((p, i) => (i === 0 ? 'M' : 'L') + ` ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ') + ' Z';
  }

  _getStarPathD(cx, cy, rInner, rOuter, points) {
    const pts = [];
    const n = points * 2;
    for (let i = 0; i < n; i++) {
      const angle = (i * Math.PI) / points - Math.PI / 2;
      const r = i % 2 === 0 ? rOuter : rInner;
      pts.push({
        x: cx + r * Math.cos(angle),
        y: cy + r * Math.sin(angle)
      });
    }
    return pts.map((p, i) => (i === 0 ? 'M' : 'L') + ` ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ') + ' Z';
  }

  // ── Shape Construction ──────────────────────────────────────────

  _buildShape(cx, cy) {
    const type = window.AppState?.get('shapes:type') || 'rectangle';
    const x1 = this._startWorld.cx;
    const y1 = this._startWorld.cy;
    const w = cx - x1;
    const h = cy - y1;

    let points = [];

    // 1. Generate node positions based on type
    if (type === 'rectangle') {
      points = [
        { x: x1, y: y1 },
        { x: cx, y: y1 },
        { x: cx, y: cy },
        { x: x1, y: cy }
      ];
    } else if (type === 'circle' || type === 'ellipse') {
      const rx = Math.abs(w);
      const ry = type === 'circle' ? rx : Math.abs(h);
      const steps = 12; // Approximation using 12 vertices
      for (let i = 0; i < steps; i++) {
        const angle = (i * 2 * Math.PI) / steps;
        points.push({
          x: x1 + rx * Math.cos(angle),
          y: y1 + ry * Math.sin(angle)
        });
      }
    } else if (type === 'polygon') {
      const sides = window.AppState?.get('shapes:sides') || 5;
      const r = Math.hypot(w, h);
      for (let i = 0; i < sides; i++) {
        const angle = (i * 2 * Math.PI) / sides - Math.PI / 2;
        points.push({
          x: x1 + r * Math.cos(angle),
          y: y1 + r * Math.sin(angle)
        });
      }
    } else if (type === 'star') {
      const pointsCount = window.AppState?.get('shapes:sides') || 5;
      const rOuter = Math.hypot(w, h);
      const rInner = rOuter * (window.AppState?.get('shapes:inner-radius-ratio') || 0.4);
      const n = pointsCount * 2;
      for (let i = 0; i < n; i++) {
        const angle = (i * Math.PI) / pointsCount - Math.PI / 2;
        const r = i % 2 === 0 ? rOuter : rInner;
        points.push({
          x: x1 + r * Math.cos(angle),
          y: y1 + r * Math.sin(angle)
        });
      }
    }

    if (points.length === 0) return;

    // 2. Instantiate nodes and construct SVG group
    const parentId = 'gp' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

    const px = points[0].x;
    const py = points[0].y;

    const parentNode = this.canvas.createNode(px, py, {
      id: parentId,
      radius: (window.AppState?.get('settings:node-size-screen') || 5) * 1.5,
      fill: '#f59e0b',
      stroke: '#fbbf24',
      strokeWidth: 2
    });
    parentNode.classList.add('geometry-parent-node');

    const nodeIds = [];
    const createdNodes = [];

    points.forEach(p => {
      const nodeId = 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      const node = this.canvas.createNode(p.x, p.y, {
        id: nodeId,
        radius: window.AppState?.get('settings:node-size-screen') || 5,
        fill: '#3b82f6',
        stroke: '#ffffff',
        strokeWidth: 2
      });
      node.classList.add('geometry-node');
      node.setAttribute('data-parent', parentId);

      nodeIds.push(nodeId);
      createdNodes.push(node);

      if (typeof window._nodeScaler?.updateNode === 'function') {
        window._nodeScaler.updateNode(node);
      }
    });

    parentNode.setAttribute('data-children', nodeIds.join(','));
    if (typeof window._nodeScaler?.updateNode === 'function') {
      window._nodeScaler.updateNode(parentNode);
    }

    // 3. Create closed geometry stroke
    const strokeId = 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const strokePath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    strokePath.setAttribute('id', strokeId);
    strokePath.setAttribute('class', 'geometry-stroke');

    // Straight paths for rectangle/polygons, but curvy (1.0) for circles/ellipses
    const initialCurve = (type === 'circle' || type === 'ellipse') ? '1' : '0';

    strokePath.setAttribute('stroke', '#334155');
    strokePath.setAttribute('stroke-width', '2');
    strokePath.setAttribute('stroke-linecap', 'round');
    strokePath.setAttribute('stroke-linejoin', 'round');
    strokePath.setAttribute('fill', 'none');
    strokePath.setAttribute('data-vertices', nodeIds.join(','));
    strokePath.setAttribute('data-curve', initialCurve);
    strokePath.setAttribute('data-closed', 'true');
    strokePath.setAttribute('data-parent', parentId);
    this.canvas.mainLayer.appendChild(strokePath);

    parentNode.setAttribute('data-strokes', strokeId);

    if (typeof window.rebuildStrokePath === 'function') {
      window.rebuildStrokePath(strokePath);
    }

    // 4. Auto Face fill
    let faceFill = null;
    if (window.AppState?.get('shapes:auto-fill') !== false) {
      const faceId = 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      faceFill = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      faceFill.setAttribute('id', faceId);
      faceFill.setAttribute('class', 'geometry-face-fill');
      faceFill.setAttribute('d', strokePath.getAttribute('d'));
      faceFill.setAttribute('fill', '#3b82f6');
      faceFill.setAttribute('fill-opacity', '0.15');
      faceFill.setAttribute('stroke', 'none');
      faceFill.style.pointerEvents = 'none';
      faceFill.setAttribute('data-vertices', nodeIds.join(','));
      faceFill.setAttribute('data-curve', initialCurve);
      faceFill.setAttribute('data-closed', 'true');
      faceFill.setAttribute('data-stroke-id', strokeId);
      faceFill.setAttribute('data-parent', parentId);

      this.canvas.mainLayer.insertBefore(faceFill, strokePath);
      strokePath.setAttribute('data-face-id', faceId);

      // Append face fill ID to parent strokes
      parentNode.setAttribute('data-strokes', `${strokeId},${faceId}`);
    }

    // 5. AppState totals
    if (window.AppState) {
      const current = window.AppState.get('graph:total-nodes') || 0;
      window.AppState.set('graph:total-nodes', current + points.length);
    }

    // 6. Push to Undo history
    if (window.AppHistory) {
      const sId = strokeId;
      const fId = faceFill ? faceFill.id : null;
      const pId = parentId;
      const nodesToDelete = [...nodeIds];

      window.AppHistory.execute({
        name: `Draw ${type}`,
        execute: () => {},
        undo: () => {
          const s = document.getElementById(sId); if (s) s.remove();
          const f = document.getElementById(fId); if (f) f.remove();
          const p = document.getElementById(pId); if (p) p.remove();
          nodesToDelete.forEach(nid => { const n = document.getElementById(nid); if (n) n.remove(); });

          if (window.AppState) {
            const current = window.AppState.get('graph:total-nodes') || 0;
            window.AppState.set('graph:total-nodes', Math.max(0, current - nodesToDelete.length));
          }
          this.canvas.publish('graph-changed', {});
        }
      });
    }

    this.canvas.publish('graph-changed', {});
    this.publish('shape-drawn', { strokeId, parentId });
  }

  // ── Public API ───────────────────────────────────────────────────

  cancel() {
    this._removePreviewElement();
    this._isDragging = false;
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

window.ShapesTool = ShapesTool;
