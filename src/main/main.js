const path = require('path');
const { app, BrowserWindow, Tray, Menu, nativeImage, ipcMain, screen, Notification } = require('electron');
const { Store } = require('./store');
const { getWeatherSnapshot } = require('./weather');
const { buildIconBuffer } = require('../../assets/icon');

if (!app.requestSingleInstanceLock()) {
  app.quit();
}

const store = new Store();
let settings = store.get();

let overlayWindow = null;
let settingsWindow = null;
let tray = null;

let elapsedSeconds = 0;
let secondsSinceChime = 0;
let secondsSinceMessage = 0;
let timerRunning = true;
let menuRebuildCounter = 0;

let lastWeatherSnapshot = null;
let lastWeatherError = null;
const WEATHER_REFRESH_MS = 20 * 60 * 1000;
const GEOLOCATION_TIMEOUT_MS = 6000;

function formatElapsed(totalSeconds) {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

function broadcast(channel, payload) {
  for (const win of [overlayWindow, settingsWindow]) {
    if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
  }
}

function broadcastSettings() {
  broadcast('settings:changed', settings);
}

function broadcastTimer() {
  broadcast('timer:tick', { elapsedSeconds, running: timerRunning });
}

function broadcastWeatherStatus() {
  if (!settingsWindow || settingsWindow.isDestroyed()) return;
  if (lastWeatherSnapshot) {
    settingsWindow.webContents.send('weather:status', { ok: true, ...lastWeatherSnapshot });
  } else if (lastWeatherError) {
    settingsWindow.webContents.send('weather:status', { ok: false, error: lastWeatherError });
  }
}

// --- ambient sound state -------------------------------------------------

function currentSoundscapeId() {
  if (!settings.ambient.enabled) return null;
  if (settings.ambient.mode === 'manual') return settings.ambient.manualSoundscape;
  return lastWeatherSnapshot?.weather?.soundscape || 'stream';
}

function applyAmbientState() {
  if (!overlayWindow || overlayWindow.isDestroyed()) return;
  overlayWindow.webContents.send('audio:set-soundscape', {
    id: currentSoundscapeId(),
    volume: settings.ambient.volume,
    muted: settings.ambient.muted,
  });
}

// --- weather ---------------------------------------------------------------

function requestPreciseLocation() {
  return new Promise((resolve) => {
    if (!overlayWindow || overlayWindow.isDestroyed()) {
      resolve(null);
      return;
    }
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      ipcMain.removeListener('weather:report-location', onReport);
      resolve(value);
    };
    const onReport = (_e, coords) => finish(coords || null);
    ipcMain.once('weather:report-location', onReport);
    overlayWindow.webContents.send('weather:request-geolocation');
    setTimeout(() => finish(null), GEOLOCATION_TIMEOUT_MS);
  });
}

async function refreshWeather() {
  try {
    const coords = await requestPreciseLocation();
    const snapshot = await getWeatherSnapshot(coords || undefined);
    lastWeatherSnapshot = snapshot;
    lastWeatherError = null;
    broadcastWeatherStatus();
    if (settings.ambient.mode === 'auto') applyAmbientState();
  } catch (err) {
    lastWeatherError = String(err.message || err);
    console.error('[weather] refresh failed:', lastWeatherError);
    broadcastWeatherStatus();
  }
}

// --- timer / chime / messages ----------------------------------------------

function triggerChime() {
  if (!overlayWindow || overlayWindow.isDestroyed()) return;
  overlayWindow.webContents.send('audio:play-chime', {
    type: settings.chime.sound,
    volume: settings.chime.volume,
  });
}

function triggerMotivationalMessage() {
  const pool = settings.messages.custom.length ? settings.messages.custom : store.getDefaultMessages();
  const message = pool[Math.floor(Math.random() * pool.length)];
  if (Notification.isSupported()) {
    new Notification({ title: 'Study Outside', body: message, silent: true }).show();
  }
}

