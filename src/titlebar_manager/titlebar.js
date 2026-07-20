class TitlebarManager {
  constructor(containerId) {
    this.container = document.getElementById(containerId);
    
    if (!this.container) {
      console.error(`[TitlebarManager] Target element "#${containerId}" not found in DOM.`);
      return;
    }

    this._listeners = {};

    this.render();
    this.applyResponsiveStyles(); 
    this.initHoverLighting();
    this.initEvents();
    this.bindToState();           
  }

  render() {
    if (!this.container) return;

    this.container.innerHTML = `
      <!-- Left Segment: SVG Logo + App Name -->
      <div class="header-left">
        <div class="logo-container">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 500" width="100%" height="100%">
            <defs>
              <radialGradient id="bgGrad" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stop-color="#fff1f2" />
                <stop offset="100%" stop-color="#ffe4e6" />
              </radialGradient>
              <linearGradient id="headGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stop-color="#e0f2fe" />
                <stop offset="100%" stop-color="#bae6fd" />
              </linearGradient>
              <linearGradient id="bodyGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stop-color="#f0f9ff" />
                <stop offset="100%" stop-color="#e0f2fe" />
              </linearGradient>
              <linearGradient id="penGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stop-color="#f43f5e" />
                <stop offset="100%" stop-color="#e11d48" />
              </linearGradient>
              <filter id="softShadow" x="-20%" y="-20%" width="140%" height="140%">
                <feDropShadow dx="0" dy="4" stdDeviation="6" flood-color="#0f172a" flood-opacity="0.08" />
              </filter>
            </defs>
            <circle cx="250" cy="250" r="220" fill="url(#bgGrad)" />
            <g transform="translate(280, 320) rotate(-15)" filter="url(#softShadow)">
              <rect x="0" y="0" width="140" height="110" rx="8" fill="#fffbeb" stroke="#fde68a" stroke-width="3" />
              <line x1="15" y1="30" x2="125" y2="30" stroke="#fde68a" stroke-width="2" stroke-linecap="round" opacity="0.6" />
              <line x1="15" y1="50" x2="125" y2="50" stroke="#fde68a" stroke-width="2" stroke-linecap="round" opacity="0.6" />
              <line x1="15" y1="70" x2="125" y2="70" stroke="#fde68a" stroke-width="2" stroke-linecap="round" opacity="0.6" />
              <path d="M 70 85 C 70 85, 50 65, 50 55 C 50 48, 55 43, 62 43 C 66 43, 69 46, 70 48 C 71 46, 74 43, 78 43 C 85 43, 90 48, 90 55 C 90 65, 70 85, 70 85 Z" fill="none" stroke="#f59e0b" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" />
            </g>
            <g filter="url(#softShadow)">
              <rect x="235" y="250" width="30" height="30" rx="5" fill="#cbd5e1" />
              <rect x="200" y="270" width="100" height="110" rx="35" fill="url(#bodyGrad)" stroke="#ffffff" stroke-width="3" />
              <circle cx="250" cy="310" r="15" fill="#ffffff" opacity="0.6" />
              <circle cx="250" cy="310" r="6" fill="#f43f5e" opacity="0.8">
                <animate attributeName="opacity" values="0.8;0.3;0.8" dur="2s" repeatCount="indefinite" />
              </circle>
            </g>
            <g filter="url(#softShadow)">
              <path d="M 290 290 Q 330 290, 340 330" fill="none" stroke="#cbd5e1" stroke-width="16" stroke-linecap="round" />
              <path d="M 340 330 Q 350 360, 330 380" fill="none" stroke="#e2e8f0" stroke-width="14" stroke-linecap="round" />
              <circle cx="330" cy="385" r="14" fill="#ffffff" stroke="#cbd5e1" stroke-width="3" />
              <g transform="translate(325, 375) rotate(30)">
                <rect x="0" y="0" width="8" height="35" rx="4" fill="url(#penGrad)" />
                <polygon points="0,35 8,35 4,42" fill="#475569" />
                <circle cx="4" cy="43" r="1.5" fill="#f59e0b" />
              </g>
            </g>
            <g filter="url(#softShadow)">
              <line x1="250" y1="130" x2="250" y2="100" stroke="#cbd5e1" stroke-width="6" stroke-linecap="round" />
              <circle cx="250" cy="95" r="10" fill="#f472b6">
                <animate attributeName="r" values="10;12;10" dur="1.5s" repeatCount="indefinite" />
              </circle>
              <rect x="170" y="130" width="160" height="140" rx="50" fill="url(#headGrad)" stroke="#ffffff" stroke-width="4" />
              <rect x="190" y="160" width="120" height="80" rx="30" fill="#1e293b" opacity="0.1" />
              <g fill="#1e293b">
                <ellipse cx="220" cy="195" rx="14" ry="18" />
                <circle cx="224" cy="190" r="5" fill="#ffffff" />
                <ellipse cx="280" cy="195" rx="14" ry="18" />
                <circle cx="284" cy="190" r="5" fill="#ffffff" />
              </g>
              <ellipse cx="195" cy="215" rx="12" ry="7" fill="#fda4af" opacity="0.5" />
              <ellipse cx="305" cy="215" rx="12" ry="7" fill="#fda4af" opacity="0.5" />
              <path d="M 235 225 Q 250 235, 265 225" fill="none" stroke="#1e293b" stroke-width="4" stroke-linecap="round" />
            </g>
            <g fill="#fbbf24" opacity="0.8">
              <path d="M 430 310 L 433 320 L 443 323 L 433 326 L 430 336 L 427 326 L 417 323 L 427 320 Z" />
              <path d="M 150 350 L 152 356 L 158 358 L 152 360 L 150 366 L 148 360 L 142 358 L 148 356 Z" transform="scale(0.8) translate(40, 50)" />
              <circle cx="410" cy="360" r="3" />
              <circle cx="160" cy="300" r="2" />
            </g>
          </svg>
        </div>
        <div class="app-name">MANNSEJRO</div>
      </div>
      
      <!-- Middle Segment: Workspace Navigation -->
      <div class="nav-container">
        <div class="nav-track" id="nav-track">
          <a href="#" class="nav-item active" title="Geometry" data-workspace="Geometry">
            <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>
              <polyline points="3.27 6.96 12 12.01 20.73 6.96"/>
              <line x1="12" y1="22.08" x2="12" y2="12"/>
            </svg>
            <span class="nav-label">Geometry</span>
          </a>
          
          <a href="#" class="nav-item" title="Texturing" data-workspace="Texturing">
            <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <rect x="3" y="3" width="18" height="18" rx="2"/>
              <path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>
            </svg>
            <span class="nav-label">Texturing</span>
          </a>
          
          <a href="#" class="nav-item" title="Layout" data-workspace="Layout">
            <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <rect x="3" y="3" width="18" height="18" rx="2"/>
              <line x1="9" y1="3" x2="9" y2="21"/>
              <line x1="9" y1="12" x2="21" y2="12"/>
            </svg>
            <span class="nav-label">Layout</span>
          </a>
          
          <a href="#" class="nav-item" title="Rigging" data-workspace="Rigging">
            <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <circle cx="12" cy="5" r="2.5"/>
              <circle cx="5" cy="19" r="2.5"/>
              <circle cx="19" cy="19" r="2.5"/>
              <line x1="6.8" y1="17.2" x2="10.2" y2="6.8"/>
              <line x1="17.2" y1="17.2" x2="13.8" y2="6.8"/>
            </svg>
            <span class="nav-label">Rigging</span>
          </a>
          
          <a href="#" class="nav-item" title="Scenes" data-workspace="Scenes">
            <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <polygon points="12 2 2 7 12 12 22 7 12 2"/>
              <polyline points="2 17 12 22 22 17"/>
              <polyline points="2 12 12 17 22 12"/>
            </svg>
            <span class="nav-label">Scenes</span>
          </a>
          
          <a href="#" class="nav-item" title="Animation" data-workspace="Animation">
            <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <path d="M12 2L2 12l10 10 10-10L12 2z"/>
            </svg>
            <span class="nav-label">Animation</span>
          </a>
          
          <a href="#" class="nav-item" title="Compositing" data-workspace="Compositing">
            <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <circle cx="8" cy="12" r="5"/>
              <circle cx="16" cy="12" r="5" stroke-dasharray="3 1"/>
            </svg>
            <span class="nav-label">Compositing</span>
          </a>
        </div>
      </div>
      
      <!-- Right Segment: Settings Button -->
      <div class="header-right-align">
        <button class="settings-btn" id="settings-trigger" title="Settings">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="3"/>
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
          </svg>
          <span>Settings</span>
        </button>
      </div>
    `;
  }

  applyResponsiveStyles() {
    if (!this.container) return;
    this.container.classList.add('titlebar-container');
  }

  initHoverLighting() {
    const navTrack = document.getElementById('nav-track');
    if (!navTrack) return;
    
    // OPTIMIZED: Use event delegation instead of looping all items on every mousemove
    navTrack.addEventListener('mousemove', (e) => {
      const item = e.target.closest('.nav-item');
      if (item) {
        const rect = item.getBoundingClientRect();
        const x = e.clientX - rect.left; 
        const y = e.clientY - rect.top;  
        item.style.setProperty('--mouse-x', `${x}px`);
        item.style.setProperty('--mouse-y', `${y}px`);
        item.style.setProperty('--light-opacity', '1');
      }
    });

    navTrack.addEventListener('mouseleave', () => {
      const items = navTrack.querySelectorAll('.nav-item');
      items.forEach(item => item.style.setProperty('--light-opacity', '0'));
    });
  }

  initEvents() {
    const settingsTrigger = document.getElementById('settings-trigger');
    const navTrack = document.getElementById('nav-track');

    if (settingsTrigger) {
      settingsTrigger.addEventListener('click', (e) => {
        e.preventDefault();
        this.publish('settings-click', {});
        
        if (window.AppState) {
          const currentSettingsState = window.AppState.get('workspace:settings-active');
          window.AppState.set('workspace:settings-active', !currentSettingsState);
        }
      });
    }

    if (navTrack) {
      const navItems = navTrack.querySelectorAll('.nav-item');
      navItems.forEach(item => {
        item.addEventListener('click', (e) => {
          e.preventDefault();
          
          // Securely get workspace name from data attribute or title fallback
          const workspaceName = item.getAttribute('data-workspace') || item.getAttribute('title');
          
          this.publish('workspace-click', { workspace: workspaceName });

          if (window.AppState) {
            window.AppState.set('workspace:active', workspaceName);
            window.AppState.set('workspace:settings-active', false);
          }
        });
      });
    }
  }

  bindToState() {
    if (!window.AppState) return;

    window.AppState.subscribe('workspace:active', (activeWorkspace) => {
      this.setHighlightNavItem(activeWorkspace);
    });

    window.AppState.subscribe('workspace:settings-active', (isSettingsActive) => {
      const settingsTrigger = document.getElementById('settings-trigger');
      if (!settingsTrigger) return;

      if (isSettingsActive) {
        settingsTrigger.classList.add('active');
        this.dehighlightNavItems();
      } else {
        settingsTrigger.classList.remove('active');
        const lastActiveWorkspace = window.AppState.get('workspace:active');
        this.setHighlightNavItem(lastActiveWorkspace);
      }
    });
  }

  dehighlightNavItems() {
    if (!this.container) return;
    const navItems = this.container.querySelectorAll('.nav-item');
    navItems.forEach(item => item.classList.remove('active'));
  }

  setHighlightNavItem(workspaceName) {
    if (!this.container) return;
    const navItems = this.container.querySelectorAll('.nav-item');
    navItems.forEach(item => {
      const itemWorkspace = item.getAttribute('data-workspace') || item.getAttribute('title');
      if (itemWorkspace === workspaceName) {
        item.classList.add('active');
      } else {
        item.classList.remove('active');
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

window.TitlebarManager = TitlebarManager;
