/**
 * ExtrudeAddon — Drag to extrude new geometry from the current selection.
 *
 * MODES:
 *   Active   — Extrudes from selected elements only (needs pre-selection)
 *   Passive  — Click any node on canvas to extrude from it directly
 *
 * Works across all Edit Tool selection modes:
 *   NODE mode  — Extrudes a new stroke from the source node(s)
 *   LINE mode  — Extrudes a new quad strip from source line segment(s)
 *   FACE mode  — Extrudes a new face (prism side) from source face(s)
 *   STROKE mode — Extrudes a duplicate stroke offset in the drag direction
 *
 * Integration: instantiated by SelectPanel, activated via a button.
 * When active, intercepts mouse events on the canvas and creates new geometry.
 */
class ExtrudeAddon {
  constructor(canvasManager, selectTool) {
    this.canvas = canvasManager;
    this.selectTool = selectTool;
    this._listeners = {};
    this._active = false;
    this._passive = false; // false = Active, true = Passive
    this._isDragging = false;
    this._startWorld = null;
    this._previewElements = [];
    this._passiveSourceNode = null; // Node found on click in passive mode
  }

  setMode(passive) {
    this._passive = passive;
  }

  get active() { return this._active; }

  activate() {
    if (this._active) return;
    this._active = true;
    this.selectTool._addonDragging = true;
    this.canvas.svg.style.cursor = 'crosshair';
    this._bindCanvasEvents();
    this.publish('extrude-activated', {});
  }

  deactivate() {
    if (!this._active) return;
    this._active = false;
    this._isDragging = false;
    this._passiveSourceNode = null;
    this.selectTool._addonDragging = false;
    this._removePreviews();
    this._unbindCanvasEvents();
    this.canvas.svg.style.cursor = 'default';
    this.publish('extrude-deactivated', {});
  }

  _screenToWorld(e) {
    const rect = this.canvas.svg.getBoundingClientRect();
    return {
      cx: (e.clientX - rect.left - this.canvas.panX) / this.canvas.zoom,
      cy: (e.clientY - rect.top - this.canvas.panY) / this.canvas.zoom
    };
  }

  /**
   * Find the nearest geometry/skeleton node to world coords (cx, cy).
   */
  _findNearestNode(cx, cy) {
    const hitRadius = (window.AppState?.get('settings:select-threshold') || 10) / this.canvas.zoom;
    const nodes = this.canvas.mainLayer.querySelectorAll('.geometry-node, .skeleton-node');
    let closest = null;
    let closestDist = hitRadius;
    nodes.forEach(node => {
      const nx = parseFloat(node.getAttribute('cx'));
      const ny = parseFloat(node.getAttribute('cy'));
      const d = Math.hypot(cx - nx, cy - ny);
      if (d < closestDist) { closestDist = d; closest = node; }
    });
    return closest;
  }

  // ── Events ──────────────────────────────────────────────────

  _bindCanvasEvents() {
    this._onMouseDown = (e) => {
      if (!this._active || window.AppState?.get('tool:active') !== 'Edit') return;
      if (e.button !== 0) return;

      const { cx, cy } = this._screenToWorld(e);
      this._startWorld = { cx, cy };
      this._isDragging = true;
      this._passiveSourceNode = null;

      // Passive mode: find the node under cursor
      if (this._passive) {
        this._passiveSourceNode = this._findNearestNode(cx, cy);
        if (!this._passiveSourceNode) {
          // No node found — cancel this drag
          this._isDragging = false;
          this._startWorld = null;
        }
      }
    };

    this._onMouseMove = (e) => {
      if (!this._isDragging || !this._startWorld) return;

      const { cx, cy } = this._screenToWorld(e);
      const dx = cx - this._startWorld.cx;
      const dy = cy - this._startWorld.cy;

      // Minimum drag distance to start showing preview
      if (Math.hypot(dx, dy) < 2 / this.canvas.zoom) return;

      this._removePreviews();
      this._updatePreview(dx, dy);
    };

    this._onMouseUp = (e) => {
      if (!this._isDragging || !this._startWorld) return;
      this._isDragging = false;

      const { cx, cy } = this._screenToWorld(e);
      const dx = cx - this._startWorld.cx;
      const dy = cy - this._startWorld.cy;

      if (Math.hypot(dx, dy) > 2 / this.canvas.zoom) {
        this._removePreviews();
        this._executeExtrude(dx, dy);
      }

      this._startWorld = null;
      this._passiveSourceNode = null;
    };

    this.canvas.svg.addEventListener('mousedown', this._onMouseDown);
    window.addEventListener('mousemove', this._onMouseMove);
    window.addEventListener('mouseup', this._onMouseUp);
  }