function tick() {
  if (timerRunning) {
    elapsedSeconds += 1;
    secondsSinceChime += 1;
    secondsSinceMessage += 1;

    if (settings.chime.enabled && secondsSinceChime >= settings.chime.intervalMinutes * 60) {
      secondsSinceChime = 0;
      triggerChime();
    }
    if (settings.messages.enabled && secondsSinceMessage >= settings.messages.intervalMinutes * 60) {
      secondsSinceMessage = 0;
      triggerMotivationalMessage();
    }
  }
  updateTrayDisplay();
  broadcastTimer();
}

// --- tray --------------------------------------------------------------

function buildTrayMenu() {
  return Menu.buildFromTemplate([
    { label: `Elapsed: ${formatElapsed(elapsedSeconds)}${timerRunning ? '' : ' (paused)'}`, enabled: false },
    { type: 'separator' },
    {
      label: timerRunning ? 'Pause Timer' : 'Resume Timer',
      click: () => {
        timerRunning = !timerRunning;
        rebuildTrayMenu();
        broadcastTimer();
      },
    },
    {
      label: 'Reset Timer',
      click: () => {
        elapsedSeconds = 0;
        secondsSinceChime = 0;
        secondsSinceMessage = 0;
        rebuildTrayMenu();
        broadcastTimer();
      },
    },
    { type: 'separator' },
    { label: 'Settings…', click: () => openSettingsWindow() },
    { type: 'separator' },
    { label: 'Quit Study Outside', click: () => app.quit() },
  ]);
}

function rebuildTrayMenu() {
  if (tray) tray.setContextMenu(buildTrayMenu());
}

function updateTrayDisplay() {
  if (!tray) return;
  const label = formatElapsed(elapsedSeconds);
  if (process.platform === 'darwin') {
    tray.setTitle(` ${label}${timerRunning ? '' : ' ⏸'}`);
  }
  tray.setToolTip(`Study Outside — ${label} elapsed${timerRunning ? '' : ' (paused)'}`);
  menuRebuildCounter += 1;
  if (menuRebuildCounter >= 5) {
    menuRebuildCounter = 0;
    rebuildTrayMenu();
  }
}

function createTray() {
  const size = process.platform === 'darwin' ? 18 : 32;
  const mode = process.platform === 'darwin' ? 'template' : 'color';
  const image = nativeImage.createFromBuffer(buildIconBuffer(size, mode), { width: size, height: size });
  if (mode === 'template') image.setTemplateImage(true);
  tray = new Tray(image);
  tray.setToolTip('Study Outside');
  tray.setContextMenu(buildTrayMenu());
  if (process.platform !== 'darwin') {
    tray.on('click', () => openSettingsWindow());
  }
}

// --- windows ---------------------------------------------------------------

function overlaySize() {
  return { width: 56, height: 56 };
}

function positionOverlay() {
  if (!overlayWindow) return;
  const { width, height } = overlaySize();
  const workArea = screen.getPrimaryDisplay().workArea;
  const margin = 20;
  let x, y;
  switch (settings.general.widgetPosition) {
    case 'bottom-left':
      x = workArea.x + margin;
      y = workArea.y + workArea.height - height - margin;
      break;
    case 'top-right':
      x = workArea.x + workArea.width - width - margin;
      y = workArea.y + margin;
      break;
    case 'top-left':
      x = workArea.x + margin;
      y = workArea.y + margin;
      break;
    default:
      x = workArea.x + workArea.width - width - margin;
      y = workArea.y + workArea.height - height - margin;
  }
  overlayWindow.setPosition(Math.round(x), Math.round(y));
}

