/**
 * RightClickManager — Handles right-click context menus on the canvas.
 * Workspace-specific context menus can be registered dynamically.
 *
 * NODE CONTEXT MENUS:
 *   Child node:  "Delete Node", "Make Parent"
 *   Parent node: "Delete Object", "Separate Parent from Object" (or "Reattach to Object" if separated)
 *
 * LINE SEGMENT CONTEXT MENU (when Edit tool has selected segments in Line mode):
 *   "Subdivide" — splits each selected segment at its midpoint
 */
class RightClickManager {
  constructor(canvasManager) {
    this.canvas = canvasManager;
    this._listeners = {};
    this.contextMenu = null;
    this.targetNode = null;

    this.init();
  }

  init() {
    this.canvas.svg.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();

      const target = e.target;

      if (target.classList.contains('geometry-node') || target.classList.contains('skeleton-node')) {
        this.targetNode = target;
        const isParent = target.classList.contains('geometry-parent-node') || target.classList.contains('skeleton-parent-node');
        if (isParent) {
          this._showParentMenu(e.clientX, e.clientY, target);
        } else {
          this._showChildMenu(e.clientX, e.clientY, target);
        }
      } else {
        // Check if we should show the line segment context menu
        this._tryShowLineMenu(e.clientX, e.clientY);
      }
    });

    document.addEventListener('mousedown', (e) => {
      if (e.button === 0) {
        // Don't hide if clicking inside the menu itself
        if (this.contextMenu && this.contextMenu.contains(e.target)) return;
        this.hideMenu();
      }
    });
    document.addEventListener('wheel', () => this.hideMenu());
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.hideMenu();
    });
  }

  // ── Line Segment Menu ───────────────────────────────────────

  _tryShowLineMenu(screenX, screenY) {
    const editTool = window.App?.managers?.['canvas-actions']?.toolInstances?.['Edit'];
    if (!editTool || editTool._selectedSegments.length === 0) {
      this.hideMenu();
      return;
    }

    this.hideMenu();
    const menu = document.createElement('div');
    menu.id = 'line-context-menu';
    menu.className = 'context-menu';

    let html = '';
    const count = editTool._selectedSegments.length;
    html += this._menuItem('subdivide', 'Subdivide', count === 1
      ? 'Split this line into two equal segments'
      : `Split ${count} selected lines at their midpoints`);
    menu.innerHTML = html;
    this._positionMenu(menu, screenX, screenY);

    menu.querySelectorAll('.context-menu-item').forEach(item => {
      item.addEventListener('click', (e) => {
        e.stopPropagation();
        const action = item.getAttribute('data-action');
        if (action === 'subdivide') this._subdivideSelectedSegments(editTool);
        this.hideMenu();
      });
    });

    this.contextMenu = menu;
  }

  /**
   * Subdivide all selected line segments at their midpoints.
   * For each segment: creates a new node at the midpoint, inserts it
   * into the stroke's vertex list, and rebuilds the stroke path.
   */
  _subdivideSelectedSegments(editTool) {
    const segments = [...editTool._selectedSegments];
    if (segments.length === 0) return;

    const undoActions = [];

    segments.forEach(seg => {
      const stroke = document.getElementById(seg.strokeId);
      if (!stroke) return;

      if (stroke.classList.contains('skeleton-stroke')) {
        // Skeleton bone: midpoint subdivision — read endpoints from linked nodes
        const startNode = document.getElementById(stroke.getAttribute('data-node-start'));
        const endNode = document.getElementById(stroke.getAttribute('data-node-end'));
        if (!startNode || !endNode) return;

        const x1 = parseFloat(startNode.getAttribute('cx'));
        const y1 = parseFloat(startNode.getAttribute('cy'));
        const x2 = parseFloat(endNode.getAttribute('cx'));
        const y2 = parseFloat(endNode.getAttribute('cy'));
        const mx = (x1 + x2) / 2;
        const my = (y1 + y2) / 2;

        // Capture old bone state for undo
        const oldD = stroke.getAttribute('d');
        const oldFill = stroke.getAttribute('fill');
        const oldStrokeColor = stroke.getAttribute('stroke');
        const oldStrokeWidth = stroke.getAttribute('stroke-width');

        // Create midpoint node (diamond-shaped skeleton joint)
        const newNodeId = 'skn' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        const nodeRadius = window.AppState?.get('settings:node-size-screen') || 5;
        const newNode = this.canvas.createNode(mx, my, {
          id: newNodeId,
          radius: nodeRadius,
          fill: '#64748b',
          stroke: 'none',
          strokeWidth: 0
        });
        newNode.classList.add('skeleton-node');
        if (typeof window._nodeScaler?.updateNode === 'function') {
          window._nodeScaler.updateNode(newNode);
        }

        // Set parent references
        const startId = stroke.getAttribute('data-node-start');
        const endId = stroke.getAttribute('data-node-end');
        [startId, endId].forEach(nid => {
          const pid = document.getElementById(nid)?.getAttribute('data-parent');
          if (pid) newNode.setAttribute('data-parent', pid);
        });

        // Create two new tapered bone PATHS replacing the old one
        const bone1Id = 'sks' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        const bone1 = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        bone1.setAttribute('id', bone1Id);
        bone1.setAttribute('class', 'skeleton-stroke');
        bone1.setAttribute('fill', oldFill || 'rgba(139, 92, 246, 0.08)');
        bone1.setAttribute('stroke', oldStrokeColor || '#7c3aed');
        bone1.setAttribute('stroke-width', oldStrokeWidth || '1');
        bone1.setAttribute('stroke-linejoin', 'round');
        bone1.setAttribute('data-node-start', startId);
        bone1.setAttribute('data-node-end', newNode.id);
        bone1.setAttribute('data-parent', stroke.getAttribute('data-parent') || '');
        bone1.style.pointerEvents = 'stroke';
        this.canvas.mainLayer.appendChild(bone1);
        if (typeof window._rebuildArmatureBonePath === 'function') {
          window._rebuildArmatureBonePath(bone1);
        }

        const bone2Id = 'sks' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        const bone2 = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        bone2.setAttribute('id', bone2Id);
        bone2.setAttribute('class', 'skeleton-stroke');
        bone2.setAttribute('fill', oldFill || 'rgba(139, 92, 246, 0.08)');
        bone2.setAttribute('stroke', oldStrokeColor || '#7c3aed');
        bone2.setAttribute('stroke-width', oldStrokeWidth || '1');
        bone2.setAttribute('stroke-linejoin', 'round');
        bone2.setAttribute('data-node-start', newNode.id);
        bone2.setAttribute('data-node-end', endId);
        bone2.setAttribute('data-parent', stroke.getAttribute('data-parent') || '');
        bone2.style.pointerEvents = 'stroke';
        this.canvas.mainLayer.appendChild(bone2);
        if (typeof window._rebuildArmatureBonePath === 'function') {
          window._rebuildArmatureBonePath(bone2);
        }

        // Update parent's data-strokes
        const parentId = stroke.getAttribute('data-parent');
        if (parentId) {
          const parent = document.getElementById(parentId);
          if (parent) {
            const strokes = (parent.getAttribute('data-strokes') || '').split(',').filter(sid => sid !== stroke.id);
            strokes.push(bone1Id, bone2Id);
            parent.setAttribute('data-strokes', strokes.join(','));
            const children = (parent.getAttribute('data-children') || '').split(',').filter(Boolean);
            if (!children.includes(newNodeId)) {
              children.push(newNodeId);
              parent.setAttribute('data-children', children.join(','));
            }
          }
        }

        stroke.remove();

        undoActions.push({
          type: 'skeleton-subdivide',
          newBone1Id: bone1Id,
          newBone2Id: bone2Id,
          newNodeId: newNodeId,
          oldBoneId: seg.strokeId,
          oldBoneAttrs: { origD: oldD, fill: oldFill, stroke: oldStrokeColor, 'stroke-width': oldStrokeWidth, 'data-parent': parentId || '' }
        });
      } else {
        // Geometry stroke: insert midpoint into vertex list
        const verts = (stroke.getAttribute('data-vertices') || '').split(',').filter(Boolean);
        const i = seg.segIndex;
        const n1 = document.getElementById(verts[i]);
        const n2 = document.getElementById(verts[(i + 1) % verts.length]);
        if (!n1 || !n2) return;

        const x1 = parseFloat(n1.getAttribute('cx'));
        const y1 = parseFloat(n1.getAttribute('cy'));
        const x2 = parseFloat(n2.getAttribute('cx'));
        const y2 = parseFloat(n2.getAttribute('cy'));
        const mx = (x1 + x2) / 2;
        const my = (y1 + y2) / 2;

        // Create midpoint node
        const newNodeId = 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        const nodeRadius = window.AppState?.get('settings:node-size-screen') || 5;
        const newNode = this.canvas.createNode(mx, my, {
          id: newNodeId,
          radius: nodeRadius,
          fill: '#3b82f6',
          stroke: '#ffffff',
          strokeWidth: 2
        });
        newNode.classList.add('geometry-node');
        if (typeof window._nodeScaler?.updateNode === 'function') {
          window._nodeScaler.updateNode(newNode);
        }

        // Inherit parent from the segment's nodes
        const parentId = n1.getAttribute('data-parent') || n2.getAttribute('data-parent');
        if (parentId) {
          newNode.setAttribute('data-parent', parentId);
          const parent = document.getElementById(parentId);
          if (parent) {
            const existingChildren = (parent.getAttribute('data-children') || '').split(',').filter(Boolean);
            existingChildren.push(newNode.id);
            parent.setAttribute('data-children', existingChildren.join(','));
          }
        }

        // Insert new node into vertex list after index i
        verts.splice(i + 1, 0, newNode.id);
        stroke.setAttribute('data-vertices', verts.join(','));

        // Rebuild the stroke path
        if (typeof window.rebuildStrokePath === 'function') {
          window.rebuildStrokePath(stroke);
        }

        // Also rebuild the face fill if this stroke has one
        let faceId = stroke.getAttribute('data-face-id');
        let faceOldVerts = null;
        let faceOldD = null;
        if (faceId) {
          const face = document.getElementById(faceId);
          if (face && face.classList.contains('geometry-face-fill')) {
            faceOldVerts = face.getAttribute('data-vertices');
            faceOldD = face.getAttribute('d');
            face.setAttribute('data-vertices', verts.join(','));
            const faceVerts = verts.map(vid => {
              const n = document.getElementById(vid);
              return n ? { x: parseFloat(n.getAttribute('cx')), y: parseFloat(n.getAttribute('cy')) } : null;
            }).filter(Boolean);
            if (faceVerts.length >= 3) {
              const curve = parseFloat(face.getAttribute('data-curve') || '0');
              const d = window.buildSplinePathD
                ? window.buildSplinePathD(faceVerts, curve, true)
                : faceVerts.map((p, idx) => (idx === 0 ? 'M' : 'L') + p.x.toFixed(1) + ',' + p.y.toFixed(1)).join(' ') + ' Z';
              face.setAttribute('d', d);
            }
          }
        }

        undoActions.push({
          type: 'geometry-subdivide',
          strokeId: seg.strokeId,
          newNodeId: newNode.id,
          segIndex: i,
          oldVerts: verts.filter(v => v !== newNode.id).join(','),
          faceId: faceId || null,
          oldFaceVerts: faceOldVerts,
          oldFaceD: faceOldD
        });
      }
    });

    // Push undo history
    if (window.AppHistory && undoActions.length > 0) {
      window.AppHistory.execute({
        name: 'Subdivide Lines',
        execute: () => {},
        undo: () => {
          undoActions.forEach(action => {
            if (action.type === 'skeleton-subdivide') {
              // Restore original bone
              const b1 = document.getElementById(action.newBone1Id);
              const b2 = document.getElementById(action.newBone2Id);
              const nn = document.getElementById(action.newNodeId);
              if (b1) b1.remove();
              if (b2) b2.remove();
              if (nn) nn.remove();
              const oldBone = document.createElementNS('http://www.w3.org/2000/svg', 'path');
              oldBone.setAttribute('id', action.oldBoneId);
              oldBone.setAttribute('class', 'skeleton-stroke');
              const a = action.oldBoneAttrs;
              oldBone.setAttribute('d', a.origD);
              oldBone.setAttribute('fill', a.fill);
              oldBone.setAttribute('stroke', a.stroke);
              oldBone.setAttribute('stroke-width', a['stroke-width']);
              oldBone.setAttribute('stroke-linejoin', 'round');
              if (a['data-parent']) oldBone.setAttribute('data-parent', a['data-parent']);
              oldBone.style.pointerEvents = 'stroke';
              this.canvas.mainLayer.appendChild(oldBone);
            } else if (action.type === 'geometry-subdivide') {
              const stroke = document.getElementById(action.strokeId);
              const nn = document.getElementById(action.newNodeId);
              if (nn) nn.remove();
              if (stroke) {
                stroke.setAttribute('data-vertices', action.oldVerts);
                if (typeof window.rebuildStrokePath === 'function') {
                  window.rebuildStrokePath(stroke);
                }
              }
              // Restore face fill if present
              if (action.faceId && action.oldFaceVerts != null) {
                const face = document.getElementById(action.faceId);
                if (face) {
                  face.setAttribute('data-vertices', action.oldFaceVerts);
                  if (action.oldFaceD) face.setAttribute('d', action.oldFaceD);
                }
              }
            }
          });
          editTool.deselectAll();
          if (this.canvas) this.canvas.publish('graph-changed', {});
        }
      });
    }

    // Clear segment selection and refresh
    editTool.deselectAll();
    if (this.canvas) this.canvas.publish('graph-changed', {});
    this.publish('subdivide-done', {});
  }

  // ── Child Node Menu ────────────────────────────────────────────

  _showChildMenu(screenX, screenY, node) {
    this.hideMenu();

    const menu = document.createElement('div');
    menu.id = 'node-context-menu';
    menu.className = 'context-menu';

    let html = '';
    html += this._menuItem('delete-node', 'Delete Node', 'Remove this node and connected lines');
    html += this._menuSeparator();
    html += this._menuItem('make-parent', 'Make Parent', 'This node becomes the parent of the object');

    menu.innerHTML = html;
    this._positionMenu(menu, screenX, screenY);

    menu.querySelectorAll('.context-menu-item').forEach(item => {
      item.addEventListener('click', (e) => {
        e.stopPropagation();
        const action = item.getAttribute('data-action');
        this._handleChildAction(action, node);
        this.hideMenu();
      });
    });

    this.contextMenu = menu;
  }

  // ── Parent Node Menu ───────────────────────────────────────────

  _showParentMenu(screenX, screenY, parentNode) {
    this.hideMenu();

    const menu = document.createElement('div');
    menu.id = 'node-context-menu';
    menu.className = 'context-menu';

    const isSeparated = parentNode.getAttribute('data-separated') === 'true';

    let html = '';
    html += this._menuItem('delete-object', 'Delete Object', 'Remove this object and all its children and strokes');
    html += this._menuSeparator();

    if (isSeparated) {
      html += this._menuItem('reattach-parent', 'Reattach to Object', 'Re-link this parent to its children for grouped movement');
    } else {
      html += this._menuItem('separate-parent', 'Separate Parent from Object', 'Decouple parent — dragging it will no longer move children');
    }

    menu.innerHTML = html;
    this._positionMenu(menu, screenX, screenY);

    menu.querySelectorAll('.context-menu-item').forEach(item => {
      item.addEventListener('click', (e) => {
        e.stopPropagation();
        const action = item.getAttribute('data-action');
        this._handleParentAction(action, parentNode);
        this.hideMenu();
      });
    });

    this.contextMenu = menu;
  }

  // ── Actions ────────────────────────────────────────────────────

  _handleChildAction(action, node) {
    if (action === 'delete-node') {
      this._deleteNode(node);
    } else if (action === 'make-parent') {
      this._makeParent(node);
    }

    this.publish('node-action', { action, node });
    if (this.canvas) this.canvas.publish('graph-changed', {});
  }

  _handleParentAction(action, parentNode) {
    if (action === 'delete-object') {
      this._deleteNode(parentNode);
    } else if (action === 'separate-parent') {
      parentNode.setAttribute('data-separated', 'true');
      if (this.canvas) this.canvas.publish('graph-changed', {});
    } else if (action === 'reattach-parent') {
      parentNode.removeAttribute('data-separated');
      if (this.canvas) this.canvas.publish('graph-changed', {});
    }

    this.publish('node-action', { action, node: parentNode });
    if (this.canvas) this.canvas.publish('graph-changed', {});
  }

  /**
   * "Make Parent" — Swap the parent role from the current parent to this child node.
   *
   * - Current parent becomes a child (blue)
   * - This child becomes the new parent (yellow)
   * - All siblings get their data-parent updated
   * - data-children and data-strokes transfer to the new parent
   */
  _makeParent(childNode) {
    const oldParentId = childNode.getAttribute('data-parent');
    if (!oldParentId) return;

    const oldParent = document.getElementById(oldParentId);
    if (!oldParent) return;

    const isSkeleton = childNode.classList.contains('skeleton-node');
    const childBlue = '#3b82f6';
    const newParentColor = isSkeleton ? '#166534' : '#f59e0b';
    const newParentStroke = isSkeleton ? '#22c55e' : '#fbbf24';
    const parentClassSuffix = isSkeleton ? 'skeleton-parent-node' : 'geometry-parent-node';

    // 1. Get current parent's children and strokes lists
    const allChildren = (oldParent.getAttribute('data-children') || '').split(',').filter(Boolean);
    const strokes = (oldParent.getAttribute('data-strokes') || '').split(',').filter(Boolean);

    // 2. Remove the promoted child from the children list
    const newChildren = allChildren.filter(cid => cid !== childNode.id);

    // 3. Add the old parent as a child of the new parent
    newChildren.push(oldParent.id);

    // 4. Demote old parent: make it a regular child node
    oldParent.classList.remove('geometry-parent-node', 'skeleton-parent-node');
    oldParent.setAttribute('fill', childBlue);
    oldParent.setAttribute('stroke', '#ffffff');
    oldParent.setAttribute('stroke-width', '2');
    oldParent.setAttribute('r', '5');
    oldParent.setAttribute('data-parent', childNode.id);

    // 5. Promote child to parent
    childNode.classList.add('geometry-parent-node', parentClassSuffix);
    childNode.setAttribute('fill', newParentColor);
    childNode.setAttribute('stroke', newParentStroke);
    childNode.setAttribute('stroke-width', '2');
    childNode.removeAttribute('data-parent');
    childNode.setAttribute('data-children', newChildren.join(','));
    childNode.setAttribute('data-strokes', strokes.join(','));

    // 6. Update all remaining children's data-parent to point to new parent
    newChildren.forEach(cid => {
      const child = document.getElementById(cid);
      if (child) {
        child.setAttribute('data-parent', childNode.id);
      }
    });

    // 7. Update strokes' data-parent
    strokes.forEach(sid => {
      const stroke = document.getElementById(sid);
      if (stroke) stroke.setAttribute('data-parent', childNode.id);
    });

    // 8. Position new parent at centroid of its children
    if (typeof window.updateParentPosition === 'function') {
      window.updateParentPosition(childNode.id);
    }
  }

  // ── Delete ──────────────────────────────────────────────────────

  _deleteNode(node) {
    const nodeId = node.id;
    const isParent = node.classList.contains('geometry-parent-node') || node.classList.contains('skeleton-parent-node');

    // Collect strokes to remove
    const strokeIdsToRemove = new Set();
    const nodeIdsToRemove = new Set([nodeId]);

    if (isParent) {
      // Parent node: remove all children and their strokes
      (node.getAttribute('data-children') || '').split(',').filter(Boolean).forEach(cid => nodeIdsToRemove.add(cid));
      (node.getAttribute('data-strokes') || '').split(',').filter(Boolean).forEach(sid => strokeIdsToRemove.add(sid));
    }

    // Find all geometry strokes that reference any node being deleted
    this.canvas.mainLayer.querySelectorAll('.geometry-stroke').forEach(stroke => {
      if (strokeIdsToRemove.has(stroke.id)) return;
      const verts = (stroke.getAttribute('data-vertices') || '').split(',').filter(Boolean);
      if (verts.some(vid => nodeIdsToRemove.has(vid))) {
        strokeIdsToRemove.add(stroke.id);
      }
    });

    // Find all skeleton strokes (bones) connected to any node being deleted
    this.canvas.mainLayer.querySelectorAll('.skeleton-stroke').forEach(bone => {
      if (strokeIdsToRemove.has(bone.id)) return;
      const startId = bone.getAttribute('data-node-start');
      const endId = bone.getAttribute('data-node-end');
      if (nodeIdsToRemove.has(startId) || nodeIdsToRemove.has(endId)) {
        strokeIdsToRemove.add(bone.id);
      }
    });

    // Find orphan geometry nodes (only in removed strokes)
    const remainingVertIds = new Set();
    this.canvas.mainLayer.querySelectorAll('.geometry-stroke').forEach(stroke => {
      if (strokeIdsToRemove.has(stroke.id)) return;
      (stroke.getAttribute('data-vertices') || '').split(',').filter(Boolean).forEach(v => remainingVertIds.add(v));
    });
    strokeIdsToRemove.forEach(sid => {
      const stroke = document.getElementById(sid);
      if (!stroke) return;
      const verts = (stroke.getAttribute('data-vertices') || '').split(',').filter(Boolean);
      if (verts.length) {
        // Geometry stroke — check for orphaned geometry nodes
        verts.forEach(vid => {
          if (!nodeIdsToRemove.has(vid) && !remainingVertIds.has(vid)) {
            nodeIdsToRemove.add(vid);
          }
        });
      } else {
        // Skeleton stroke — check for orphaned skeleton nodes
        const startId = stroke.getAttribute('data-node-start');
        const endId = stroke.getAttribute('data-node-end');
        // Check if the sibling node is still connected to another bone
        const siblingId = nodeIdsToRemove.has(startId) ? endId : startId;
        if (siblingId && !nodeIdsToRemove.has(siblingId)) {
          const stillConnected = Array.from(this.canvas.mainLayer.querySelectorAll('.skeleton-stroke')).some(b => {
            if (strokeIdsToRemove.has(b.id)) return false;
            return b.getAttribute('data-node-start') === siblingId || b.getAttribute('data-node-end') === siblingId;
          });
          if (!stillConnected) nodeIdsToRemove.add(siblingId);
        }
      }
    });

    // Clean up parent nodes that become empty
    this.canvas.mainLayer.querySelectorAll('.geometry-parent-node, .skeleton-parent-node').forEach(parent => {
      if (nodeIdsToRemove.has(parent.id)) return;
      const children = (parent.getAttribute('data-children') || '').split(',').filter(Boolean);
      const strokes = (parent.getAttribute('data-strokes') || '').split(',').filter(Boolean);
      if (children.every(cid => nodeIdsToRemove.has(cid)) && strokes.every(sid => strokeIdsToRemove.has(sid))) {
        nodeIdsToRemove.add(parent.id);
      } else {
        // Update parent's data attributes
        parent.setAttribute('data-children', children.filter(cid => !nodeIdsToRemove.has(cid)).join(','));
        parent.setAttribute('data-strokes', strokes.filter(sid => !strokeIdsToRemove.has(sid)).join(','));
      }
    });

    // Remove everything
    strokeIdsToRemove.forEach(sid => {
      const el = document.getElementById(sid);
      if (el) el.remove();
    });
    nodeIdsToRemove.forEach(nid => {
      const el = document.getElementById(nid);
      if (el) el.remove();
    });

    // Update parent positions
    if (typeof window.updateAllParentPositions === 'function') {
      window.updateAllParentPositions();
    }

    if (window.AppState) {
      const count = this.canvas.mainLayer.querySelectorAll('.geometry-node:not(.geometry-parent-node)').length;
      const skelCount = this.canvas.mainLayer.querySelectorAll('.skeleton-node').length;
      window.AppState.set('graph:total-nodes', count + skelCount, { silent: true });
    }

    this.publish('node-deleted', { nodeId });
    if (this.canvas) this.canvas.publish('graph-changed', {});
  }

  // ── Menu Helpers ───────────────────────────────────────────────

  _menuItem(action, label, desc) {
    return `<div class="context-menu-item" data-action="${action}">
      <div class="context-menu-label">${label}</div>
      <div class="context-menu-desc">${desc}</div>
    </div>`;
  }

  _menuSeparator() {
    return `<div class="context-menu-separator"></div>`;
  }

  _positionMenu(menu, screenX, screenY) {
    document.body.appendChild(menu);

    const menuRect = menu.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left = screenX;
    let top = screenY;
    if (left + menuRect.width > vw) left = vw - menuRect.width - 8;
    if (top + menuRect.height > vh) top = vh - menuRect.height - 8;
    if (left < 0) left = 8;
    if (top < 0) top = 8;

    menu.style.left = left + 'px';
    menu.style.top = top + 'px';
  }

  hideMenu() {
    if (this.contextMenu) {
      this.contextMenu.remove();
      this.contextMenu = null;
    }
    this.targetNode = null;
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

window.RightClickManager = RightClickManager;