  _unbindCanvasEvents() {
    if (this._onMouseDown) this.canvas.svg.removeEventListener('mousedown', this._onMouseDown);
    if (this._onMouseMove) window.removeEventListener('mousemove', this._onMouseMove);
    if (this._onMouseUp) window.removeEventListener('mouseup', this._onMouseUp);
    this._onMouseDown = null;
    this._onMouseMove = null;
    this._onMouseUp = null;
  }

  _removePreviews() {
    this._previewElements.forEach(el => el.remove());
    this._previewElements = [];
  }

  // ── Source resolution ────────────────────────────────────────

  /**
   * Returns the effective source nodes for extrude.
   * Active mode: uses selected elements.
   * Passive mode: uses the node found on mousedown.
   */
  _getSourceNodes() {
    if (this._passive && this._passiveSourceNode) {
      return [this._passiveSourceNode];
    }
    // Active mode: filter selected elements to nodes only
    return this.selectTool.selectedElements.filter(n =>
      n.classList.contains('geometry-node') || n.classList.contains('skeleton-node')
    );
  }

  // ── Preview (dashed lines showing extrusion direction) ───────

  _updatePreview(dx, dy) {
    if (this._passive && this._passiveSourceNode) {
      this._previewNodeExtrudeFromNodes([this._passiveSourceNode], dx, dy);
      return;
    }
    const mode = this.selectTool.selectMode;
    if (mode === 'node') {
      this._previewNodeExtrudeFromNodes(
        this.selectTool.selectedElements.filter(n =>
          n.classList.contains('geometry-node') || n.classList.contains('skeleton-node')
        ), dx, dy
      );
    } else if (mode === 'line') {
      this._previewLineExtrude(dx, dy);
    } else if (mode === 'face') {
      this._previewFaceExtrude(dx, dy);
    } else if (mode === 'stroke') {
      this._previewStrokeExtrude(dx, dy);
    }
  }

  _previewNodeExtrudeFromNodes(nodes, dx, dy) {
    nodes.forEach(node => {
      const nx = parseFloat(node.getAttribute('cx'));
      const ny = parseFloat(node.getAttribute('cy'));

      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', nx); line.setAttribute('y1', ny);
      line.setAttribute('x2', nx + dx); line.setAttribute('y2', ny + dy);
      line.setAttribute('stroke', '#f59e0b');
      line.setAttribute('stroke-width', '1.5');
      line.setAttribute('stroke-dasharray', '4 3');
      line.setAttribute('opacity', '0.7');
      line.style.pointerEvents = 'none';
      this.canvas.overlayLayer.appendChild(line);
      this._previewElements.push(line);

      const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      circle.setAttribute('cx', nx + dx);
      circle.setAttribute('cy', ny + dy);
      circle.setAttribute('r', '4');
      circle.setAttribute('fill', 'none');
      circle.setAttribute('stroke', '#f59e0b');
      circle.setAttribute('stroke-width', '1.5');
      circle.setAttribute('stroke-dasharray', '3 2');
      circle.setAttribute('opacity', '0.6');
      circle.style.pointerEvents = 'none';
      this.canvas.overlayLayer.appendChild(circle);
      this._previewElements.push(circle);
    });
  }

