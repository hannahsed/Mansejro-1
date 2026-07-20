class StateStore {
  constructor() {
    this._state = {
      // 1. Tool Selection
      'tool:active': null,

      // 2. Workspace & Layout States
      'workspace:active': 'Geometry',
      'workspace:settings-active': false,
      'sidebar:width': 300,

      // 3. Canvas Camera Coordinates & Zoom
      'camera:zoom': 1.0,
      'camera:pan-x': 0,
      'camera:pan-y': 0,
      'camera:mouse-x': 0,
      'camera:mouse-y': 0,

      // 4. Scene Graph Counters
      'graph:selected-count': 0,
      'graph:total-nodes': 0,

      // 5. Configurable Theme Sliders (Loaded from localStorage or fallback defaults)
      'theme:canvas-lightness': 91,
      'theme:panel-lightness': 81,
      'theme:glass-opacity': 0.93,
      
      // 6. Global System Preferences
      'settings:grid-snap': true,
      'settings:zoom-speed': 5,
      'settings:drag-sensitivity': 3,
      'settings:node-size-screen': 5
    };

    this._listeners = {};
    
    // Self-initialize storage configurations
    this.loadFromStorage();
  }

  /**
   * Safely returns the value of a key
   * @param {string} key 
   * @returns {*}
   */
  get(key) {
    return this._state[key];
  }

  /**
   * Updates state value and publishes changes to subscribers
   * @param {string} key 
   * @param {*} value 
   * @param {Object} [options] 
   * @param {boolean} [options.silent=false] Prevents publishing events
   * @param {boolean} [options.persist=true] Saves automatically to localStorage if persistent key
   */
  set(key, value, options = {}) {
    const silent = options.silent || false;
    const persist = options.persist !== false;

    // Prevent redundant operations if value is unchanged
    if (this._state[key] === value) return;

    this._state[key] = value;

    if (persist && this.isPersistentKey(key)) {
      this.saveToStorage(key, value);
    }

    if (!silent) {
      this.publish(key, value);
    }
  }

  /**
   * Subscribe a callback handler to updates on a specific state key
   * @param {string} key 
   * @param {function} callback 
   */
  subscribe(key, callback) {
    if (!this._listeners[key]) {
      this._listeners[key] = [];
    }
    this._listeners[key].push(callback);
    
    // Immediately execute with current value to establish initial UI sync
    callback(this.get(key));
  }

  /**
   * Publish state modifications to all matching active subscribers
   * @param {string} key 
   * @param {*} value 
   */
  publish(key, value) {
    if (!this._listeners[key]) return;
    this._listeners[key].forEach(cb => {
      try {
        cb(value);
      } catch (err) {
        console.error(`[StateStore] Error in subscriber callback for key "${key}":`, err);
      }
    });
  }

  /**
   * Identifies which state configurations should persist across sessions
   * @param {string} key 
   * @returns {boolean}
   */
  isPersistentKey(key) {
    const persistentKeys = [
      'sidebar:width',
      'theme:canvas-lightness',
      'theme:panel-lightness',
      'theme:glass-opacity',
      'settings:grid-snap',
      'settings:zoom-speed',
      'settings:drag-sensitivity',
      'settings:node-size-screen'
    ];
    return persistentKeys.includes(key);
  }

  /**
   * Saves specific key/value properties to localStorage
   * @param {string} key 
   * @param {*} value 
   */
  saveToStorage(key, value) {
    try {
      localStorage.setItem(`mannsejro:${key}`, JSON.stringify(value));
    } catch (err) {
      console.warn(`[StateStore] Could not write state "${key}" to localStorage:`, err);
    }
  }

  /**
   * Hydrates state parameters from localStorage properties on system boot
   */
  loadFromStorage() {
    for (const key in this._state) {
      if (this.isPersistentKey(key)) {
        try {
          const storedValue = localStorage.getItem(`mannsejro:${key}`);
          if (storedValue !== null) {
            this._state[key] = JSON.parse(storedValue);
          }
        } catch (err) {
          console.warn(`[StateStore] Failed to read state key "${key}" from storage. Reverting to default.`, err);
        }
      }
    }
  }
}

// Expose state globally to avoid complex reference chains
window.AppState = new StateStore();
