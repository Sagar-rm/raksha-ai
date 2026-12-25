import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import useAppStore from '../../store/useAppStore';
import Admin from './Admin';

vi.mock('../../services/alertService', () => ({
  fetchAlerts: vi.fn(async () => [{ id: 9, location_name: 'Guwahati', disaster_type: 'flood', severity: 'high',
    lat: 26.14, lng: 91.74, onset_time: new Date().toISOString(), source: 'NDMA SACHET', status: 'active' }]),
  createAlert: vi.fn(), updateAlert: vi.fn(), syncOfficialWarnings: vi.fn(),
}));

const setStore = (state) => useAppStore.setState(state, true);

const jsonResponse = (data, { ok = true, status = 200 } = {}) => ({
  ok, status,
  json: async () => data,
});

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.setItem('raksha_token', 'admin-test-token');
  setStore({
    user: { id: 99, name: 'Admin', role: 'admin' },
    isAuthenticated: true,
    isAuthLoading: false,
  });
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  setStore({ user: null, isAuthenticated: false, isAuthLoading: false });
  vi.unstubAllGlobals();
});

const installFetch = (overrides = {}) => {
  const calls = [];
  const fetchMock = vi.fn(async (url, options = {}) => {
    calls.push({ url: String(url), options });
    for (const [fragment, handler] of Object.entries(overrides)) {
      if (String(url).includes(fragment)) return handler(url, options);
    }
    if (String(url).includes('/api/admin/stats')) {
      return jsonResponse({ users: 3, users_by_role: { citizen: 1, responder: 1, admin: 1 }, active_sos: 2, responding_sos: 1, resolved_sos: 0, alerts: 1 });
    }
    if (String(url).includes('/api/admin/users/pending')) {
      return jsonResponse([{ id: 4, name: 'Pending Responder', role: 'responder', is_approved: false, is_active: false }]);
    }
    if (String(url).includes('/api/admin/users')) {
      return jsonResponse([
        { id: 1, name: 'Citizen One', phone: '9000000001', role: 'citizen', is_active: true, is_approved: true },
        { id: 3, name: 'Responder One', phone: '9000000003', role: 'responder', is_active: true, is_approved: true },
      ]);
    }
    if (String(url).includes('/api/admin/audit')) {
      return jsonResponse([{ id: 1, action: 'responder_approve', user_role: 'admin', entity_type: 'user', entity_id: '3', details: 'approved', created_at: new Date().toISOString() }]);
    }
    if (String(url).includes('/api/rescue/teams')) {
      return jsonResponse([{ id: 1, name: 'Team Alpha', agency: 'NDRF', members: 4, status: 'standby', current_task: null, lat: null, lng: null, stale: false }]);
    }
    if (String(url).includes('/api/rescue/responder-teams')) {
      return jsonResponse([{ id: 1, responder_id: 3, team_id: 1, is_active: true }]);
    }
    if (String(url).includes('/api/sos/active')) {
      return jsonResponse([{ id: 'sos-1', emergency_type: 'flood', priority: 1, status: 'responding', claimed_by: 3, lat: 26.14, lng: 91.74, created_at: new Date().toISOString() }]);
    }
    if (String(url).includes('/api/admin/shelters')) {
      return jsonResponse([{ id: 1, name: 'City Shelter', address: 'MG Road', lat: 26.14, lng: 91.74, capacity: 100, occupancy: 10, contact: '1070', status: 'open' }]);
    }
    return jsonResponse({}, { ok: false, status: 404 });
  });
  vi.stubGlobal('fetch', fetchMock);
  return { calls, fetchMock };
};

describe('Admin Console Stage C controls', () => {
  it('loads stats, users, audit and exposes rescue/SOS/shelter tabs', async () => {
    const { calls } = installFetch();
    render(<MemoryRouter><Admin /></MemoryRouter>);
    await waitFor(() => screen.getByText('Admin Console'));
    expect(screen.getByText('Total Users')).toBeInTheDocument();
    expect(screen.getAllByText('Open SOS').length).toBeGreaterThan(0);
    for (const tab of ['overview', 'users', 'pending', 'rescue', 'sos', 'alerts', 'shelters', 'audit']) {
      expect(screen.getByRole('button', { name: tab })).toBeInTheDocument();
    }

    fireEvent.click(screen.getByRole('button', { name: 'rescue' }));
    await waitFor(() => screen.getByText('Team Alpha'));
    expect(screen.getByText(/Responder One → Team Alpha/)).toBeInTheDocument();
    expect(calls.some((c) => c.url.includes('/api/rescue/responder-teams'))).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'sos' }));
    await waitFor(() => screen.getByText('sos-1'));

    fireEvent.click(screen.getByRole('button', { name: 'shelters' }));
    await waitFor(() => screen.getByText('City Shelter'));
    expect(screen.getByLabelText('Shelter status for City Shelter')).toHaveValue('open');

    fireEvent.click(screen.getByRole('button', { name: 'pending' }));
    await waitFor(() => screen.getByText('Pending Responder'));

    fireEvent.click(screen.getByRole('button', { name: 'users' }));
    await waitFor(() => screen.getByText('Citizen One'));
    expect(screen.getAllByText('Active').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('Deactivate').length).toBeGreaterThanOrEqual(2);

    fireEvent.click(screen.getByRole('button', { name: 'alerts' }));
    await waitFor(() => screen.getByRole('button', { name: 'Sync Official Warnings' }));
    expect(screen.getByText(/NDMA SACHET CAP warnings/)).toBeInTheDocument();
    expect(await screen.findByText(/Official warnings are managed/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
  });

  it('surfaces admin API errors instead of showing empty data silently', async () => {
    installFetch({
      '/api/admin/stats': () => jsonResponse({ detail: 'Requires one of roles: admin' }, { ok: false, status: 403 }),
    });
    render(<MemoryRouter><Admin /></MemoryRouter>);
    await waitFor(() => screen.getByText('Requires one of roles: admin'));
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });
});