  _previewLineExtrude(dx, dy) {
    this.selectTool._selectedSegments.forEach(seg => {
      const stroke = document.getElementById(seg.strokeId);
      if (!stroke) return;

      if (stroke.classList.contains('skeleton-stroke')) {
        const sn = document.getElementById(stroke.getAttribute('data-node-start'));
        const en = document.getElementById(stroke.getAttribute('data-node-end'));
        if (!sn || !en) return;
        const x1 = parseFloat(sn.getAttribute('cx')) + dx;
        const y1 = parseFloat(sn.getAttribute('cy')) + dy;
        const x2 = parseFloat(en.getAttribute('cx')) + dx;
        const y2 = parseFloat(en.getAttribute('cy')) + dy;
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', x1); line.setAttribute('y1', y1);
        line.setAttribute('x2', x2); line.setAttribute('y2', y2);
        line.setAttribute('stroke', '#f59e0b');
        line.setAttribute('stroke-width', '1.5');
        line.setAttribute('stroke-dasharray', '4 3');
        line.setAttribute('opacity', '0.7');
        line.style.pointerEvents = 'none';
        this.canvas.overlayLayer.appendChild(line);
        this._previewElements.push(line);
      } else {
        const verts = (stroke.getAttribute('data-vertices') || '').split(',').filter(Boolean);
        const i = seg.segIndex;
        const n1 = document.getElementById(verts[i]);
        const n2 = document.getElementById(verts[(i + 1) % verts.length]);
        if (!n1 || !n2) return;

        const ox1 = parseFloat(n1.getAttribute('cx')) + dx;
        const oy1 = parseFloat(n1.getAttribute('cy')) + dy;
        const ox2 = parseFloat(n2.getAttribute('cx')) + dx;
        const oy2 = parseFloat(n2.getAttribute('cy')) + dy;
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', ox1); line.setAttribute('y1', oy1);
        line.setAttribute('x2', ox2); line.setAttribute('y2', oy2);
        line.setAttribute('stroke', '#f59e0b');
        line.setAttribute('stroke-width', '1.5');
        line.setAttribute('stroke-dasharray', '4 3');
        line.setAttribute('opacity', '0.7');
        line.style.pointerEvents = 'none';
        this.canvas.overlayLayer.appendChild(line);
        this._previewElements.push(line);

        [n1, n2].forEach(n => {
          const nx = parseFloat(n.getAttribute('cx'));
          const ny = parseFloat(n.getAttribute('cy'));
          const side = document.createElementNS('http://www.w3.org/2000/svg', 'line');
          side.setAttribute('x1', nx); side.setAttribute('y1', ny);
          side.setAttribute('x2', nx + dx); side.setAttribute('y2', ny + dy);
          side.setAttribute('stroke', '#f59e0b');
          side.setAttribute('stroke-width', '1');
          side.setAttribute('stroke-dasharray', '3 3');
          side.setAttribute('opacity', '0.4');
          side.style.pointerEvents = 'none';
          this.canvas.overlayLayer.appendChild(side);
          this._previewElements.push(side);
        });
      }
    });
  }

  _previewFaceExtrude(dx, dy) {
    this.selectTool.selectedElements.forEach(face => {
      if (!face.classList.contains('geometry-face-fill')) return;
      const strokeId = face.getAttribute('data-stroke-id');
      const stroke = strokeId ? document.getElementById(strokeId) : null;
      if (!stroke) return;

      const verts = (stroke.getAttribute('data-vertices') || '').split(',').filter(Boolean);
      const points = verts.map(vid => {
        const n = document.getElementById(vid);
        return n ? { x: parseFloat(n.getAttribute('cx')) + dx, y: parseFloat(n.getAttribute('cy')) + dy } : null;
      }).filter(Boolean);

      if (points.length < 3) return;

      const d = window.buildSplinePathD
        ? window.buildSplinePathD(points, parseFloat(stroke.getAttribute('data-curve') || '0'), true)
        : points.map((p, i) => (i === 0 ? 'M' : 'L') + p.x.toFixed(1) + ',' + p.y.toFixed(1)).join(' ') + ' Z';

      const preview = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      preview.setAttribute('d', d);
      preview.setAttribute('fill', '#f59e0b');
      preview.setAttribute('fill-opacity', '0.15');
      preview.setAttribute('stroke', '#f59e0b');
      preview.setAttribute('stroke-width', '1.5');
      preview.setAttribute('stroke-dasharray', '4 3');
      preview.setAttribute('opacity', '0.6');
      preview.style.pointerEvents = 'none';
      this.canvas.overlayLayer.appendChild(preview);
      this._previewElements.push(preview);
    });
  }

  _previewStrokeExtrude(dx, dy) {
    this.selectTool.selectedElements.forEach(stroke => {
      if (!stroke.classList.contains('geometry-stroke')) return;
      if (stroke.classList.contains('geometry-face-fill')) return;

      const verts = (stroke.getAttribute('data-vertices') || '').split(',').filter(Boolean);
      const points = verts.map(vid => {
        const n = document.getElementById(vid);
        return n ? { x: parseFloat(n.getAttribute('cx')) + dx, y: parseFloat(n.getAttribute('cy')) + dy } : null;
      }).filter(Boolean);

      if (points.length < 2) return;

      const curve = parseFloat(stroke.getAttribute('data-curve') || '0');
      const isClosed = stroke.getAttribute('data-closed') === 'true';
      const d = window.buildSplinePathD
        ? window.buildSplinePathD(points, curve, isClosed)
        : points.map((p, i) => (i === 0 ? 'M' : 'L') + p.x.toFixed(1) + ',' + p.y.toFixed(1)).join(' ');

      const preview = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      preview.setAttribute('d', d);
      preview.setAttribute('fill', 'none');
      preview.setAttribute('stroke', '#f59e0b');
      preview.setAttribute('stroke-width', '1.5');
      preview.setAttribute('stroke-dasharray', '4 3');
      preview.setAttribute('opacity', '0.7');
      preview.style.pointerEvents = 'none';
      this.canvas.overlayLayer.appendChild(preview);
      this._previewElements.push(preview);
    });
  }

