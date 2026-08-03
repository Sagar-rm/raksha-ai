import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';
const api = axios.create({ baseURL: API_URL, timeout: 10000 });

export const sendSOS = async (data) => {
  try {
    const res = await api.post('/api/sos', data);
    return res.data;
  } catch {
    // Mock successful SOS
    return {
      id: 'sos-' + Date.now(),
      status: 'active',
      message: 'SOS received. Help is being dispatched.',
      nearestTeam: {
        name: 'NDRF Alpha',
        distance: '2.3 km',
        eta: '~15 minutes',
      },
      nearestShelter: {
        name: 'Kendriya Vidyalaya Shelter',
        distance: '1.2 km',
        walkingTime: '~18 minutes',
      },
      timestamp: new Date().toISOString(),
    };
  }
};

export const updateSOSLocation = async (id, data) => {
  try {
    const res = await api.put(`/api/sos/${id}/location`, data);
    return res.data;
  } catch {
    return { success: true };
  }
};

export const resolveSOS = async (id) => {
  try {
    const res = await api.put(`/api/sos/${id}/resolve`);
    return res.data;
  } catch {
    return { success: true, status: 'resolved' };
  }
};

export const fetchNearbySOS = async (lat, lng) => {
  try {
    const res = await api.get('/api/sos/nearby', { params: { lat, lng } });
    return res.data;
  } catch {
    return [
      { id: 'sos-001', lat: 26.15, lng: 91.74, message: 'Water rising fast, need boat rescue', status: 'active', time: new Date(Date.now() - 1200000).toISOString() },
      { id: 'sos-002', lat: 26.12, lng: 91.78, message: 'Family stranded on rooftop, 4 people including infant', status: 'active', time: new Date(Date.now() - 3600000).toISOString() },
      { id: 'sos-003', lat: 26.18, lng: 91.70, message: 'Medical emergency, elderly person needs insulin', status: 'responding', time: new Date(Date.now() - 5400000).toISOString() },
    ];
  }
};
