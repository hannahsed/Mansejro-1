/**
 * ObjPropertiesPanel — Blender Outliner-style object list (obj.p).
 * 
 * Displays ALL scene objects in a tree list with:
 *   - Object count summary (Nodes / Lines / Faces)
 *   - Per-object row: type icon + name + quality badges
 *   - Quality badges: constraint, color override, locked, parent/child role
 *   - Selected objects highlighted
 *   - Click-to-select from outliner
 *   - Parent-child hierarchy with indentation
 *   - Auto-refreshes on graph-changed / selection-changed events
 */
class ObjPropertiesPanel {
  constructor(canvasManager) {
    this.canvas = canvasManager;
    this._listeners = {};
    this._selectTool = null;
    this._graphChangedBound = this._onGraphChanged.bind(this);
    this.render();
    this._bindCanvasEvents();
  }

  /**
   * Render into a specific container (used when outliner is shown via right toolbar).
   */
  renderInto(container) {
    if (!container) return;
    this._customContainer = container;
    this._renderOutlinerInto(container);
    this.refresh();
  }

  render() {
    const objContainer = document.getElementById('obj-properties-container');
    if (!objContainer) return;
    this._customContainer = null;
    this._renderOutlinerInto(objContainer);
  }

  _renderOutlinerInto(container) {
    container.innerHTML = `
      <div class="tp-section">
        <div class="tp-head">
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>
          <span>OUTLINER</span>
          <span id="outliner-counts" class="tp-head-badges"></span>
        </div>
        <div id="outliner-body" class="outliner-body-compact">
          <div class="tp-empty-state">No objects.</div>
        </div>
      </div>
    `;
  }

  _bindCanvasEvents() {
    if (!this.canvas) return;
    this.canvas.subscribe('graph-changed', this._graphChangedBound);
  }

  _onGraphChanged() {
    // Debounce: rebuild the list after a short delay
    clearTimeout(this._refreshTimer);
    this._refreshTimer = setTimeout(() => {
      this.refresh();
    }, 50);
  }

  /**
   * Bind to a select tool for selection sync.
   */
  bindSelectTool(selectTool) {
    this._selectTool = selectTool;
    if (selectTool) {
      selectTool.subscribe('selection-changed', () => {
        this._updateSelectionHighlight();
      });
      selectTool.subscribe('mode-changed', () => {
        this.refresh();
      });
    }
  }

  /**
   * Full rebuild of the outliner list.
   */
  refresh() {
    const countsEl = document.getElementById('outliner-counts');
    const bodyEl = document.getElementById('outliner-body');
    if (!bodyEl) return;

    if (!this.canvas || !this.canvas.mainLayer) return;

    const nodes = Array.from(this.canvas.mainLayer.querySelectorAll('.geometry-node'));
    const lines = Array.from(this.canvas.mainLayer.querySelectorAll('.geometry-line'));
    const faces = Array.from(this.canvas.mainLayer.querySelectorAll('.geometry-face'));

    // Update counts
    if (countsEl) {
      let html = '';
      if (nodes.length) html += `<span class="outliner-count-badge node-badge">${nodes.length} Node${nodes.length !== 1 ? 's' : ''}</span>`;
      if (lines.length) html += `<span class="outliner-count-badge line-badge">${lines.length} Line${lines.length !== 1 ? 's' : ''}</span>`;
      if (faces.length) html += `<span class="outliner-count-badge face-badge">${faces.length} Face${faces.length !== 1 ? 's' : ''}</span>`;
      countsEl.innerHTML = html;
    }

    // Empty state
    if (nodes.length === 0 && lines.length === 0 && faces.length === 0) {
      bodyEl.innerHTML = '<div class="outliner-empty">No objects in scene.</div>';
      return;
    }

    // Build hierarchy: group children under parents
    const parentMap = {}; // parentId -> [child nodes]
    const rootNodes = []; // nodes with no parent

    nodes.forEach(node => {
      const parentId = node.getAttribute('data-parent-id') || node.getAttribute('data-parent');
      if (parentId && nodes.find(n => n.id === parentId)) {
        if (!parentMap[parentId]) parentMap[parentId] = [];
        parentMap[parentId].push(node);
      } else {
        rootNodes.push(node);
      }
    });

    let rows = '';

    // Build node rows with hierarchy
    rootNodes.forEach(node => {
      rows += this._buildNodeRow(node, 0);
      // Render children indented
      const children = parentMap[node.id] || [];
      children.forEach(child => {
        rows += this._buildNodeRow(child, 1);
        // Grandchildren
        const grandchildren = parentMap[child.id] || [];
        grandchildren.forEach(gc => {
          rows += this._buildNodeRow(gc, 2);
        });
      });
    });

    // Lines section
    if (lines.length > 0) {
      rows += `<div class="outliner-section-divider"></div>`;
      lines.forEach(line => {
        rows += this._buildLineRow(line);
      });
    }

    // Faces section
    if (faces.length > 0) {
      rows += `<div class="outliner-section-divider"></div>`;
      faces.forEach((face, idx) => {
        rows += this._buildFaceRow(face, idx);
      });
    }

    bodyEl.innerHTML = rows;

    // Bind click handlers
    bodyEl.querySelectorAll('.outliner-row').forEach(row => {
      row.addEventListener('click', (e) => {
        // Don't select if clicking a badge
        if (e.target.closest('.outliner-badge')) return;
        const id = row.getAttribute('data-obj-id');
        const type = row.getAttribute('data-obj-type');
        this._selectFromOutliner(id, type, e.shiftKey);
      });
    });

    this._updateSelectionHighlight();
  }

