/**
 * RightToolbarManager — Far-right vertical toolbar for modifiers and standalone panels.
 *
 * Each item is a toggle — clicking it shows that panel in the right side panel.
 * Only one panel can be active at a time (mutual exclusion).
 * Tools are registered dynamically by workspaces.
 */
class RightToolbarManager {
  constructor(containerId) {
    this.container = document.getElementById(containerId);
    this._listeners = {};

    this.tools = [];
    this.activeTools = {};

    // Drag-to-reorder state
    this._dragItem = null;
    this._dragOverItem = null;
    this._dragPosition = null;

    // Context menu state
    this._contextMenu = null;

    this.storageKey = 'mannsejro:right-toolbar-order';

    this.render();
    this.loadOrderFromStorage();
    this.initEvents();
  }

  render() {
    if (!this.container) return;
    this.container.innerHTML = `
      <div class="toolbar-right-top" id="rtools-top"></div>
      <div class="toolbar-right-divider" id="rtools-divider"></div>
      <div class="toolbar-right-bottom" id="rtools-bottom"></div>
    `;
  }

  loadOrderFromStorage() {
    try {
      const stored = localStorage.getItem(this.storageKey);
      if (stored) {
        const order = JSON.parse(stored);
        const topIds = order.top || [];
        this.tools.sort((a, b) => {
          const aIdx = topIds.indexOf(a.id);
          const bIdx = topIds.indexOf(b.id);
          if (aIdx !== -1 && bIdx !== -1) return aIdx - bIdx;
          if (aIdx !== -1) return -1;
          if (bIdx !== -1) return 1;
          return 0;
        });
      }
    } catch (e) {
      console.warn('[RightToolbar] Could not load order from storage');
    }
    this.renderTools();
  }

  saveOrderToStorage() {
    try {
      const topContainer = document.getElementById('rtools-top');
      const bottomContainer = document.getElementById('rtools-bottom');
      const topIds = topContainer ? Array.from(topContainer.querySelectorAll('.rtool-btn')).map(b => b.dataset.toolId) : [];
      const bottomIds = bottomContainer ? Array.from(bottomContainer.querySelectorAll('.rtool-btn')).map(b => b.dataset.toolId) : [];
      localStorage.setItem(this.storageKey, JSON.stringify({ top: topIds, bottom: bottomIds }));
    } catch (e) {}
  }

  registerTool(toolDef) {
    if (this.tools.find(t => t.id === toolDef.id)) return;
    this.tools.push({
      id: toolDef.id,
      label: toolDef.label,
      icon: toolDef.icon || '',
      section: toolDef.section || 'top',
      active: false,
      removable: toolDef.removable !== false
    });
    this.renderTools();
  }

  removeTool(toolId) {
    this.tools = this.tools.filter(t => t.id !== toolId);
    this.activeTools[toolId] = false;
    this.renderTools();
    this.publish('modifier-deactivated', { toolId });
    this.saveOrderToStorage();
  }

