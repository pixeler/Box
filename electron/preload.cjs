const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktop', {
  platform: process.platform,
  minimize: () => ipcRenderer.send('window:minimize'),
  toggleMaximize: () => ipcRenderer.send('window:toggle-maximize'),
  close: () => ipcRenderer.send('window:close'),
  isMaximized: () => ipcRenderer.invoke('window:is-maximized'),
  onMaximizedChange: (callback) => {
    const handler = (_event, maximized) => callback(maximized);
    ipcRenderer.on('window:maximized', handler);
    return () => ipcRenderer.removeListener('window:maximized', handler);
  },
  notify: (title, body) => ipcRenderer.send('app:notify', { title, body }),
  setFocusBadge: (dataUrl, label) => ipcRenderer.send('focus:badge', { dataUrl, label }),
  setFocusHud: (state) => ipcRenderer.send('focus:hud', state),
  onFocusCommand: (callback) => {
    const handler = (_event, command) => callback(command);
    ipcRenderer.on('focus:command', handler);
    return () => ipcRenderer.removeListener('focus:command', handler);
  },
  reload: () => ipcRenderer.send('window:reload'),
  toggleDevTools: () => ipcRenderer.send('window:toggle-devtools'),
  savePdfAsFile: (html, fileName) => ipcRenderer.invoke('note:save-pdf', { html, fileName }),
  // The local MCP server lives in the main process; the renderer publishes the
  // tool catalogue and answers the calls, because the data is in IndexedDB.
  mcp: {
    getStatus: () => ipcRenderer.invoke('mcp:status'),
    setEnabled: (enabled) => ipcRenderer.invoke('mcp:set-enabled', Boolean(enabled)),
    rotateToken: () => ipcRenderer.invoke('mcp:rotate-token'),
    setTools: (tools) => ipcRenderer.send('mcp:set-tools', tools),
    onToolCall: (callback) => {
      const handler = (_event, payload) => callback(payload);
      ipcRenderer.on('mcp:tool-call', handler);
      return () => ipcRenderer.removeListener('mcp:tool-call', handler);
    },
    result: (id, result) => ipcRenderer.send('mcp:tool-result', { id, result }),
  },
});
