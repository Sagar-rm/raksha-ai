import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Evacuate from './Evacuate';

vi.mock('../../components/MapView/MapView', () => ({
  default: function MockMapView({ markers = [], evacuationRoute }) {
    return (
      <div data-testid="mock-map">
        <span data-testid="map-marker-count">{markers.length}</span>
        <span data-testid="map-route-points">{evacuationRoute?.length || 0}</span>
      </div>
    );
  },
}));

vi.mock('../../components/LocationPicker', () => ({
  default: function MockLocationPicker({ onChange }) {
    return (
      <button
        type="button"
        onClick={() => onChange({ lat: 26.14, lng: 91.74, source: 'gps', confirmedAt: new Date().toISOString() })}
      >
        Confirm test location
      </button>
    );
  },
}));

vi.mock('../../services/shelterService', () => ({
  fetchNearbyShelters: vi.fn(),
}));

vi.mock('../../services/alertService', () => ({
  fetchAlerts: vi.fn(),
}));

vi.mock('../../services/aiService', () => ({
  getEvacuationRoute: vi.fn(),
}));

import { fetchNearbyShelters } from '../../services/shelterService';
import { fetchAlerts } from '../../services/alertService';
import { getEvacuationRoute } from '../../services/aiService';

beforeEach(() => {
  vi.clearAllMocks();
  fetchNearbyShelters.mockResolvedValue([
    { id: 7, name: 'Kendriya Vidyalaya Shelter', address: 'Guwahati', lat: 26.15, lng: 91.75, distance_km: 1.2, occupancy: 10, capacity: 100 },
  ]);
  fetchAlerts.mockResolvedValue([
    {
      id: 5,
      disaster_type: 'flood',
      severity: 'critical',
      location_name: 'Guwahati',
      lat: 26.14,
      lng: 91.74,
      source: 'NDMA SACHET',
      expires_at: new Date(Date.now() + 3600000).toISOString(),
    },
  ]);
  getEvacuationRoute.mockResolvedValue({
    id: 'route-1',
    source: 'osrm',
    distance_km: 1.2,
    duration_min: 4,
    path: [[26.14, 91.74], [26.15, 91.75]],
    status: 'unknown',
    destination: 'Kendriya Vidyalaya Shelter',
    destination_id: 7,
    warnings: ['Verify road conditions with local authorities before evacuating'],
  });
});

const renderPage = () => render(<MemoryRouter><Evacuate /></MemoryRouter>);

describe('Evacuation advisories and routing', () => {
  it('uses nearby active alerts for the advisory and route disaster type', async () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm test location' }));

    await waitFor(() => expect(screen.getByText(/Critical alert near you/)).toBeInTheDocument());
    expect(screen.getByText(/Raksha does not issue official evacuation orders/)).toBeInTheDocument();
    expect(screen.getByText(/NDMA SACHET/)).toBeInTheDocument();
    expect(fetchAlerts).toHaveBeenCalledWith(expect.objectContaining({
      nearby_only: 'true', radius_km: 200, user_lat: 26.14, user_lng: 91.74,
    }));
    expect(screen.getByTestId('map-marker-count')).toHaveTextContent('1');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Find Evacuation Route' })).not.toBeDisabled());

    fireEvent.click(screen.getByRole('button', { name: 'Find Evacuation Route' }));
    await waitFor(() => expect(screen.getByText(/Route Details/)).toBeInTheDocument());
    expect(getEvacuationRoute).toHaveBeenCalledWith(26.14, 91.74, 'flood', 'driving', 7);
    expect(screen.getByText(/OSRM Routing/)).toBeInTheDocument();
  });

  it('shows an honest empty state when no nearby alerts are recorded', async () => {
    fetchAlerts.mockResolvedValueOnce([]);
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm test location' }));
    await waitFor(() =>
      expect(screen.getByText(/No active administrator or official alerts are recorded within 200 km/)).toBeInTheDocument(),
    );
    expect(screen.getByText(/This does not mean conditions are safe/)).toBeInTheDocument();
  });

  it('shows a route error when the road-routing provider fails', async () => {
    getEvacuationRoute.mockRejectedValueOnce({ response: { data: { detail: 'Road routing is currently unavailable.' } } });
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm test location' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Find Evacuation Route' })).not.toBeDisabled());
    fireEvent.click(screen.getByRole('button', { name: 'Find Evacuation Route' }));
    await waitFor(() => expect(screen.getByText('Road routing is currently unavailable.')).toBeInTheDocument());
    expect(screen.queryByText(/Route Details/)).not.toBeInTheDocument();
  });
});
