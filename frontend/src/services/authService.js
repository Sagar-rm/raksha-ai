import { api } from './api';

const TOKEN_KEY = 'raksha_token';
const USER_KEY = 'raksha_user';

export function getToken() {
  if (typeof localStorage === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(TOKEN_KEY, token);
  api.defaults.headers.common['Authorization'] = `Bearer ${token}`;
}

export function removeToken() {
  if (typeof localStorage === 'undefined') return;
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  delete api.defaults.headers.common['Authorization'];
}

export function getUser() {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setUser(user) {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export const authService = {
  async register(data) {
    const res = await api.post('/api/auth/register', data);
    const { access_token, user } = res.data;
    setToken(access_token);
    setUser(user);
    return { access_token, user };
  },
  async login(data) {
    const res = await api.post('/api/auth/login', data);
    const { access_token, user } = res.data;
    setToken(access_token);
    setUser(user);
    return { access_token, user };
  },
  async me() {
    const res = await api.get('/api/auth/me');
    return res.data;
  },
  async updateProfile(data) {
    const res = await api.put('/api/auth/me', data);
    setUser(res.data);
    return res.data;
  },
  async changePassword(data) {
    const res = await api.put('/api/auth/password', data);
    return res.data;
  },
  logout() {
    removeToken();
  },
  async initAuth() {
    const token = getToken();
    if (token) {
      api.defaults.headers.common['Authorization'] = `Bearer ${token}`;
      try {
        const user = await this.me();
        setUser(user);
        return user;
      } catch {
        removeToken();
        return null;
      }
    }
    return null;
  },
};

// Apply stored token on module load
const token = getToken();
if (token) {
  api.defaults.headers.common['Authorization'] = `Bearer ${token}`;
}

export default authService;
