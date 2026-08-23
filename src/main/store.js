const fs = require('fs');
const path = require('path');
const { app } = require('electron');

const DEFAULT_MESSAGES = [
  "You're doing great — keep going.",
  'Stand up, stretch, then dive back in.',
  'Small steps still move you forward.',
  "Future you is thankful for this session.",
  'Drink some water. Then back to it.',
  'One more page. One more problem. Keep going.',
];

const DEFAULTS = {
  chime: {
    sound: 'church_bells',
    intervalMinutes: 60,
    volume: 0.8,
    enabled: true,
  },
  ambient: {
    enabled: true,
    mode: 'auto', // 'auto' (weather-based) | 'manual'
    manualSoundscape: 'stream',
    volume: 0.5,
    muted: false,
  },
  messages: {
    enabled: true,
    intervalMinutes: 45,
    custom: [],
  },
  general: {
    launchAtLogin: false,
    widgetPosition: 'bottom-right',
  },
};

function deepMerge(base, override) {
  const out = Array.isArray(base) ? [...base] : { ...base };
  for (const key of Object.keys(override || {})) {
    const bVal = base ? base[key] : undefined;
    const oVal = override[key];
    if (
      oVal &&
      typeof oVal === 'object' &&
      !Array.isArray(oVal) &&
      bVal &&
      typeof bVal === 'object' &&
      !Array.isArray(bVal)
    ) {
      out[key] = deepMerge(bVal, oVal);
    } else {
      out[key] = oVal;
    }
  }
  return out;
}

class Store {
  constructor() {
    this.filePath = path.join(app.getPath('userData'), 'settings.json');
    this.data = this._load();
  }

  _load() {
    try {
      const raw = fs.readFileSync(this.filePath, 'utf-8');
      const parsed = JSON.parse(raw);
      return deepMerge(DEFAULTS, parsed);
    } catch {
      return deepMerge(DEFAULTS, {});
    }
  }

  _save() {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      fs.writeFileSync(this.filePath, JSON.stringify(this.data, null, 2));
    } catch (err) {
      console.error('Failed to save settings:', err);
    }
  }

  get() {
    return this.data;
  }

  set(partial) {
    this.data = deepMerge(this.data, partial);
    this._save();
    return this.data;
  }

  getDefaultMessages() {
    return DEFAULT_MESSAGES;
  }
}

module.exports = { Store, DEFAULT_MESSAGES, DEFAULTS };
