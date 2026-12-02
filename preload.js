const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('wmUpdate', {
  onState: (fn) => ipcRenderer.on('update-state', (_e, s) => fn(s)),
  check: () => ipcRenderer.invoke('update-check'),
  install: () => ipcRenderer.invoke('update-install'),
  version: () => ipcRenderer.invoke('app-version'),
  resetProfile: (who) => ipcRenderer.invoke('reset-profile', who),
});
contextBridge.exposeInMainWorld('wmNav', {
  capture: (id) => ipcRenderer.invoke('nav-capture', id),
  restore: (id, state) => ipcRenderer.invoke('nav-restore', id, state),
  back: (id) => ipcRenderer.invoke('nav-back', id),
});
contextBridge.exposeInMainWorld('wmExt', {
  onOpen: (fn) => ipcRenderer.on('open-inside', (_e, x) => fn(x)),
});
contextBridge.exposeInMainWorld('wmWin', {
  badge: (n, dataUrl) => ipcRenderer.invoke('badge-set', n, dataUrl),
  attention: () => ipcRenderer.invoke('attention'),
  focus: () => ipcRenderer.invoke('win-focus'),
});
contextBridge.exposeInMainWorld('wmLock', {
  set: (on) => ipcRenderer.invoke('lock-set', !!on),
});
contextBridge.exposeInMainWorld('wmTr', {
  set: (id, on) => ipcRenderer.invoke('tr-set', id, !!on),
});
contextBridge.exposeInMainWorld('wmTasks', {
  get: (id) => ipcRenderer.invoke('tasks-get', id),
  open: (id, client) => ipcRenderer.invoke('tasks-open', id, client),
  done: (id, client, on) => ipcRenderer.invoke('tasks-done', id, client, on !== false),
});
