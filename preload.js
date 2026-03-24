const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    windowControl: (action) => ipcRenderer.send('window-controls', action),
    setAlwaysOnTop: (flag) => ipcRenderer.send('set-always-on-top', flag),
    updateProgress: (value) => ipcRenderer.send('update-progress', value),
    flashFrame: () => ipcRenderer.send('flash-frame'),
    showNotification: (title, body) => ipcRenderer.send('show-notification', { title, body }),
    onNotification: (callback) => ipcRenderer.on('notification', (_event, value) => callback(value))
});
