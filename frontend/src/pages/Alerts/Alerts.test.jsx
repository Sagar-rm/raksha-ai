import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import useAppStore from '../../store/useAppStore';
import Alerts from './Alerts';

vi.mock('../../services/api', () => ({
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));

import { api } from '../../services/api';

const setStore = (state) => useAppStore.setState(state, true);

beforeEach(() => {
  vi.clearAllMocks();
  setStore({
    user: { id: 1, role: 'citizen' },
    isAuthenticated: true,
    userLocation: { lat: 26.14, lng: 91.74 },
  });
});

describe('Alerts page normalization and honest AI report errors', () => {
  it('normalizes backend alert fields and renders active alert metadata', async () => {
    api.get.mockResolvedValueOnce({
      data: [{
        id: 5, location_name: 'Guwahati', disaster_type: 'Flood', severity: 'HIGH',
        onset_time: new Date().toISOString(), source: 'admin', description: 'River above warning level',
      }],
    });
    render(<MemoryRouter><Alerts /></MemoryRouter>);
    await waitFor(() => screen.getAllByText('Guwahati').length > 0);
    expect(screen.getByText('high')).toBeInTheDocument();
    expect(screen.getByText('flood')).toBeInTheDocument();
    expect(screen.queryByText('demo')).not.toBeInTheDocument();
  });

  it('shows the backend provider error when the AI report is unavailable', async () => {
    api.get.mockResolvedValueOnce({
      data: [{
        id: 5, location_name: 'Guwahati', disaster_type: 'flood', severity: 'high',
        onset_time: new Date().toISOString(), source: 'admin',
      }],
    });
    api.get.mockRejectedValueOnce({
      response: { status: 503, data: { detail: 'AI provider is not configured.' } },
    });
    render(<MemoryRouter><Alerts /></MemoryRouter>);
    await waitFor(() => screen.getAllByText('Guwahati').length > 0);
    fireEvent.click(screen.getAllByText('Guwahati')[0]);
    await waitFor(() => expect(screen.getByText('AI provider is not configured.')).toBeInTheDocument());
  });
});
