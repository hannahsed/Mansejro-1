/**
 * AppRegistry / App — The central orchestrator that wires all vanilla JS managers together.
 * Sets up global access via window.App and maps all component subsystems.
 */
class AppRegistry {
  constructor() {
    this.managers = {};
    this.init();
  }

  init() {
    console.log('[App] Initializing Rigging & Texturing Graphics Editor...');

    // 1. Initializing core layout structures if present
    const canvasContainer = document.getElementById('canvas-container');
    if (!canvasContainer) {
      console.warn('[App] Canvas container element not found. Deferring initialization.');
      return;
    }

    // 2. Instantiate Viewport Canvas Manager
    const canvas = new window.CanvasManager(canvasContainer);
    this.managers['canvas'] = canvas;

    // 3. Instantiate grid and inverse node scalers
    if (typeof window.GridManager !== 'undefined') {
      window._gridManager = new window.GridManager(canvas);
      window._gridManager.appendTo(canvas.getBackgroundLayer());
      this.managers['grid'] = window._gridManager;
    }

    if (typeof window.NodeScaler !== 'undefined') {
      window._nodeScaler = new window.NodeScaler(canvas);
      this.managers['node-scaler'] = window._nodeScaler;
    }

    if (typeof window.FaceManager !== 'undefined') {
      this.managers['face-manager'] = new window.FaceManager(canvas);
    }

    // 4. Instantiate Action, History, and Panel Managers
    const canvasActions = new window.CanvasActionsManager(canvas);
    this.managers['canvas-actions'] = canvasActions;

    const panel = new window.PanelManager('sidebar-properties-panel');
    this.managers['panel'] = panel;

    // 5. Instantiate UI Toolbar Managers
    const toolbar = new window.ToolbarManager('toolbar-left-container');
    this.managers['toolbar'] = toolbar;

    const rightToolbar = new window.RightToolbarManager('toolbar-right-container');
    this.managers['right-toolbar'] = rightToolbar;

    const titlebar = new window.TitlebarManager('titlebar-header-container');
    this.managers['titlebar'] = titlebar;

    const objProperties = new window.ObjPropertiesPanel(canvas);
    this.managers['obj-properties'] = objProperties;

    const rightClick = new window.RightClickManager(canvas);
    this.managers['right-click'] = rightClick;

    // 6. Connect Toolbar and Workspace bindings
    this._wireInteractions(toolbar, canvasActions, titlebar, rightToolbar, panel, objProperties);

    // 7. Trigger initial workspace to sync UI filtering and tool configuration
    const initialWorkspace = window.AppState ? window.AppState.get('workspace:active') : 'Geometry';
    canvasActions.setWorkspace(initialWorkspace);

    console.log('[App] System successfully initialized.');
  }

