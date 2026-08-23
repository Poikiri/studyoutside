const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('overlayApi', {
  getSettings: () => ipcRenderer.invoke('settings:get'),
  onSettingsChanged: (cb) => ipcRenderer.on('settings:changed', (_e, settings) => cb(settings)),

  onSetSoundscape: (cb) => ipcRenderer.on('audio:set-soundscape', (_e, payload) => cb(payload)),
  onPlayChime: (cb) => ipcRenderer.on('audio:play-chime', (_e, payload) => cb(payload)),
  onPreviewSoundscape: (cb) => ipcRenderer.on('audio:preview-soundscape', (_e, payload) => cb(payload)),

  toggleMute: () => ipcRenderer.send('overlay:toggle-mute'),
  openSettings: () => ipcRenderer.send('window:open-settings'),
  showContextMenu: () => ipcRenderer.send('overlay:context-menu'),

  onRequestGeolocation: (cb) => ipcRenderer.on('weather:request-geolocation', () => cb()),
  reportLocation: (coordsOrNull) => ipcRenderer.send('weather:report-location', coordsOrNull),

  onTimerTick: (cb) => ipcRenderer.on('timer:tick', (_e, payload) => cb(payload)),
});
