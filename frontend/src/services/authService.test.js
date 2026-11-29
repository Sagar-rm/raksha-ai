import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { authService } from '../services/authService';

// Function declaration is hoisted, so it is available inside the vi.mock factory.
function getSharedAxiosInstance() {
  if (!globalThis.__RAKSHA_API_INSTANCE__) {
    globalThis.__RAKSHA_API_INSTANCE__ = {
      get: vi.fn(),
      post: vi.fn(),
      put: vi.fn(),
      delete: vi.fn(),
      defaults: { headers: { common: {} } },
      interceptors: { request: { use: vi.fn(), eject: vi.fn() } },
    };
  }
  return globalThis.__RAKSHA_API_INSTANCE__;
}

vi.mock('axios', () => ({
  default: {
    create: vi.fn(getSharedAxiosInstance),
  },
}));

const apiInstance = globalThis.__RAKSHA_API_INSTANCE__;
describe('authService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    apiInstance.defaults.headers.common = {};
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('register stores token and user on success', async () => {
    apiInstance.post.mockResolvedValueOnce({
      data: { access_token: 'tok123', user: { id: 1, name: 'A', role: 'citizen' } },
    });
    const res = await authService.register({ name: 'A', email: 'a@b.com', password: 'pw123' });
    expect(res.access_token).toBe('tok123');
    expect(localStorage.getItem('raksha_token')).toBe('tok123');
    expect(localStorage.getItem('raksha_user')).toContain('citizen');
  });

  it('login applies authorization header', async () => {
    apiInstance.post.mockResolvedValueOnce({
      data: { access_token: 'tokABC', user: { id: 2, name: 'B', role: 'responder' } },
    });
    const res = await authService.login({ email: 'b@b.com', password: 'pw123' });
    expect(res.access_token).toBe('tokABC');
    expect(apiInstance.defaults.headers.common['Authorization']).toBe('Bearer tokABC');
  });

  it('logout clears token and header', async () => {
    apiInstance.post.mockResolvedValueOnce({
      data: { access_token: 'tokXYZ', user: { id: 3, name: 'C', role: 'citizen' } },
    });
    await authService.login({ email: 'c@b.com', password: 'pw123' });
    expect(localStorage.getItem('raksha_token')).toBe('tokXYZ');
    authService.logout();
    expect(localStorage.getItem('raksha_token')).toBeNull();
    expect(localStorage.getItem('raksha_user')).toBeNull();
    expect(apiInstance.defaults.headers.common['Authorization']).toBeUndefined();
  });

  it('initAuth returns null when no token', async () => {
    const user = await authService.initAuth();
    expect(user).toBeNull();
  });
});
