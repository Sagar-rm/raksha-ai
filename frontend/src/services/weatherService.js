import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';
const api = axios.create({ baseURL: API_URL, timeout: 10000 });

export const fetchWeather = async (lat, lng) => {
  try {
    const res = await api.get('/api/risk/score', { params: { lat, lng } });
    return res.data;
  } catch {
    // Fallback mock data
    return {
      score: Math.floor(Math.random() * 40) + 40,
      temperature: 32,
      humidity: 78,
      windSpeed: 15,
      rainfall: 45,
      description: 'Heavy rainfall expected in next 12 hours',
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
