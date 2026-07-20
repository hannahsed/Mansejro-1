/**
 * SelectTool — Mode-based editing with strict hit filtering and mode-restricted dragging.
 *
 * SELECTION MODES (set via setSelectMode()):
 *   'node'   — Only nodes (circles) are selectable. Drag to move nodes.
 *   'line'   — Only individual line segments between two nodes are selectable. Drag moves endpoints.
 *   'stroke' — Only entire stroke paths are selectable. Drag moves all stroke nodes.
 *   'face'   — Only face fills are selectable. Drag moves all face nodes.
 *
 * DRAG CONSTRAINTS:
 *   Dragging is STRICTLY restricted to the active selection mode.
 *   - Node mode: drag nodes (existing behavior, including parent node expansion)
 *   - Line mode: drag selected line segments (moves their 2 endpoint nodes)
 *   - Stroke mode: drag selected strokes (moves all nodes of the stroke)
 *   - Face mode: drag selected faces (moves all nodes of the face's parent stroke)
 *   Dragging is DISABLED for element types that don't match the active mode.
 *
 * When a mode is active, you CANNOT accidentally select other element types.
 * This prevents mis-selection entirely.
 *
 * Shared behavior across all modes:
 *   - Shift+click → additive selection
 *   - Delete/Backspace → delete selected
 *   - Ctrl+A → select all of the current mode's target type
 *   - Box select works in node and face modes
 *
 * Selection threshold is read from AppState 'settings:select-threshold'.
 */
class SelectTool {
  constructor(canvasManager) {
    this.canvas = canvasManager;
    this._listeners = {};

    // Selection mode: 'node' | 'line' | 'stroke' | 'face'
    this.selectMode = 'node';

    this.selectedElements = [];
    this._isDragging = false;
    this._isBoxSelecting = false;
    this._dragOffsets = [];
    this._dragMode = null;
    this._dragStrokeIds = null;
    this._dragFaceIds = null;
    this._boxRect = null;
    this._boxStart = null;

    this._mouseDownPos = null;

    // Set by active addons to prevent select tool from handling events
    this._addonDragging = false;

    // Line mode: selected segments stored as { strokeId, segIndex, overlayEl }
    this._selectedSegments = [];

    this._bindEvents();
  }

  /**
   * Change the selection mode. Deselects everything first.
   */
  setSelectMode(mode) {
    this.deselectAll();
    this.selectMode = mode;
    this.publish('select-mode-changed', { mode });
  }

  // ── Threshold Helper ─────────────────────────────────────────────

  _getThreshold() {
    const base = window.AppState?.get('settings:select-threshold') || (window.AttributeStore?.thresholds?.selectThreshold || 10);
    return base / this.canvas.zoom;
  }

  // ── Events ───────────────────────────────────────────────────────

  _bindEvents() {
    this._onMouseDown = (e) => {
      if (window.AppState?.get('tool:active') !== 'Edit') return;
      if (e.button !== 0) return;
      if (this._addonDragging) return; // Let active addon (e.g. Extrude) handle it

      const { cx, cy } = this._screenToWorld(e);
      this._mouseDownPos = { screenX: e.clientX, screenY: e.clientY, cx, cy };

      let hit = null;

      switch (this.selectMode) {
        case 'node':
          hit = this._getNodeAt(cx, cy);
          break;
        case 'line':
          hit = this._getLineSegmentAt(cx, cy);
          break;
        case 'stroke':
          hit = this._getStrokeAt(e.clientX, e.clientY);
          break;
        case 'face':
          hit = this._getFaceAt(e.clientX, e.clientY);
          break;
      }

      if (hit) {
        if (!this._isElementSelected(hit.el || hit)) {
          if (!e.shiftKey) this.deselectAll();
          this._selectElement(hit.el || hit, hit);
        }
        // Initiate drag ONLY for the element type matching the active mode
        if (this._canDrag(hit)) {
          this._isDragging = true;
          this._prepareDrag(hit);
          this.canvas.svg.style.cursor = 'grabbing';
        }
        return;
      }

      // Empty space → deselect + box select (node and face modes only)
      if (!e.shiftKey) this.deselectAll();
      if (this.selectMode === 'node' || this.selectMode === 'face') {
        this._isBoxSelecting = true;
        this._boxStart = { x: cx, y: cy };
        this._createBoxRect(cx, cy);
      }
    };

    this._onMouseMove = (e) => {
      if (window.AppState?.get('tool:active') !== 'Edit') return;

      if (this._isDragging) {
        const { cx, cy } = this._screenToWorld(e);
        const dx = cx - this._mouseDownPos.cx;
        const dy = cy - this._mouseDownPos.cy;

        this._executeDrag(dx, dy);

        this.canvas.publish('graph-changed', {});
      }

      if (this._isBoxSelecting && this._boxRect) {
        const { cx, cy } = this._screenToWorld(e);
        const x = Math.min(this._boxStart.x, cx);
        const y = Math.min(this._boxStart.y, cy);
        const w = Math.abs(cx - this._boxStart.x);
        const h = Math.abs(cy - this._boxStart.y);
        this._boxRect.setAttribute('x', x);
        this._boxRect.setAttribute('y', y);
        this._boxRect.setAttribute('width', w);
        this._boxRect.setAttribute('height', h);
      }
    };

    this._onMouseUp = (e) => {
      if (window.AppState?.get('tool:active') !== 'Edit') return;

      if (this._isDragging) {
        this._isDragging = false;
        this.canvas.svg.style.cursor = 'default';

        const { cx, cy } = this._screenToWorld(e);
        const dx = cx - this._mouseDownPos.cx;
        const dy = cy - this._mouseDownPos.cy;

        // Create undo history if movement occurred
        this._finalizeDrag(dx, dy);

        this._dragOffsets = [];
        this._dragMode = null;
        this._dragStrokeIds = null;
        this._dragFaceIds = null;
      }

      if (this._isBoxSelecting && this._boxRect) {
        this._isBoxSelecting = false;

        const boxX = parseFloat(this._boxRect.getAttribute('x'));
        const boxY = parseFloat(this._boxRect.getAttribute('y'));
        const boxW = parseFloat(this._boxRect.getAttribute('width'));
        const boxH = parseFloat(this._boxRect.getAttribute('height'));

        if (boxW > 3 || boxH > 3) {
          if (this.selectMode === 'node') {
            this.canvas.mainLayer.querySelectorAll('.geometry-node, .skeleton-node').forEach(node => {
              const nx = parseFloat(node.getAttribute('cx'));
              const ny = parseFloat(node.getAttribute('cy'));
              if (nx >= boxX && nx <= boxX + boxW && ny >= boxY && ny <= boxY + boxH) {
                this._selectElement(node);
              }
            });
          } else if (this.selectMode === 'face') {
            this.canvas.mainLayer.querySelectorAll('.geometry-face-fill').forEach(face => {
              try {
                const bbox = face.getBBox();
                if (bbox.x >= boxX && bbox.x + bbox.width <= boxX + boxW &&
                    bbox.y >= boxY && bbox.y + bbox.height <= boxY + boxH) {
                  this._selectElement(face);
                }
              } catch (e) {}
            });
          }
        }

        this._boxRect.remove();
        this._boxRect = null;
      }

      this._mouseDownPos = null;
    };

    this._onKeyDown = (e) => {
      if (window.AppState?.get('tool:active') !== 'Edit') return;
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        this._deleteSelected();
      }

      if ((e.ctrlKey || e.metaKey) && e.key === 'a') {
        e.preventDefault();
        switch (this.selectMode) {
          case 'node':
            this.canvas.mainLayer.querySelectorAll('.geometry-node, .skeleton-node').forEach(n => {
              this._selectElement(n);
            });
            break;
          case 'stroke':
            this.canvas.mainLayer.querySelectorAll('.geometry-stroke, .skeleton-stroke').forEach(s => {
              this._selectElement(s);
            });
            break;
          case 'face':
            this.canvas.mainLayer.querySelectorAll('.geometry-face-fill').forEach(f => {
              this._selectElement(f);
            });
            break;
          case 'line':
            // Select all segments of all strokes
            this._selectAllSegments();
            break;
        }
      }
    };

