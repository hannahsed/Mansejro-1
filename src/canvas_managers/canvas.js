class CanvasManager {
  constructor(containerId) {
    this.container = typeof containerId === 'string' ? document.getElementById(containerId) : containerId;
    this._listeners = {};
    
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
    
    this.isPanning = false;
    this.lastX = 0;
    this.lastY = 0;
    
    this.init();
    this.initEvents();
    this.syncFromState();
  }

  init() {
    if (!this.container) return;
    
    // Clear any previous SVG nodes or containers to prevent duplicate canvases under StrictMode
    while (this.container.firstChild) {
      this.container.removeChild(this.container.firstChild);
    }
    
    this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.svg.setAttribute('width', '100%');
    this.svg.setAttribute('height', '100%');
    this.svg.style.position = 'absolute';
    this.svg.style.top = '0';
    this.svg.style.left = '0';
    this.svg.style.overflow = 'hidden';
    this.svg.style.userSelect = 'none';
    this.svg.style.cursor = 'default';
    
    this.defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
    this.svg.appendChild(this.defs);

    this.worldLayer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    this.worldLayer.setAttribute('id', 'world-layer');

    this.bgLayer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    this.bgLayer.setAttribute('id', 'bg-layer');

    this.mainLayer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    this.mainLayer.setAttribute('id', 'main-layer');

    this.overlayLayer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    this.overlayLayer.setAttribute('id', 'overlay-layer');

    this.worldLayer.appendChild(this.bgLayer);
    this.worldLayer.appendChild(this.mainLayer);
    this.worldLayer.appendChild(this.overlayLayer);
    this.svg.appendChild(this.worldLayer);

    this.container.appendChild(this.svg);
    
    const rect = this.container.getBoundingClientRect();
    this.panX = rect.width / 2;
    this.panY = rect.height / 2;
    
    this.updateTransform();
  }

  syncFromState() {
    if (window.AppState) {
      const savedZoom = window.AppState.get('camera:zoom');
      const savedPanX = window.AppState.get('camera:pan-x');
      const savedPanY = window.AppState.get('camera:pan-y');
      
      if (savedZoom && savedZoom !== 1.0) this.zoom = savedZoom;
      if (typeof savedPanX === 'number') this.panX = savedPanX;
      if (typeof savedPanY === 'number') this.panY = savedPanY;
      
      this.updateTransform();
    }
  }

  getBackgroundLayer() { return this.bgLayer; }
  getMainLayer() { return this.mainLayer; }
  getOverlayLayer() { return this.overlayLayer; }

  updateTransform() {
    const t = `translate(${this.panX}, ${this.panY}) scale(${this.zoom})`;
    this.worldLayer.setAttribute('transform', t);
    
    this.publish('canvas-transform', { zoom: this.zoom, panX: this.panX, panY: this.panY });
    
    if (window.AppState) {
      window.AppState.set('camera:zoom', this.zoom, { silent: true });
      window.AppState.set('camera:pan-x', this.panX, { silent: true });
      window.AppState.set('camera:pan-y', this.panY, { silent: true });
    }
  }

  createNode(x, y, options = {}) {
    const defaultRadius = window.AppState ? window.AppState.get('settings:node-size-screen') || 5 : 5;
    const nodeDefaults = window.AttributeStore?.node || {};
    const { radius = defaultRadius, fill = nodeDefaults.fill || '#3b82f6', stroke = nodeDefaults.stroke || '#ffffff', strokeWidth = nodeDefaults.strokeWidth || 2, id } = options;
    
    const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    if (id) circle.setAttribute('id', id);
    circle.setAttribute('cx', x);
    circle.setAttribute('cy', y);
    circle.setAttribute('r', radius);
    circle.setAttribute('fill', fill);
    circle.setAttribute('stroke', stroke);
    circle.setAttribute('stroke-width', strokeWidth);
    circle.setAttribute('class', 'geometry-node');
    circle.setAttribute('data-base-r', String(radius));
    circle.setAttribute('vector-effect', 'non-scaling-stroke');
    
    circle.style.cursor = 'pointer';
    
    this.mainLayer.appendChild(circle);
    
    if (window.AppState) {
      const currentCount = window.AppState.get('graph:total-nodes') || 0;
      window.AppState.set('graph:total-nodes', currentCount + 1);
    }
    
    // Apply inverse zoom scaling if NodeScaler is active
    if (window._nodeScaler) {
      window._nodeScaler.updateNode(circle, radius);
    }
    
    return circle;
  }

  initEvents() {

    this.svg.addEventListener('wheel', (e) => {
      e.preventDefault();
      const delta = -e.deltaY * 0.001;
      const speedMultiplier = window.AppState ? window.AppState.get('settings:zoom-speed') / 5 : 1;
      const newZoom = Math.max(0.005, Math.min(100, this.zoom * (1 + (delta * speedMultiplier))));
      
      const rect = this.svg.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;
      
      const zoomFactor = newZoom / this.zoom;
      this.panX = mouseX - (mouseX - this.panX) * zoomFactor;
      this.panY = mouseY - (mouseY - this.panY) * zoomFactor;
      this.zoom = newZoom;
      this.updateTransform();
    }, { passive: false });

    // SMART Mousedown: Separates Panning from Tool Clicks
    this.svg.addEventListener('mousedown', (e) => {
      const activeTool = window.AppState?.get('tool:active') || 'Edit';
      const isBackground = e.target === this.svg || e.target.closest('#bg-layer');
      
      // 1. Pan: Middle mouse button only
      if (e.button === 1) {
        e.preventDefault();
        this.isPanning = true;
        this.lastX = e.clientX;
        this.lastY = e.clientY;
        this.svg.style.cursor = 'grabbing';
      } 
      // 2. Tool Click: Left click on background while a creation tool is active
      else if (e.button === 0 && isBackground) {
        const rect = this.svg.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;
        const canvasX = (mouseX - this.panX) / this.zoom;
        const canvasY = (mouseY - this.panY) / this.zoom;
        
        this.publish('canvas-click', { x: Math.round(canvasX), y: Math.round(canvasY) });
      }
    });

    window.addEventListener('mousemove', (e) => {
      const rect = this.svg.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;
      
      const canvasX = (mouseX - this.panX) / this.zoom;
      const canvasY = (mouseY - this.panY) / this.zoom;
      
      this.publish('canvas-mousemove', { x: Math.round(canvasX), y: Math.round(canvasY) });

      if (this.isPanning) {
        const dx = e.clientX - this.lastX;
        const dy = e.clientY - this.lastY;
        this.panX += dx;
        this.panY += dy;
        this.lastX = e.clientX;
        this.lastY = e.clientY;
        this.updateTransform();
      }
    });

    window.addEventListener('mouseup', () => {
      if (this.isPanning) {
        this.isPanning = false;
        this.svg.style.cursor = 'default';
      }
    });

    // Touch Events (Two fingers to zoom and pan, single finger to select/draw)
    let lastTouchDist = 0;
    let lastTouchCenter = { x: 0, y: 0 };
    let isSingleTouchActive = false;
    let singleTouchTarget = null;
    let wasTwoFingerMode = false;

    this.svg.addEventListener('touchstart', (e) => {
      if (e.touches.length === 1) {
        // If we were just in two-finger mode, wait until they lift all fingers before starting new single touches
        if (wasTwoFingerMode) {
          return;
        }
        isSingleTouchActive = true;
        const touch = e.touches[0];
        singleTouchTarget = touch.target || this.svg;
        
        e.preventDefault();
        
        // Dispatch synthetic mousedown
        const mouseEvent = new MouseEvent('mousedown', {
          clientX: touch.clientX,
          clientY: touch.clientY,
          button: 0,
          buttons: 1,
          bubbles: true,
          cancelable: true,
          view: window
        });
        singleTouchTarget.dispatchEvent(mouseEvent);
        
      } else if (e.touches.length === 2) {
        // Cancel single touch if active
        if (isSingleTouchActive && singleTouchTarget) {
          const lastTouch = e.touches[0];
          const mouseEvent = new MouseEvent('mouseup', {
            clientX: lastTouch.clientX,
            clientY: lastTouch.clientY,
            button: 0,
            buttons: 0,
            bubbles: true,
            cancelable: true,
            view: window
          });
          singleTouchTarget.dispatchEvent(mouseEvent);
          isSingleTouchActive = false;
          singleTouchTarget = null;
        }
        
        wasTwoFingerMode = true;
        this.isPanning = false; // We use two-finger panning
        const t1 = e.touches[0], t2 = e.touches[1];
        lastTouchDist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
        lastTouchCenter = { x: (t1.clientX + t2.clientX) / 2, y: (t1.clientY + t2.clientY) / 2 };
        
        e.preventDefault();
      }
    }, { passive: false });

    this.svg.addEventListener('touchmove', (e) => {
      e.preventDefault();
      
      if (e.touches.length === 1) {
        if (!isSingleTouchActive || wasTwoFingerMode) return;
        
        const touch = e.touches[0];
        const target = singleTouchTarget || touch.target || this.svg;
        
        // Dispatch synthetic mousemove
        const mouseEvent = new MouseEvent('mousemove', {
          clientX: touch.clientX,
          clientY: touch.clientY,
          button: 0,
          buttons: 1,
          bubbles: true,
          cancelable: true,
          view: window
        });
        target.dispatchEvent(mouseEvent);
        
      } else if (e.touches.length === 2) {
        const t1 = e.touches[0], t2 = e.touches[1];
        const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
        const center = { x: (t1.clientX + t2.clientX) / 2, y: (t1.clientY + t2.clientY) / 2 };
        
        if (lastTouchDist > 0) {
          const zoomFactor = dist / lastTouchDist;
          const newZoom = Math.max(0.005, Math.min(100, this.zoom * zoomFactor));
          const rect = this.svg.getBoundingClientRect();
          const cx = center.x - rect.left, cy = center.y - rect.top;
          const scaleChange = newZoom / this.zoom;
          
          this.panX = cx - (cx - this.panX) * scaleChange;
          this.panY = cy - (cy - this.panY) * scaleChange;
          this.panX += center.x - lastTouchCenter.x;
          this.panY += center.y - lastTouchCenter.y;
          this.zoom = newZoom;
          this.updateTransform();
        }
        lastTouchDist = dist; 
        lastTouchCenter = center;
      }
    }, { passive: false });

    const handleTouchEnd = (e) => {
      if (isSingleTouchActive && singleTouchTarget) {
        let touch = e.changedTouches[0];
        if (!touch && e.touches.length > 0) {
          touch = e.touches[0];
        }
        const clientX = touch ? touch.clientX : 0;
        const clientY = touch ? touch.clientY : 0;
        
        // Dispatch synthetic mouseup
        const mouseEvent = new MouseEvent('mouseup', {
          clientX: clientX,
          clientY: clientY,
          button: 0,
          buttons: 0,
          bubbles: true,
          cancelable: true,
          view: window
        });
        singleTouchTarget.dispatchEvent(mouseEvent);
        
        isSingleTouchActive = false;
        singleTouchTarget = null;
        
        e.preventDefault();
      }
      
      if (e.touches.length < 2) {
        lastTouchDist = 0;
      }
      if (e.touches.length === 0) {
        wasTwoFingerMode = false;
        this.isPanning = false;
      }
    };

    this.svg.addEventListener('touchend', handleTouchEnd, { passive: false });
    this.svg.addEventListener('touchcancel', handleTouchEnd, { passive: false });
  }

  subscribe(event, callback) {
    if (!this._listeners[event]) this._listeners[event] = [];
    this._listeners[event].push(callback);
  }

  unsubscribe(event, callback) {
    if (!this._listeners[event]) return;
    this._listeners[event] = this._listeners[event].filter(cb => cb !== callback);
  }

  publish(event, data) {
    if (!this._listeners[event]) return;
    this._listeners[event].forEach(cb => cb(data));
  }
}

window.CanvasManager = CanvasManager;
