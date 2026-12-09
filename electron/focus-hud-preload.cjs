const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('focusHud', {
  onState: (callback) => {
    const handler = (_event, state) => callback(state);
    ipcRenderer.on('focus-hud:state', handler);
    return () => ipcRenderer.removeListener('focus-hud:state', handler);
  },
  command: (command) => ipcRenderer.send('focus-hud:command', command),
});
