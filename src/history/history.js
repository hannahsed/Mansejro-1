class CommandHistory {
  constructor(maxDepth = 50) {
    this.undoStack = [];
    this.redoStack = [];
    this.maxDepth = maxDepth;
    this._listeners = [];
    
    // NEW: Automatically bind standard keyboard shortcuts for Undo/Redo
    this.bindKeyboardShortcuts();
  }

  /**
   * NEW: Binds Ctrl+Z / Cmd+Z for Undo, and Ctrl+Y / Ctrl+Shift+Z / Cmd+Shift+Z for Redo
   */
  bindKeyboardShortcuts() {
    window.addEventListener('keydown', (e) => {
      const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;
      const modKey = isMac ? e.metaKey : e.ctrlKey;

      if (!modKey) return;

      // Undo: Ctrl+Z or Cmd+Z
      if (e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        this.undo();
        return;
      }

      // Redo: Ctrl+Y, Ctrl+Shift+Z, or Cmd+Shift+Z
      if (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey)) {
        e.preventDefault();
        this.redo();
        return;
      }
    });
  }

  /**
   * Run a new command, append it to the undo list, and flush the redo stack.
   * @param {Object} command
   * @param {string} command.name Description of the action (e.g., "Change Stroke Width")
   * @param {function} command.execute Operation that modifies state
   * @param {function} command.undo Reverse operation to restore previous state
   */
  execute(command) {
    if (!command || typeof command.execute !== 'function' || typeof command.undo !== 'function') {
      console.warn('[History] Attempted to execute an invalid command object.', command);
      return;
    }

    try {
      // 1. Execute the state change
      command.execute();
      
      // 2. Push to undo stack
      this.undoStack.push(command);
      
      // 3. Enforce maximum history depth
      if (this.undoStack.length > this.maxDepth) {
        this.undoStack.shift(); // Remove oldest command
      }

      // 4. Clear redo history when a new state-changing command is recorded
      this.redoStack = [];
      
      // 5. Notify subscribers (e.g., ToolbarManager to update button states)
      this.notify();
      console.log(`[History] Executed command: ${command.name}`);
    } catch (err) {
      console.error(`[History] Error executing command "${command.name}":`, err);
    }
  }

  /**
   * Reverse the last executed command, transferring it to the redo stack.
   */
  undo() {
    if (this.undoStack.length === 0) {
      console.log('[History] Nothing to undo.');
      return;
    }

    const command = this.undoStack.pop();
    try {
      command.undo();
      this.redoStack.push(command);
      this.notify();
      console.log(`[History] Undid command: ${command.name}`);
    } catch (err) {
      console.error(`[History] Error during undo of command "${command.name}":`, err);
      // If undo fails, push it back to avoid losing the state
      this.undoStack.push(command);
    }
  }

  /**
   * Re-apply the last undone command, returning it back to the undo stack.
   */
  redo() {
    if (this.redoStack.length === 0) {
      console.log('[History] Nothing to redo.');
      return;
    }

    const command = this.redoStack.pop();
    try {
      command.execute();
      this.undoStack.push(command);
      this.notify();
      console.log(`[History] Redid command: ${command.name}`);
    } catch (err) {
      console.error(`[History] Error during redo of command "${command.name}":`, err);
      // If redo fails, push it back
      this.redoStack.push(command);
    }
  }

  /**
   * Clear all history stacks.
   */
  clear() {
    this.undoStack = [];
    this.redoStack = [];
    this.notify();
    console.log('[History] Stack state cleared.');
  }

  /**
   * Subscribe to updates about the history stack status (e.g., to toggle UI buttons)
   * @param {function} callback
   */
  subscribe(callback) {
    this._listeners.push(callback);
    // Execute immediately with current status on subscription to establish initial UI state
    callback(this.getStatus());
  }

  /**
   * Get current state availability for Undo and Redo actions
   * @returns {Object} { canUndo: boolean, canRedo: boolean }
   */
  getStatus() {
    return {
      canUndo: this.undoStack.length > 0,
      canRedo: this.redoStack.length > 0
    };
  }

  /**
   * Fire change signals to all active observers
   */
  notify() {
    const status = this.getStatus();
    this._listeners.forEach(cb => {
      try {
        cb(status);
      } catch (err) {
        console.error('[History] Error in listener callback:', err);
      }
    });
  }
}

// Instantiate globally for system access
window.AppHistory = new CommandHistory();
