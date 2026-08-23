// Free, keyless weather lookup via Open-Meteo, with IP-based geolocation as a
// fallback when precise OS location isn't granted.

const WEATHER_CODE_TABLE = {
  0: 'clear sky',
  1: 'mostly clear',
  2: 'partly cloudy',
  3: 'overcast',
  45: 'fog',
  48: 'depositing rime fog',
  51: 'light drizzle',
  53: 'drizzle',
  55: 'dense drizzle',
  56: 'freezing drizzle',
  57: 'dense freezing drizzle',
  61: 'slight rain',
  63: 'rain',
  65: 'heavy rain',
  66: 'freezing rain',
  67: 'heavy freezing rain',
  71: 'slight snow',
  73: 'snow',
  75: 'heavy snow',
  77: 'snow grains',
  80: 'slight rain showers',
  81: 'rain showers',
  82: 'violent rain showers',
  85: 'slight snow showers',
  86: 'heavy snow showers',
  95: 'thunderstorm',
  96: 'thunderstorm with hail',
  99: 'thunderstorm with heavy hail',
};

// Maps a weather code (+ day/night, + wind speed) to one of the ambient
// soundscape ids implemented in the audio engine.
function soundscapeForWeather(code, isDay, windSpeedKmh) {
  if (code === 95 || code === 96 || code === 99) return 'thunder';
  if ([71, 73, 75, 77, 85, 86].includes(code)) return 'snow_hush';
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return 'rain';
  if ([51, 53, 55, 56, 57].includes(code)) return 'light_rain';
  if (code === 45 || code === 48) return 'fog_drone';
  if (code === 3) return windSpeedKmh > 30 ? 'wind_leaves' : 'soft_wind';
  if (code === 1 || code === 2) return 'wind_leaves';
  if (code === 0) return isDay ? 'stream' : 'crickets';
  return isDay ? 'stream' : 'crickets';
}

async function fetchJson(url) {
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Request failed: ${res.status}`);
  return res.json();
}

// IP-based geolocation. No permission prompt, coarse (city-level) accuracy.
async function locateByIp() {
  const data = await fetchJson('https://ipwho.is/');
  if (!data.success || data.latitude == null || data.longitude == null) {
    throw new Error('IP geolocation returned no coordinates');
  }
  return {
    latitude: data.latitude,
    longitude: data.longitude,
    label: [data.city, data.region].filter(Boolean).join(', ') || data.country,
    source: 'ip',
  };
}

async function fetchWeather(latitude, longitude) {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}` +
    `&current=temperature_2m,weather_code,wind_speed_10m,is_day&timezone=auto`;
  const data = await fetchJson(url);
  const current = data.current;
  const code = current.weather_code;
  const isDay = current.is_day === 1;
  const windSpeedKmh = current.wind_speed_10m;
  return {
    code,
    description: WEATHER_CODE_TABLE[code] || 'unsettled weather',
    temperatureC: current.temperature_2m,
    isDay,
    windSpeedKmh,
    soundscape: soundscapeForWeather(code, isDay, windSpeedKmh),
  };
}

// `preciseLocation` is an optional {latitude, longitude} obtained from the
// renderer's navigator.geolocation (requires OS permission). Falls back to
// coarse IP geolocation when it's absent or fails.
async function getWeatherSnapshot(preciseLocation) {
  let location;
  if (preciseLocation) {
    location = { ...preciseLocation, label: 'your location', source: 'gps' };
  } else {
    location = await locateByIp();
  }
  const weather = await fetchWeather(location.latitude, location.longitude);
  return { location, weather, fetchedAt: Date.now() };
}

module.exports = { getWeatherSnapshot, soundscapeForWeather, WEATHER_CODE_TABLE };
