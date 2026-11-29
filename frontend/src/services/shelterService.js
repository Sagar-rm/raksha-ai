import { api } from './api';

export const fetchNearbyShelters = async (lat, lng) => {
  const res = await api.get('/api/evacuate/shelters', { params: { lat, lng } });
  return res.data;
};
