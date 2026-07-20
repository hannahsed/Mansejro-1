/**
 * GridManager — Blender-style infinite adaptive grid.
 *
 * Behaviour:
 *  - A set of "levels" at powers-of-10 spacing (0.1, 1, 10, 100, …).
 *  - As you zoom IN, finer levels appear and coarser ones fade out.
 *  - As you zoom OUT, fine levels vanish (too small to see) and coarser ones remain.
 *  - The grid appears infinite because it only draws lines visible in the current viewport.
 *  - Axes (X = red, Y = blue) and an origin glow dot are always present.
 *
 * Performance:
 *  - Lines are computed per-frame inside a single <path> per level (minimal DOM churn).
 *  - A visibility window avoids drawing sub-pixel or off-screen lines.
 */
class GridManager {
  constructor(canvasManager) {
    this.canvas = canvasManager;
    this.bgLayer = null;
    this.svg = null;
    this.defs = null;
    this.origin = null;

    // Base spacing for the finest visible grid level at zoom = 1
    this.baseSpacing = 50;

    // How many levels of subdivision to support (powers of baseSpacing / 5)
    // Level 0 = baseSpacing, Level N = baseSpacing * 5^N  (coarser)
    // Level -N = baseSpacing / 5^N (finer)
    this.levels = [];

    // DOM references for each level's <path> element
    this.levelPaths = {};

    // Axis paths
    this.xAxisPath = null;
    this.yAxisPath = null;

    // Cached viewport dimensions
    this._vpW = 0;
    this._vpH = 0;

    // Throttle update to animation frames
    this._rafId = null;
    this._dirty = false;
  }

  appendTo(bgLayer) {
    if (!bgLayer) return;
    this.bgLayer = bgLayer;
    this.svg = bgLayer.ownerSVGElement;

    this.defs = this.svg.querySelector('defs');
    if (!this.defs) {
      this.defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
      this.svg.insertBefore(this.defs, this.svg.firstChild);
    }

    this._buildLevels();
    this._renderStatic();
    this._scheduleUpdate();

    // Subscribe to canvas transform changes
    if (this.canvas) {
      this.canvas.subscribe('canvas-transform', () => {
        this._scheduleUpdate();
      });
    }

    // Update viewport on resize
    const ro = new ResizeObserver(() => {
      this._scheduleUpdate();
    });
    ro.observe(this.canvas.container);
  }

  /**
   * Build the LOD level definitions.
   * Each level has a spacing and the zoom range where it's visible.
   * We use powers of 5 starting from a very fine spacing.
   */
  _buildLevels() {
    this.levels = [];
    // Generate from very fine (0.2px) to very coarse (312500px)
    // Using factor 5 between levels (like Blender)
    let spacing = 0.2;
    for (let i = 0; i < 20; i++) {
      // A level is visible when its spacing (in screen pixels) is between 6px and 200px
      // screenSpacing = spacing * zoom
      // Visible when: 6/spacing <= zoom <= 200/spacing
      const minZoom = 6 / spacing;
      const maxZoom = 200 / spacing;

      this.levels.push({
        spacing: spacing,
        minZoom: minZoom,
        maxZoom: maxZoom,
        // Coarser levels get slightly more opaque
        opacity: Math.min(0.25, 0.04 + i * 0.012),
        strokeWidth: i < 3 ? 0.5 : 1
      });

      spacing *= 5;
    }
  }

