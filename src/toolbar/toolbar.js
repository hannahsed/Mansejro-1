class ToolbarManager {
  constructor(containerId) {
    this.container = document.getElementById(containerId);
    this._listeners = {};
    this.activeTool = null;
    this._registeredTools = [];

    this.render();
    this.initEvents();
    this.initHistorySync();
  }

  render() {
    if (!this.container) return;

    this.container.innerHTML = `
      <div class="toolbar-top" id="toolbar-top"><div class="tool-group"></div></div>
      <div class="toolbar-bottom" style="margin-top: auto;">
        <div class="tool-group">
          <!-- Undo Button -->
          <button class="tool-btn" data-tool="Undo" title="Undo (Ctrl+Z)">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/>
            </svg>
          </button>
          
          <!-- Redo Button -->
          <button class="tool-btn" data-tool="Redo" title="Redo (Ctrl+Y)">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21 7v6h-6"/><path d="M3 17a9 9 0 0 1 9-9 9 9 0 1 1 6 2.3l3 2.7"/>
            </svg>
          </button>
          
          <!-- Clear Canvas Button -->
          <button class="tool-btn" data-tool="Clear" title="Clear Canvas">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>
            </svg>
          </button>
        </div>
      </div>
    `;
  }

  initEvents() {
    const buttons = this.container.querySelectorAll('.tool-btn');

    buttons.forEach(btn => {
      btn.addEventListener('click', () => {
        const toolName = btn.getAttribute('data-tool');

        if (toolName === 'Undo' && window.AppHistory) { window.AppHistory.undo(); return; }
        if (toolName === 'Redo' && window.AppHistory) { window.AppHistory.redo(); return; }
        if (toolName === 'Clear') { this.publish('action-trigger', toolName); return; }
      });
    });
  }

  initHistorySync() {
    if (!window.AppHistory) return;
    const undoBtn = this.container.querySelector('[data-tool="Undo"]');
    const redoBtn = this.container.querySelector('[data-tool="Redo"]');

    window.AppHistory.subscribe((status) => {
      if (undoBtn) { undoBtn.disabled = !status.canUndo; undoBtn.classList.toggle('disabled', !status.canUndo); }
      if (redoBtn) { redoBtn.disabled = !status.canRedo; redoBtn.classList.toggle('disabled', !status.canRedo); }
    });
  }

  /**
   * Register a tool button (called by workspaces when adding tools).
   * @param {Object} toolDef - { id, label, shortcut, icon, workspace }
   *   workspace: 'all' | 'Geometry' | 'Rigging' | etc. (default: 'all')
   */
  registerTool(toolDef) {
    if (this._registeredTools.find(t => t.id === toolDef.id)) return;
    this._registeredTools.push({
      id: toolDef.id,
      label: toolDef.label,
      icon: toolDef.icon || '',
      workspace: toolDef.workspace || 'all',
      shortcut: toolDef.shortcut || ''
    });

    const group = this.container.querySelector('.toolbar-top .tool-group');
    if (!group) return;

    const btn = document.createElement('button');
    btn.className = 'tool-btn';
    btn.dataset.tool = toolDef.id;
    btn.dataset.workspace = toolDef.workspace || 'all';
    btn.title = toolDef.label + (toolDef.shortcut ? ` (${toolDef.shortcut})` : '');
    btn.innerHTML = toolDef.icon || '';

    btn.addEventListener('click', () => {
      // Deselect all tool buttons
      this.container.querySelectorAll('.tool-btn[data-tool]').forEach(b => {
        if (b.dataset.tool !== 'Undo' && b.dataset.tool !== 'Redo' && b.dataset.tool !== 'Clear') {
          b.classList.remove('active');
        }
      });
      btn.classList.add('active');
      this.activeTool = toolDef.id;
      this.publish('tool-change', toolDef.id);
    });

    group.appendChild(btn);

    // Apply current workspace filter immediately if set
    if (this._currentWorkspace) {
      this._applyWorkspaceFilter(toolDef.id);
    }
  }

  /**
   * Filter visible tools based on the active workspace.
   * Tools with workspace='all' are always visible.
   * Tools with a specific workspace only show in that workspace.
   */
  setWorkspace(wsName) {
    this._currentWorkspace = wsName;

    this._registeredTools.forEach(tool => {
      this._applyWorkspaceFilter(tool.id);
    });

    // If the currently active tool is now hidden, switch to the first visible tool
    if (this.activeTool) {
      const activeBtn = this.container.querySelector(`[data-tool="${this.activeTool}"]`);
      if (activeBtn && activeBtn.style.display === 'none') {
        const firstVisible = this._registeredTools.find(t => {
          if (t.id === 'Undo' || t.id === 'Redo' || t.id === 'Clear') return false;
          return t.workspace === 'all' || t.workspace === wsName;
        });
        if (firstVisible) {
          this.activeTool = firstVisible.id;
          this.updateActiveToolUI();
          this.publish('tool-change', this.activeTool);
        }
      }
    }
  }

  _applyWorkspaceFilter(toolId) {
    const btn = this.container.querySelector(`[data-tool="${toolId}"]`);
    if (!btn) return;

    const ws = btn.dataset.workspace || 'all';
    if (ws === 'all' || ws === this._currentWorkspace) {
      btn.style.display = '';
    } else {
      btn.style.display = 'none';
    }
  }

  updateActiveToolUI() {
    const buttons = this.container.querySelectorAll('.tool-btn[data-tool]');
    buttons.forEach(btn => {
      const name = btn.dataset.tool;
      if (name === 'Undo' || name === 'Redo' || name === 'Clear') return;
      btn.classList.toggle('active', name === this.activeTool);
    });
  }

  /**
   * Public setter — lets CanvasActionsManager sync button highlights.
   */
  setToolUI(toolName) {
    this.activeTool = toolName;
    this.updateActiveToolUI();
  }

  /**
   * Check if a tool is currently visible (not hidden by workspace filter).
   */
  isToolVisible(toolId) {
    const btn = this.container.querySelector(`[data-tool="${toolId}"]`);
    if (!btn) return false;
    return btn.style.display !== 'none';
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

window.ToolbarManager = ToolbarManager;
