import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import useAppStore from '../../store/useAppStore';
import Rescue from './Rescue';

// Mock all rescue-service API calls so the component never hits the network.
vi.mock('../../services/rescueService', () => ({
  fetchTeams: vi.fn(() => Promise.resolve([])),
  fetchStats: vi.fn(() => Promise.resolve({})),
  fetchActiveSOS: vi.fn(() => Promise.resolve([])),
  fetchResponderHistory: vi.fn(() => Promise.resolve([])),
  claimSOS: vi.fn(() => Promise.resolve({})),
  acknowledgeSOS: vi.fn(() => Promise.resolve({})),
  assignSOS: vi.fn(() => Promise.resolve({})),
  updateSOSStatus: vi.fn(() => Promise.resolve({})),
  updateTeamStatus: vi.fn(() => Promise.resolve({})),
  updateResponderLocation: vi.fn(() => Promise.resolve({})),
  stopResponderTracking: vi.fn(() => Promise.resolve({})),
  getResponderLocation: vi.fn(() =>
    Promise.resolve({ lat: null, lng: null, accuracy: null, updated_at: null, is_tracking: false }),
  ),
  getTeamLocations: vi.fn(() => Promise.resolve([])),
  getRescueRoute: vi.fn(() =>
    Promise.resolve({ source: 'osrm', distance_km: 2, walking_time_min: 25, path: [], warning: null }),
  ),
}));

// Mock MapView to avoid Leaflet/DOM canvas dependencies in jsdom.
vi.mock('../../components/MapView/MapView', () => ({
  default: function MockMapView() {
    return null;
  },
}));

import {
  fetchTeams,
  fetchStats,
  fetchActiveSOS,
  claimSOS,
  fetchResponderHistory,
  getResponderLocation,
  getTeamLocations,
  updateResponderLocation,
  stopResponderTracking,
} from '../../services/rescueService';

const setStore = (state) => useAppStore.setState(state, true);

beforeEach(() => {
  vi.clearAllMocks();
  // Authenticated responder, not tracking initially.
  setStore({
    user: { id: 7, name: 'Resp User', role: 'responder' },
    isAuthenticated: true,
    isAuthLoading: false,
  });
});

afterEach(() => {
  cleanup();
  setStore({ user: null, isAuthenticated: false, isAuthLoading: false });
});

const baseResponses = () => {
  fetchTeams.mockResolvedValue([]);
  fetchStats.mockResolvedValue({});
  fetchActiveSOS.mockResolvedValue([]);
  getTeamLocations.mockResolvedValue([]);
};

describe('Rescue page (Phase 08 TDZ regression)', () => {
  it('mounts without crashing and shows GPS start/stop controls', async () => {
    baseResponses();
    getResponderLocation.mockResolvedValue({
      lat: null,
      lng: null,
      accuracy: null,
      updated_at: null,
      is_tracking: false,
    });

    render(
      <BrowserRouter>
        <Rescue />
      </BrowserRouter>,
    );

    // Component mounts and renders its shell without a TDZ ReferenceError.
    await waitFor(() => screen.getByText('Operations Console'), { timeout: 5000 });

    // GPS controls present.
    expect(screen.getByText('Start Tracking')).toBeInTheDocument();
    expect(screen.queryByText('Stop Tracking')).not.toBeInTheDocument();

    // No backend tracking call yet.
    expect(updateResponderLocation).not.toHaveBeenCalled();
    expect(stopResponderTracking).not.toHaveBeenCalled();
  });

  it('starts tracking on button click and persists location to backend', async () => {
    baseResponses();
    getResponderLocation.mockResolvedValue({
      lat: null,
      lng: null,
      accuracy: null,
      updated_at: null,
      is_tracking: false,
    });
    updateResponderLocation.mockResolvedValue({
      lat: 26.1445,
      lng: 91.7362,
      accuracy: 10,
      updated_at: new Date().toISOString(),
      is_tracking: true,
    });

    render(
      <BrowserRouter>
        <Rescue />
      </BrowserRouter>,
    );

    await waitFor(() => screen.getByText('Start Tracking'), { timeout: 5000 });

    fireEvent.click(screen.getByText('Start Tracking'));

    // watchPosition invoked by startTracking.
    expect(navigator.geolocation.watchPosition).toHaveBeenCalled();

    // After tracking starts, Stop Tracking replaces Start Tracking.
    await waitFor(() => screen.getByText('Stop Tracking'), { timeout: 5000 });
    expect(screen.queryByText('Start Tracking')).not.toBeInTheDocument();

    expect(updateResponderLocation).toHaveBeenCalledWith(expect.objectContaining({
      lat: 26.1445, lng: 91.7362, accuracy: 10, start: true,
    }));
  }, 15000);

  it('stops tracking on button click and clears the watcher', async () => {
    baseResponses();
    // Backend reports tracking already on.
    getResponderLocation.mockResolvedValue({
      lat: 26.1445,
      lng: 91.7362,
      accuracy: 10,
      updated_at: new Date().toISOString(),
      is_tracking: true,
    });
    stopResponderTracking.mockResolvedValue({});

    render(
      <BrowserRouter>
        <Rescue />
      </BrowserRouter>,
    );

    await waitFor(() => screen.getByText('Stop Tracking'), { timeout: 5000 });

    fireEvent.click(screen.getByText('Stop Tracking'));

    // A previous backend session permits stop, never silent local re-consent.
    expect(navigator.geolocation.watchPosition).not.toHaveBeenCalled();
    expect(stopResponderTracking).toHaveBeenCalled();

    await waitFor(() => screen.getByText('Start Tracking'), { timeout: 5000 });
  });
});

