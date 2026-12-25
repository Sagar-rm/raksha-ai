import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import useAppStore from '../../store/useAppStore';
import { api } from '../../services/api';
import SOS from './SOS';

vi.mock('../../services/api', () => ({ api: { get: vi.fn(), put: vi.fn() } }));
vi.mock('../../hooks/useSSE', () => ({ useSSE: () => ({ isConnected: false }) }));
vi.mock('../../components/MapView/MapView', () => ({ default: () => null }));

const mount = () => render(<MemoryRouter><SOS /></MemoryRouter>);
const cancelButton = async () => {
  await screen.findByText('SOS Signal Active', {}, { timeout: 3000 });
  return screen.getByRole('button', { name: /Cancel SOS/ });
};
const active = { id: 'sos-51', status: 'acknowledged' };
let history;

beforeEach(() => {
  vi.resetAllMocks();
  useAppStore.setState({ isAuthenticated: true, isAuthLoading: false, activeSOS: null });
  history = [active];
  api.get.mockImplementation(async (url) => {
    if (url === '/api/sos/my') return { data: history };
    if (url === '/api/sos/51/team') return { data: { assigned: false } };
    throw new Error('Unexpected GET ' + url);
  });
});

describe('citizen cancellation', () => {
  it('restores an open incident, prevents repeated requests and waits for confirmation', async () => {
    let finish;
    api.put.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    const view = mount();
    const button = await cancelButton();
    fireEvent.click(button);
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(api.put).toHaveBeenCalledTimes(1);
    expect(api.put).toHaveBeenCalledWith('/api/sos/51/status', { status: 'cancelled', expected_status: 'acknowledged' });
    expect(useAppStore.getState().activeSOS).toEqual(active);

    history = [{ ...active, status: 'cancelled' }];
    finish({ data: { success: true, status: 'cancelled' } });
    await screen.findByText('cancelled');
    expect(useAppStore.getState().activeSOS).toBeNull();
    view.unmount();
    mount();
    await screen.findByText('cancelled');
    expect(screen.queryByText('SOS Signal Active')).not.toBeInTheDocument();
  });

  it('keeps the incident and permits retry after rejection even if refresh also fails', async () => {
    api.put.mockRejectedValueOnce(new Error('Rejected'));
    mount();
    const button = await cancelButton();
    api.get.mockRejectedValueOnce(new Error('Offline'));
    fireEvent.click(button);
    expect(await screen.findByRole('alert')).toHaveTextContent('Cancellation was not confirmed');
    expect(screen.getByText('SOS Signal Active')).toBeVisible();
    expect(useAppStore.getState().activeSOS).toEqual(active);

    history = [{ ...active, status: 'cancelled' }];
    api.put.mockResolvedValueOnce({ data: { success: true, status: 'cancelled' } });
    fireEvent.click(screen.getByRole('button', { name: 'Retry cancellation' }));
    await screen.findByText('cancelled');
    expect(api.put).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('rejects an unexpected 200 body and reconciles a still-open server status', async () => {
    api.put.mockResolvedValueOnce({ data: { success: true, status: 'responding' } });
    mount();
    const button = await cancelButton();
    history = [{ ...active, status: 'responding' }];
    fireEvent.click(button);
    await screen.findByRole('alert');
    await waitFor(() => expect(useAppStore.getState().activeSOS.status).toBe('responding'));
  });

  it('recovers a committed cancellation when the PUT response was lost', async () => {
    api.put.mockRejectedValueOnce(new Error('Timeout'));
    mount();
    const button = await cancelButton();
    history = [{ ...active, status: 'cancelled' }];
    fireEvent.click(button);
    await screen.findByText('cancelled');
    await waitFor(() => expect(screen.queryByText('SOS Signal Active')).not.toBeInTheDocument());
    expect(useAppStore.getState().activeSOS).toBeNull();
  });
});

describe('citizen lifecycle synchronization', () => {
  it('shows the real acknowledgement, assigned team, then confirmed resolution after reload', async () => {
    history = [{ ...active, claimed_by: 7, acknowledged_at: '2026-12-01T12:00:00Z' }];
    const view = mount();
    await screen.findByText(/Acknowledged by responder 7/, {}, { timeout: 3000 });
    history = [{ ...history[0], status: 'responding', assigned_team_id: 3 }];
    api.get.mockResolvedValueOnce({ data: history })
      .mockResolvedValueOnce({ data: { assigned: true, team: { id: 3, name: 'Test Unit', status: 'standby' } } });
    fireEvent.click(screen.getByText('Refresh status'));
    await screen.findByText('Test Unit');
    expect(screen.getByText('Request sos-51 · responding')).toBeVisible();
    history = [{ ...history[0], status: 'resolved' }];
    fireEvent.click(screen.getByText('Refresh status'));
    await screen.findByText('Request sos-51 · Resolution confirmed');
    expect(screen.queryByText(/Cancel SOS/)).toBeNull();
    view.unmount();
    mount();
    await screen.findByText('Request sos-51 · Resolution confirmed');
    expect(screen.getByText('resolved')).toBeVisible();
  });

  it('shows a conflict, refreshes, then retries only on an explicit click with the new state', async () => {
    mount();
    const button = await cancelButton();
    history = [{ ...active, status: 'responding', assigned_team_id: 1 }];
    api.put.mockRejectedValueOnce({ response: { status: 409, data: { detail: 'Incident is now responding.' } } });
    fireEvent.click(button);
    await screen.findByText('Request sos-51 · responding');
    expect(screen.getByRole('alert')).toHaveTextContent('Incident is now responding');
    expect(api.put).toHaveBeenCalledTimes(1);
    history = [{ ...active, status: 'cancelled' }];
    api.put.mockResolvedValueOnce({ data: { success: true, status: 'cancelled' } });
    fireEvent.click(await screen.findByText('Retry cancellation'));
    await screen.findByText('cancelled');
    expect(api.put).toHaveBeenLastCalledWith('/api/sos/51/status', {
      status: 'cancelled', expected_status: 'responding',
    });
  });
});

it('routes from fresh member GPS to the incident, hides stale GPS and ignores late routes', async () => {
  history = [{ ...active, status: 'responding', assigned_team_id: 1, lat: 26.14, lng: 91.74 }];
  let finish;
  let team = { id: 1, name: 'Unit', is_tracking: true, updated_at: new Date().toISOString(),
    lat: 0, lng: 91, accuracy: 10 };
  api.get.mockImplementation(async url => {
    if (url === '/api/sos/my') return { data: history };
    if (url === '/api/sos/51/team') return { data: { team } };
    if (url === '/api/evacuate/route') return new Promise(resolve => { finish = resolve; });
    throw new Error(url);
  });
  mount();
  await screen.findByText(/Team member GPS 0.000000/);
  await screen.findByText(/Calculating route/);
  expect(api.get).toHaveBeenCalledWith('/api/evacuate/route', { params: {
    from_lat: 0, from_lng: 91, to_lat: 26.14, to_lng: 91.74, profile: 'driving',
  } });
  team = { ...team, updated_at: new Date(Date.now() - 301000).toISOString() };
  history = [{ ...history[0] }];
  fireEvent.click(screen.getByText('Refresh status'));
  await screen.findByText(/Stale team location/);
  finish({ data: { source: 'fallback-straight-line', distance_km: 0 } });
  await waitFor(() => expect(screen.queryByText(/Team member GPS|Straight-line estimate/)).toBeNull());
});
