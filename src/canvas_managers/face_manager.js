/**
 * FaceManager — Detects closed polygon cycles in the node-line graph.
 * When 3+ nodes form an enclosed area via connected lines, a face polygon
 * is created with a semi-transparent blue tint.
 * 
 * Listens for 'graph-changed' events to rebuild faces after create/delete.
 * Provides updateFacePositions() for efficient position sync during drags.
 */
class FaceManager {
  constructor(canvasManager) {
    this.canvas = canvasManager;
    this._listeners = {};
    this.faces = []; // Array of { polygonEl, vertexIds: [], vertexNodes: [] }
    this._rebuildTimeout = null;

    this.init();
  }

  init() {
    // Rebuild faces whenever the graph changes (debounced)
    this.canvas.subscribe('graph-changed', () => {
      clearTimeout(this._rebuildTimeout);
      this._rebuildTimeout = setTimeout(() => this.rebuildFaces(), 80);
    });
  }

  /**
   * Find all closed cycles in the node-line graph and create face polygons.
   * Algorithm: For each edge (S,E), BFS from E to S excluding the direct edge.
   * If a path exists, S→E→path→S forms a cycle = a face.
   */
  rebuildFaces() {
    this.clearFaces();

    const lines = this.canvas.mainLayer.querySelectorAll('.geometry-line');
    if (lines.length < 3) return; // Need at least 3 edges for a cycle

    const nodeMap = {};
    const adj = {};

    lines.forEach(l => {
      const s = l._nodeStart;
      const e = l._nodeEnd;
      if (!s || !e) return;

      const sNode = document.getElementById(s);
      const eNode = document.getElementById(e);
      if (!sNode || !eNode) return;

      nodeMap[s] = sNode;
      nodeMap[e] = eNode;

      if (!adj[s]) adj[s] = [];
      if (!adj[e]) adj[e] = [];
      if (!adj[s].includes(e)) adj[s].push(e);
      if (!adj[e].includes(s)) adj[e].push(s);
    });

    if (Object.keys(adj).length < 3) return;

    const seenCycles = new Set();
    const allEdges = [];
    const processedEdges = new Set();

    lines.forEach(l => {
      if (l._nodeStart && l._nodeEnd) {
        const key = l._nodeStart < l._nodeEnd
          ? l._nodeStart + '|' + l._nodeEnd
          : l._nodeEnd + '|' + l._nodeStart;
        if (!processedEdges.has(key)) {
          allEdges.push([l._nodeStart, l._nodeEnd]);
          processedEdges.add(key);
        }
      }
    });

    // For each unique edge, try to find a cycle
    for (const [startS, startE] of allEdges) {
      if (!adj[startS] || !adj[startE]) continue;

      // BFS from startE to startS, excluding direct edge startE→startS
      const queue = [];
      const visited = new Set([startE]);

      // Initialize: neighbors of startE, excluding startS
      for (const nb of adj[startE]) {
        if (nb === startS) continue; // Skip direct edge
        queue.push({ node: nb, path: [startE, nb] });
        visited.add(nb);
      }

      let cycle = null;

      while (queue.length > 0 && !cycle) {
        const { node, path } = queue.shift();
        if (path.length > 10) continue; // Limit cycle size for performance

        for (const nb of (adj[node] || [])) {
          if (nb === startS) {
            // Found cycle! path is [startE, n1, n2, ..., node]
            // Full cycle vertices: [startS, startE, n1, n2, ..., node]
            cycle = [startS, ...path]; // [startS, startE, n1, ..., node]
            break;
          }
          if (!visited.has(nb)) {
            visited.add(nb);
            queue.push({ node: nb, path: [...path, nb] });
          }
        }
      }

      if (cycle && cycle.length >= 3) { // At least 3 unique vertices (triangle+)
        const cycleNodes = cycle; // Already starts with startS and ends with some node
        const canonical = [...cycleNodes].sort().join('|');

        if (!seenCycles.has(canonical)) {
          seenCycles.add(canonical);
          this._createFace(cycleNodes, nodeMap);
        }
      }
    }

    if (this.faces.length > 0) {
      this.publish('faces-updated', { count: this.faces.length });
    }
  }

  /**
   * Create an SVG polygon for a face cycle.
   */
  _createFace(vertexIds, nodeMap) {
    const points = vertexIds.map(id => {
      const node = nodeMap[id];
      if (!node) return null;
      return node.getAttribute('cx') + ',' + node.getAttribute('cy');
    }).filter(Boolean).join(' ');

    if (!points) return;

    const polygon = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
    polygon.setAttribute('points', points);
    polygon.setAttribute('fill', 'rgba(59, 130, 246, 0.1)');
    polygon.setAttribute('stroke', 'rgba(59, 130, 246, 0.3)');
    polygon.setAttribute('stroke-width', 1);
    polygon.setAttribute('stroke-linejoin', 'round');
    polygon.setAttribute('class', 'geometry-face');
    polygon.setAttribute('data-vertices', vertexIds.join(','));
    polygon.style.pointerEvents = 'fill';
    polygon.style.cursor = 'pointer';

    // Insert at the very start of mainLayer so faces render behind everything
    if (this.canvas.mainLayer.firstChild) {
      this.canvas.mainLayer.insertBefore(polygon, this.canvas.mainLayer.firstChild);
    } else {
      this.canvas.mainLayer.appendChild(polygon);
    }

    this.faces.push({
      polygonEl: polygon,
      vertexIds: vertexIds,
      vertexNodes: vertexIds.map(id => nodeMap[id]).filter(Boolean)
    });
  }

  /**
   * Remove all face polygons from the canvas.
   */
  clearFaces() {
    this.faces.forEach(f => {
      if (f.polygonEl && f.polygonEl.parentNode) {
        f.polygonEl.remove();
      }
    });
    this.faces = [];
  }

  /**
   * Update face polygon positions (call during/after node movement).
   * Efficient: only updates point coordinates, does not rebuild.
   */
  updateFacePositions() {
    this.faces.forEach(face => {
      const points = face.vertexIds.map(id => {
        const node = document.getElementById(id);
        if (!node) return null;
        return node.getAttribute('cx') + ',' + node.getAttribute('cy');
      }).filter(Boolean).join(' ');

      if (points && face.polygonEl) {
        face.polygonEl.setAttribute('points', points);
      }
    });
  }

  /**
   * Get a face by its polygon element.
   */
  getFaceByElement(el) {
    return this.faces.find(f => f.polygonEl === el);
  }

  /**
   * Get total face count.
   */
  getFaceCount() {
    return this.faces.length;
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

window.FaceManager = FaceManager;