  /**
   * Create static DOM elements: one <path> per level, axes, origin dot.
   */
  _renderStatic() {
    if (!this.bgLayer) return;

    // Clear existing
    while (this.bgLayer.firstChild) {
      this.bgLayer.removeChild(this.bgLayer.firstChild);
    }

    // Create origin glow filter
    const filter = document.createElementNS('http://www.w3.org/2000/svg', 'filter');
    filter.setAttribute('id', 'origin-glow');
    filter.setAttribute('x', '-50%');
    filter.setAttribute('y', '-50%');
    filter.setAttribute('width', '200%');
    filter.setAttribute('height', '200%');

    const blur = document.createElementNS('http://www.w3.org/2000/svg', 'feGaussianBlur');
    blur.setAttribute('stdDeviation', '4');
    blur.setAttribute('result', 'coloredBlur');

    const merge = document.createElementNS('http://www.w3.org/2000/svg', 'feMerge');
    const mn1 = document.createElementNS('http://www.w3.org/2000/svg', 'feMergeNode');
    mn1.setAttribute('in', 'coloredBlur');
    const mn2 = document.createElementNS('http://www.w3.org/2000/svg', 'feMergeNode');
    mn2.setAttribute('in', 'SourceGraphic');
    merge.appendChild(mn1);
    merge.appendChild(mn2);
    filter.appendChild(blur);
    filter.appendChild(merge);
    this.defs.appendChild(filter);

    // Create a path for each level
    this.levels.forEach((level, idx) => {
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', 'rgba(15, 23, 42, ' + level.opacity.toFixed(3) + ')');
      path.setAttribute('stroke-width', level.strokeWidth);
      path.setAttribute('vector-effect', 'non-scaling-stroke');
      path.style.display = 'none';
      this.bgLayer.appendChild(path);
      this.levelPaths[idx] = path;
    });

    // Sub-grid (finest) dashed overlay — drawn on top of the main levels
    this.subGridPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    this.subGridPath.setAttribute('fill', 'none');
    this.subGridPath.setAttribute('stroke', 'rgba(15, 23, 42, 0.06)');
    this.subGridPath.setAttribute('stroke-width', '0.5');
    this.subGridPath.setAttribute('vector-effect', 'non-scaling-stroke');
    this.subGridPath.setAttribute('stroke-dasharray', '2 4');
    this.subGridPath.style.display = 'none';
    this.bgLayer.appendChild(this.subGridPath);

    // X Axis (red)
    this.xAxisPath = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    this.xAxisPath.setAttribute('stroke', '#ef4444');
    this.xAxisPath.setAttribute('stroke-width', '1.5');
    this.xAxisPath.setAttribute('vector-effect', 'non-scaling-stroke');
    this.bgLayer.appendChild(this.xAxisPath);

    // Y Axis (blue)
    this.yAxisPath = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    this.yAxisPath.setAttribute('stroke', '#3b82f6');
    this.yAxisPath.setAttribute('stroke-width', '1.5');
    this.yAxisPath.setAttribute('vector-effect', 'non-scaling-stroke');
    this.bgLayer.appendChild(this.yAxisPath);

    // Origin dot with glow
    this.origin = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    this.origin.setAttribute('cx', 0);
    this.origin.setAttribute('cy', 0);
    this.origin.setAttribute('r', 5);
    this.origin.setAttribute('fill', '#ef4444');
    this.origin.setAttribute('stroke', '#ffffff');
    this.origin.setAttribute('stroke-width', 2);
    this.origin.setAttribute('filter', 'url(#origin-glow)');
    this.bgLayer.appendChild(this.origin);
  }

  /**
   * Schedule a grid update on the next animation frame.
   */
  _scheduleUpdate() {
    if (!this._dirty) {
      this._dirty = true;
      this._rafId = requestAnimationFrame(() => this._update());
    }
  }

