let settings = null;
let timerRunning = true;

const el = (id) => document.getElementById(id);

function debounce(fn, ms) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

function formatElapsed(totalSeconds) {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function isFocused(node) {
  return document.activeElement === node;
}

function renderMessages() {
  const list = el('message-list');
  list.innerHTML = '';
  settings.messages.custom.forEach((msg, i) => {
    const li = document.createElement('li');
    const span = document.createElement('span');
    span.textContent = msg;
    const removeBtn = document.createElement('button');
    removeBtn.textContent = '✕';
    removeBtn.addEventListener('click', () => {
      const next = settings.messages.custom.filter((_, idx) => idx !== i);
      window.settingsApi.setSettings({ messages: { custom: next } });
    });
    li.appendChild(span);
    li.appendChild(removeBtn);
    list.appendChild(li);
  });
  el('default-messages-hint').style.display = settings.messages.custom.length ? 'none' : '';
}

function renderModeButtons() {
  const isAuto = settings.ambient.mode === 'auto';
  el('mode-auto').classList.toggle('active', isAuto);
  el('mode-manual').classList.toggle('active', !isAuto);
  el('auto-panel').style.display = isAuto ? '' : 'none';
  el('manual-panel').style.display = isAuto ? 'none' : '';
}

function renderPresets() {
  const mins = settings.chime.intervalMinutes;
  document.querySelectorAll('.preset').forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.minutes) === mins);
  });
}

function renderAll() {
  if (!isFocused(el('chime-sound'))) el('chime-sound').value = settings.chime.sound;
  el('chime-enabled').checked = settings.chime.enabled;
  if (!isFocused(el('chime-interval'))) el('chime-interval').value = settings.chime.intervalMinutes;
  if (!isFocused(el('chime-volume'))) el('chime-volume').value = settings.chime.volume;
  renderPresets();

  el('ambient-enabled').checked = settings.ambient.enabled;
  if (!isFocused(el('manual-soundscape'))) el('manual-soundscape').value = settings.ambient.manualSoundscape;
  if (!isFocused(el('ambient-volume'))) el('ambient-volume').value = settings.ambient.volume;
  renderModeButtons();

  el('messages-enabled').checked = settings.messages.enabled;
  if (!isFocused(el('message-interval'))) el('message-interval').value = settings.messages.intervalMinutes;
  renderMessages();

  if (!isFocused(el('widget-position'))) el('widget-position').value = settings.general.widgetPosition;
  el('launch-at-login').checked = settings.general.launchAtLogin;
}

function boot(initial) {
  settings = initial;
  renderAll();
}

window.settingsApi.getSettings().then(boot);
window.settingsApi.onSettingsChanged((s) => {
  settings = s;
  renderAll();
});

// --- chime ---------------------------------------------------------------

el('chime-enabled').addEventListener('change', (e) => {
  window.settingsApi.setSettings({ chime: { enabled: e.target.checked } });
});

el('chime-sound').addEventListener('change', (e) => {
  window.settingsApi.setSettings({ chime: { sound: e.target.value } });
});

el('test-chime-btn').addEventListener('click', () => {
  window.settingsApi.testChime(el('chime-sound').value);
});

const commitChimeInterval = debounce((v) => {
  window.settingsApi.setSettings({ chime: { intervalMinutes: v } });
}, 300);
el('chime-interval').addEventListener('input', (e) => {
  const v = Math.max(1, Math.min(480, Number(e.target.value) || 60));
  commitChimeInterval(v);
});

document.querySelectorAll('.preset').forEach((btn) => {
  btn.addEventListener('click', () => {
    const v = Number(btn.dataset.minutes);
    el('chime-interval').value = v;
    window.settingsApi.setSettings({ chime: { intervalMinutes: v } });
  });
});

const commitChimeVolume = debounce((v) => {
  window.settingsApi.setSettings({ chime: { volume: v } });
}, 120);
el('chime-volume').addEventListener('input', (e) => commitChimeVolume(Number(e.target.value)));

