/**
 * AttributeStore — Centralized default attributes for all geometry elements.
 *
 * This is the SINGLE SOURCE OF TRUTH for all visual defaults.
 * Tools and managers should read from here instead of hardcoding values.
 *
 * Usage:
 *   const attrs = window.AttributeStore;
 *   attrs.node.fill          → '#3b82f6'
 *   attrs.selection.boxRect  → '#2563eb'
 *
 * Each category is a plain object — tools can destructure or read directly.
 * Values are frozen at load time. For runtime per-stroke overrides,
 * tools store values on their own instances (e.g. PencilTool.strokeColor).
 */
const AttributeStore = {

  // ── Node Defaults ──────────────────────────────────────────────
  node: {
    fill: '#3b82f6',
    stroke: '#ffffff',
    strokeWidth: 2,
    radius: 5
  },

  // ── Node Role Colors ───────────────────────────────────────────
  nodeRole: {
    parent: {
      fill: '#f59e0b',
      stroke: '#fbbf24'
    },
    skeletonParent: {
      fill: '#166534',
      stroke: '#22c55e'
    },
    active: '#ef4444',
    hover: {
      fill: '#f97316',
      stroke: '#fb923c'
    }
  },

  // ── Line / Stroke Defaults ─────────────────────────────────────
  stroke: {
    color: '#334155',
    width: 2
  },

  // ── Face Defaults ──────────────────────────────────────────────
  face: {
    fillOpacity: 0.2,
    selectedFillOpacity: 0.4
  },

  // ── Selection / UI Colors ──────────────────────────────────────
  selection: {
    highlight: '#f59e0b',
    highlightWidth: 3,
    boxRect: '#2563eb',
    boxRectFill: 'rgba(37, 99, 235, 0.08)',
    boxRectDash: '4 3'
  },

  // ── Pencil Tool Defaults ───────────────────────────────────────
  pencil: {
    strokeColor: '#334155',
    strokeWidth: 2,
    fillColor: '#3b82f6',
    faceOpacity: 0.2,
    nodeCount: 10,
    evenness: 0.5,
    smoothness: 0,
    curve: 0,
    snapToNode: true,
    snapDistance: 15,
    autoCloseThreshold: 20,
    previewOpacity: 0.6
  },

  // ── Armature / Skeleton Defaults ───────────────────────────────
  armature: {
    boneColor: '#eab308',
    boneWidth: 2,
    nodeRadius: 5,
    parentNodeRadius: 5,
    activeNode: '#ef4444',
    snapIncrement: 15,
    labelColor: '#9ca3af'
  },

  // ── Grid Defaults ──────────────────────────────────────────────
  grid: {
    xAxis: '#ef4444',
    yAxis: '#3b82f6'
  },

  // ── Interaction Thresholds ─────────────────────────────────────
  thresholds: {
    selectThreshold: 10,
    snapDistance: 15,
    autoCloseThreshold: 20,
    snapAngleIncrement: 15
  }
};

// Freeze the top-level object and each category to prevent accidental mutation
Object.keys(AttributeStore).forEach(key => {
  if (typeof AttributeStore[key] === 'object' && AttributeStore[key] !== null) {
    Object.freeze(AttributeStore[key]);
  }
});
Object.freeze(AttributeStore);

window.AttributeStore = AttributeStore;
