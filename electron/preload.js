const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  platform: process.platform,
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  openFileDialog: () => ipcRenderer.invoke('open-file-dialog'),
  shellOpenPath: (p) => ipcRenderer.invoke('shell-open-path', p),
  getAppVersion: () => ipcRenderer.invoke('get-app-version'),
  onMenuPaste: (callback) => {
    ipcRenderer.on('menu-paste', () => callback());
  },
});
