class PanelManager {
  constructor(containerId) {
    this.container = document.getElementById(containerId);
    this.registeredPanels = {};
    this.activePanelInstance = null;

    this.renderBaseTemplate();
    this.initResizer();
    this.initCollapse();
  }

  renderBaseTemplate() {
    if (!this.container) return;

    this.container.innerHTML = `
      <div id="workspace-panel-container">
        <div class="sidebar-header-bar">
          <div class="sidebar-header-title">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>
            <span>PROPERTIES</span>
          </div>
          <button id="sidebar-collapse-btn" class="sidebar-collapse-btn" title="Collapse Panel">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="18 15 12 9 6 15"></polyline>
            </svg>
          </button>
        </div>
        <div id="panel-main-area">
          <div id="obj-properties-container"></div>
        </div>
      </div>
    `;
  }

  /**
   * Get the tool properties container (tool-specific panels go here).
   */
  getToolPropertiesContainer() {
    return document.getElementById('obj-properties-container');
  }

  // Draggable sidebar resizer logic (left side)
  initResizer() {
    const resizer = document.getElementById('sidebar-resizer');
    const sidebar = this.container;

    if (!resizer || !sidebar) return;

    let isResizing = false;
    let startX = 0;
    let startWidth = 0;

    const onMouseDown = (e) => {
      isResizing = true;
      startX = e.clientX;
      startWidth = parseInt(window.getComputedStyle(sidebar).width, 10);

      sidebar.classList.add('resizing');
      resizer.classList.add('resizing');
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
      e.preventDefault();
    };

    const onMouseMove = (e) => {
      if (!isResizing) return;
      const width = startWidth - (e.clientX - startX);
      const clampedWidth = Math.max(240, Math.min(600, width));

      sidebar.style.width = `${clampedWidth}px`;

      if (window.AppState) {
        window.AppState.set('sidebar:width', clampedWidth, { silent: true });
      }
    };

    const onMouseUp = () => {
      if (!isResizing) return;
      isResizing = false;
      sidebar.classList.remove('resizing');
      resizer.classList.remove('resizing');
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      window.dispatchEvent(new Event('resize'));
    };

    resizer.addEventListener('mousedown', onMouseDown);
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
  }

  initCollapse() {
    const collapseBtn = document.getElementById('sidebar-collapse-btn');
    const resizer = document.getElementById('sidebar-resizer');
    
    if (!collapseBtn) return;
    
    const isCollapsedStored = localStorage.getItem('sidebar:collapsed') === 'true';
    if (isCollapsedStored) {
      this.container.classList.add('collapsed');
      if (resizer) resizer.classList.add('collapsed-hidden');
      collapseBtn.innerHTML = `
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <polyline points="6 9 12 15 18 9"></polyline>
        </svg>
      `;
      collapseBtn.setAttribute('title', 'Expand Panel');
    }

    collapseBtn.addEventListener('click', () => {
      const isCollapsed = this.container.classList.toggle('collapsed');
      localStorage.setItem('sidebar:collapsed', isCollapsed);
      
      if (resizer) {
        if (isCollapsed) {
          resizer.classList.add('collapsed-hidden');
        } else {
          resizer.classList.remove('collapsed-hidden');
        }
      }
      
      if (isCollapsed) {
        collapseBtn.innerHTML = `
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <polyline points="6 9 12 15 18 9"></polyline>
          </svg>
        `;
        collapseBtn.setAttribute('title', 'Expand Panel');
      } else {
        collapseBtn.innerHTML = `
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <polyline points="18 15 12 9 6 15"></polyline>
          </svg>
        `;
        collapseBtn.setAttribute('title', 'Collapse Panel');
      }
      
      // Dispatch resize so canvas recalcs its width/height
      setTimeout(() => {
        window.dispatchEvent(new Event('resize'));
      }, 50);
    });
  }

  registerWorkspacePanel(workspaceName, panelClass) {
    this.registeredPanels[workspaceName] = panelClass;
  }

  loadWorkspace(workspaceName) {
    const objContainer = document.getElementById('obj-properties-container');
    if (objContainer) objContainer.innerHTML = '';

    this.activePanelInstance = null;

    const PanelClass = this.registeredPanels[workspaceName];

    if (PanelClass) {
      this.activePanelInstance = new PanelClass(objContainer);
    } else {
      if (objContainer) {
        objContainer.innerHTML = `
          <div class="tp-empty-state">${workspaceName} workspace has no default panel.</div>
        `;
      }
    }
  }
}

window.PanelManager = PanelManager;
