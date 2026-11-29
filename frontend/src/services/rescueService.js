import { api } from './api';

export const fetchTeams = async () => {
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

export const acknowledgeSOS = async (id) => {
  const res = await api.put(`/api/sos/${id}/acknowledge`);
  return res.data;
};

export const assignSOS = async (id, teamId) => {
  const res = await api.put(`/api/sos/${id}/assign`, null, { params: { team_id: teamId } });
  return res.data;
};

export const updateTeamStatus = async (teamId, data) => {
  const res = await api.put(`/api/rescue/teams/${teamId}/status`, data);
  return res.data;
};

export const updateSOSStatus = async (id, status) => {
  const res = await api.put(`/api/sos/${id}/status`, null, { params: { status } });
  return res.data;
};