  _buildNodeRow(node, depth) {
    const id = node.id || '';
    const cx = parseFloat(node.getAttribute('cx')).toFixed(0);
    const cy = parseFloat(node.getAttribute('cy')).toFixed(0);
    const role = node.getAttribute('data-role') || 'child';
    const parentId = node.getAttribute('data-parent-id');

    // Determine if this node has children (for hierarchy indicator)
    const hasChildren = this.canvas.mainLayer.querySelectorAll(
      `.geometry-node[data-parent-id="${id}"]`
    ).length > 0;

    // Role color
    let roleColor;
    switch (role) {
      case 'parent': roleColor = '#eab308'; break;
      case 'locked': roleColor = '#6b7280'; break;
      default: roleColor = '#3b82f6';
    }

    // Count connections
    let connCount = 0;
    this.canvas.mainLayer.querySelectorAll('.geometry-line').forEach(line => {
      if (line._nodeStart === id || line._nodeEnd === id) connCount++;
    });

    // Determine name
    let name = `Node ${cx}, ${cy}`;
    if (role === 'parent') name = `Node ${cx}, ${cy}`;

    // Build badges
    let badges = '';
    if (role === 'locked') {
      badges += `<span class="outliner-badge badge-locked" title="Locked">
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0110 0v4"/></svg>
      </span>`;
    }
    if (role === 'parent') {
      badges += `<span class="outliner-badge badge-parent" title="Parent">
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="9"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>
      </span>`;
    }
    if (parentId) {
      badges += `<span class="outliner-badge badge-child" title="Has parent">
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M12 5v14M5 12h14"/></svg>
      </span>`;
    }
    if (connCount > 0) {
      badges += `<span class="outliner-badge badge-connected" title="${connCount} connection${connCount > 1 ? 's' : ''}">${connCount}</span>`;
    }
    // Check for color override (custom stroke color not default)
    const strokeColor = node.getAttribute('stroke');
    if (strokeColor && strokeColor !== '#eab308' && strokeColor !== '#3b82f6' && strokeColor !== '#6b7280') {
      badges += `<span class="outliner-badge badge-color" title="Custom color" style="background:${strokeColor};"></span>`;
    }

    // Hierarchy indent and expand arrow
    const indent = depth * 16;
    const hierarchyArrow = hasChildren
      ? `<span class="outliner-hierarchy-arrow">▼</span>`
      : (depth > 0 ? `<span class="outliner-hierarchy-spacer"></span>` : '');

    return `<div class="outliner-row" data-obj-id="${id}" data-obj-type="node" style="padding-left: ${8 + indent}px;">
      ${hierarchyArrow}
      <span class="outliner-icon node-icon" style="color:${roleColor};">
        <svg width="12" height="12" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="currentColor"/></svg>
      </span>
      <span class="outliner-name">${name}</span>
      <span class="outliner-badges">${badges}</span>
    </div>`;
  }

