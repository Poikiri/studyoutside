const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('settingsApi', {
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: (partial) => ipcRenderer.send('settings:set', partial),
  onSettingsChanged: (cb) => ipcRenderer.on('settings:changed', (_e, settings) => cb(settings)),
  getDefaultMessages: () => ipcRenderer.invoke('settings:get-default-messages'),

  onWeatherStatus: (cb) => ipcRenderer.on('weather:status', (_e, status) => cb(status)),
  requestLocationRefresh: () => ipcRenderer.send('weather:refresh'),

  testChime: (type) => ipcRenderer.send('audio:test-chime', type),
  testSoundscape: (id) => ipcRenderer.send('audio:test-soundscape', id),

  onTimerTick: (cb) => ipcRenderer.on('timer:tick', (_e, payload) => cb(payload)),
  togglePauseTimer: () => ipcRenderer.send('timer:toggle-pause'),
  resetTimer: () => ipcRenderer.send('timer:reset'),

  quitApp: () => ipcRenderer.send('app:quit'),
});