  // ── Execute Extrusion ────────────────────────────────────────

  _executeExtrude(dx, dy) {
    // Passive mode always extrudes from the clicked node
    if (this._passive && this._passiveSourceNode) {
      const created = this._extrudeNodesFromList([this._passiveSourceNode], dx, dy);
      if (created.length > 0) {
        this._tryMergeEndNodes(created);
        this._pushUndo(created);
      }
      if (this.canvas) this.canvas.publish('graph-changed', {});
      return;
    }

    // Active mode: extrude from current selection mode
    const mode = this.selectTool.selectMode;
    const created = [];

    if (mode === 'node') {
      const nodes = this.selectTool.selectedElements.filter(n =>
        n.classList.contains('geometry-node') || n.classList.contains('skeleton-node')
      );
      created.push(...this._extrudeNodesFromList(nodes, dx, dy));
    } else if (mode === 'line') {
      created.push(...this._extrudeLines(dx, dy));
    } else if (mode === 'face') {
      created.push(...this._extrudeFaces(dx, dy));
    } else if (mode === 'stroke') {
      created.push(...this._extrudeStrokes(dx, dy));
    }

    if (created.length > 0) {
      this._tryMergeEndNodes(created);
      this._pushUndo(created);
    }
    if (this.canvas) this.canvas.publish('graph-changed', {});
  }

  // ── End-Node Snap Merge ───────────────────────────────────

  /**
   * After extrusion, check each newly created end-node for a nearby
   * existing node. If found within snap distance, merge the new node
   * into the existing one (replace all references, remove the new node).
   */
  _tryMergeEndNodes(created) {
    const newNodes = created.filter(el =>
      el.tagName === 'circle' &&
      (el.classList.contains('geometry-node') || el.classList.contains('skeleton-node'))
    );
    if (newNodes.length === 0) return;

    const newIds = new Set(newNodes.map(n => n.id));
    const mergedAway = new Set(); // IDs of new nodes that got merged

    newNodes.forEach(newNode => {
      if (mergedAway.has(newNode.id)) return; // already merged into something else
      const nx = parseFloat(newNode.getAttribute('cx'));
      const ny = parseFloat(newNode.getAttribute('cy'));
      const existing = this._findNearbyExistingNode(nx, ny, newIds);
      if (!existing) return;

      // Merge: replace newNode with existing in all geometry
      this._replaceNodeInAllGeometry(newNode.id, existing.id);
      mergedAway.add(newNode.id);

      // Remove the new node from DOM
      newNode.remove();

      // Clean up parent's data-children
      const parentId = newNode.getAttribute('data-parent');
      if (parentId) {
        const parent = document.getElementById(parentId);
        if (parent) {
          const children = (parent.getAttribute('data-children') || '').split(',').filter(Boolean);
          parent.setAttribute('data-children', children.filter(c => c !== newNode.id).join(','));
        }
      }

      // If existing node has no parent, inherit from the merged node's parent
      if (!existing.getAttribute('data-parent') && parentId) {
        existing.setAttribute('data-parent', parentId);
        const parent = document.getElementById(parentId);
        if (parent) {
          const children = (parent.getAttribute('data-children') || '').split(',').filter(Boolean);
          if (!children.includes(existing.id)) {
            children.push(existing.id);
            parent.setAttribute('data-children', children.join(','));
          }
        }
      }
    });

    // Remove merged nodes from the created array so undo doesn't try to delete them
    for (let i = created.length - 1; i >= 0; i--) {
      if (mergedAway.has(created[i].id)) {
        created.splice(i, 1);
      }
    }
  }

  /**
   * Find the nearest existing node to (x, y), excluding nodes in excludeIds.
   * Uses the snap distance setting.
   */
  _findNearbyExistingNode(x, y, excludeIds) {
    const snapDist = (window.AppState?.get('settings:select-threshold') || 10) / this.canvas.zoom;
    let closest = null;
    let closestDist = snapDist;

    this.canvas.mainLayer.querySelectorAll('.geometry-node, .skeleton-node').forEach(node => {
      if (excludeIds.has(node.id)) return;
      const nx = parseFloat(node.getAttribute('cx'));
      const ny = parseFloat(node.getAttribute('cy'));
      const d = Math.hypot(x - nx, y - ny);
      if (d < closestDist) {
        closestDist = d;
        closest = node;
      }
    });

    return closest;
  }

