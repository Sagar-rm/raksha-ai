import { api } from './api';

export const sendSOS = async (data) => {
  const res = await api.post('/api/sos', data);
  return res.data;
};

export const updateSOSLocation = async (id, data) => {
  const res = await api.put(`/api/sos/${id}/location`, data);
  return res.data;
};

export const cancelSOS = async (id) => {
  const res = await api.put(`/api/sos/${id}/status`, { status: 'cancelled' });
  return res.data;
};

export const fetchNearbySOS = async (lat, lng) => {
  const res = await api.get('/api/sos/nearby', { params: { lat, lng } });
  return res.data;
};

export const fetchActiveSOS = async () => {
  const res = await api.get('/api/sos/active');
  return res.data;
};

export const fetchMySOS = async () => {
  const res = await api.get('/api/sos/my');
  return res.data;
};

export const fetchSOSTeam = async (id) => {
  const res = await api.get(`/api/sos/${id}/team`);
  return res.data;
};

export const acknowledgeSOS = async (id) => {
  const res = await api.put(`/api/sos/${id}/acknowledge`);
  return res.data;
};

export const assignSOS = async (id, teamId) => {
  const res = await api.put(`/api/sos/${id}/assign`, { team_id: teamId });
  return res.data;
};

export const updateSOSStatus = async (id, status, failureReason) => {
  const data = { status };
  if (failureReason) data.failure_reason = failureReason;
  const res = await api.put(`/api/sos/${id}/status`, data);
  return res.data;
};
