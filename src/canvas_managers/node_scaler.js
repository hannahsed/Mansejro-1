/**
 * NodeScaler — Keeps all nodes at a constant screen-space size regardless of canvas zoom.
 *
 * Nodes have a `data-base-r` attribute storing their intended screen-space radius.
 * On every canvas-transform (zoom/pan change), this module updates each node's SVG `r`
 * attribute to `baseR / zoom` so the visual size stays constant.
 *
 * Stroke widths are handled via SVG `vector-effect="non-scaling-stroke"` on each node,
 * so they don't need manual updating.
 *
 * Supported node selectors:
 *   .geometry-node        — pencil tool vertices
 *   .skeleton-node        — armature tool child nodes
 *   .skeleton-parent-node — armature tool parent nodes
 *   .geometry-parent-node — pencil tool parent nodes
 *
 * Usage:
 *   const scaler = new NodeScaler(canvasManager);
 *   // Automatically subscribes to canvas-transform; call destroy() to clean up.
 */
class NodeScaler {
  constructor(canvasManager) {
    this.canvas = canvasManager;
    this._baseSelectors = '.geometry-node, .skeleton-node, .skeleton-parent-node, .geometry-parent-node';
    this._lastZoom = canvasManager.zoom || 1;
    this._listeners = [];

    // Subscribe to canvas zoom/pan changes
    const handler = (data) => this._onTransform(data);
    canvasManager.subscribe('canvas-transform', handler);
    this._listeners.push({ target: canvasManager, event: 'canvas-transform', handler });

    // Initial pass — ensure all existing nodes have base-r and are correctly scaled
    this._ensureAllBaseRadii();
    this.updateAll(this._lastZoom);
  }

  /**
   * Called on every canvas transform.
   */
  _onTransform(data) {
    const zoom = data.zoom;
    if (zoom === this._lastZoom) return;
    this._lastZoom = zoom;
    this.updateAll(zoom);
  }

  /**
   * Scan all nodes and assign `data-base-r` if missing.
   * Also stamps `vector-effect="non-scaling-stroke"` for constant stroke width.
   */
  _ensureAllBaseRadii() {
    const nodes = this.canvas.mainLayer.querySelectorAll(this._baseSelectors);
    nodes.forEach(node => {
      if (!node.getAttribute('data-base-r')) {
        const currentR = parseFloat(node.getAttribute('r')) || 5;
        node.setAttribute('data-base-r', String(currentR));
      }
      // Ensure non-scaling stroke
      if (!node.hasAttribute('vector-effect')) {
        node.setAttribute('vector-effect', 'non-scaling-stroke');
      }
    });
  }

  /**
   * Update all node radii for a given zoom level.
   * Public so tools can call it after creating new nodes.
   * @param {number} zoom - Current canvas zoom factor
   */
  updateAll(zoom) {
    if (!zoom || zoom <= 0) return;
    const invZoom = 1 / zoom;
    const nodes = this.canvas.mainLayer.querySelectorAll(this._baseSelectors);

    nodes.forEach(node => {
      const baseR = parseFloat(node.getAttribute('data-base-r'));
      if (isNaN(baseR)) return;

      const newR = Math.max(0.5, baseR * invZoom);
      node.setAttribute('r', newR.toFixed(2));
    });
  }

  /**
   * Update a single node's radius for the current zoom.
   * Call this after changing a node's base radius (e.g. from the panel slider).
   * @param {Element} node - The SVG circle element
   * @param {number} [baseR] - New base radius (if omitted, reads from data-base-r)
   */
  updateNode(node, baseR) {
    if (baseR !== undefined) {
      node.setAttribute('data-base-r', String(baseR));
    } else {
      baseR = parseFloat(node.getAttribute('data-base-r'));
    }
    if (isNaN(baseR)) return;

    const invZoom = 1 / (this._lastZoom || 1);
    const newR = Math.max(0.5, baseR * invZoom);
    node.setAttribute('r', newR.toFixed(2));
  }

  /**
   * Get the current zoom level.
   */
  getZoom() {
    return this._lastZoom;
  }

  /**
   * Clean up all subscriptions.
   */
  destroy() {
    this._listeners.forEach(({ target, event, handler }) => {
      if (target && typeof target.unsubscribe === 'function') {
        target.unsubscribe(event, handler);
      }
    });
    this._listeners = [];
  }
}

window.NodeScaler = NodeScaler;
