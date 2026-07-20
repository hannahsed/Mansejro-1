class CanvasActionsManager {
  constructor(canvasManager) {
    this.canvas = canvasManager;
    this.activeToolName = null;
    this.currentWorkspace = 'Geometry';
    this.toolInstances = {};
    this._panelInstance = null;
    this._listeners = {};
    this._objPropsVisible = false;

    this._instantiateTools();
    this._bindKeyboardShortcuts();
    this.setTool('Edit');
  }

  _instantiateTools() {
    // Edit tool
    if (typeof SelectTool !== 'undefined') {
      this.toolInstances['Edit'] = new SelectTool(this.canvas);
    }
    // Pencil tool
    if (typeof PencilTool !== 'undefined') {
      this.toolInstances['Pencil'] = new PencilTool(this.canvas);
    }
    // Armature tool (renamed from Skeleton)
    if (typeof ArmatureTool !== 'undefined') {
      this.toolInstances['Armature'] = new ArmatureTool(this.canvas);
    }
    // Fill Color tool (Texturing workspace)
    if (typeof FillColorTool !== 'undefined') {
      this.toolInstances['FillColor'] = new FillColorTool(this.canvas);
    }
    // Brush tool (Texturing workspace)
    if (typeof BrushTool !== 'undefined') {
      this.toolInstances['Brush'] = new BrushTool(this.canvas);
    }
    // UV Unwrap tool (Texturing workspace)
    if (typeof UVUnwrapTool !== 'undefined') {
      this.toolInstances['UVUnwrap'] = new UVUnwrapTool(this.canvas);
    }
    // Shapes tool (Geometry workspace)
    if (typeof ShapesTool !== 'undefined') {
      this.toolInstances['Shapes'] = new ShapesTool(this.canvas);
    }
  }

  /**
   * Set the active workspace (called from titlebar).
   */
  setWorkspace(wsName) {
    this.currentWorkspace = wsName;
    this.publish('workspace-changed', { workspace: wsName });

    // If the current tool is not available in this workspace, switch to Edit
    const toolbar = window.App?.managers?.['toolbar'];
    if (toolbar && this.activeToolName && !toolbar.isToolVisible(this.activeToolName)) {
      this.setTool('Edit');
    }
  }

  setTool(toolName) {
    // Cancel in-progress tools when switching away
    const cancelMap = {
      'Pencil': 'Pencil',
      'Edit': 'Edit',
      'Armature': 'Armature',
      'FillColor': 'FillColor',
      'Brush': 'Brush',
      'UVUnwrap': 'UVUnwrap',
      'Shapes': 'Shapes'
    };
    if (this.activeToolName && cancelMap[this.activeToolName] && cancelMap[this.activeToolName] !== toolName) {
      const oldTool = this.toolInstances[this.activeToolName];
      if (oldTool && typeof oldTool.cancel === 'function') oldTool.cancel();
    }

    this.activeToolName = toolName;
    if (window.AppState) window.AppState.set('tool:active', toolName);
    this.publish('tool-activated', { tool: toolName });

    // Show the matching panel
    this._switchToolPanel(toolName);
  }

  /**
   * Switch the right panel to show a tool's properties.
   */
  _switchToolPanel(toolName) {
    const container = document.getElementById('obj-properties-container');
    if (!container) return;

    // Preserve Object Properties panel if visible
    if (this._objPropsVisible) {
      this._showObjPropsPanel(container);
    } else {
      const existing = container.querySelector('#obj-props-inline');
      if (existing) existing.remove();
    }

    // Remove old tool panel
    const oldPanel = container.querySelector('.tool-panel-root');
    if (oldPanel) oldPanel.remove();

    const PanelClass = this._getPanelClass(toolName);
    if (PanelClass) {
      const wrapper = document.createElement('div');
      wrapper.className = 'tool-panel-root';
      container.appendChild(wrapper);

      this._panelInstance = new PanelClass(wrapper);
      const tool = this.toolInstances[toolName];
      if (tool && this._panelInstance && typeof this._panelInstance.setToolInstance === 'function') {
        this._panelInstance.setToolInstance(tool);
      }
    } else {
      this._panelInstance = null;
    }
  }

  /**
   * Show or hide the Object Properties panel inline in the side panel.
   */
  toggleObjProps(visible) {
    this._objPropsVisible = visible;
    const container = document.getElementById('obj-properties-container');
    if (!container) return;

    // Remove existing inline obj-props if any
    const existing = container.querySelector('#obj-props-inline');
    if (existing) existing.remove();

    if (visible) {
      this._showObjPropsPanel(container);
    }

    // Re-render the tool panel below
    if (this.activeToolName) {
      const oldPanel = container.querySelector('.tool-panel-root');
      if (oldPanel) oldPanel.remove();

      const PanelClass = this._getPanelClass(this.activeToolName);
      if (PanelClass) {
        const wrapper = document.createElement('div');
        wrapper.className = 'tool-panel-root';
        container.appendChild(wrapper);

        this._panelInstance = new PanelClass(wrapper);
        const tool = this.toolInstances[this.activeToolName];
        if (tool && this._panelInstance && typeof this._panelInstance.setToolInstance === 'function') {
          this._panelInstance.setToolInstance(tool);
        }
      }
    }
  }

  _showObjPropsPanel(container) {
    if (typeof ObjectPropertiesPanel === 'undefined') return;
    const wrapper = document.createElement('div');
    wrapper.id = 'obj-props-inline';
    container.appendChild(wrapper);

    const panel = new ObjectPropertiesPanel(this.canvas);
    panel.renderInto(wrapper);
    if (this.toolInstances['Edit']) {
      panel.bindSelectTool(this.toolInstances['Edit']);
    }
  }

  _getPanelClass(toolName) {
    switch (toolName) {
      case 'Edit': return typeof SelectPanel !== 'undefined' ? SelectPanel : null;
      case 'Pencil': return typeof PencilPanel !== 'undefined' ? PencilPanel : null;
      case 'Armature': return typeof ArmaturePanel !== 'undefined' ? ArmaturePanel : null;
      case 'FillColor': return typeof FillColorPanel !== 'undefined' ? FillColorPanel : null;
      case 'Brush': return typeof BrushPanel !== 'undefined' ? BrushPanel : null;
      case 'UVUnwrap': return typeof UVUnwrapPanel !== 'undefined' ? UVUnwrapPanel : null;
      case 'Shapes': return typeof ShapesPanel !== 'undefined' ? ShapesPanel : null;
      default: return null;
    }
  }

  clearCanvas() {
    console.log('[CanvasActions] Clearing canvas...');
    if (!this.canvas || !this.canvas.mainLayer) return;

    // Cancel any in-progress tools
    Object.values(this.toolInstances).forEach(tool => {
      if (tool && typeof tool.cancel === 'function') tool.cancel();
    });

    // Remove all children from mainLayer
    while (this.canvas.mainLayer.firstChild) {
      this.canvas.mainLayer.removeChild(this.canvas.mainLayer.firstChild);
    }

    // Remove all children from overlayLayer (temp previews, selection boxes)
    if (this.canvas.overlayLayer) {
      while (this.canvas.overlayLayer.firstChild) {
        this.canvas.overlayLayer.removeChild(this.canvas.overlayLayer.firstChild);
      }
    }

    // Clean up brush texture patterns, fill image patterns, and blur filters from <defs>
    const defs = this.canvas.svg.querySelector('defs');
    if (defs) {
      defs.querySelectorAll('pattern[id^="brush-tex-"], pattern[id^="fill-img-"], filter[id^="brush-blur-"]').forEach(el => el.remove());
    }

    if (window.AppState) {
      window.AppState.set('graph:total-nodes', 0, { silent: true });
      window.AppState.set('graph:selected-count', 0);
    }
    if (window.AppHistory) window.AppHistory.clear();

    // Reset Object Properties
    this._objPropsVisible = false;

    // Refresh outliner if available
    const objProps = window.App?.managers?.['obj-properties'];
    if (objProps && typeof objProps.refresh === 'function') {
      objProps.refresh();
    }

    // Refresh panel
    this._switchToolPanel(this.activeToolName);
    
    // Notify system
    this.canvas.publish('graph-changed', {});
  }

  _bindKeyboardShortcuts() {
    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      let tool = null;
      let toolWorkspace = 'all';

      if (e.code === 'KeyV') {
        tool = 'Edit';
        toolWorkspace = 'all';
      } else if (e.code === 'KeyP') {
        tool = 'Pencil';
        toolWorkspace = 'Geometry';
      } else if (e.code === 'KeyS') {
        tool = 'Armature';
        toolWorkspace = 'Rigging';
      } else if (e.code === 'KeyF') {
        tool = 'FillColor';
        toolWorkspace = 'Texturing';
      } else if (e.code === 'KeyB') {
        tool = 'Brush';
        toolWorkspace = 'Texturing';
      } else if (e.code === 'KeyT') {
        tool = 'UVUnwrap';
        toolWorkspace = 'Texturing';
      } else if (e.code === 'KeyU') {
        tool = 'Shapes';
        toolWorkspace = 'Geometry';
      }

      if (tool) {
        // Only switch if the tool is visible in the current workspace
        if (toolWorkspace !== 'all' && toolWorkspace !== this.currentWorkspace) return;

        e.preventDefault();
        this.setTool(tool);
        this.publish('shortcut-switch', { tool });
      }
    });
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

window.CanvasActionsManager = CanvasActionsManager;