  /**
   * Replace all references to oldNodeId with newNodeId in every
   * stroke's and face fill's data-vertices. Rebuilds paths afterward.
   */
  _replaceNodeInAllGeometry(oldNodeId, newNodeId) {
    // Update all geometry strokes
    this.canvas.mainLayer.querySelectorAll('.geometry-stroke').forEach(stroke => {
      let verts = (stroke.getAttribute('data-vertices') || '').split(',').filter(Boolean);
      const newVerts = verts.map(v => v === oldNodeId ? newNodeId : v);
      // Remove degenerate consecutive duplicates (same node twice in a row)
      const cleaned = [newVerts[0]];
      for (let i = 1; i < newVerts.length; i++) {
        if (newVerts[i] !== newVerts[i - 1]) cleaned.push(newVerts[i]);
      }
      // If closed and first==last, remove the trailing duplicate
      if (stroke.getAttribute('data-closed') === 'true' && cleaned.length > 1 && cleaned[0] === cleaned[cleaned.length - 1]) {
        cleaned.pop();
      }
      if (cleaned.length < 2) return;
      stroke.setAttribute('data-vertices', cleaned.join(','));
      if (typeof window.rebuildStrokePath === 'function') {
        window.rebuildStrokePath(stroke);
      }
    });

    // Update all face fills
    this.canvas.mainLayer.querySelectorAll('.geometry-face-fill').forEach(face => {
      let verts = (face.getAttribute('data-vertices') || '').split(',').filter(Boolean);
      const newVerts = verts.map(v => v === oldNodeId ? newNodeId : v);
      // Remove degenerate consecutive duplicates
      const cleaned = [newVerts[0]];
      for (let i = 1; i < newVerts.length; i++) {
        if (newVerts[i] !== newVerts[i - 1]) cleaned.push(newVerts[i]);
      }
      if (cleaned.length > 1 && cleaned[0] === cleaned[cleaned.length - 1]) {
        cleaned.pop();
      }
      if (cleaned.length < 3) return;
      face.setAttribute('data-vertices', cleaned.join(','));
      // Rebuild face path
      const points = cleaned.map(vid => {
        const n = document.getElementById(vid);
        return n ? { x: parseFloat(n.getAttribute('cx')), y: parseFloat(n.getAttribute('cy')) } : null;
      }).filter(Boolean);
      if (points.length >= 3) {
        const curve = parseFloat(face.getAttribute('data-curve') || '0');
        const d = window.buildSplinePathD
          ? window.buildSplinePathD(points, curve, true)
          : points.map((p, i) => (i === 0 ? 'M' : 'L') + p.x.toFixed(1) + ',' + p.y.toFixed(1)).join(' ') + ' Z';
        face.setAttribute('d', d);
      }
    });
  }

  _pushUndo(created) {
    // Capture parent attribute states for undo
    const parentSnapshots = [];
    const seenParents = new Set();
    created.forEach(el => {
      const pid = el.getAttribute('data-parent');
      if (pid && !seenParents.has(pid)) {
        seenParents.add(pid);
        const parent = document.getElementById(pid);
        if (parent) {
          parentSnapshots.push({
            parentId: pid,
            oldChildren: parent.getAttribute('data-children') || '',
            oldStrokes: parent.getAttribute('data-strokes') || ''
          });
        }
      }
    });

    if (window.AppHistory) {
      window.AppHistory.execute({
        name: 'Extrude',
        execute: () => {},
        undo: () => {
          created.forEach(el => { const e = document.getElementById(el.id); if (e) e.remove(); });
          parentSnapshots.forEach(snap => {
            const parent = document.getElementById(snap.parentId);
            if (parent) {
              parent.setAttribute('data-children', snap.oldChildren);
              parent.setAttribute('data-strokes', snap.oldStrokes);
            }
          });
          if (typeof window.updateAllParentPositions === 'function') {
            window.updateAllParentPositions();
          }
          if (this.canvas) this.canvas.publish('graph-changed', {});
        }
      });
    }
  }

  // ── Node creation helper ────────────────────────────────────

  _createNode(x, y, parentId) {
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
    if (parentId) node.setAttribute('data-parent', parentId);
    if (typeof window._nodeScaler?.updateNode === 'function') {
      window._nodeScaler.updateNode(node);
    }
    return node;
  }

  // ── Extrude implementations ──────────────────────────────────

