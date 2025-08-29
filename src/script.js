import "./style.css";

const VC_API_KEY = "YOUR_VISUAL_CROSSING_KEY";                // https://www.visualcrossing.com/
const GIPHY_API_KEY = "YOUR_GIPHY_API_KEY";                   // https://developers.giphy.com/

// Util
const $ = (sel) => document.querySelector(sel);
const fmt = (n, unit) => (n == null || isNaN(n)) ? "—" : `${Math.round(n)}${unit || ''}`;

const els = {
  input: $('#locationInput'),
  unit: $('#unitSelect'),
  fetchBtn: $('#fetchBtn'),
  geoBtn: $('#geoBtn'),
  loading: $('#loading'),
  error: $('#error'),
  place: $('#place'),
  observed: $('#observed'),
  temp: $('#temp'),
  summary: $('#summary'),
  conditions: $('#conditions'),
  feelslike: $('#feelslike'),
  wind: $('#wind'),
  humidity: $('#humidity'),
  gifWrap: $('#gifWrap'),
  gifCaption: $('#gifCaption'),
};

// Load preferences from localStorage
(function initPrefs() {
  const u = localStorage.getItem('unitGroup');
  if (u) els.unit.value = u;
  const lastLoc = localStorage.getItem('lastLocation');
  if (lastLoc) els.input.value = lastLoc;
})();

function setLoading(on) {
  els.loading.classList.toggle('show', !!on);
  els.error.textContent = '';
}

function setError(msg) { els.error.textContent = msg || ''; }

function isLatLon(str) {
  return /-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?/.test(str);
}

async function fetchWeather(location, unitGroup) {
  const base = 'https://weather.visualcrossing.com/VisualCrossingWebServices/rest/services/timeline/';
  const target = isLatLon(location) ? location.replace(/\s+/g, '') : encodeURIComponent(location);
  const url = `${base}${target}?unitGroup=${unitGroup}&key=${VC_API_KEY}&contentType=json`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Visual Crossing error: ${res.status}`);
  return res.json();
}

function pickKeywordFromVC(data) {
  const cc = data.currentConditions || {};
  const icon = (cc.icon || (data.days?.[0]?.icon) || '').toLowerCase();
  const cond = (cc.conditions || (data.days?.[0]?.conditions) || '').toLowerCase();
  // Map VC icons to more fun GIF keywords
  const map = {
    'rain': 'rain', 'showers': 'rain', 'thunderstorm': 'thunderstorm', 'tstorm': 'thunderstorm',
    'snow': 'snow', 'sleet': 'sleet', 'hail': 'hail',
    'fog': 'fog', 'mist': 'fog', 'haze': 'haze',
    'wind': 'windy', 'windy': 'windy',
    'partly-cloudy-day': 'partly cloudy', 'partly-cloudy-night': 'partly cloudy',
    'cloudy': 'cloudy', 'overcast': 'cloudy',
    'clear-day': 'sunny', 'clear-night': 'clear night', 'sunny': 'sunny',
    'hot': 'heatwave', 'cold': 'cold weather',
  };
  let key = map[icon];
  if (!key) {
    if (cond.includes('rain')) key = 'rain';
    else if (cond.includes('snow')) key = 'snow';
    else if (cond.includes('thunder')) key = 'thunderstorm';
    else if (cond.includes('cloud')) key = 'cloudy';
    else if (cond.includes('clear')) key = 'sunny';
  }
  return key || 'weather';
}

async function fetchGif(keyword) {
  // Giphy translate: fetch 1 relevant GIF for the keyword
  const url = `https://api.giphy.com/v1/gifs/translate?api_key=${GIPHY_API_KEY}&s=${encodeURIComponent(keyword)}&weirdness=1`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Giphy error: ${res.status}`);
  const json = await res.json();
  const gif = json?.data?.images?.downsized_medium || json?.data?.images?.original;
  return { url: gif?.url, title: json?.data?.title || keyword };
}

function renderWeather(data, unitGroup) {
  const cc = data.currentConditions || {};
  els.place.textContent = data.resolvedAddress || '—';
  const obsDate = cc.datetimeEpoch ? new Date(cc.datetimeEpoch * 1000) : new Date();
  els.observed.textContent = `Updated ${obsDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  const unit = unitGroup === 'us' ? '°F' : '°C';
  els.temp.textContent = fmt(cc.temp, unit);
  els.summary.textContent = cc.conditions || data.description || '—';
  els.conditions.textContent = cc.icon || cc.conditions || '—';
  els.feelslike.textContent = fmt(cc.feelslike, unit);
  els.wind.textContent = (cc.windspeed != null ? `${Math.round(cc.windspeed)} ${unitGroup === 'us' ? 'mph' : 'km/h'}` : '—');
  els.humidity.textContent = (cc.humidity != null ? `${Math.round(cc.humidity)}%` : '—');
}

function renderGif(result, keyword) {
  els.gifWrap.innerHTML = '';
  if (result?.url) {
    const img = document.createElement('img');
    img.src = result.url; img.alt = keyword; img.loading = 'lazy';
    els.gifWrap.appendChild(img);
    els.gifCaption.textContent = `GIF: ${result.title || keyword}`;
  } else {
    els.gifWrap.innerHTML = '<div class="muted">No matching GIF 😅</div>';
    els.gifCaption.textContent = `Keyword: ${keyword}`;
  }
}

async function run() {
  const location = els.input.value.trim();
  const unitGroup = els.unit.value;
  if (!location) return setError('Please enter a location first.');
  if (!VC_API_KEY || VC_API_KEY.includes('YOUR_VISUAL_CROSSING_KEY')) return setError('Please provide a Visual Crossing API key.');
  if (!GIPHY_API_KEY || GIPHY_API_KEY.includes('YOUR_GIPHY_API_KEY')) return setError('Please provide a Giphy API key.');

  setError(''); setLoading(true);
  try {
    localStorage.setItem('unitGroup', unitGroup);
    localStorage.setItem('lastLocation', location);
    const weather = await fetchWeather(location, unitGroup);
    renderWeather(weather, unitGroup);
    const kw = pickKeywordFromVC(weather);
    const gif = await fetchGif(kw);
    renderGif(gif, kw);
  } catch (e) {
    console.error(e);
    setError(e.message || 'An error occurred.');
  } finally {
    setLoading(false);
  }
}

// Geolocation helper
async function useGeolocation() {
  if (!('geolocation' in navigator)) return setError('Geolocation is not supported by this browser.');
  setError(''); setLoading(true);
  navigator.geolocation.getCurrentPosition(async (pos) => {
    const { latitude, longitude } = pos.coords;
    els.input.value = `${latitude.toFixed(4)},${longitude.toFixed(4)}`;
    await run();
  }, (err) => {
    setLoading(false);
    setError(err.message || 'Failed to get location.');
  }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
}

// Event wiring
els.fetchBtn.addEventListener('click', run);
els.geoBtn.addEventListener('click', useGeolocation);
els.input.addEventListener('keydown', (e) => { if (e.key === 'Enter') run(); });
