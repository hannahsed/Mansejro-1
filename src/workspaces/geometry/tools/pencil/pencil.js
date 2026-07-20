/**
 * PencilTool — Path-drawing tool with smart node generation, hand-shakiness smoothing,
 * and parameterized distribution of nodes based on Properties Panel.
 *
 * Drawing Mechanics:
 *   - Drag on canvas with mouse/finger to draw a freehand path.
 *   - Shows real-time sketch preview while drawing.
 *   - On release (mouseup/touchend), the system filters coordinates to reduce noise/shakiness (Smoothness),
 *     detects closed loops, and distributes the target Node Count across the path.
 *   - Places nodes dynamically on the canvas, preserving parent-child relationships and rendering smooth splines.
 */
class PencilTool {
  constructor(canvasManager) {
    this.canvas = canvasManager;
    this._listeners = {};

    this.isDrawing = false;
    this.rawPoints = [];
    this._freehandPath = null;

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

  _findNearbyNode(cx, cy, radius = 30) {
    const nodes = Array.from(this.canvas.mainLayer.querySelectorAll('.geometry-node:not(.geometry-parent-node)'));
    let closestNode = null;
    let minDist = radius;

    for (const node of nodes) {
      const nx = parseFloat(node.getAttribute('cx'));
      const ny = parseFloat(node.getAttribute('cy'));
      if (isNaN(nx) || isNaN(ny)) continue;

      const dist = Math.hypot(nx - cx, ny - cy);
      if (dist < minDist) {
        minDist = dist;
        closestNode = node;
      }
    }
    return closestNode;
  }

  _updateHoverHighlight(node) {
    this._clearHoverHighlight();
    if (node) {
      node.setAttribute('stroke', '#ef4444');
      node.setAttribute('stroke-width', '4');
      this._highlightedNode = node;
    }
  }

  _clearHoverHighlight() {
    if (this._highlightedNode) {
      this._highlightedNode.setAttribute('stroke', '#3b82f6');
      this._highlightedNode.setAttribute('stroke-width', '2');
      this._highlightedNode = null;
    }
  }

  _bindEvents() {
    this._onMouseDown = (e) => {
      if (window.AppState?.get('tool:active') !== 'Pencil') return;
      if (e.button !== 0) return; // Only left-click / single-touch

      e.preventDefault();
      e.stopPropagation();

      const { cx, cy } = this._screenToWorld(e);
      const nearby = this._findNearbyNode(cx, cy, 30);
      
      if (nearby) {
        this._startNodeId = nearby.id;
        const nx = parseFloat(nearby.getAttribute('cx'));
        const ny = parseFloat(nearby.getAttribute('cy'));
        this.rawPoints = [{ x: nx, y: ny }];
      } else {
        this._startNodeId = null;
        this.rawPoints = [{ x: cx, y: cy }];
      }

      this.isDrawing = true;
      this._endNodeTarget = null;

      const strokeColor = window.AppState?.get('pencil:stroke-color') || '#334155';
      this._freehandPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      this._freehandPath.setAttribute('class', 'pencil-freehand-preview');
      this._freehandPath.setAttribute('stroke', strokeColor);
      this._freehandPath.setAttribute('stroke-width', '1.5');
      this._freehandPath.setAttribute('stroke-linecap', 'round');
      this._freehandPath.setAttribute('stroke-linejoin', 'round');
      this._freehandPath.setAttribute('fill', 'none');
      this._freehandPath.setAttribute('opacity', '0.7');
      
      this._updateFreehandPreview();
      this.canvas.overlayLayer.appendChild(this._freehandPath);
    };

    this._onMouseMove = (e) => {
      if (window.AppState?.get('tool:active') !== 'Pencil') {
        this._clearHoverHighlight();
        return;
      }

      const { cx, cy } = this._screenToWorld(e);

      if (!this.isDrawing) {
        const nearby = this._findNearbyNode(cx, cy, 30);
        this._updateHoverHighlight(nearby);
        return;
      }

      e.preventDefault();
      e.stopPropagation();

      this.rawPoints.push({ x: cx, y: cy });
      this._updateFreehandPreview();
      
      const nearby = this._findNearbyNode(cx, cy, 30);
      if (nearby && nearby.id !== this._startNodeId) {
         this._updateHoverHighlight(nearby);
         this._endNodeTarget = nearby;
      } else {
         this._clearHoverHighlight();
         this._endNodeTarget = null;
      }
    };

    this._onMouseUp = (e) => {
      if (window.AppState?.get('tool:active') !== 'Pencil') return;
      if (!this.isDrawing) return;

      e.preventDefault();
      e.stopPropagation();

      this.isDrawing = false;
      this._clearHoverHighlight();

      if (this._freehandPath) {
        this._freehandPath.remove();
        this._freehandPath = null;
      }

      this._generateGeometryFromRawPoints();
    };

    this._onKeyDown = (e) => {
      if (window.AppState?.get('tool:active') !== 'Pencil') return;
      if (e.key === 'Escape') {
        this.cancel();
      }
    };

    this.canvas.svg.addEventListener('mousedown', this._onMouseDown);
    window.addEventListener('mousemove', this._onMouseMove);
    window.addEventListener('mouseup', this._onMouseUp);
    window.addEventListener('keydown', this._onKeyDown);
  }

  // ── Real-time Preview ───────────────────────────────────────────

  _updateFreehandPreview() {
    if (!this._freehandPath || this.rawPoints.length === 0) return;
    
    const points = this.rawPoints;
    let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
    if (points.length === 2) {
      d += ` L ${points[1].x.toFixed(1)} ${points[1].y.toFixed(1)}`;
    } else {
      for (let i = 1; i < points.length - 1; i++) {
        const xc = (points[i].x + points[i + 1].x) / 2;
        const yc = (points[i].y + points[i + 1].y) / 2;
        d += ` Q ${points[i].x.toFixed(1)} ${points[i].y.toFixed(1)}, ${xc.toFixed(1)} ${yc.toFixed(1)}`;
      }
      const last = points[points.length - 1];
      d += ` L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;
    }
    
    this._freehandPath.setAttribute('d', d);
  }

  // ── Geometry Processing & Node Placement ───────────────────────

  _generateGeometryFromRawPoints() {
    if (this.rawPoints.length < 2) return;

    // 1. Gather configured parameters from AppState
    const isAutoNodeCount = window.AppState?.get('pencil:auto-node-count') !== false;
    const nodeCountSlider = window.AppState?.get('pencil:node-count') || 8;
    const evenness = window.AppState?.get('pencil:evenness') !== undefined ? window.AppState?.get('pencil:evenness') : 0.5;
    const smoothness = window.AppState?.get('pencil:smoothness') !== undefined ? window.AppState?.get('pencil:smoothness') : 0.5;
    const autoFill = window.AppState?.get('pencil:auto-fill') !== false;
    const strokeColor = window.AppState?.get('pencil:stroke-color') || '#334155';
    const fillColor = window.AppState?.get('pencil:fill-color') || '#3b82f6';
    const fillOpacity = window.AppState?.get('pencil:fill-opacity') || 0.15;

    // 2. Filter raw points to reduce noise/hand shakiness based on smoothness setting
    let processedPoints = this._smoothPoints(this.rawPoints, smoothness);

    // 3. Detect closed shape & Snapping
    let startPt = processedPoints[0];
    let endPt = processedPoints[processedPoints.length - 1];

    if (this._endNodeTarget) {
      endPt = { 
        x: parseFloat(this._endNodeTarget.getAttribute('cx')), 
        y: parseFloat(this._endNodeTarget.getAttribute('cy'))
      };
      processedPoints[processedPoints.length - 1] = endPt;
    }

    const dist = Math.hypot(startPt.x - endPt.x, startPt.y - endPt.y);
    const isNaturallyClosed = dist < 45 && processedPoints.length > 5;
    const isClosed = isNaturallyClosed || (this._startNodeId && this._endNodeTarget && this._startNodeId === this._endNodeTarget.id);

    if (isClosed && !this._endNodeTarget) {
      // Naturally closed loops just link the end back to the start
      processedPoints.push({ ...startPt });
    }

    // 4. Compute cumulative distances along the processed polyline
    const cumulativeDistances = [0];
    for (let i = 1; i < processedPoints.length; i++) {
      const d = Math.hypot(processedPoints[i].x - processedPoints[i - 1].x, processedPoints[i].y - processedPoints[i - 1].y);
      cumulativeDistances.push(cumulativeDistances[i - 1] + d);
    }
    const totalLength = cumulativeDistances[cumulativeDistances.length - 1];
    if (totalLength <= 0) return;

    // 5. Calculate target fractional positions (t_i) for each node
    const targetFractions = [];
    let N;

    if (isAutoNodeCount) {
      N = Math.max(3, Math.round(totalLength / Math.max(10, 100 - nodeCountSlider * 1.5)));
      // Inform the UI of the computed node count
      if (window.AppState) window.AppState.set('pencil:node-count', N);
      const nodeCountVal = document.getElementById('pencil-node-count-val');
      const nodeCountInput = document.getElementById('pencil-node-count');
      if (nodeCountVal) nodeCountVal.textContent = N;
      if (nodeCountInput) nodeCountInput.value = N;
    } else {
      N = nodeCountSlider;
    }

    for (let i = 0; i < N; i++) {
      const f_even = i / (N - 1);
      const rawIdx = Math.round(i * (processedPoints.length - 1) / (N - 1));
      const f_raw = cumulativeDistances[rawIdx] / totalLength;
      const t = evenness * f_even + (1 - evenness) * f_raw;
      targetFractions.push(t);
    }

    // 6. Generate the node coordinates by interpolating along the polyline
    const generatedCoords = targetFractions.map(t => this._interpolatePointAtFraction(processedPoints, cumulativeDistances, t));

    // 7. Create parent and node elements on canvas
    let parentId;
    if (this._startNodeId) {
      const startNodeEl = document.getElementById(this._startNodeId);
      parentId = startNodeEl ? (startNodeEl.getAttribute('data-parent') || this._startNodeId) : null;
    }

    if (!parentId) {
      parentId = 'gp' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      const parentX = generatedCoords[0].x;
      const parentY = generatedCoords[0].y;
      const parentNode = this.canvas.createNode(parentX, parentY, {
        id: parentId,
        radius: (window.AppState?.get('settings:node-size-screen') || 5) * 1.5,
        fill: '#f59e0b',
        stroke: '#fbbf24',
        strokeWidth: 2
      });
      parentNode.classList.add('geometry-parent-node');
      if (typeof window._nodeScaler?.updateNode === 'function') {
        window._nodeScaler.updateNode(parentNode);
      }
    }

    // Create unique nodes
    const nodeIds = [];
    const numUniqueNodes = isClosed ? N - 1 : N;

    for (let i = 0; i < numUniqueNodes; i++) {
      let nodeId;
      const pt = generatedCoords[i];

      if (i === 0 && this._startNodeId) {
        nodeId = this._startNodeId;
      } else if (i === numUniqueNodes - 1 && this._endNodeTarget && !isClosed) {
        nodeId = this._endNodeTarget.id;
      } else {
        nodeId = this._createNode(pt.x, pt.y);
        const nodeEl = document.getElementById(nodeId);
        if (nodeEl) nodeEl.setAttribute('data-parent', parentId);
      }
      nodeIds.push(nodeId);
    }

    // List of vertex IDs for the stroke. If closed, repeat the first node ID at the end
    const vertexIds = [...nodeIds];
    if (isClosed) {
      vertexIds.push(nodeIds[0]);
    }

    // Link children to parent
    const parentNode = document.getElementById(parentId);
    if (parentNode) {
      const existingChildrenAttr = parentNode.getAttribute('data-children');
      const existingChildren = existingChildrenAttr ? existingChildrenAttr.split(',') : [];
      const allChildren = Array.from(new Set([...existingChildren, ...nodeIds]));
      parentNode.setAttribute('data-children', allChildren.join(','));
    }

    // 8. Create the geometry stroke element
    const strokeId = 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const strokePath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    strokePath.setAttribute('id', strokeId);
    strokePath.setAttribute('class', 'geometry-stroke');
    strokePath.setAttribute('stroke', strokeColor);
    strokePath.setAttribute('stroke-width', '2');
    strokePath.setAttribute('stroke-linecap', 'round');
    strokePath.setAttribute('fill', 'none');
    strokePath.setAttribute('data-vertices', vertexIds.join(','));
    // Store smoothness as the curve parameter (so that buildSplinePathD curves the spline smoothly)
    strokePath.setAttribute('data-curve', smoothness.toFixed(2));
    strokePath.setAttribute('data-closed', isClosed ? 'true' : 'false');
    strokePath.setAttribute('data-parent', parentId);
    this.canvas.mainLayer.appendChild(strokePath);

    parentNode.setAttribute('data-strokes', strokeId);

    // 9. If closed and autoFill is enabled, create face fill behind the stroke
    let faceId = null;
    let faceVertexIds = null;

    if (autoFill) {
      if (isClosed) {
        faceVertexIds = [...vertexIds];
      } else if (this._startNodeId && this._endNodeTarget && this._startNodeId !== this._endNodeTarget.id) {
        // Find shortest path between start and end using existing strokes, excluding the one we just created
        const path = this._findShortestPath(this._startNodeId, this._endNodeTarget.id, strokeId);
        if (path) {
          faceVertexIds = [...nodeIds]; // from start to end
          // Pop the end node to avoid duplication, then add the path back to the start
          faceVertexIds.pop();
          for (let i = path.length - 1; i >= 0; i--) {
            faceVertexIds.push(path[i]);
          }
        }
      }
    }

    if (faceVertexIds && faceVertexIds.length >= 3) {
      faceId = 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      const faceFill = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      faceFill.setAttribute('id', faceId);
      faceFill.setAttribute('class', 'geometry-face-fill');
      faceFill.setAttribute('fill', fillColor);
      faceFill.setAttribute('fill-opacity', fillOpacity);
      faceFill.setAttribute('stroke', 'none');
      faceFill.style.pointerEvents = 'none';
      faceFill.setAttribute('data-vertices', faceVertexIds.join(','));
      faceFill.setAttribute('data-curve', smoothness.toFixed(2));
      faceFill.setAttribute('data-closed', 'true');
      faceFill.setAttribute('data-stroke-id', strokeId); // The primary stroke that closed it

      // Insert face fill BEFORE stroke
      this.canvas.mainLayer.insertBefore(faceFill, strokePath);
      strokePath.setAttribute('data-face-id', faceId);
      
      const parentStrokes = (parentNode.getAttribute('data-strokes') || '').split(',').filter(Boolean);
      parentStrokes.push(faceId);
      parentNode.setAttribute('data-strokes', parentStrokes.join(','));
    }

    // Rebuild path to render beautiful smooth spline with spline_utils.js
    if (typeof window.rebuildStrokePath === 'function') {
      window.rebuildStrokePath(strokePath);
    }

    // 10. Add to Undo/Redo history
    if (window.AppHistory) {
      const sId = strokeId;
      const fId = faceId;
      const pId = parentId;
      const createdNodes = [...nodeIds];

      window.AppHistory.execute({
        name: isClosed ? 'Draw Closed Shape (Pencil)' : 'Draw Path (Pencil)',
        execute: () => {},
        undo: () => {
          const s = document.getElementById(sId); if (s) s.remove();
          const f = document.getElementById(fId); if (f) f.remove();
          const p = document.getElementById(pId); if (p) p.remove();
          createdNodes.forEach(nid => {
            const n = document.getElementById(nid);
            if (n) n.remove();
          });
          this._updateTotalNodes();
          this.canvas.publish('graph-changed', {});
        }
      });
    }

    this._updateTotalNodes();
    this.canvas.publish('graph-changed', {});
    this.publish('stroke-ended', { strokeId, vertexIds });
  }

  // ── Helper Math ──────────────────────────────────────────────────

  _findShortestPath(startId, endId, excludeStrokeId = null) {
    const adj = {};
    const strokes = this.canvas.mainLayer.querySelectorAll('.geometry-stroke, .skeleton-stroke');
    strokes.forEach(stroke => {
      if (stroke.classList.contains('geometry-face-fill')) return;
      if (excludeStrokeId && stroke.id === excludeStrokeId) return;
      
      const vAttr = stroke.getAttribute('data-vertices');
      if (vAttr) {
        const verts = vAttr.split(',').filter(Boolean);
        const closed = stroke.getAttribute('data-closed') === 'true';
        for (let i = 0; i < verts.length - 1; i++) {
          const a = verts[i];
          const b = verts[i+1];
          if (!adj[a]) adj[a] = [];
          if (!adj[b]) adj[b] = [];
          if (!adj[a].includes(b)) adj[a].push(b);
          if (!adj[b].includes(a)) adj[b].push(a);
        }
        if (closed && verts.length > 2) {
          const a = verts[verts.length - 1];
          const b = verts[0];
          if (!adj[a]) adj[a] = [];
          if (!adj[b]) adj[b] = [];
          if (!adj[a].includes(b)) adj[a].push(b);
          if (!adj[b].includes(a)) adj[b].push(a);
        }
      }
    });

    if (!adj[startId] || !adj[endId]) return null;

    const queue = [[startId]];
    const visited = new Set([startId]);

    while (queue.length > 0) {
      const path = queue.shift();
      const curr = path[path.length - 1];

      if (curr === endId) return path;

      const neighbors = adj[curr] || [];
      for (const n of neighbors) {
        if (!visited.has(n)) {
          visited.add(n);
          queue.push([...path, n]);
        }
      }
    }
    return null;
  }

  _smoothPoints(pts, smoothness) {
    if (pts.length < 3 || smoothness <= 0) return pts;
    
    // Smoothness is between 0 and 1. Use a small window to avoid detail loss.
    const windowSize = Math.max(1, Math.round(smoothness * 5));
    if (windowSize <= 1) return pts;

    let smoothed = [];
    for (let i = 0; i < pts.length; i++) {
      // Pin the very first and very last point to the raw input
      if (i === 0 || i === pts.length - 1) {
        smoothed.push({ x: pts[i].x, y: pts[i].y });
        continue;
      }
      
      let sumX = 0, sumY = 0, count = 0;
      const start = Math.max(0, i - Math.floor(windowSize / 2));
      const end = Math.min(pts.length - 1, i + Math.floor(windowSize / 2));
      for (let j = start; j <= end; j++) {
        sumX += pts[j].x;
        sumY += pts[j].y;
        count++;
      }
      smoothed.push({ x: sumX / count, y: sumY / count });
    }
    return smoothed;
  }

  _interpolatePointAtFraction(points, cumulativeDistances, fraction) {
    const totalLength = cumulativeDistances[cumulativeDistances.length - 1];
    const targetDist = fraction * totalLength;

    if (targetDist <= 0) return { ...points[0] };
    if (targetDist >= totalLength) return { ...points[points.length - 1] };

    // Binary search to find segment
    let low = 0;
    let high = points.length - 1;
    while (low < high - 1) {
      const mid = Math.floor((low + high) / 2);
      if (cumulativeDistances[mid] <= targetDist) {
        low = mid;
      } else {
        high = mid;
      }
    }

    const p0 = points[low];
    const p1 = points[high];
    const d0 = cumulativeDistances[low];
    const d1 = cumulativeDistances[high];

    const segmentLength = d1 - d0;
    if (segmentLength <= 0) return { ...p0 };

    const t = (targetDist - d0) / segmentLength;
    return {
      x: p0.x + (p1.x - p0.x) * t,
      y: p0.y + (p1.y - p0.y) * t
    };
  }

  _createNode(x, y) {
    const nodeRadius = window.AppState?.get('settings:node-size-screen') || 5;
    const nodeId = 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const node = this.canvas.createNode(x, y, {
      id: nodeId,
      radius: nodeRadius,
      fill: '#3b82f6',
      stroke: '#ffffff',
      strokeWidth: 2
    });
    node.classList.add('geometry-node');
    if (typeof window._nodeScaler?.updateNode === 'function') {
      window._nodeScaler.updateNode(node);
    }
    return nodeId;
  }

  _updateTotalNodes() {
    if (window.AppState) {
      const geoCount = this.canvas.mainLayer.querySelectorAll('.geometry-node:not(.geometry-parent-node)').length;
      const skelCount = this.canvas.mainLayer.querySelectorAll('.skeleton-node').length;
      window.AppState.set('graph:total-nodes', geoCount + skelCount);
    }
  }

  // ── Public API ───────────────────────────────────────────────────

  cancel() {
    this.isDrawing = false;
    if (this._freehandPath) {
      this._freehandPath.remove();
      this._freehandPath = null;
    }
    this.rawPoints = [];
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

window.PencilTool = PencilTool;
