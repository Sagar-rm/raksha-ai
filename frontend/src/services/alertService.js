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

/** Admin-only: import current official NDMA SACHET CAP warnings. */
export const syncOfficialWarnings = async (maxItems = 8) => {
  const res = await api.post('/api/alerts/official/sync', null, {
    params: { max_items: maxItems },
    timeout: 90000,
  });
  return res.data;
};