describe('responder incident synchronization', () => {
  const row = { id: 'sos-73', status: 'active', created_at: '2026-12-01T12:00:00Z' };
  const mine = { ...row, status: 'acknowledged', claimed_by: 7 };
  const responding = { ...mine, status: 'responding', assigned_team_id: 1 };
  const count = label => screen.getByText(label, { selector: '.stat-label' }).previousElementSibling.textContent;

  beforeEach(() => {
    baseResponses();
    getResponderLocation.mockResolvedValue({ is_tracking: false });
    fetchTeams.mockResolvedValue([
      { id: 1, name: 'Busy', status: 'active' },
      { id: 2, name: 'Available', status: 'standby' },
      { id: 3, name: 'Offline', status: 'off-duty' },
    ]);
  });

  async function open(incidents) {
    fetchActiveSOS.mockResolvedValue(incidents);
    render(<BrowserRouter><Rescue /></BrowserRouter>);
    fireEvent.click(await screen.findByText('SOS #sos-73', {}, { timeout: 4000 }));
  }

  it('counts each open row once and offers only available teams to its claimant', async () => {
    await open([mine, { ...responding, id: 'sos-74' }, { ...row, id: 'sos-75' }]);
    expect(count('Open SOS')).toBe('3');
    expect(count('Awaiting claim')).toBe('1');
    expect(count('Acknowledged')).toBe('1');
    expect(count('Responding')).toBe('1');
    expect(screen.getByText('Claimed by you')).toBeVisible();
    const select = screen.getByLabelText('Assign Rescue Team');
    expect(Array.from(select.options, option => option.value)).toEqual(['', '2']);
    expect(screen.queryByText('Claim & Acknowledge Incident')).toBeNull();
  });

  it('refreshes a lost claim and removes actions when another responder owns it', async () => {
    await open([row]);
    claimSOS.mockRejectedValueOnce({ response: { status: 409, data: { detail: { message: 'Already claimed elsewhere' } } } });
    fetchActiveSOS.mockResolvedValue([{ ...mine, claimed_by: 12 }]);
    fireEvent.click(screen.getByText('Claim & Acknowledge Incident'));
    await screen.findByText('Claimed by responder 12');
    expect(screen.getByRole('alert')).toHaveTextContent('Already claimed elsewhere');
    expect(screen.queryByText('Mark Resolved')).toBeNull();
    expect(screen.queryByLabelText('Assign Rescue Team')).toBeNull();
    expect(screen.queryByText('Claim & Acknowledge')).toBeNull();
  });

  it('updates the selected incident on refresh and keeps closed records in read-only history', async () => {
    await open([mine]);
    fetchActiveSOS.mockResolvedValue([responding]);
    fireEvent.click(screen.getByText('Refresh'));
    await screen.findByText('Assigned Team');
    expect(screen.queryByLabelText('Assign Rescue Team')).toBeNull();
    expect(screen.getByText('Mark Resolved')).toBeEnabled();
    fetchActiveSOS.mockResolvedValue([]);
    fetchStats.mockResolvedValue({ resolved_sos: 1 });
    fetchResponderHistory.mockResolvedValue([{ ...responding, status: 'resolved' }]);
    fireEvent.click(screen.getByText('Refresh'));
    await screen.findByText('No open incidents');
    expect(count('Resolved')).toBe('1');
    fireEvent.click(screen.getByText('History'));
    expect(await screen.findByRole('article')).toHaveTextContent('Resolved');
    expect(screen.queryByText('Mark Resolved')).toBeNull();
    expect(fetchResponderHistory).toHaveBeenCalledWith(expect.objectContaining({ closed_only: true }));
  });

  it('does not present a failed refresh as zero incidents or enable stale writes', async () => {
    await open([row]);
    fetchActiveSOS.mockRejectedValueOnce(new Error('offline'));
    fireEvent.click(screen.getByText('Refresh'));
    await screen.findByText(/Queue refresh failed/);
    expect(screen.getByText('Claim & Acknowledge Incident')).toBeDisabled();
    expect(count('Open SOS')).toBe('—');
    expect(screen.queryByText('No open incidents')).toBeNull();
  });
});

