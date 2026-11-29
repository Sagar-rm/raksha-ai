import { api } from './api';

export const fetchPreferences = async () => {
  const res = await api.get('/api/notifications/preferences');
  return res.data;
};

export const updatePreferences = async (data) => {
  const res = await api.put('/api/notifications/preferences', data);
  return res.data;
};

export const fetchNotifications = async (params = {}) => {
  const res = await api.get('/api/notifications/', { params });
  return res.data;
};

export const fetchProviderStatus = async () => {
  const res = await api.get('/api/notifications/provider-status');
  return res.data;
};

export const sendSMS = async (data) => {
  const res = await api.post('/api/notifications/send-sms', data);
  return res.data;
};

export const sendPush = async (data) => {
  const res = await api.post('/api/notifications/send-push', data);
  return res.data;
};
