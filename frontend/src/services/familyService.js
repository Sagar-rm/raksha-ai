import { api } from './api';

export const fetchFamilyGroup = async (groupId) => {
  const res = await api.get(`/api/family/group/${groupId}`);
  return res.data;
};

export const createFamilyGroup = async (data) => {
  const res = await api.post('/api/family/group', data);
  return res.data;
};

export const joinFamilyGroup = async (data) => {
  const res = await api.post('/api/family/join', data);
  return res.data;
};

export const leaveFamilyGroup = async (groupId) => {
  const res = await api.post(`/api/family/group/${groupId}/leave`);
  return res.data;
};

export const removeFamilyMember = async (groupId, memberId) => {
  const res = await api.delete(`/api/family/group/${groupId}/member/${memberId}`);
  return res.data;
};

export const submitCheckIn = async (data) => {
  const res = await api.post('/api/family/checkin', data);
  return res.data;
};
