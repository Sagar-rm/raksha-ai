import { api } from './api';

export const fetchAlerts = async (params = {}) => {
  const res = await api.get('/api/alerts', { params });
  return res.data;
};

export const fetchAlertDetail = async (alertId) => {
  const res = await api.get(`/api/alerts/${alertId}`);
  return res.data;
};

export const createAlert = async (data) => {
  const res = await api.post('/api/alerts', data);
  return res.data;
};

export const updateAlert = async (alertId, data) => {
  const res = await api.put(`/api/alerts/${alertId}`, data);
  return res.data;
};

export const deleteAlert = async (alertId) => {
  const res = await api.delete(`/api/alerts/${alertId}`);
  return res.data;
};

export const fetchAIReport = async (alertId) => {
  const res = await api.get(`/api/ai/report/${alertId}`);
  return res.data;
};
