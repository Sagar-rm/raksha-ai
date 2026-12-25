import axios from 'axios';
import { getToken } from './authService';
import { getApiBase } from '../utils/apiBase';

export const api = axios.create({
  baseURL: getApiBase(),
  timeout: 15000,
});

// Single, shared request interceptor that attaches the auth token to
// every request to our own backend. Tokens are never sent to external
// third-party services because this client is only used for Raksha APIs.
api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export default api;