  renderTools() {
    const topContainer = document.getElementById('rtools-top');
    const bottomContainer = document.getElementById('rtools-bottom');
    if (!topContainer || !bottomContainer) return;

    topContainer.innerHTML = '';
    bottomContainer.innerHTML = '';

    this.tools.forEach(tool => {
      const btn = document.createElement('div');
      btn.className = 'rtool-btn' + (this.activeTools[tool.id] ? ' active' : '');
      btn.dataset.toolId = tool.id;
      btn.dataset.section = tool.section;
      btn.title = tool.label;
      btn.setAttribute('draggable', 'true');
      btn.innerHTML = tool.icon;

      btn.addEventListener('click', (e) => {
        if (e.detail === 0) return;
        this.toggleTool(tool.id);
      });

      btn.addEventListener('dragstart', (e) => {
        this._dragItem = tool.id;
        btn.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', tool.id);
      });

      btn.addEventListener('dragend', () => {
        btn.classList.remove('dragging');
        this._dragItem = null;
        this._clearDragIndicators();
      });

      btn.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        if (this._dragItem === tool.id) return;
        const rect = btn.getBoundingClientRect();
        const mid = rect.top + rect.height / 2;
        this._clearDragIndicators();
        if (e.clientY < mid) {
          btn.classList.add('drag-over-top');
          this._dragOverItem = tool.id;
          this._dragPosition = 'before';
        } else {
          btn.classList.add('drag-over-bottom');
          this._dragOverItem = tool.id;
          this._dragPosition = 'after';
        }
      });

      btn.addEventListener('dragleave', () => {
        btn.classList.remove('drag-over-top', 'drag-over-bottom');
      });

      btn.addEventListener('drop', (e) => {
        e.preventDefault();
        this._clearDragIndicators();
        if (!this._dragItem || this._dragItem === tool.id) return;
        const fromIdx = this.tools.findIndex(t => t.id === this._dragItem);
        const toIdx = this.tools.findIndex(t => t.id === tool.id);
        if (fromIdx === -1 || toIdx === -1) return;
        const [moved] = this.tools.splice(fromIdx, 1);
        let newIdx = this.tools.findIndex(t => t.id === tool.id);
        if (this._dragPosition === 'after') newIdx++;
        this.tools.splice(newIdx, 0, moved);
        moved.section = tool.section;
        this.renderTools();
        this.saveOrderToStorage();
      });

      if (tool.section === 'top') {
        topContainer.appendChild(btn);
      } else {
        bottomContainer.appendChild(btn);
      }
    });
  }

  _clearDragIndicators() {
    document.querySelectorAll('.rtool-btn').forEach(b => {
      b.classList.remove('drag-over-top', 'drag-over-bottom');
    });
  }

  toggleTool(toolId) {
    const tool = this.tools.find(t => t.id === toolId);
    if (!tool) return;

    tool.active = !tool.active;
    this.activeTools[toolId] = tool.active;

    const btn = this.container.querySelector(`[data-tool-id="${toolId}"]`);
    if (btn) btn.classList.toggle('active', tool.active);

    if (tool.active) {
      this.publish('modifier-activated', { toolId, label: tool.label });
    } else {
      this.publish('modifier-deactivated', { toolId, label: tool.label });
    }
  }

  isToolActive(toolId) {
    return !!this.activeTools[toolId];
  }

  initEvents() {
    this.container.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this._showContextMenu(e.clientX, e.clientY);
    });

    document.addEventListener('mousedown', (e) => {
      if (this._contextMenu && !this._contextMenu.contains(e.target)) {
        this._hideContextMenu();
      }
    });

    const divider = document.getElementById('rtools-divider');
    if (divider) {
      divider.addEventListener('dblclick', () => {
        const allTop = this.tools.filter(t => t.section === 'top');
        const allBottom = this.tools.filter(t => t.section === 'bottom');
        if (allTop.length > 0 && allBottom.length === 0) {
          this.tools.forEach(t => t.section = 'bottom');
        } else if (allBottom.length > 0 && allTop.length === 0) {
          this.tools.forEach(t => t.section = 'top');
        }
        this.renderTools();
        this.saveOrderToStorage();
      });
    }
  }

  _showContextMenu(screenX, screenY) {
    this._hideContextMenu();
    const menu = document.createElement('div');
    menu.className = 'toolbar-context-menu';

    let html = '';
    html += `<div class="toolbar-context-item" data-action="move-top"><span class="toolbar-context-label">Move All to Top</span></div>`;
    html += `<div class="toolbar-context-item" data-action="move-bottom"><span class="toolbar-context-label">Move All to Bottom</span></div>`;

    menu.innerHTML = html;
    document.body.appendChild(menu);

    const menuRect = menu.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left = screenX;
    let top = screenY;
    if (left + menuRect.width > vw) left = vw - menuRect.width - 8;
    if (top + menuRect.height > vh) top = vh - menuRect.height - 8;
    menu.style.left = left + 'px';
    menu.style.top = top + 'px';

    menu.querySelectorAll('.toolbar-context-item').forEach(item => {
      item.addEventListener('click', (e) => {
        e.stopPropagation();
        const action = item.dataset.action;
        if (action === 'move-top') { this.tools.forEach(t => t.section = 'top'); }
        if (action === 'move-bottom') { this.tools.forEach(t => t.section = 'bottom'); }
        this.renderTools();
        this.saveOrderToStorage();
        this._hideContextMenu();
      });
    });

    this._contextMenu = menu;
  }

  _hideContextMenu() {
    if (this._contextMenu) {
      this._contextMenu.remove();
      this._contextMenu = null;
    }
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

window.RightToolbarManager = RightToolbarManager;
