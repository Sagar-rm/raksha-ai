import { describe, it, expect, vi, beforeEach } from 'vitest';
import useAppStore from '../store/useAppStore';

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

describe('Store auth state', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    apiInstance.defaults.headers.common = {};
    const store = useAppStore.getState();
    store.setUser(null);
    store.setAuthLoading(false);
    store.setSyncStatus('synced');
    store.setPendingActions(0);
  });

  it('setUser and login toggle isAuthenticated', () => {
    const { setUser, login, logout, setAuthLoading } = useAppStore.getState();
    setAuthLoading(true);
    expect(useAppStore.getState().isAuthLoading).toBe(true);
    setAuthLoading(false);
    expect(useAppStore.getState().isAuthLoading).toBe(false);

    setUser({ id: 1, name: 'A', role: 'citizen' });
    expect(useAppStore.getState().isAuthenticated).toBe(true);
    expect(useAppStore.getState().user.role).toBe('citizen');

    login({ id: 2, name: 'B', role: 'responder' });
    expect(useAppStore.getState().user.role).toBe('responder');

    logout();
    expect(useAppStore.getState().isAuthenticated).toBe(false);
    expect(useAppStore.getState().user).toBeNull();
  });
});

describe('Shelter API integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('fetchNearbyShelters returns data from backend', async () => {
    const { fetchNearbyShelters } = await import('../services/shelterService');
    const fake = [{ id: 1, name: 'Kendriya Vidyalaya Shelter', distance_km: 0.7 }];
    apiInstance.get.mockResolvedValueOnce({ data: fake });
    const res = await fetchNearbyShelters(26.14, 91.74);
    expect(res).toEqual(fake);
    expect(apiInstance.get).toHaveBeenCalledWith('/api/evacuate/shelters', { params: { lat: 26.14, lng: 91.74 } });
  });

  it('fetchNearbyShelters propagates errors', async () => {
    const { fetchNearbyShelters } = await import('../services/shelterService');
    apiInstance.get.mockRejectedValueOnce(new Error('Network down'));
    await expect(fetchNearbyShelters(26.14, 91.74)).rejects.toThrow('Network down');
  });
});

describe('Alert API integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('fetchAlerts returns data from backend', async () => {
    const { fetchAlerts } = await import('../services/alertService');
    const fake = [{ id: 1, disaster_type: 'flood', severity: 'critical', source: 'demo' }];
    apiInstance.get.mockResolvedValueOnce({ data: fake });
    const res = await fetchAlerts({ include_inactive: 'false' });
    expect(res).toEqual(fake);
    expect(apiInstance.get).toHaveBeenCalledWith('/api/alerts', { params: { include_inactive: 'false' } });
  });

  it('fetchAIReport calls correct endpoint', async () => {
    const { fetchAIReport } = await import('../services/alertService');
    apiInstance.get.mockResolvedValueOnce({ data: { report: 'All clear', confidence: 0.9 } });
    const res = await fetchAIReport('5');
    expect(res.report).toBe('All clear');
    expect(apiInstance.get).toHaveBeenCalledWith('/api/ai/report/5');
  });
});
