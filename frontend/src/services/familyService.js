import { api } from './api';

export const fetchFamilyGroup = async (groupId) => {
  const res = await api.get(`/api/family/group/${groupId}`);
  return res.data;
};

export const fetchMyFamily = async () => {
  const res = await api.get('/api/family/my');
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

export const transferOwnership = async (groupId, newOwnerUserId) => {
  const res = await api.post(`/api/family/group/${groupId}/transfer-ownership`, {
    new_owner_user_id: newOwnerUserId,
  });
  return res.data;
};

export const deleteFamilyGroup = async (groupId) => {
  const res = await api.delete(`/api/family/group/${groupId}`);
  return res.data;
};

export const fetchMessages = async (groupId, { limit = 50, offset = 0 } = {}) => {
  const res = await api.get(`/api/family/group/${groupId}/messages`, {
    params: { limit, offset },
  });
  return res.data;
};

export const sendMessage = async (groupId, message) => {
  const res = await api.post(`/api/family/group/${groupId}/messages`, { message });
  return res.data;
};
