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

export const fetchActiveSOS = async () => {
  const res = await api.get('/api/sos/active');
  return res.data;
};

export const claimSOS = async (id) => {
  const res = await api.put(`/api/sos/${id}/claim`);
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

export const updateTeamStatus = async (teamId, data) => {
  const res = await api.put(`/api/rescue/teams/${teamId}/status`, data);
  return res.data;
};

export const updateSOSStatus = async (id, status, failureReason) => {
  const data = { status };
  if (failureReason) data.failure_reason = failureReason;
  const res = await api.put(`/api/sos/${id}/status`, data);
  return res.data;
};

// SSE connection helpers
export const getResponderQueueEventSource = (token) => {
  const url = `/api/sos/queue/events?token=${encodeURIComponent(token)}`;
  return new EventSource(url);
};

export const getSOSEventSource = (sosId, token) => {
  const url = `/api/sos/${sosId}/events?token=${encodeURIComponent(token)}`;
  return new EventSource(url);
};