  _extrudeNodesFromList(nodes, dx, dy) {
    const created = [];

    nodes.forEach(node => {
      const nx = parseFloat(node.getAttribute('cx'));
      const ny = parseFloat(node.getAttribute('cy'));
      const ex = nx + dx;
      const ey = ny + dy;

      const newNode = this._createNode(ex, ey, node.getAttribute('data-parent'));

      const strokeId = 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      const strokePath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      strokePath.setAttribute('id', strokeId);
      strokePath.setAttribute('class', 'geometry-stroke');
      strokePath.setAttribute('d', `M${nx.toFixed(1)},${ny.toFixed(1)} L${ex.toFixed(1)},${ey.toFixed(1)}`);
      strokePath.setAttribute('stroke', '#334155');
      strokePath.setAttribute('stroke-width', '2');
      strokePath.setAttribute('stroke-linecap', 'round');
      strokePath.setAttribute('fill', 'none');
      strokePath.setAttribute('data-vertices', `${node.id},${newNode.id}`);
      strokePath.setAttribute('data-curve', '0');
      strokePath.setAttribute('data-closed', 'false');
      this.canvas.mainLayer.appendChild(strokePath);

      // Update parent data
      const parentId = node.getAttribute('data-parent');
      if (parentId) {
        const parent = document.getElementById(parentId);
        if (parent) {
          const children = (parent.getAttribute('data-children') || '').split(',').filter(Boolean);
          if (!children.includes(newNode.id)) {
            children.push(newNode.id);
            parent.setAttribute('data-children', children.join(','));
          }
          const strokes = (parent.getAttribute('data-strokes') || '').split(',').filter(Boolean);
          if (!strokes.includes(strokeId)) {
            strokes.push(strokeId);
            parent.setAttribute('data-strokes', strokes.join(','));
          }
        }
      }

      created.push(newNode, strokePath);
    });

    return created;
  }

  _extrudeLines(dx, dy) {
    const created = [];

    this.selectTool._selectedSegments.forEach(seg => {
      const stroke = document.getElementById(seg.strokeId);
      if (!stroke) return;

      if (stroke.classList.contains('skeleton-stroke')) {
        // Create new offset nodes for the extruded bone
        const sn = document.getElementById(stroke.getAttribute('data-node-start'));
        const en = document.getElementById(stroke.getAttribute('data-node-end'));
        if (!sn || !en) return;

        const parentId = sn.getAttribute('data-parent') || en.getAttribute('data-parent');
        const nn1 = this._createNode(parseFloat(sn.getAttribute('cx')) + dx, parseFloat(sn.getAttribute('cy')) + dy, parentId);
        const nn2 = this._createNode(parseFloat(en.getAttribute('cx')) + dx, parseFloat(en.getAttribute('cy')) + dy, parentId);

        const newBoneId = 'sks' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        const newBone = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        newBone.setAttribute('id', newBoneId);
        newBone.setAttribute('class', 'skeleton-stroke');
        newBone.setAttribute('fill', stroke.getAttribute('fill') || 'rgba(139, 92, 246, 0.08)');
        newBone.setAttribute('stroke', stroke.getAttribute('stroke') || '#7c3aed');
        newBone.setAttribute('stroke-width', stroke.getAttribute('stroke-width') || '1');
        newBone.setAttribute('stroke-linejoin', 'round');
        newBone.setAttribute('data-node-start', nn1.id);
        newBone.setAttribute('data-node-end', nn2.id);
        newBone.setAttribute('data-parent', parentId || '');
        newBone.style.pointerEvents = 'stroke';
        this.canvas.mainLayer.appendChild(newBone);
        if (typeof window._rebuildArmatureBonePath === 'function') {
          window._rebuildArmatureBonePath(newBone);
        }
        created.push(nn1, nn2, newBone);
      } else {
        const verts = (stroke.getAttribute('data-vertices') || '').split(',').filter(Boolean);
        const i = seg.segIndex;
        const n1 = document.getElementById(verts[i]);
        const n2 = document.getElementById(verts[(i + 1) % verts.length]);
        if (!n1 || !n2) return;

        const parentId = n1.getAttribute('data-parent') || n2.getAttribute('data-parent');
        const nn1 = this._createNode(parseFloat(n1.getAttribute('cx')) + dx, parseFloat(n1.getAttribute('cy')) + dy, parentId);
        const nn2 = this._createNode(parseFloat(n2.getAttribute('cx')) + dx, parseFloat(n2.getAttribute('cy')) + dy, parentId);

        const sideIds = [n1.id, nn1.id, nn2.id, n2.id];
        const sideStroke = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        sideStroke.setAttribute('class', 'geometry-stroke');
        sideStroke.setAttribute('d', `M${n1.getAttribute('cx')},${n1.getAttribute('cy')} L${nn1.getAttribute('cx')},${nn1.getAttribute('cy')} L${nn2.getAttribute('cx')},${nn2.getAttribute('cy')} L${n2.getAttribute('cx')},${n2.getAttribute('cy')} Z`);
        sideStroke.setAttribute('stroke', '#334155');
        sideStroke.setAttribute('stroke-width', '2');
        sideStroke.setAttribute('stroke-linecap', 'round');
        sideStroke.setAttribute('stroke-linejoin', 'round');
        sideStroke.setAttribute('fill', 'none');
        sideStroke.setAttribute('data-vertices', sideIds.join(','));
        sideStroke.setAttribute('data-curve', '0');
        sideStroke.setAttribute('data-closed', 'true');
        this.canvas.mainLayer.appendChild(sideStroke);
        created.push(nn1, nn2, sideStroke);

        if (parentId) {
          const parent = document.getElementById(parentId);
          if (parent) {
            const children = (parent.getAttribute('data-children') || '').split(',').filter(Boolean);
            [nn1.id, nn2.id].forEach(id => { if (!children.includes(id)) children.push(id); });
            parent.setAttribute('data-children', children.join(','));
            const strokes = (parent.getAttribute('data-strokes') || '').split(',').filter(Boolean);
            strokes.push(sideStroke.id);
            parent.setAttribute('data-strokes', strokes.join(','));
          }
        }
      }
    });

    return created;
  }

