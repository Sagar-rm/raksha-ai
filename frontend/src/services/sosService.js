import { api } from './api';

// Wire responses/display use sos-N. FastAPI path parameters require positive integers.
export function sosPath(id) {
  const digits = typeof id === 'string' ? /^(?:sos-)?([1-9][0-9]*)$/.exec(id)?.[1] : null;
  const value = typeof id === 'number' ? id : Number(digits);
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new TypeError('Invalid SOS identifier');
  }
  return `/api/sos/${value}`;
}

export const fetchSOSDetails = async (id) => {
  const res = await api.get(sosPath(id));
  return res.data;
};

export const sendSOS = async (data) => {
  const res = await api.post('/api/sos', data);
  return res.data;
};

export const updateSOSLocation = async (id, data) => {
  const res = await api.put(`${sosPath(id)}/location`, data);
  return res.data;
};

export const isOpenSOS = (incident) => ['active', 'acknowledged', 'responding'].includes(incident.status);

export const cancelSOS = (id, expectedStatus) => updateSOSStatus(id, 'cancelled', undefined, expectedStatus);

export const fetchActiveSOS = async () => {
  const res = await api.get('/api/sos/active');
  return res.data;
};

export const fetchMySOS = async () => {
  const res = await api.get('/api/sos/my');
  return res.data;
};

export const fetchSOSTeam = async (id) => {
  const res = await api.get(`${sosPath(id)}/team`);
  return res.data;
};

export const claimSOS = async (id) => {
  const res = await api.put(`${sosPath(id)}/claim`);
  return res.data;
};

export const acknowledgeSOS = async (id) => {
  const res = await api.put(`${sosPath(id)}/acknowledge`);
  return res.data;
};

export const assignSOS = async (id, teamId) => {
  const res = await api.put(`${sosPath(id)}/assign`, { team_id: teamId });
  return res.data;
};

export const updateSOSStatus = async (id, status, failureReason, expectedStatus) => {
  const data = { status };
  if (expectedStatus) data.expected_status = expectedStatus;
  if (failureReason) data.failure_reason = failureReason;
  const res = await api.put(`${sosPath(id)}/status`, data);
  return res.data;
};