  _buildLineRow(line) {
    const id = line.id || '';
    const x1 = parseFloat(line.getAttribute('x1')).toFixed(0);
    const y1 = parseFloat(line.getAttribute('y1')).toFixed(0);
    const x2 = parseFloat(line.getAttribute('x2')).toFixed(0);
    const y2 = parseFloat(line.getAttribute('y2')).toFixed(0);
    const length = Math.hypot(x2 - x1, y2 - y1).toFixed(1);
    const sw = line.getAttribute('stroke-width') || '2';

    // Check for custom color
    const strokeColor = line.getAttribute('stroke');
    let badges = '';
    if (strokeColor && strokeColor !== '#475569') {
      badges += `<span class="outliner-badge badge-color" title="Custom color" style="background:${strokeColor};"></span>`;
    }
    if (line._glowLine) {
      badges += `<span class="outliner-badge badge-glow" title="Has glow">G</span>`;
    }

    return `<div class="outliner-row" data-obj-id="${id}" data-obj-type="line">
      <span class="outliner-icon line-icon">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="4" y1="20" x2="20" y2="4"/></svg>
      </span>
      <span class="outliner-name">Line ${length}px</span>
      <span class="outliner-badges">${badges}</span>
    </div>`;
  }

  _buildFaceRow(face, idx) {
    const id = face.id || '';
    const vertexIds = (face.getAttribute('data-vertices') || '').split(',').filter(Boolean);
    const vertexCount = vertexIds.length;

    // Calculate area
    let area = 0;
    if (vertexIds.length >= 3) {
      const pts = vertexIds.map(vid => {
        const n = document.getElementById(vid);
        return n ? { x: parseFloat(n.getAttribute('cx')), y: parseFloat(n.getAttribute('cy')) } : null;
      }).filter(Boolean);
      for (let i = 0; i < pts.length; i++) {
        const j = (i + 1) % pts.length;
        area += pts[i].x * pts[j].y;
        area -= pts[j].x * pts[i].y;
      }
      area = Math.abs(area / 2);
    }

    let badges = `<span class="outliner-badge badge-vertices" title="${vertexCount} vertices">${vertexCount}v</span>`;
    if (area > 0) {
      badges += `<span class="outliner-badge badge-area" title="Area: ${area.toFixed(0)} sq px">${area.toFixed(0)}</span>`;
    }

    return `<div class="outliner-row" data-obj-id="${id}" data-obj-type="face">
      <span class="outliner-icon face-icon">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12,2 22,20 2,20"/></svg>
      </span>
      <span class="outliner-name">Face ${idx + 1}</span>
      <span class="outliner-badges">${badges}</span>
    </div>`;
  }

  /**
   * Click an outliner row → select the element on canvas.
   */
  _selectFromOutliner(id, type, additive) {
    if (!id || !this._selectTool) return;

    const el = document.getElementById(id);
    if (!el) return;

    if (!additive) {
      this._selectTool.deselectAll();
    }
    this._selectTool.selectElement(el, additive);
  }

  /**
   * Highlight rows that match currently selected elements.
   */
  _updateSelectionHighlight() {
    const bodyEl = document.getElementById('outliner-body');
    if (!bodyEl || !this._selectTool) return;

    const selectedIds = new Set(
      this._selectTool.selectedElements.map(el => el.id)
    );

    bodyEl.querySelectorAll('.outliner-row').forEach(row => {
      const id = row.getAttribute('data-obj-id');
      if (selectedIds.has(id)) {
        row.classList.add('outliner-row-selected');
      } else {
        row.classList.remove('outliner-row-selected');
      }
    });
  }

  /**
   * Show a fallback message (used when modifier panels override obj.p).
   */
  showFallback(title, message) {
    const objContainer = document.getElementById('obj-properties-container');
    if (!objContainer) return;
    objContainer.innerHTML = `
      <div class="prop-section">
        <div class="prop-title">${title || 'Properties'}</div>
        <div class="prop-empty">${message || 'No properties to display.'}</div>
      </div>
    `;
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

window.ObjPropertiesPanel = ObjPropertiesPanel;
window.ObjectPropertiesPanel = ObjPropertiesPanel;