  /**
   * Recompute which grid lines to draw and update the DOM.
   */
  _update() {
    this._dirty = false;
    if (!this.canvas || !this.bgLayer) return;

    const zoom = this.canvas.zoom;
    const panX = this.canvas.panX;
    const panY = this.canvas.panY;
    const rect = this.canvas.container.getBoundingClientRect();
    this._vpW = rect.width;
    this._vpH = rect.height;

    // Visible world-coordinate bounds
    const worldLeft   = -panX / zoom;
    const worldTop    = -panY / zoom;
    const worldRight  = (this._vpW - panX) / zoom;
    const worldBottom = (this._vpH - panY) / zoom;

    // Determine which levels are visible
    let bestSubSpacing = null;
    let bestSubZoom = 0;

    this.levels.forEach((level, idx) => {
      const path = this.levelPaths[idx];
      if (!path) return;

      const inRange = zoom >= level.minZoom && zoom <= level.maxZoom;
      if (inRange) {
        path.style.display = '';
        this._drawLevelLines(path, level.spacing, worldLeft, worldTop, worldRight, worldBottom);

        // Check if we can show a sub-grid (5x finer than this level)
        const subSpacing = level.spacing / 5;
        const subScreenSpacing = subSpacing * zoom;
        if (subScreenSpacing >= 4) {
          bestSubSpacing = subSpacing;
          bestSubZoom = zoom;
        }
      } else {
        path.style.display = 'none';
        path.setAttribute('d', '');
      }
    });

    // Draw sub-grid if applicable
    if (bestSubSpacing && this.subGridPath) {
      this.subGridPath.style.display = '';
      this._drawLevelLines(this.subGridPath, bestSubSpacing, worldLeft, worldTop, worldRight, worldBottom);
    } else if (this.subGridPath) {
      this.subGridPath.style.display = 'none';
      this.subGridPath.setAttribute('d', '');
    }

    // Update axes to span viewport
    const axisExtend = Math.max(Math.abs(worldLeft), Math.abs(worldRight),
                                Math.abs(worldTop), Math.abs(worldBottom)) * 2;
    if (this.xAxisPath) {
      this.xAxisPath.setAttribute('x1', -axisExtend);
      this.xAxisPath.setAttribute('y1', 0);
      this.xAxisPath.setAttribute('x2', axisExtend);
      this.xAxisPath.setAttribute('y2', 0);
    }
    if (this.yAxisPath) {
      this.yAxisPath.setAttribute('x1', 0);
      this.yAxisPath.setAttribute('y1', -axisExtend);
      this.yAxisPath.setAttribute('x2', 0);
      this.yAxisPath.setAttribute('y2', axisExtend);
    }

    // Scale origin dot inversely with zoom (screen-space size ~5px)
    if (this.origin) {
      const rawR = 5 / zoom;
      const r = Math.max(2, Math.min(20, rawR));
      this.origin.setAttribute('r', r);
      this.origin.setAttribute('stroke-width', Math.max(0.5, Math.min(3, 2 / zoom)));
    }
  }

  /**
   * Compute grid line geometry for a given spacing and viewport bounds,
   * then set the 'd' attribute on the target path.
   * Only draws lines that fall within the viewport + margin.
   */
  _drawLevelLines(pathEl, spacing, wl, wt, wr, wb) {
    const margin = spacing * 2;
    const startX = Math.floor((wl - margin) / spacing) * spacing;
    const endX   = Math.ceil((wr + margin) / spacing) * spacing;
    const startY = Math.floor((wt - margin) / spacing) * spacing;
    const endY   = Math.ceil((wb + margin) / spacing) * spacing;

    // Limit the number of lines to prevent browser choking
    const maxLines = 200;
    const countX = (endX - startX) / spacing;
    const countY = (endY - startY) / spacing;

    if (countX > maxLines || countY > maxLines) {
      pathEl.setAttribute('d', '');
      return;
    }

    let d = '';

    // Vertical lines
    for (let x = startX; x <= endX; x += spacing) {
      // Skip axis lines (drawn separately)
      if (Math.abs(x) < spacing * 0.01) continue;
      d += `M ${x.toFixed(2)} ${wt.toFixed(2)} L ${x.toFixed(2)} ${wb.toFixed(2)} `;
    }

    // Horizontal lines
    for (let y = startY; y <= endY; y += spacing) {
      if (Math.abs(y) < spacing * 0.01) continue;
      d += `M ${wl.toFixed(2)} ${y.toFixed(2)} L ${wr.toFixed(2)} ${y.toFixed(2)} `;
    }

    pathEl.setAttribute('d', d);
  }
}

window.GridManager = GridManager;