  _extrudeFaces(dx, dy) {
    const created = [];

    this.selectTool.selectedElements.forEach(face => {
      if (!face.classList.contains('geometry-face-fill')) return;
      const strokeId = face.getAttribute('data-stroke-id');
      const stroke = strokeId ? document.getElementById(strokeId) : null;
      if (!stroke) return;

      const verts = (stroke.getAttribute('data-vertices') || '').split(',').filter(Boolean);
      const parentId = face.getAttribute('data-parent');

      const newNodes = verts.map(vid => {
        const n = document.getElementById(vid);
        if (!n) return null;
        return this._createNode(
          parseFloat(n.getAttribute('cx')) + dx,
          parseFloat(n.getAttribute('cy')) + dy,
          parentId
        );
      }).filter(Boolean);

      if (newNodes.length < 3) return;

      const sideId = 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      const sideStroke = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      sideStroke.setAttribute('id', sideId);
      sideStroke.setAttribute('class', 'geometry-stroke');
      sideStroke.setAttribute('d', `M${newNodes[0].getAttribute('cx')},${newNodes[0].getAttribute('cy')} ` +
        newNodes.slice(1).map(n => `L${n.getAttribute('cx')},${n.getAttribute('cy')}`).join(' ') +
        ` L${newNodes[0].getAttribute('cx')},${newNodes[0].getAttribute('cy')}`);
      sideStroke.setAttribute('stroke', '#334155');
      sideStroke.setAttribute('stroke-width', '2');
      sideStroke.setAttribute('stroke-linecap', 'round');
      sideStroke.setAttribute('stroke-linejoin', 'round');
      sideStroke.setAttribute('fill', 'none');
      sideStroke.setAttribute('data-vertices', newNodes.map(n => n.id).join(','));
      sideStroke.setAttribute('data-curve', String(parseFloat(stroke.getAttribute('data-curve') || '0')));
      sideStroke.setAttribute('data-closed', 'true');
      this.canvas.mainLayer.appendChild(sideStroke);

      // Create offset face fill
      const faceId = 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      const faceFill = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      faceFill.setAttribute('id', faceId);
      faceFill.setAttribute('class', 'geometry-face-fill');
      faceFill.setAttribute('d', sideStroke.getAttribute('d'));
      faceFill.setAttribute('fill', '#3b82f6');
      faceFill.setAttribute('fill-opacity', '0.2');
      faceFill.setAttribute('stroke', 'none');
      faceFill.style.pointerEvents = 'none';
      faceFill.setAttribute('data-vertices', newNodes.map(n => n.id).join(','));
      faceFill.setAttribute('data-curve', sideStroke.getAttribute('data-curve'));
      faceFill.setAttribute('data-closed', 'true');
      faceFill.setAttribute('data-stroke-id', sideId);
      this.canvas.mainLayer.appendChild(faceFill);
      sideStroke.setAttribute('data-face-id', faceId);

      if (parentId) {
        sideStroke.setAttribute('data-parent', parentId);
        faceFill.setAttribute('data-parent', parentId);
        const parent = document.getElementById(parentId);
        if (parent) {
          const children = (parent.getAttribute('data-children') || '').split(',').filter(Boolean);
          newNodes.forEach(n => { if (!children.includes(n.id)) children.push(n.id); });
          parent.setAttribute('data-children', children.join(','));
          const strokes = (parent.getAttribute('data-strokes') || '').split(',').filter(Boolean);
          strokes.push(sideId, faceId);
          parent.setAttribute('data-strokes', strokes.join(','));
        }
      }

      created.push(...newNodes, sideStroke, faceFill);
    });

    return created;
  }