describe('GPS consent and cleanup', () => {
  beforeEach(() => {
    baseResponses();
    getResponderLocation.mockResolvedValue({ is_tracking: false });
    stopResponderTracking.mockResolvedValue({ is_tracking: false });
  });

  it.each([[1, /access denied/], [2, /information is unavailable/], [3, /timed out/]])(
    'clears watch after error %s and permits retry', async (code, warning) => {
      navigator.geolocation.watchPosition.mockImplementationOnce((_, fail) => {
        fail({ code });
        return 0;
      });
      render(<BrowserRouter><Rescue /></BrowserRouter>);
      fireEvent.click(await screen.findByText('Start Tracking'));
      expect(await screen.findByText(warning)).toBeVisible();
      expect(screen.getByText('Start Tracking')).toBeEnabled();
      expect(navigator.geolocation.clearWatch).toHaveBeenCalledWith(0);
      expect(updateResponderLocation).not.toHaveBeenCalled();
    });

  it('permits stop before first fix and ignores late callbacks', async () => {
    let success;
    navigator.geolocation.watchPosition.mockImplementationOnce(cb => { success = cb; return 81; });
    render(<BrowserRouter><Rescue /></BrowserRouter>);
    fireEvent.click(await screen.findByText('Start Tracking'));
    expect(screen.getByText('Waiting for GPS')).toBeVisible();
    fireEvent.click(screen.getByText('Stop Tracking'));
    success({ coords: { latitude: 0, longitude: 0, accuracy: 8 } });
    expect(navigator.geolocation.clearWatch).toHaveBeenCalledWith(81);
    expect(updateResponderLocation).not.toHaveBeenCalled();
    expect(screen.getByText('Tracking off')).toBeVisible();
  });

  it('keeps a watch through a transient signal loss but stops on permission revocation', async () => {
    let fail;
    navigator.geolocation.watchPosition.mockImplementationOnce((success, error) => {
      fail = error;
      success({ coords: { latitude: 0, longitude: 0, accuracy: 8 } });
      return 82;
    });
    updateResponderLocation.mockResolvedValueOnce({ is_tracking: true, updated_at: new Date().toISOString() });
    render(<BrowserRouter><Rescue /></BrowserRouter>);
    fireEvent.click(await screen.findByText('Start Tracking'));
    await screen.findByText('Tracking Live');
    act(() => fail({ code: 2 }));
    expect(screen.getByText(/GPS interrupted/)).toBeVisible();
    expect(navigator.geolocation.clearWatch).not.toHaveBeenCalled();
    await act(async () => fail({ code: 1 }));
    expect(navigator.geolocation.clearWatch).toHaveBeenCalledWith(82);
    expect(stopResponderTracking).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Start Tracking')).toBeEnabled();
  });

  it('shows upload failure instead of claiming live sharing', async () => {
    updateResponderLocation.mockRejectedValueOnce(new Error('offline'));
    render(<BrowserRouter><Rescue /></BrowserRouter>);
    fireEvent.click(await screen.findByText('Start Tracking'));
    expect(await screen.findByText(/GPS upload failed/)).toBeVisible();
    expect(screen.queryByText('Tracking Live')).toBeNull();
    fireEvent.click(screen.getByText('Stop Tracking'));
    await waitFor(() => expect(screen.getByText('Start Tracking')).toBeEnabled());
  });
});
