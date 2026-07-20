import { useEffect, useState } from 'react';

// Import CSS
import './css/style.css';
import './titlebar_manager/titlebar.css';

// Import Core State, Storage & History
import './state/state.js';
import './stores/attribute_store.js';
import './history/history.js';

// Import Canvas Core Layers & Handlers
import './canvas_managers/canvas.js';
import './canvas_managers/canvasactions_manager.js';
import './canvas_managers/grid.js';
import './canvas_managers/node_scaler.js';
import './canvas_managers/face_manager.js';

// Import Spline Math & Geometry Utilities
import './workspaces/geometry/tools/spline_utils.js';

// Import Addons
import './workspaces/geometry/tools/select/addons/extrude.js';

// Import Tool Logic & Property Panels
import './workspaces/geometry/tools/select/select.js';
import './workspaces/geometry/tools/select/selectpanel.js';
import './workspaces/geometry/tools/pencil/pencil.js';
import './workspaces/geometry/tools/pencil/pencilpanel.js';
import './workspaces/geometry/tools/shapes/shapes.js';
import './workspaces/geometry/tools/shapes/shapes_panel.js';
import './workspaces/rigging/tools/skeleton/armature.js';
import './workspaces/rigging/tools/skeleton/armaturepanel.js';

import './workspaces/scenes/canvas/v-cam/camera_tool.js';
import './workspaces/scenes/canvas/v-cam/camera_panel.js';
import './workspaces/scenes/canvas/v-cam/output_panel.js';

import './workspaces/texturing/tools/brush/brush.js';
import './workspaces/texturing/tools/brush/brush_panel.js';
import './workspaces/texturing/tools/fill_color/fill_color.js';
import './workspaces/texturing/tools/fill_color/fill_color_panel.js';
import './workspaces/texturing/tools/uv_unwrap/uv_unwrap.js';
import './workspaces/texturing/tools/uv_unwrap/uv_unwrap_panel.js';

// Import Side Panels, Right Context Menus, and Titlebars
import './side_panel/panel.js';
import './side_panel/obj_properties_panel.js';
import './toolbar/toolbar.js';
import './toolbar/toolbar_right.js';
import './titlebar_manager/titlebar.js';
import './actions_managers/rightclick_manager.js';
import './settings/settings.js';

// Import Master Orchestrator
import './actions_managers/app.js';

export default function App() {
  const [activeWorkspace, setActiveWorkspace] = useState('Geometry');
  const [activeTool, setActiveTool] = useState('Edit');
  const [totalNodes, setTotalNodes] = useState(0);
  const [selectedCount, setSelectedCount] = useState(0);
  const [zoom, setZoom] = useState(100);

  useEffect(() => {
    // 1. Instantiate state and registries
    const AppState = (window as any).AppState;
    if (AppState) {
      // Create global App registry orchestrator
      const app = new (window as any).AppRegistry();
      (window as any).App = app;

      // 2. Subscribe to reactive state counters for the footer bar
      AppState.subscribe('workspace:active', (ws: string) => {
        setActiveWorkspace(ws || 'Geometry');
      });

      AppState.subscribe('tool:active', (tool: string) => {
        setActiveTool(tool || 'Edit');
      });

      AppState.subscribe('graph:total-nodes', (count: number) => {
        setTotalNodes(count || 0);
      });

      AppState.subscribe('graph:selected-count', (count: number) => {
        setSelectedCount(count || 0);
      });

      AppState.subscribe('camera:zoom', (z: number) => {
        setZoom(Math.round((z || 1) * 100));
      });
    }
  }, []);

  return (
    <>
      {/* Titlebar Header */}
      <header id="titlebar-header-container" className="titlebar-container"></header>

      {/* Main Workspace Body Layout */}
      <div className="app-body">
        {/* Left Interactive Toolbar */}
        <div id="toolbar-left-container" className="toolbar-left"></div>

        {/* SVG Drawing Canvas Viewport */}
        <div id="canvas-container" className="canvas-container"></div>

        {/* Left Side Draggable Split Resizer */}
        <div id="sidebar-resizer" className="sidebar-resizer"></div>

        {/* Floating Side Sidebar Configurations Panel */}
        <aside id="sidebar-properties-panel" className="sidebar-right"></aside>

        {/* Far-Right vertical active modifiers panel */}
        <div id="toolbar-right-container" className="toolbar-right"></div>
      </div>

      {/* Status Bar / Footer */}
      <footer>
        <div className="footer-left">
          <div className="status-item">
            Workspace: <span>{activeWorkspace}</span>
          </div>
          <div className="status-item">
            Active Tool: <span>{activeTool}</span>
          </div>
        </div>

        <div className="footer-right">
          <div className="status-item">
            Nodes: <span>{totalNodes}</span>
          </div>
          <div className="status-item">
            Selected: <span>{selectedCount}</span>
          </div>
          <div className="status-item">
            Zoom: <span>{zoom}%</span>
          </div>
        </div>
      </footer>
    </>
  );
}