function createOverlayWindow() {
  const { width, height } = overlaySize();
  overlayWindow = new BrowserWindow({
    width,
    height,
    frame: false,
    transparent: true,
    hasShadow: false,
    resizable: false,
    movable: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'overlay-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      autoplayPolicy: 'no-user-gesture-required',
    },
  });
  overlayWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  overlayWindow.loadFile(path.join(__dirname, '..', 'renderer', 'overlay', 'overlay.html'));
  overlayWindow.once('ready-to-show', () => {
    positionOverlay();
    overlayWindow.show();
    applyAmbientState();
    setTimeout(refreshWeather, 1200);
  });
}

function openSettingsWindow() {
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    settingsWindow.show();
    settingsWindow.focus();
    broadcastWeatherStatus();
    return;
  }
  settingsWindow = new BrowserWindow({
    width: 480,
    height: 760,
    minWidth: 420,
    minHeight: 560,
    title: 'Study Outside Settings',
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'settings-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      autoplayPolicy: 'no-user-gesture-required',
    },
  });
  settingsWindow.setMenuBarVisibility(false);
  settingsWindow.loadFile(path.join(__dirname, '..', 'renderer', 'settings', 'settings.html'));
  settingsWindow.once('ready-to-show', () => {
    settingsWindow.show();
    broadcastWeatherStatus();
  });
  settingsWindow.on('closed', () => {
    settingsWindow = null;
  });
}

// --- IPC ---------------------------------------------------------------

ipcMain.handle('settings:get', () => settings);
ipcMain.handle('settings:get-default-messages', () => store.getDefaultMessages());

ipcMain.on('settings:set', (_e, partial) => {
  settings = store.set(partial);
  broadcastSettings();

  if (partial.general && Object.prototype.hasOwnProperty.call(partial.general, 'launchAtLogin')) {
    app.setLoginItemSettings({ openAtLogin: !!partial.general.launchAtLogin });
  }
  if (partial.general && partial.general.widgetPosition) {
    positionOverlay();
  }
  if (partial.ambient) {
    applyAmbientState();
  }
});

ipcMain.on('overlay:toggle-mute', () => {
  settings = store.set({ ambient: { muted: !settings.ambient.muted } });
  applyAmbientState();
  broadcastSettings();
});

ipcMain.on('window:open-settings', () => openSettingsWindow());

ipcMain.on('overlay:context-menu', () => {
  const menu = Menu.buildFromTemplate([
    { label: timerRunning ? 'Pause Timer' : 'Resume Timer', click: () => { timerRunning = !timerRunning; rebuildTrayMenu(); broadcastTimer(); } },
    { label: 'Settings…', click: () => openSettingsWindow() },
    { type: 'separator' },
    { label: 'Quit Study Outside', click: () => app.quit() },
  ]);
  menu.popup({ window: overlayWindow });
});

ipcMain.on('weather:refresh', () => refreshWeather());

ipcMain.on('audio:test-chime', (_e, type) => {
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    overlayWindow.webContents.send('audio:play-chime', { type, volume: settings.chime.volume });
  }
});

ipcMain.on('audio:test-soundscape', (_e, id) => {
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    overlayWindow.webContents.send('audio:preview-soundscape', { id, seconds: 6 });
  }
});

ipcMain.on('timer:toggle-pause', () => {
  timerRunning = !timerRunning;
  rebuildTrayMenu();
  broadcastTimer();
});

ipcMain.on('timer:reset', () => {
  elapsedSeconds = 0;
  secondsSinceChime = 0;
  secondsSinceMessage = 0;
  rebuildTrayMenu();
  broadcastTimer();
});

ipcMain.on('app:quit', () => app.quit());

// --- lifecycle ---------------------------------------------------------------

app.on('second-instance', () => {
  if (overlayWindow) {
    overlayWindow.show();
  }
});

app.on('window-all-closed', () => {
  // This is a background/tray app — losing all windows shouldn't quit it.
});

app.whenReady().then(() => {
  if (process.platform === 'darwin' && app.dock) {
    app.dock.hide();
  }
  createTray();
  createOverlayWindow();
  setInterval(tick, 1000);
  setInterval(refreshWeather, WEATHER_REFRESH_MS);
});
