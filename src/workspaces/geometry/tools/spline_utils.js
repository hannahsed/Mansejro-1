/**
 * buildSplinePathD — Shared Catmull-Rom spline path builder.
 *
 * Builds an SVG path `d` attribute from an array of {x, y} points.
 * The curve PASSES THROUGH every point (path-node behavior, not Bezier control-point behavior).
 *
 * @param {Array<{x: number, y: number}>} points — node positions in order
 * @param {number} curve — 0 = straight segments, 1 = full Catmull-Rom smooth
 * @param {boolean} isClosed — whether the path wraps around (for faces)
 * @returns {string} SVG path `d` attribute value
 */
function buildSplinePathD(points, curve, isClosed) {
  const n = points.length;
  if (n < 2) return '';
  if (n === 2) {
    // Single segment — curve has no visible effect with only 2 points
    return `M ${points[0].x} ${points[0].y} L ${points[1].x} ${points[1].y}`;
  }

  // Straight segments (curve = 0)
  if (curve <= 0) {
    let d = `M ${points[0].x} ${points[0].y}`;
    for (let i = 1; i < n; i++) {
      d += ` L ${points[i].x} ${points[i].y}`;
    }
    if (isClosed) d += ' Z';
    return d;
  }

  // Catmull-Rom to cubic Bezier conversion
  // For each segment i→i+1, the curve is influenced by points i-1 and i+2.
  // At the ends of open curves, we mirror the neighbor to preserve tangent direction.
  const segCount = isClosed ? n : n - 1;
  let d = `M ${points[0].x} ${points[0].y}`;

  for (let i = 0; i < segCount; i++) {
    const p1 = points[i];
    const p2 = points[(i + 1) % n];

    let p0, p3;
    if (isClosed) {
      p0 = points[(i - 1 + n) % n];
      p3 = points[(i + 2) % n];
    } else {
      // Open curve endpoints: mirror the only available neighbor
      p0 = (i === 0)
        ? { x: 2 * p1.x - p2.x, y: 2 * p1.y - p2.y }
        : points[i - 1];
      p3 = (i === n - 2)
        ? { x: 2 * p2.x - p1.x, y: 2 * p2.y - p1.y }
        : points[i + 2];
    }

    // Catmull-Rom tangent → cubic Bezier control points
    const cp1x = p1.x + (p2.x - p0.x) * curve / 6;
    const cp1y = p1.y + (p2.y - p0.y) * curve / 6;
    const cp2x = p2.x - (p3.x - p1.x) * curve / 6;
    const cp2y = p2.y - (p3.y - p1.y) * curve / 6;

    d += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2.x} ${p2.y}`;
  }

  if (isClosed) d += ' Z';
  return d;
}

/**
 * rebuildStrokePath — Rebuilds a .geometry-stroke element's `d` from its nodes.
 *
 * Reads data-vertices, data-curve, data-closed from the path element,
 * fetches current node positions, and sets the new `d` attribute.
 *
 * @param {SVGPathElement} strokeEl — the .geometry-stroke path element
 */
function rebuildStrokePath(strokeEl) {
  const vertexIds = (strokeEl.getAttribute('data-vertices') || '').split(',').filter(Boolean);
  if (vertexIds.length < 2) return;

  const curve = parseFloat(strokeEl.getAttribute('data-curve') || '0');
  const isClosed = strokeEl.getAttribute('data-closed') === 'true';

  const points = vertexIds.map(vid => {
    const node = document.getElementById(vid);
    return node
      ? { x: parseFloat(node.getAttribute('cx')), y: parseFloat(node.getAttribute('cy')) }
      : null;
  }).filter(Boolean);

  if (points.length < 2) return;

  const d = buildSplinePathD(points, curve, isClosed);
  if (d) {
    strokeEl.setAttribute('d', d);
    // Also rebuild the paired face fill element if one exists using its own vertices
    const faceId = strokeEl.getAttribute('data-face-id');
    if (faceId) {
      const faceEl = document.getElementById(faceId);
      if (faceEl) {
        const faceVerts = (faceEl.getAttribute('data-vertices') || '').split(',').filter(Boolean);
        if (faceVerts.length >= 3) {
          const faceCurve = parseFloat(faceEl.getAttribute('data-curve') || '0');
          const facePoints = faceVerts.map(vid => {
            const node = document.getElementById(vid);
            return node ? { x: parseFloat(node.getAttribute('cx')), y: parseFloat(node.getAttribute('cy')) } : null;
          }).filter(Boolean);
          const faceD = buildSplinePathD(facePoints, faceCurve, true);
          if (faceD) faceEl.setAttribute('d', faceD);
        } else {
          faceEl.setAttribute('d', d);
        }
      }
    }
  }
}

/**
 * updateParentPosition — Recompute a parent node's position as centroid of its children.
 *
 * Geometry parents (.geometry-parent-node) are ON the stroke path and must NOT
 * be repositioned — they stay at their geometry position.
 * Only skeleton parents (.skeleton-parent-node) are repositioned to centroid.
 *
 * @param {string} parentId — ID of the parent element
 */
function updateParentPosition(parentId) {
  const parent = document.getElementById(parentId);
  if (!parent) return;

  // Skip separated parents — they move independently
  if (parent.getAttribute('data-separated') === 'true') return;

  const childIds = (parent.getAttribute('data-children') || '').split(',').filter(Boolean);
  if (childIds.length === 0) return;

  if (parent.classList.contains('geometry-parent-node') && !parent.classList.contains('skeleton-parent-node')) {
    // For geometry parents, snap to the first child's position so it stays "on the path"
    const firstChild = document.getElementById(childIds[0]);
    if (firstChild) {
      parent.setAttribute('cx', firstChild.getAttribute('cx'));
      parent.setAttribute('cy', firstChild.getAttribute('cy'));
    }
    return;
  }

  // For skeleton parents (or others), snap to the centroid of all children
  let cx = 0, cy = 0, count = 0;
  childIds.forEach(cid => {
    const node = document.getElementById(cid);
    if (node) {
      cx += parseFloat(node.getAttribute('cx'));
      cy += parseFloat(node.getAttribute('cy'));
      count++;
    }
  });

  if (count === 0) return;

  parent.setAttribute('cx', (cx / count).toFixed(1));
  parent.setAttribute('cy', (cy / count).toFixed(1));
}

/**
 * updateAllParentPositions — Recompute every parent node position on the canvas.
 * Skips separated parents.
 */
function updateAllParentPositions() {
  document.querySelectorAll('.geometry-parent-node, .skeleton-parent-node').forEach(parent => {
    updateParentPosition(parent.id);
  });
}

window.buildSplinePathD = buildSplinePathD;
window.rebuildStrokePath = rebuildStrokePath;
window.updateParentPosition = updateParentPosition;
window.updateAllParentPositions = updateAllParentPositions;