  /**
   * Glue code to wire state change pub-subs and cross-component syncs.
   */
  _wireInteractions(toolbar, canvasActions, titlebar, rightToolbar, panel, objProperties) {
    // Sync left toolbar selections directly to active tools in canvasActions
    toolbar.subscribe('tool-change', (toolName) => {
      canvasActions.setTool(toolName);
    });

    canvasActions.subscribe('tool-activated', (data) => {
      toolbar.setToolUI(data.tool);
    });

    // Clear canvas callback
    toolbar.subscribe('action-trigger', (action) => {
      if (action === 'Clear') {
        const overlay = document.createElement('div');
        overlay.style.position = 'fixed';
        overlay.style.top = '0';
        overlay.style.left = '0';
        overlay.style.width = '100vw';
        overlay.style.height = '100vh';
        overlay.style.backgroundColor = 'rgba(0, 0, 0, 0.5)';
        overlay.style.display = 'flex';
        overlay.style.alignItems = 'center';
        overlay.style.justifyContent = 'center';
        overlay.style.zIndex = '9999';

        const modal = document.createElement('div');
        modal.style.backgroundColor = '#fff';
        modal.style.padding = '24px';
        modal.style.borderRadius = '8px';
        modal.style.boxShadow = '0 4px 6px rgba(0, 0, 0, 0.1)';
        modal.style.fontFamily = 'var(--font-sans, sans-serif)';
        modal.style.maxWidth = '300px';
        modal.style.textAlign = 'center';

        const text = document.createElement('p');
        text.innerText = 'Are you sure you want to clear the entire canvas? This will wipe your design.';
        text.style.margin = '0 0 20px 0';
        text.style.color = '#333';
        text.style.fontSize = '14px';
        text.style.lineHeight = '1.5';

        const buttons = document.createElement('div');
        buttons.style.display = 'flex';
        buttons.style.justifyContent = 'center';
        buttons.style.gap = '12px';

        const cancelBtn = document.createElement('button');
        cancelBtn.innerText = 'Cancel';
        cancelBtn.style.padding = '8px 16px';
        cancelBtn.style.border = '1px solid #ccc';
        cancelBtn.style.borderRadius = '4px';
        cancelBtn.style.background = '#fff';
        cancelBtn.style.cursor = 'pointer';

        const clearBtn = document.createElement('button');
        clearBtn.innerText = 'Clear Canvas';
        clearBtn.style.padding = '8px 16px';
        clearBtn.style.border = 'none';
        clearBtn.style.borderRadius = '4px';
        clearBtn.style.background = '#ef4444';
        clearBtn.style.color = '#fff';
        clearBtn.style.cursor = 'pointer';

        cancelBtn.onclick = () => document.body.removeChild(overlay);
        clearBtn.onclick = () => {
          canvasActions.clearCanvas();
          document.body.removeChild(overlay);
        };

        buttons.appendChild(cancelBtn);
        buttons.appendChild(clearBtn);
        modal.appendChild(text);
        modal.appendChild(buttons);
        overlay.appendChild(modal);
        document.body.appendChild(overlay);
      }
    });

    // Sync titlebar workspace selection to toolbar and right side configurations
    titlebar.subscribe('workspace-click', (data) => {
      canvasActions.setWorkspace(data.workspace);
    });

    canvasActions.subscribe('workspace-changed', (data) => {
      toolbar.setWorkspace(data.workspace);

      // UV Unwrap, Camera and Brush panels are context-specific.
      // Load standard workspace properties configurations
      panel.loadWorkspace(data.workspace);

      if (data.workspace === 'Scenes') {
        canvasActions.setTool('Camera');
      } else if (data.workspace === 'Rigging') {
        canvasActions.setTool('Armature');
      } else if (data.workspace === 'Texturing') {
        canvasActions.setTool('Brush');
      } else {
        canvasActions.setTool('Edit');
      }
    });

    // Direct binding for right modifiers list to panel layouts
    rightToolbar.subscribe('modifier-activated', (data) => {
      if (data.toolId === 'outliner') {
        canvasActions.toggleObjProps(true);
      } else {
        // Toggle specific custom side configurations if needed
      }
    });

    rightToolbar.subscribe('modifier-deactivated', (data) => {
      if (data.toolId === 'outliner') {
        canvasActions.toggleObjProps(false);
      }
    });

    // Register active select tools directly inside Outliner panel for sync clicks
    objProperties.bindSelectTool(canvasActions.toolInstances['Edit']);

    // Register Left Tool Buttons
    toolbar.registerTool({
      id: 'Edit',
      label: 'Select & Transform',
      shortcut: 'V',
      icon: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M3 3l7.07 16.97 2.51-7.39 7.39-2.51L3 3z"/><path d="M13 13l6 6"/></svg>',
      workspace: 'all'
    });

    toolbar.registerTool({
      id: 'Pencil',
      label: 'Draw Paths (Pencil)',
      shortcut: 'P',
      icon: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>',
      workspace: 'Geometry'
    });

    toolbar.registerTool({
      id: 'Shapes',
      label: 'Create Geometric Shapes',
      shortcut: 'U',
      icon: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/></svg>',
      workspace: 'Geometry'
    });

    toolbar.registerTool({
      id: 'Armature',
      label: 'Rig Skeleton Bone (Armature)',
      shortcut: 'S',
      icon: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="5" r="2.5"/><circle cx="5" cy="19" r="2.5"/><circle cx="19" cy="19" r="2.5"/><line x1="6.8" y1="17.2" x2="10.2" y2="6.8"/><line x1="17.2" y1="17.2" x2="13.8" y2="6.8"/></svg>',
      workspace: 'Rigging'
    });

    toolbar.registerTool({
      id: 'Brush',
      label: 'Texture Brush (Paint)',
      shortcut: 'B',
      icon: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z"/><path d="M7.5 10.5c.828 0 1.5-.672 1.5-1.5s-.672-1.5-1.5-1.5-1.5.672-1.5 1.5.672 1.5 1.5 1.5z"/><path d="M11.5 7.5c.828 0 1.5-.672 1.5-1.5s-.672-1.5-1.5-1.5-1.5.672-1.5 1.5.672 1.5 1.5 1.5z"/><path d="M16.5 9.5c.828 0 1.5-.672 1.5-1.5s-.672-1.5-1.5-1.5-1.5.672-1.5 1.5.672 1.5 1.5 1.5z"/><path d="M6 14h12c0 3.314-2.686 6-6 6s-6-2.686-6-6z"/></svg>',
      workspace: 'Texturing'
    });

    toolbar.registerTool({
      id: 'FillColor',
      label: 'Flood Paint Bucket (Fill)',
      shortcut: 'F',
      icon: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M12 22a7 7 0 0 0 7-7c0-4.3-7-11-7-11S5 10.7 5 15a7 7 0 0 0 7 7z"/></svg>',
      workspace: 'Texturing'
    });

    toolbar.registerTool({
      id: 'UVUnwrap',
      label: 'UV Unwrap Map coordinates',
      shortcut: 'T',
      icon: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M3 3h18v18H3z"/><path d="M21 9H3M21 15H3M9 3v18M15 3v18"/></svg>',
      workspace: 'Texturing'
    });

    toolbar.registerTool({
      id: 'Camera',
      label: 'Virtual Camera Framing',
      shortcut: 'C',
      icon: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>',
      workspace: 'Scenes'
    });

    // Register Workspace-Specific Side Panels
    panel.registerWorkspacePanel('Scenes', window.CameraPanel);
    panel.registerWorkspacePanel('Texturing', window.UVUnwrapPanel);

    // Register Right Modifiers Toggles
    rightToolbar.registerTool({
      id: 'outliner',
      label: 'Scene Hierarchy (Outliner)',
      icon: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>',
      section: 'top',
      removable: false
    });

    // Initially load Outliner modifier active
    setTimeout(() => {
      rightToolbar.toggleTool('outliner');
    }, 10);
  }
}

window.AppRegistry = AppRegistry;
window.App = null;