// --- ambient ---------------------------------------------------------------

el('ambient-enabled').addEventListener('change', (e) => {
  window.settingsApi.setSettings({ ambient: { enabled: e.target.checked } });
});

el('mode-auto').addEventListener('click', () => window.settingsApi.setSettings({ ambient: { mode: 'auto' } }));
el('mode-manual').addEventListener('click', () => window.settingsApi.setSettings({ ambient: { mode: 'manual' } }));

el('manual-soundscape').addEventListener('change', (e) => {
  window.settingsApi.setSettings({ ambient: { manualSoundscape: e.target.value } });
});

el('test-soundscape-btn').addEventListener('click', () => {
  window.settingsApi.testSoundscape(el('manual-soundscape').value);
});

const commitAmbientVolume = debounce((v) => {
  window.settingsApi.setSettings({ ambient: { volume: v } });
}, 120);
el('ambient-volume').addEventListener('input', (e) => commitAmbientVolume(Number(e.target.value)));

el('refresh-weather-btn').addEventListener('click', () => {
  el('weather-status').textContent = 'Checking the weather…';
  window.settingsApi.requestLocationRefresh();
});

const SOUNDSCAPE_LABELS = {
  stream: 'a gurgling stream and birdsong',
  crickets: 'night crickets',
  wind_leaves: 'wind through the leaves',
  soft_wind: 'a soft breeze',
  fog_drone: 'a misty hush',
  light_rain: 'light drizzle',
  rain: 'steady rain',
  snow_hush: 'snowy quiet',
  thunder: 'a distant thunderstorm',
};

window.settingsApi.onWeatherStatus((status) => {
  if (status.ok) {
    const { location, weather } = status;
    const temp = Math.round(weather.temperatureC);
    el('weather-status').textContent =
      `${weather.description} near ${location.label}, ${temp}°C — playing ${SOUNDSCAPE_LABELS[weather.soundscape] || weather.soundscape}.`;
  } else {
    el('weather-status').textContent = `Couldn't fetch weather (${status.error}). Using default ambience.`;
  }
});

// --- messages ---------------------------------------------------------------

el('messages-enabled').addEventListener('change', (e) => {
  window.settingsApi.setSettings({ messages: { enabled: e.target.checked } });
});

const commitMessageInterval = debounce((v) => {
  window.settingsApi.setSettings({ messages: { intervalMinutes: v } });
}, 300);
el('message-interval').addEventListener('input', (e) => {
  const v = Math.max(1, Math.min(480, Number(e.target.value) || 45));
  commitMessageInterval(v);
});

function addMessage() {
  const input = el('new-message-input');
  const value = input.value.trim();
  if (!value) return;
  window.settingsApi.setSettings({ messages: { custom: [...settings.messages.custom, value] } });
  input.value = '';
}
el('add-message-btn').addEventListener('click', addMessage);
el('new-message-input').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') addMessage();
});

// --- general ---------------------------------------------------------------

el('widget-position').addEventListener('change', (e) => {
  window.settingsApi.setSettings({ general: { widgetPosition: e.target.value } });
});

el('launch-at-login').addEventListener('change', (e) => {
  window.settingsApi.setSettings({ general: { launchAtLogin: e.target.checked } });
});

el('quit-btn').addEventListener('click', () => window.settingsApi.quitApp());

// --- timer ---------------------------------------------------------------

el('pause-btn').addEventListener('click', () => window.settingsApi.togglePauseTimer());
el('reset-btn').addEventListener('click', () => {
  if (confirm('Reset the study timer back to 0?')) window.settingsApi.resetTimer();
});

window.settingsApi.onTimerTick(({ elapsedSeconds, running }) => {
  timerRunning = running;
  el('elapsed-display').textContent = formatElapsed(elapsedSeconds) + (running ? '' : ' (paused)');
  el('pause-btn').textContent = running ? 'Pause' : 'Resume';
});
