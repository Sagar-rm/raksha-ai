import { api } from './api';

export const fetchTeams = async () => {
  const res = await api.get('/api/rescue/my-teams');
  return res.data;
};

export const fetchAllTeams = async () => {
  const res = await api.get('/api/rescue/teams');
  return res.data;
};

export const fetchStats = async () => {
  const res = await api.get('/api/rescue/stats');
  return res.data;
};

export const fetchActiveSOS = async (filters = {}) => {
  const res = await api.get('/api/sos/active', { params: filters });
  return res.data;
};

export { claimSOS, acknowledgeSOS, assignSOS, updateSOSStatus } from './sosService';

export const updateTeamStatus = async (teamId, data) => {
  const res = await api.put(`/api/rescue/teams/${teamId}/status`, data);
  return res.data;
};

export const fetchResponderHistory = async (params = {}) => {
  const res = await api.get('/api/sos/history', { params });
  return res.data;
};

export const updateResponderLocation = async (data) => {
  const res = await api.put('/api/rescue/location', data);
  return res.data;
};

export const stopResponderTracking = async (token) => {
  // Cleanup can run after logout has cleared Axios defaults or during pagehide.
  const response = await fetch(api.getUri({ url: '/api/rescue/location' }), {
    method: 'DELETE', keepalive: true, redirect: 'error',
    headers: { Authorization: 'Bearer ' + token },
  });
  if (!response.ok) throw new Error('Tracking stop was not confirmed');
  return response.json();
};

export const getResponderLocation = async () => {
  const res = await api.get('/api/rescue/location');
  return res.data;
};

export const getTeamLocations = async () => {
  const res = await api.get('/api/rescue/team-locations');
  return res.data;
};

// Route-to-incident navigation via OSRM (backend: GET /api/evacuate/route).
// Only real OSRM road routes are returned; when routing is unavailable the
// backend responds 503 and the UI shows an honest error instead of a synthetic
// straight-line path.
export const getRescueRoute = async (fromLat, fromLng, toLat, toLng, profile = 'driving') => {
  const res = await api.get('/api/evacuate/route', {
    params: { from_lat: fromLat, from_lng: fromLng, to_lat: toLat, to_lng: toLng, profile },
  });
  return res.data;
};