    this.canvas.svg.addEventListener('mousedown', this._onMouseDown);
    window.addEventListener('mousemove', this._onMouseMove);
    window.addEventListener('mouseup', this._onMouseUp);
    window.addEventListener('keydown', this._onKeyDown);
  }

  // ── Coordinate Helper ────────────────────────────────────────────

  _screenToWorld(e) {
    const rect = this.canvas.svg.getBoundingClientRect();
    return {
      cx: (e.clientX - rect.left - this.canvas.panX) / this.canvas.zoom,
      cy: (e.clientY - rect.top - this.canvas.panY) / this.canvas.zoom
    };
  }

  // ── Hit Testing ──────────────────────────────────────────────────

  _getNodeAt(cx, cy) {
    const hitRadius = this._getThreshold();
    const nodes = this.canvas.mainLayer.querySelectorAll('.geometry-node, .skeleton-node');
    let closest = null;
    let closestDist = hitRadius;

    nodes.forEach(node => {
      const nx = parseFloat(node.getAttribute('cx'));
      const ny = parseFloat(node.getAttribute('cy'));
      const d = Math.hypot(cx - nx, cy - ny);
      const isParent = node.classList.contains('geometry-parent-node') || node.classList.contains('skeleton-parent-node');
      const bias = isParent ? -2 / this.canvas.zoom : 0;
      const effectiveDist = d + bias;
      if (effectiveDist < closestDist) {
        closestDist = effectiveDist;
        closest = node;
      }
    });

    return closest;
  }

  _getStrokeAt(screenX, screenY) {
    let hit = null;
    const hitRadius = Math.max(15, 20 / this.canvas.zoom); // Dynamic hit radius

    // 1. Expand geometry strokes for hit testing
    const geoStrokes = Array.from(this.canvas.mainLayer.querySelectorAll('.geometry-stroke:not(.geometry-face-fill)'));
    const geoStyles = geoStrokes.map(stroke => ({
      el: stroke,
      pointerEvents: stroke.style.pointerEvents,
      strokeWidth: stroke.getAttribute('stroke-width')
    }));

    geoStrokes.forEach(stroke => {
      stroke.style.pointerEvents = 'stroke';
      stroke.setAttribute('stroke-width', String(hitRadius));
    });

    let el = document.elementFromPoint(screenX, screenY);
    if (el && el.classList.contains('geometry-stroke')) hit = el;

    geoStyles.forEach(s => {
      s.el.style.pointerEvents = s.pointerEvents;
      if (s.strokeWidth) s.el.setAttribute('stroke-width', s.strokeWidth);
      else s.el.removeAttribute('stroke-width');
    });

    if (hit) return hit;

    // 2. Expand skeleton strokes for hit testing
    const skelStrokes = Array.from(this.canvas.mainLayer.querySelectorAll('.skeleton-stroke'));
    const skelStyles = skelStrokes.map(stroke => ({
      el: stroke,
      pointerEvents: stroke.style.pointerEvents,
      strokeWidth: stroke.getAttribute('stroke-width')
    }));

    skelStrokes.forEach(stroke => {
      stroke.style.pointerEvents = 'stroke';
      stroke.setAttribute('stroke-width', String(hitRadius));
    });

    el = document.elementFromPoint(screenX, screenY);
    if (el && el.classList.contains('skeleton-stroke')) hit = el;

    skelStyles.forEach(s => {
      s.el.style.pointerEvents = s.pointerEvents;
      if (s.strokeWidth) s.el.setAttribute('stroke-width', s.strokeWidth);
      else s.el.removeAttribute('stroke-width');
    });

    return hit;
  }

  /**
   * Hit test for face fills. Temporarily enables pointer-events on face elements.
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

  /**
   * Hit test for individual line segments.
   * Returns { el: strokeElement, segIndex, strokeId } or null.
   * For skeleton strokes (line elements), segIndex is 0 (single segment).
   * For geometry strokes (path elements), computes distance to each segment.
   */
  _getLineSegmentAt(cx, cy) {
    const threshold = this._getThreshold() * 2.5; // Increased threshold for easier line selection
    let bestResult = null;
    let bestDist = threshold;

    // Geometry strokes — test each segment between adjacent vertices
    this.canvas.mainLayer.querySelectorAll('.geometry-stroke').forEach(stroke => {
      if (stroke.classList.contains('geometry-face-fill')) return;
      const vertIds = (stroke.getAttribute('data-vertices') || '').split(',').filter(Boolean);
      if (vertIds.length < 2) return;

      const isClosed = stroke.getAttribute('data-closed') === 'true';
      const segCount = isClosed ? vertIds.length : vertIds.length - 1;

      for (let i = 0; i < segCount; i++) {
        const n1 = document.getElementById(vertIds[i]);
        const n2 = document.getElementById(vertIds[(i + 1) % vertIds.length]);
        if (!n1 || !n2) continue;

        const x1 = parseFloat(n1.getAttribute('cx'));
        const y1 = parseFloat(n1.getAttribute('cy'));
        const x2 = parseFloat(n2.getAttribute('cx'));
        const y2 = parseFloat(n2.getAttribute('cy'));

        const d = this._pointToSegmentDist(cx, cy, x1, y1, x2, y2);
        if (d < bestDist) {
          bestDist = d;
          bestResult = { el: stroke, segIndex: i, strokeId: stroke.id };
        }
      }
    });

    // Skeleton strokes — read endpoints from linked nodes
    this.canvas.mainLayer.querySelectorAll('.skeleton-stroke').forEach(stroke => {
      const sn = document.getElementById(stroke.getAttribute('data-node-start'));
      const en = document.getElementById(stroke.getAttribute('data-node-end'));
      if (!sn || !en) return;
      const x1 = parseFloat(sn.getAttribute('cx'));
      const y1 = parseFloat(sn.getAttribute('cy'));
      const x2 = parseFloat(en.getAttribute('cx'));
      const y2 = parseFloat(en.getAttribute('cy'));

      const d = this._pointToSegmentDist(cx, cy, x1, y1, x2, y2);
      if (d < bestDist) {
        bestDist = d;
        bestResult = { el: stroke, segIndex: 0, strokeId: stroke.id };
      }
    });

    return bestResult;
  }

  /**
   * Distance from point (px, py) to line segment (x1,y1)-(x2,y2).
   */
  _pointToSegmentDist(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.hypot(px - x1, py - y1);

    let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));

    const projX = x1 + t * dx;
    const projY = y1 + t * dy;
    return Math.hypot(px - projX, py - projY);
  }

  // ── Selection ───────────────────────────────────────────────────

  _isElementSelected(el) {
    return this.selectedElements.includes(el);
  }

  _isSegmentSelected(strokeId, segIndex) {
    return this._selectedSegments.some(s => s.strokeId === strokeId && s.segIndex === segIndex);
  }

  _selectElement(el, segmentInfo) {
    if (this.selectMode === 'line' && segmentInfo) {
      // Line segment selection
      if (this._isSegmentSelected(segmentInfo.strokeId, segmentInfo.segIndex)) return;
      this._selectedSegments.push({
        strokeId: segmentInfo.strokeId,
        segIndex: segmentInfo.segIndex,
        el: segmentInfo.el,
        overlayEl: this._createSegmentOverlay(segmentInfo)
      });
      this._updateSelectionCount();
      this.publish('selection-changed', {});
      return;
    }

    if (this.selectedElements.includes(el)) return;
    this.selectedElements.push(el);

    const sel = window.AttributeStore?.selection || { highlight: '#f59e0b', highlightWidth: 3 };

    if (el.classList.contains('geometry-parent-node') || el.classList.contains('skeleton-parent-node')) {
      el._origFill = el.getAttribute('fill');
      el._origStroke = el.getAttribute('stroke');
      el._origStrokeWidth = el.getAttribute('stroke-width');
      const hover = window.AttributeStore?.nodeRole?.hover || { fill: '#f97316', stroke: '#fb923c' };
      el.setAttribute('fill', hover.fill);
      el.setAttribute('stroke', hover.stroke);
      el.setAttribute('stroke-width', '3');
    } else if (el.classList.contains('geometry-node') || el.classList.contains('skeleton-node')) {
      el._origFill = el.getAttribute('fill');
      el._origStroke = el.getAttribute('stroke');
      el._origStrokeWidth = el.getAttribute('stroke-width');
      el.setAttribute('stroke', sel.highlight);
      el.setAttribute('stroke-width', String(sel.highlightWidth || 3));
    }

    if (el.classList.contains('geometry-stroke') || el.classList.contains('skeleton-stroke')) {
      el._origStroke = el.getAttribute('stroke');
      el._origStrokeWidth = el.getAttribute('stroke-width');
      el.setAttribute('stroke', sel.highlight);
      el.setAttribute('stroke-width', String(Math.max(2, parseFloat(el.getAttribute('stroke-width') || 2) + 1)));
    }

    if (el.classList.contains('geometry-face-fill')) {
      el._origFillStyle = el.style.fill || '';
      el._origFillOpacityStyle = el.style.fillOpacity || '';
      el._origFillAttr = el.getAttribute('fill');
      el._origFillOpacityAttr = el.getAttribute('fill-opacity');
      const face = window.AttributeStore?.face || { selectedFillOpacity: 0.35 };
      el.style.fill = sel.highlight;
      el.style.fillOpacity = String(face.selectedFillOpacity);
    }

    this._updateSelectionCount();
    this.publish('selection-changed', {});
  }

  deselectAll() {
    // Deselect regular elements
    this.selectedElements.forEach(el => {
      if (el.classList.contains('geometry-parent-node') || el.classList.contains('skeleton-parent-node')) {
        const parentRole = window.AttributeStore?.nodeRole?.parent || { fill: '#f59e0b', stroke: '#fbbf24' };
        el.setAttribute('fill', el._origFill || parentRole.fill);
        el.setAttribute('stroke', el._origStroke || parentRole.stroke);
        el.setAttribute('stroke-width', el._origStrokeWidth || '2');
        delete el._origFill; delete el._origStroke; delete el._origStrokeWidth;
      } else if (el.classList.contains('geometry-node') || el.classList.contains('skeleton-node')) {
        const nd = window.AttributeStore?.node || { fill: '#3b82f6', stroke: '#ffffff' };
        el.setAttribute('fill', el._origFill || nd.fill);
        el.setAttribute('stroke', el._origStroke || nd.stroke);
        el.setAttribute('stroke-width', el._origStrokeWidth || '2');
        delete el._origFill; delete el._origStroke; delete el._origStrokeWidth;
      }
      if (el.classList.contains('geometry-stroke') || el.classList.contains('skeleton-stroke')) {
        el.setAttribute('stroke', el._origStroke || '#334155');
        el.setAttribute('stroke-width', el._origStrokeWidth || '2');
        delete el._origStroke; delete el._origStrokeWidth;
      }
      if (el.classList.contains('geometry-face-fill')) {
        // Restore inline styles first (set by fill tool), fall back to attributes
        if (el._origFillStyle !== undefined) {
          if (el._origFillStyle) el.style.fill = el._origFillStyle;
          else el.style.removeProperty('fill');
        }
        if (el._origFillOpacityStyle !== undefined) {
          if (el._origFillOpacityStyle) el.style.fillOpacity = el._origFillOpacityStyle;
          else el.style.removeProperty('fillOpacity');
        }
        delete el._origFillStyle; delete el._origFillOpacityStyle;
        delete el._origFillAttr; delete el._origFillOpacityAttr;
      }
    });
    this.selectedElements = [];

    // Deselect line segments
    this._selectedSegments.forEach(s => {
      if (s.overlayEl) s.overlayEl.remove();
    });
    this._selectedSegments = [];

    this._updateSelectionCount();
    this.publish('selection-changed', {});
  }

  _updateSelectionCount() {
    const count = this.selectedElements.length + this._selectedSegments.length;
    if (window.AppState) {
      window.AppState.set('graph:selected-count', count);
    }
  }

  // ── Line Segment Overlay ─────────────────────────────────────────

  _createSegmentOverlay(segInfo) {
    const el = segInfo.el;
    let x1, y1, x2, y2;

    if (el.classList.contains('skeleton-stroke')) {
      const sn = document.getElementById(el.getAttribute('data-node-start'));
      const en = document.getElementById(el.getAttribute('data-node-end'));
      if (!sn || !en) return null;
      x1 = parseFloat(sn.getAttribute('cx'));
      y1 = parseFloat(sn.getAttribute('cy'));
      x2 = parseFloat(en.getAttribute('cx'));
      y2 = parseFloat(en.getAttribute('cy'));
    } else {
      // Geometry stroke — get the two endpoint nodes for this segment
      const vertIds = (el.getAttribute('data-vertices') || '').split(',').filter(Boolean);
      const n1 = document.getElementById(vertIds[segInfo.segIndex]);
      const n2 = document.getElementById(vertIds[(segInfo.segIndex + 1) % vertIds.length]);
      if (!n1 || !n2) return null;
      x1 = parseFloat(n1.getAttribute('cx'));
      y1 = parseFloat(n1.getAttribute('cy'));
      x2 = parseFloat(n2.getAttribute('cx'));
      y2 = parseFloat(n2.getAttribute('cy'));
    }

    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', x1);
    line.setAttribute('y1', y1);
    line.setAttribute('x2', x2);
    line.setAttribute('y2', y2);
    const sel = window.AttributeStore?.selection || { highlight: '#f59e0b' };
    line.setAttribute('stroke', sel.highlight);
    line.setAttribute('stroke-width', String(Math.max(4, parseFloat(el.getAttribute('stroke-width') || 2) + 2)));
    line.setAttribute('stroke-linecap', 'round');
    line.setAttribute('opacity', '0.7');
    line.style.pointerEvents = 'none';
    this.canvas.overlayLayer.appendChild(line);
    return line;
  }

  _selectAllSegments() {
    this.canvas.mainLayer.querySelectorAll('.geometry-stroke').forEach(stroke => {
      if (stroke.classList.contains('geometry-face-fill')) return;
      const vertIds = (stroke.getAttribute('data-vertices') || '').split(',').filter(Boolean);
      const isClosed = stroke.getAttribute('data-closed') === 'true';
      const segCount = isClosed ? vertIds.length : vertIds.length - 1;
      for (let i = 0; i < segCount; i++) {
        const info = { el: stroke, segIndex: i, strokeId: stroke.id };
        if (!this._isSegmentSelected(stroke.id, i)) {
          this._selectedSegments.push({
            ...info,
            overlayEl: this._createSegmentOverlay(info)
          });
        }
      }
    });
    this.canvas.mainLayer.querySelectorAll('.skeleton-stroke').forEach(stroke => {
      const info = { el: stroke, segIndex: 0, strokeId: stroke.id };
      if (!this._isSegmentSelected(stroke.id, 0)) {
        this._selectedSegments.push({
          ...info,
          overlayEl: this._createSegmentOverlay(info)
        });
      }
    });
    this._updateSelectionCount();
    this.publish('selection-changed', {});
  }

  // ── Drag ─────────────────────────────────────────────────────────
  //
  // Drag is STRICTLY restricted to the active selection mode:
  //   node mode  → can drag nodes only
  //   line mode  → can drag line segments (moves their 2 endpoint nodes)
  //   stroke mode→ can drag entire strokes (moves all nodes of the stroke)
  //   face mode  → can drag faces (moves all nodes of the face's parent stroke)
  // No cross-mode dragging is permitted.

  /**
   * Determine if the hit element can be dragged in the current mode.
   */
  _canDrag(hit) {
    const el = hit.el || hit;
    if (!el) return false;

    switch (this.selectMode) {
      case 'node':
        return el.classList.contains('geometry-node') ||
               el.classList.contains('skeleton-node') ||
               el.classList.contains('geometry-parent-node') ||
               el.classList.contains('skeleton-parent-node');
      case 'line':
        // Line mode drag: requires at least one selected segment
        return this._selectedSegments.length > 0;
      case 'stroke':
        return el.classList.contains('geometry-stroke') ||
               el.classList.contains('skeleton-stroke');
      case 'face':
        return el.classList.contains('geometry-face-fill');
      default:
        return false;
    }
  }

  /**
   * Prepare drag state based on the active selection mode.
   * Populates this._dragOffsets, this._dragMode, and this._dragStrokeIds.
   */
  _prepareDrag(hit) {
    this._dragOffsets = [];
    this._dragStrokeIds = new Set(); // Pre-computed set of strokes to rebuild per frame

    switch (this.selectMode) {
      case 'node':
        this._dragMode = 'node';
        this._prepareNodeDragInternal();
        this._precomputeStrokeIds();
        break;

      case 'line': {
        this._dragMode = 'node'; // line drag ultimately moves nodes
        // Collect unique endpoint nodes from all selected segments
        const nodeIds = new Set();
        this._selectedSegments.forEach(seg => {
          const stroke = document.getElementById(seg.strokeId);
          if (!stroke) return;
          if (stroke.classList.contains('skeleton-stroke')) {
            const sId = stroke.getAttribute('data-node-start');
            const eId = stroke.getAttribute('data-node-end');
            if (sId) nodeIds.add(sId);
            if (eId) nodeIds.add(eId);
          } else {
            const verts = (stroke.getAttribute('data-vertices') || '').split(',').filter(Boolean);
            const i = seg.segIndex;
            if (verts[i] !== undefined) nodeIds.add(verts[i]);
            if (verts[i + 1] !== undefined) nodeIds.add(verts[i + 1]);
            // For closed strokes, last segment wraps to first vertex
            else if (stroke.getAttribute('data-closed') === 'true' && verts.length > 0) nodeIds.add(verts[0]);
          }
        });
        nodeIds.forEach(nid => {
          const node = document.getElementById(nid);
          if (node && (node.classList.contains('geometry-node') || node.classList.contains('skeleton-node'))) {
            this._dragOffsets.push({
              element: node,
              origCx: parseFloat(node.getAttribute('cx')),
              origCy: parseFloat(node.getAttribute('cy'))
            });
          }
        });
        this._precomputeStrokeIds();
        break;
      }

      case 'stroke': {
        this._dragMode = 'node'; // stroke drag ultimately moves nodes
        // Collect all vertex nodes of all selected strokes
        const nodeIds = new Set();
        this.selectedElements.forEach(el => {
          if (el.classList.contains('geometry-stroke')) {
            const verts = (el.getAttribute('data-vertices') || '').split(',').filter(Boolean);
            verts.forEach(vid => nodeIds.add(vid));
          } else if (el.classList.contains('skeleton-stroke')) {
            const sId = el.getAttribute('data-node-start');
            const eId = el.getAttribute('data-node-end');
            if (sId) nodeIds.add(sId);
            if (eId) nodeIds.add(eId);
          }
        });
        nodeIds.forEach(nid => {
          const node = document.getElementById(nid);
          if (node && (node.classList.contains('geometry-node') || node.classList.contains('skeleton-node'))) {
            this._dragOffsets.push({
              element: node,
              origCx: parseFloat(node.getAttribute('cx')),
              origCy: parseFloat(node.getAttribute('cy'))
            });
          }
        });
        this._precomputeStrokeIds();
        break;
      }

      case 'face': {
        this._dragMode = 'node'; // face drag ultimately moves nodes
        // For each selected face fill, find its parent stroke via data-stroke-id and collect its vertices
        const nodeIds = new Set();
        this.selectedElements.forEach(face => {
          if (!face.classList.contains('geometry-face-fill')) return;
          const strokeId = face.getAttribute('data-stroke-id');
          const stroke = strokeId ? document.getElementById(strokeId) : null;
          if (stroke) {
            const verts = (stroke.getAttribute('data-vertices') || '').split(',').filter(Boolean);
            verts.forEach(vid => nodeIds.add(vid));
          }
        });
        nodeIds.forEach(nid => {
          const node = document.getElementById(nid);
          if (node && (node.classList.contains('geometry-node') || node.classList.contains('skeleton-node'))) {
            this._dragOffsets.push({
              element: node,
              origCx: parseFloat(node.getAttribute('cx')),
              origCy: parseFloat(node.getAttribute('cy'))
            });
          }
        });
        this._precomputeStrokeIds();
        break;
      }
    }
  }

  /**
   * Execute drag movement for dx/dy delta.
   */
  _executeDrag(dx, dy) {
    if (this._dragMode === 'node') {
      this._dragOffsets.forEach(({ element, origCx, origCy }) => {
        element.setAttribute('cx', origCx + dx);
        element.setAttribute('cy', origCy + dy);
      });
      // Rebuild all connected stroke paths
      this._rebuildConnectedStrokes();
      // Update parent node positions (they sit at centroid of children)
      if (typeof window.updateAllParentPositions === 'function') {
        window.updateAllParentPositions();
      }
    }
  }

  /**
   * Create undo history for the current drag operation.
   * Called from mouseUp when actual movement occurred.
   */
  _finalizeDrag(dx, dy) {
    if (Math.hypot(dx, dy) <= 1 || this._dragOffsets.length === 0 || !window.AppHistory) return;

    if (this._dragMode === 'node') {
      const offsets = this._dragOffsets.map(o => ({ ...o }));
      const strokeCaptures = this._captureStrokeStates(offsets.map(o => o.element.id));

      window.AppHistory.execute({
        name: 'Move Nodes',
        execute: () => {},
        undo: () => {
          offsets.forEach(({ element, origCx, origCy }) => {
            const el = document.getElementById(element.id);
            if (el) {
              el.setAttribute('cx', origCx);
              el.setAttribute('cy', origCy);
            }
          });
          // Restore stroke paths and skeleton line positions
          strokeCaptures.forEach(captured => {
            const el = document.getElementById(captured.id);
            if (!el) return;
            if (captured.isSkeleton) {
              // Path-based skeleton bones: restore the 'd' attribute
              if (captured.origD) el.setAttribute('d', captured.origD);
            } else if (captured.origD) {
              el.setAttribute('d', captured.origD);
            }
          });
          if (typeof window.updateAllParentPositions === 'function') {
            window.updateAllParentPositions();
          }
          this.canvas.publish('graph-changed', {});
          this.publish('selection-changed', {});
        }
      });
    }
  }

  /**
   * Pre-compute the set of stroke IDs that need rebuilding during drag.
   * Called once during _prepareDrag to avoid scanning all strokes per frame.
   */
  _precomputeStrokeIds() {
    this._dragStrokeIds = new Set();
    const nodeIds = new Set(this._dragOffsets.map(o => o.element.id));

    // Collect parent node IDs from moved nodes
    const parentNodeIds = new Set();
    this._dragOffsets.forEach(o => {
      if (o.element.classList.contains('geometry-parent-node') || o.element.classList.contains('skeleton-parent-node')) {
        parentNodeIds.add(o.element.id);
      }
    });
    this._dragOffsets.forEach(o => {
      const pid = o.element.getAttribute('data-parent');
      if (pid) parentNodeIds.add(pid);
    });

    // Collect all stroke IDs owned by moved parents
    parentNodeIds.forEach(pid => {
      const parent = document.getElementById(pid);
      if (parent) {
        (parent.getAttribute('data-strokes') || '').split(',').filter(Boolean).forEach(sid => this._dragStrokeIds.add(sid));
      }
    });

    // Also scan geometry strokes that reference any moved node
    this.canvas.mainLayer.querySelectorAll('.geometry-stroke').forEach(stroke => {
      const verts = (stroke.getAttribute('data-vertices') || '').split(',').filter(Boolean);
      if (verts.some(vid => nodeIds.has(vid))) {
        this._dragStrokeIds.add(stroke.id);
      }
    });

    // Scan skeleton strokes that reference any moved node
    this.canvas.mainLayer.querySelectorAll('.skeleton-stroke').forEach(stroke => {
      const sns = stroke.getAttribute('data-node-start');
      const sne = stroke.getAttribute('data-node-end');
      if ((sns && nodeIds.has(sns)) || (sne && nodeIds.has(sne))) {
        this._dragStrokeIds.add(stroke.id);
      }
    });

    // Also collect face fill IDs linked to the drag strokes for rebuild
    this._dragFaceIds = new Set();
    this._dragStrokeIds.forEach(sid => {
      const stroke = document.getElementById(sid);
      if (stroke) {
        const faceId = stroke.getAttribute('data-face-id');
        if (faceId) this._dragFaceIds.add(faceId);
      }
    });

    this.canvas.mainLayer.querySelectorAll('.geometry-face-fill').forEach(face => {
      const verts = (face.getAttribute('data-vertices') || '').split(',').filter(Boolean);
      if (verts.some(vid => nodeIds.has(vid))) {
        this._dragFaceIds.add(face.id);
      }
    });
  }

  /**
   * Internal node drag preparation.
   *
   * Rules:
   *   - Yellow PARENT node drag → moves ALL children (entire object)
   *   - Blue CHILD node drag → moves ONLY that single node (deforms local path)
   *   - Separated parent → moves as individual node
   */
  _prepareNodeDragInternal() {
    this._dragOffsets = [];
    const included = new Set();

    const addOffset = (el) => {
      if (included.has(el.id)) return;
      included.add(el.id);
      this._dragOffsets.push({
        element: el,
        origCx: parseFloat(el.getAttribute('cx')),
        origCy: parseFloat(el.getAttribute('cy'))
      });
    };

    this.selectedElements.forEach(el => {
      if (el.classList.contains('geometry-parent-node') || el.classList.contains('skeleton-parent-node')) {
        if (el.getAttribute('data-separated') === 'true') {
          // Separated parent: treat as individual node
          addOffset(el);
        } else if (el.classList.contains('skeleton-parent-node')) {
          // Skeleton armature parent: move parent itself + ALL children
          // (armature parents are separate centroid nodes, not on the geometry path)
          addOffset(el);
          const childIds = (el.getAttribute('data-children') || '').split(',').filter(Boolean);
          childIds.forEach(cid => {
            const child = document.getElementById(cid);
            if (child) addOffset(child);
          });
        } else {
          // Geometry parent node: drag ALL children (the parent is ON the path,
          // so it gets moved via stroke rebuild)
          const childIds = (el.getAttribute('data-children') || '').split(',').filter(Boolean);
          childIds.forEach(cid => {
            const child = document.getElementById(cid);
            if (child) addOffset(child);
          });
        }
      } else if (el.classList.contains('geometry-node') || el.classList.contains('skeleton-node')) {
        // Blue child node: only move this single node (deforms local path)
        addOffset(el);
      }
    });
  }

  /**
   * Rebuild all strokes that reference any of the moved node IDs.
   * Also rebuilds any strokes listed in parent data-strokes for moved parents.
   */
  _rebuildConnectedStrokes() {
    // Use pre-computed stroke IDs from _prepareDrag for efficient per-frame rebuild
    if (!this._dragStrokeIds || this._dragStrokeIds.size === 0) return;

    // Rebuild only the strokes that reference moved nodes (pre-computed set)
    if (typeof window.rebuildStrokePath === 'function') {
      this._dragStrokeIds.forEach(sid => {
        const stroke = document.getElementById(sid);
        if (stroke && stroke.classList.contains('geometry-stroke')) {
          window.rebuildStrokePath(stroke);
        }
      });
    }

    // Rebuild skeleton strokes directly
    this._dragStrokeIds.forEach(sid => {
      const stroke = document.getElementById(sid);
      if (stroke && stroke.classList.contains('skeleton-stroke')) {
        // Rebuild tapered bone path from node positions
        if (typeof window._rebuildArmatureBonePath === 'function') {
          window._rebuildArmatureBonePath(stroke);
        }
      }
    });

    // Rebuild face fills linked to dragged strokes
    if (this._dragFaceIds && this._dragFaceIds.size > 0) {
      this._dragFaceIds.forEach(fid => {
        const face = document.getElementById(fid);
        if (face && face.classList.contains('geometry-face-fill')) {
          const verts = (face.getAttribute('data-vertices') || '').split(',').filter(Boolean);
          const points = verts.map(vid => {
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
        }
      });
    }

    // Update line segment overlays
    this._selectedSegments.forEach(seg => {
      if (seg.overlayEl) seg.overlayEl.remove();
      seg.overlayEl = this._createSegmentOverlay(seg);
    });
  }

  _captureStrokeStates(nodeIds) {
    const captured = [];
    // Use pre-computed stroke IDs if available, otherwise scan all
    const strokeIds = this._dragStrokeIds;
    if (strokeIds && strokeIds.size > 0) {
      strokeIds.forEach(sid => {
        const el = document.getElementById(sid);
        if (!el) return;
        if (el.classList.contains('skeleton-stroke')) {
          // Path-based bones: capture the 'd' attribute
          captured.push({ id: el.id, isSkeleton: true, origD: el.getAttribute('d') });
        } else {
          captured.push({ id: el.id, origD: el.getAttribute('d') });
        }
      });
    } else {
      this.canvas.mainLayer.querySelectorAll('.geometry-stroke').forEach(stroke => {
        const verts = (stroke.getAttribute('data-vertices') || '').split(',').filter(Boolean);
        if (verts.some(vid => nodeIds.includes(vid))) {
          captured.push({ id: stroke.id, origD: stroke.getAttribute('d') });
        }
      });
    }
    // Also capture face fill states for proper undo
    if (this._dragFaceIds && this._dragFaceIds.size > 0) {
      this._dragFaceIds.forEach(fid => {
        const el = document.getElementById(fid);
        if (el) captured.push({ id: el.id, origD: el.getAttribute('d') });
      });
    }
    return captured;
  }

  // ── Box Select ───────────────────────────────────────────────────

  _createBoxRect(x, y) {
    this._boxRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    this._boxRect.setAttribute('x', x);
    this._boxRect.setAttribute('y', y);
    this._boxRect.setAttribute('width', 0);
    this._boxRect.setAttribute('height', 0);
    this._boxRect.setAttribute('fill', 'rgba(37, 99, 235, 0.08)');
    const sel = window.AttributeStore?.selection || { boxRect: '#2563eb' };
    this._boxRect.setAttribute('stroke', sel.boxRect);
    this._boxRect.setAttribute('stroke-width', '1');
    this._boxRect.setAttribute('stroke-dasharray', '4 3');
    this._boxRect.style.pointerEvents = 'none';
    this.canvas.overlayLayer.appendChild(this._boxRect);
  }

  // ── Delete ──────────────────────────────────────────────────────

  _deleteSelected() {
    if (this.selectedElements.length === 0 && this._selectedSegments.length === 0) return;

    const toDelete = [...this.selectedElements];

    // Line segments: we don't delete individual segments, but we could split strokes.
    // For now, if segments are selected, select their parent strokes and delete those.
    if (this._selectedSegments.length > 0 && toDelete.length === 0) {
      // Add the parent strokes of all selected segments
      const strokeIds = new Set(this._selectedSegments.map(s => s.strokeId));
      strokeIds.forEach(sid => {
        const el = document.getElementById(sid);
        if (el && !toDelete.includes(el)) toDelete.push(el);
      });
    }

    // Phase 1: Collect direct node and stroke IDs
    const directNodeIds = new Set();
    const directStrokeIds = new Set();
    const parentNodeIds = new Set();

    toDelete.forEach(el => {
      if (!el.id) return;
      if (el.classList.contains('geometry-parent-node') || el.classList.contains('skeleton-parent-node')) {
        parentNodeIds.add(el.id);
        directNodeIds.add(el.id);
      } else if (el.classList.contains('geometry-node') || el.classList.contains('skeleton-node')) {
        directNodeIds.add(el.id);
      }
      if (el.classList.contains('geometry-stroke') || el.classList.contains('skeleton-stroke')) {
        directStrokeIds.add(el.id);
      }
      if (el.classList.contains('geometry-face-fill')) {
        directStrokeIds.add(el.id);
      }
    });

    // Phase 2: For parent nodes, expand to include all children and their strokes
    const allNodeIds = new Set(directNodeIds);
    const allStrokeIds = new Set(directStrokeIds);

    parentNodeIds.forEach(pid => {
      const parent = document.getElementById(pid);
      if (!parent) return;
      (parent.getAttribute('data-children') || '').split(',').filter(Boolean).forEach(cid => allNodeIds.add(cid));
      (parent.getAttribute('data-strokes') || '').split(',').filter(Boolean).forEach(sid => allStrokeIds.add(sid));
    });

    // Phase 3: Find cascade strokes (strokes referencing any deleted node)
    this.canvas.mainLayer.querySelectorAll('.geometry-stroke').forEach(stroke => {
      if (allStrokeIds.has(stroke.id)) {
        const faceId = stroke.getAttribute('data-face-id');
        if (faceId) allStrokeIds.add(faceId);
        return;
      }
      const verts = (stroke.getAttribute('data-vertices') || '').split(',').filter(Boolean);
      if (verts.some(vid => allNodeIds.has(vid))) {
        allStrokeIds.add(stroke.id);
        const faceId = stroke.getAttribute('data-face-id');
        if (faceId) allStrokeIds.add(faceId);
      }
    });

    // Also cascade skeleton strokes
    this.canvas.mainLayer.querySelectorAll('.skeleton-stroke').forEach(stroke => {
      if (allStrokeIds.has(stroke.id)) return;
      const sns = stroke.getAttribute('data-node-start');
      const sne = stroke.getAttribute('data-node-end');
      if ((sns && allNodeIds.has(sns)) || (sne && allNodeIds.has(sne))) {
        allStrokeIds.add(stroke.id);
      }
    });

    // Phase 4: Find orphan nodes
    const remainingVertIds = new Set();
    this.canvas.mainLayer.querySelectorAll('.geometry-stroke').forEach(stroke => {
      if (allStrokeIds.has(stroke.id)) return;
      (stroke.getAttribute('data-vertices') || '').split(',').filter(Boolean).forEach(v => remainingVertIds.add(v));
    });
    this.canvas.mainLayer.querySelectorAll('.skeleton-stroke').forEach(stroke => {
      if (allStrokeIds.has(stroke.id)) return;
      const s = stroke.getAttribute('data-node-start');
      const e = stroke.getAttribute('data-node-end');
      if (s) remainingVertIds.add(s);
      if (e) remainingVertIds.add(e);
    });

    allStrokeIds.forEach(sid => {
      const stroke = document.getElementById(sid);
      if (!stroke) return;
      (stroke.getAttribute('data-vertices') || '').split(',').filter(Boolean).forEach(vid => {
        if (!allNodeIds.has(vid) && !remainingVertIds.has(vid)) allNodeIds.add(vid);
      });
      const sns = stroke.getAttribute('data-node-start');
      const sne = stroke.getAttribute('data-node-end');
      if (sns && !allNodeIds.has(sns) && !remainingVertIds.has(sns)) allNodeIds.add(sns);
      if (sne && !allNodeIds.has(sne) && !remainingVertIds.has(sne)) allNodeIds.add(sne);
    });

    // Phase 5: Find now-empty parent nodes
    const emptyParentIds = new Set();
    this.canvas.mainLayer.querySelectorAll('.geometry-parent-node, .skeleton-parent-node').forEach(parent => {
      if (allNodeIds.has(parent.id)) return;
      const children = (parent.getAttribute('data-children') || '').split(',').filter(Boolean);
      const strokes = (parent.getAttribute('data-strokes') || '').split(',').filter(Boolean);
      const remainingChildren = children.filter(cid => !allNodeIds.has(cid));
      const remainingStrokes = strokes.filter(sid => !allStrokeIds.has(sid));
      if (remainingChildren.length === 0 && remainingStrokes.length === 0) {
        emptyParentIds.add(parent.id);
        allNodeIds.add(parent.id);
      }
    });

    // Phase 6: Snapshot surviving parent attribute changes
    const parentUpdateSnapshots = [];
    this.canvas.mainLayer.querySelectorAll('.geometry-parent-node, .skeleton-parent-node').forEach(parent => {
      if (allNodeIds.has(parent.id)) return;
      const children = (parent.getAttribute('data-children') || '').split(',').filter(Boolean);
      const strokes = (parent.getAttribute('data-strokes') || '').split(',').filter(Boolean);
      const newChildren = children.filter(cid => !allNodeIds.has(cid));
      const newStrokes = strokes.filter(sid => !allStrokeIds.has(sid));
      if (newChildren.length !== children.length || newStrokes.length !== strokes.length) {
        parentUpdateSnapshots.push({
          parentId: parent.id,
          oldChildren: children.join(','),
          oldStrokes: strokes.join(','),
          newChildren: newChildren.join(','),
          newStrokes: newStrokes.join(',')
        });
      }
    });

    // Phase 7: Capture all elements for undo
    if (window.AppHistory) {
      const allCaptures = [];
      const capture = (el) => {
        if (!el || !el.id) return;
        if (allCaptures.some(c => c.element.id === el.id)) return;
        allCaptures.push({
          element: el,
          parentId: el.parentNode ? el.parentNode.id : null,
          nextSiblingId: el.nextSibling ? el.nextSibling.id : null
        });
      };

      allNodeIds.forEach(nid => { capture(document.getElementById(nid)); });
      allStrokeIds.forEach(sid => { capture(document.getElementById(sid)); });

      const snapshots = [...parentUpdateSnapshots];

      window.AppHistory.execute({
        name: 'Delete Selected',
        execute: () => {},
        undo: () => {
          allCaptures.forEach(({ element, parentId, nextSiblingId }) => {
            if (document.getElementById(element.id)) return;
            let parent = parentId ? document.getElementById(parentId) : this.canvas.mainLayer;
            if (!parent) parent = this.canvas.mainLayer;
            if (nextSiblingId) {
              const next = document.getElementById(nextSiblingId);
              if (next) parent.insertBefore(element, next);
              else parent.appendChild(element);
            } else {
              parent.appendChild(element);
            }
          });
          snapshots.forEach(({ parentId, oldChildren, oldStrokes }) => {
            const p = document.getElementById(parentId);
            if (p) {
              p.setAttribute('data-children', oldChildren);
              p.setAttribute('data-strokes', oldStrokes);
            }
          });
          if (typeof window.updateAllParentPositions === 'function') {
            window.updateAllParentPositions();
          }
          this.canvas.publish('graph-changed', {});
        }
      });
    }

    // Phase 8: Apply surviving parent updates
    parentUpdateSnapshots.forEach(({ parentId, newChildren, newStrokes }) => {
      const parent = document.getElementById(parentId);
      if (parent) {
        parent.setAttribute('data-children', newChildren);
        parent.setAttribute('data-strokes', newStrokes);
        if (typeof window.updateParentPosition === 'function') {
          window.updateParentPosition(parentId);
        }
      }
    });

    // Phase 9: Remove all stroke/face elements
    allStrokeIds.forEach(sid => {
      const el = document.getElementById(sid);
      if (el) el.remove();
    });

    // Phase 10: Remove all node elements
    allNodeIds.forEach(nid => {
      const el = document.getElementById(nid);
      if (el) el.remove();
    });

    // Clean up segment overlays
    this._selectedSegments.forEach(s => { if (s.overlayEl) s.overlayEl.remove(); });
    this._selectedSegments = [];

    // Update counts
    this.selectedElements = [];
    this._updateSelectionCount();

    if (window.AppState) {
      const geoRemaining = this.canvas.mainLayer.querySelectorAll('.geometry-node:not(.geometry-parent-node)').length;
      const skelRemaining = this.canvas.mainLayer.querySelectorAll('.skeleton-node').length;
      window.AppState.set('graph:total-nodes', geoRemaining + skelRemaining, { silent: true });
    }

    this.canvas.publish('graph-changed', {});
    this.publish('selection-changed', {});
  }

  // ── Public API ───────────────────────────────────────────────────

  cancel() {
    this._isDragging = false;
    this._isBoxSelecting = false;
    if (this._boxRect) { this._boxRect.remove(); this._boxRect = null; }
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

window.SelectTool = SelectTool;