  _extrudeStrokes(dx, dy) {
    const created = [];

    this.selectTool.selectedElements.forEach(stroke => {
      if (!stroke.classList.contains('geometry-stroke')) return;
      if (stroke.classList.contains('geometry-face-fill')) return;

      const verts = (stroke.getAttribute('data-vertices') || '').split(',').filter(Boolean);
      const parentId = stroke.getAttribute('data-parent');

      const newNodes = verts.map(vid => {
        const n = document.getElementById(vid);
        if (!n) return null;
        return this._createNode(
          parseFloat(n.getAttribute('cx')) + dx,
          parseFloat(n.getAttribute('cy')) + dy,
          parentId
        );
      }).filter(Boolean);

      if (newNodes.length < 2) return;

      const points = newNodes.map(n => ({ x: parseFloat(n.getAttribute('cx')), y: parseFloat(n.getAttribute('cy')) }));
      const curve = parseFloat(stroke.getAttribute('data-curve') || '0');
      const isClosed = stroke.getAttribute('data-closed') === 'true';
      const d = window.buildSplinePathD ? window.buildSplinePathD(points, curve, isClosed)
        : points.map((p, i) => (i === 0 ? 'M' : 'L') + p.x.toFixed(1) + ',' + p.y.toFixed(1)).join(' ');

      const newStrokeId = 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      const newStroke = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      newStroke.setAttribute('id', newStrokeId);
      newStroke.setAttribute('class', 'geometry-stroke');
      newStroke.setAttribute('d', d);
      newStroke.setAttribute('stroke', stroke.getAttribute('stroke'));
      newStroke.setAttribute('stroke-width', stroke.getAttribute('stroke-width'));
      newStroke.setAttribute('stroke-linecap', 'round');
      newStroke.setAttribute('stroke-linejoin', 'round');
      newStroke.setAttribute('fill', 'none');
      newStroke.setAttribute('data-vertices', newNodes.map(n => n.id).join(','));
      newStroke.setAttribute('data-curve', String(curve));
      newStroke.setAttribute('data-closed', String(isClosed));
      this.canvas.mainLayer.appendChild(newStroke);

      if (isClosed) {
        const faceId = 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        const faceFill = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        faceFill.setAttribute('id', faceId);
        faceFill.setAttribute('class', 'geometry-face-fill');
        faceFill.setAttribute('d', d);
        faceFill.setAttribute('fill', '#3b82f6');
        faceFill.setAttribute('fill-opacity', '0.2');
        faceFill.setAttribute('stroke', 'none');
        faceFill.style.pointerEvents = 'none';
        faceFill.setAttribute('data-vertices', newNodes.map(n => n.id).join(','));
        faceFill.setAttribute('data-curve', String(curve));
        faceFill.setAttribute('data-closed', 'true');
        faceFill.setAttribute('data-stroke-id', newStrokeId);
        this.canvas.mainLayer.appendChild(faceFill);
        newStroke.setAttribute('data-face-id', faceId);
        created.push(faceFill);

        if (parentId) faceFill.setAttribute('data-parent', parentId);
      }

      if (parentId) {
        newStroke.setAttribute('data-parent', parentId);
        const parent = document.getElementById(parentId);
        if (parent) {
          const children = (parent.getAttribute('data-children') || '').split(',').filter(Boolean);
          newNodes.forEach(n => { if (!children.includes(n.id)) children.push(n.id); });
          parent.setAttribute('data-children', children.join(','));
          const strokes = (parent.getAttribute('data-strokes') || '').split(',').filter(Boolean);
          strokes.push(newStrokeId);
          parent.setAttribute('data-strokes', strokes.join(','));
        }
      }

      created.push(...newNodes, newStroke);
    });

    return created;
  }

  // ── Public API ───────────────────────────────────────────────

  subscribe(event, callback) {
    if (!this._listeners[event]) this._listeners[event] = [];
    this._listeners[event].push(callback);
  }

  publish(event, data) {
    if (!this._listeners[event]) return;
    this._listeners[event].forEach(cb => cb(data));
  }
}

window.ExtrudeAddon = ExtrudeAddon;
