import { api } from './api';

/**
 * Fetch live weather (current + hourly + daily forecasts) for a validated
 * location from the Raksha backend, which proxies the Open-Meteo Forecast API.
 * Errors propagate so callers can show an honest error state.
 */
export const fetchWeather = async (lat, lng) => {
  if (lat == null || lng == null) {
    throw new Error('Latitude and longitude are required');
  }
  const nLat = Number(lat);
  const nLng = Number(lng);
  if (!Number.isFinite(nLat) || !Number.isFinite(nLng) ||
      nLat < -90 || nLat > 90 || nLng < -180 || nLng > 180) {
    throw new Error('Invalid latitude or longitude');
  }
  const res = await api.get('/api/risk/weather', {
    params: { lat: nLat, lng: nLng },
    timeout: 30000,
  });
  return res.data;
};

/**
 * Fetch live river discharge forecast from Open-Meteo Flood (via backend).
 * Errors propagate so the UI can show an unavailable/stale state.
 */
export const fetchFlood = async (lat, lng) => {
  if (lat == null || lng == null) {
    throw new Error('Latitude and longitude are required');
  }
  const nLat = Number(lat);
  const nLng = Number(lng);
  if (!Number.isFinite(nLat) || !Number.isFinite(nLng) ||
      nLat < -90 || nLat > 90 || nLng < -180 || nLng > 180) {
    throw new Error('Invalid latitude or longitude');
  }
  const res = await api.get('/api/risk/flood', {
    params: { lat: nLat, lng: nLng },
    timeout: 30000,
  });
  return res.data;
};

export const fetchAlerts = async () => {
  const res = await api.get('/api/alerts');
  return res.data;
};

export const fetchWeatherForCity = async (city) => {
  const res = await api.get('/api/risk/location', { params: { city } });
  return res.data;
};
