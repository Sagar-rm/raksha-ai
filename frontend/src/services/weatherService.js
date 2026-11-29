import { api } from './api';

export const fetchWeather = async (lat, lng) => {
  try {
    const res = await api.get('/api/risk/score', { params: { lat, lng }, timeout: 10000 });
    return res.data;
  } catch {
    return {
      score: 73,
      temperature: 32,
      humidity: 78,
      windSpeed: 15,
      rainfall: 45,
      description: 'Heavy rainfall expected in next 12 hours',
      source: 'demo-fallback',
    };
  }
};

export const fetchAlerts = async () => {
  try {
    const res = await api.get('/api/alerts');
    return res.data;
  } catch {
    return [];
  }
};

export const fetchWeatherForCity = async (city) => {
  try {
    const res = await api.get('/api/risk/location', { params: { city } });
    return res.data;
  } catch {
    return null;
  }
};
