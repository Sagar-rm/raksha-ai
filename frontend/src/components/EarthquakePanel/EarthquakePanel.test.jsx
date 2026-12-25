import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import EarthquakePanel from './EarthquakePanel';

vi.mock('../../services/disasterService', () => ({
  fetchEarthquakes: vi.fn(),
}));

import { fetchEarthquakes } from '../../services/disasterService';

const event = {
  id: 'us7000u8c3',
  magnitude: 5.0,
  location: '17 km NNE of Dharamsala, India',
  lat: 32.3667,
  lng: 76.39,
  depth_km: 10.0,
  time: '2026-06-15T10:30:00+00:00',
  url: 'https://earthquake.usgs.gov/earthquakes/eventpage/us7000u8c3',
  distance_km: 425.0,
};

const payload = {
  events: [event],
  count: 1,
  source: 'USGS',
  provider: 'USGS Earthquake Hazards Program',
  data_source: 'usgs',
  status: 'available',
  available: true,
  cached: false,
  stale: false,
  window: 'last_24_hours',
  last_fetched_at: '2026-06-15T11:00:00+00:00',
  query: { lat: 28.61, lng: 77.21, radius_km: 1000 },
};

describe('EarthquakePanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows a loading state while fetching', () => {
    fetchEarthquakes.mockReturnValue(new Promise(() => {}));
    render(<EarthquakePanel lat={28.61} lng={77.21} refreshMs={0} />);
    expect(screen.getByTestId('earthquake-loading')).toBeInTheDocument();
    expect(screen.getByText(/Loading earthquake data/)).toBeInTheDocument();
  });

  it('displays reported event magnitude, location, depth, distance, time, source and link', async () => {
    fetchEarthquakes.mockResolvedValueOnce(payload);
    render(<EarthquakePanel lat={28.61} lng={77.21} refreshMs={0} />);

    await waitFor(() =>
      expect(screen.getByText('17 km NNE of Dharamsala, India')).toBeInTheDocument(),
    );
    expect(fetchEarthquakes).toHaveBeenCalledWith(28.61, 77.21);
    expect(screen.getByText('M 5.0')).toBeInTheDocument();
    expect(screen.getByText(/Depth 10 km/)).toBeInTheDocument();
    expect(screen.getByText(/425 km from your location/)).toBeInTheDocument();
    expect(screen.getByTestId('earthquake-time').textContent).toMatch(/2026/);
    expect(screen.getByTestId('earthquake-source-badge')).toHaveTextContent('USGS · live');
    expect(screen.getByText(/Source: USGS/).textContent).toMatch(/2026/);
    expect(screen.getByText(/not official emergency warnings/)).toBeInTheDocument();
    const link = screen.getByRole('link', { name: /USGS event/ });
    expect(link).toHaveAttribute('href', event.url);
    expect(link).toHaveAttribute('target', '_blank');
  });

  it('shows an explicit empty state and does not claim the area is safe', async () => {
    fetchEarthquakes.mockResolvedValueOnce({
      ...payload,
      events: [],
      count: 0,
      status: 'no_events',
    });
    render(<EarthquakePanel lat={28.61} lng={77.21} refreshMs={0} />);

    await waitFor(() => expect(screen.getByTestId('earthquake-empty')).toBeInTheDocument());
    expect(screen.getByText(/No reported earthquakes/)).toBeInTheDocument();
    expect(screen.getByText(/does not mean the area is safe/)).toBeInTheDocument();
    expect(screen.queryByTestId('earthquake-item')).not.toBeInTheDocument();
    expect(screen.getByTestId('earthquake-source-badge')).toHaveTextContent('USGS · live');
  });

  it('labels stale cached data when live refresh fails', async () => {
    fetchEarthquakes.mockResolvedValueOnce({
      ...payload,
      stale: true,
      cached: true,
      status: 'stale',
      stale_reason: 'USGS request timed out after 15s',
    });
    render(<EarthquakePanel lat={28.61} lng={77.21} refreshMs={0} />);

    await waitFor(() =>
      expect(screen.getByTestId('earthquake-stale-notice')).toBeInTheDocument(),
    );
    expect(screen.getByText(/Showing cached USGS data/)).toBeInTheDocument();
    expect(screen.getByText(/timed out/)).toBeInTheDocument();
    expect(screen.getByTestId('earthquake-source-badge')).toHaveTextContent('USGS · stale');
    // Cached events remain visible and labeled as stale, never as live.
    expect(screen.getByText('17 km NNE of Dharamsala, India')).toBeInTheDocument();
  });

  it('shows an unavailable state with retry and no fake events', async () => {
    fetchEarthquakes.mockRejectedValueOnce({
      response: { data: { detail: 'USGS API returned HTTP 502' } },
    });
    render(<EarthquakePanel lat={28.61} lng={77.21} refreshMs={0} />);

    await waitFor(() => expect(screen.getByTestId('earthquake-error')).toBeInTheDocument());
    expect(screen.getByText('Earthquake data unavailable')).toBeInTheDocument();
    expect(screen.getByText('USGS API returned HTTP 502')).toBeInTheDocument();
    expect(screen.queryByTestId('earthquake-item')).not.toBeInTheDocument();

    fetchEarthquakes.mockResolvedValueOnce(payload);
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() =>
      expect(screen.getByText('17 km NNE of Dharamsala, India')).toBeInTheDocument(),
    );
    expect(fetchEarthquakes).toHaveBeenCalledTimes(2);
  });

  it('refetches with the new location and updates distance', async () => {
    fetchEarthquakes.mockResolvedValueOnce(payload);
    const { rerender } = render(
      <EarthquakePanel lat={28.61} lng={77.21} refreshMs={0} />,
    );
    await waitFor(() =>
      expect(screen.getByText('17 km NNE of Dharamsala, India')).toBeInTheDocument(),
    );
    expect(fetchEarthquakes).toHaveBeenCalledWith(28.61, 77.21);
    expect(screen.getByText(/425 km from your location/)).toBeInTheDocument();

    fetchEarthquakes.mockResolvedValueOnce({
      ...payload,
      events: [
        {
          ...event,
          id: 'us-new',
          location: 'Assam, India',
          distance_km: 12.3,
        },
      ],
    });
    rerender(<EarthquakePanel lat={26.14} lng={91.74} refreshMs={0} />);

    await waitFor(() => expect(screen.getByText('Assam, India')).toBeInTheDocument());
    expect(fetchEarthquakes).toHaveBeenLastCalledWith(26.14, 91.74);
    expect(screen.getByText(/12.3 km from your location/)).toBeInTheDocument();
    expect(screen.queryByText('17 km NNE of Dharamsala, India')).not.toBeInTheDocument();
  });

  it('prompts for a location when distance cannot be computed', async () => {
    fetchEarthquakes.mockResolvedValueOnce({
      ...payload,
      events: [{ ...event, distance_km: null }],
      query: { lat: null, lng: null, radius_km: null },
    });
    render(<EarthquakePanel refreshMs={0} />);

    await waitFor(() =>
      expect(screen.getByText('17 km NNE of Dharamsala, India')).toBeInTheDocument(),
    );
    expect(fetchEarthquakes).toHaveBeenCalledWith(null, null);
    expect(screen.getByText(/Distance unavailable/)).toBeInTheDocument();
    expect(screen.getByText(/Set your location to see the distance/)).toBeInTheDocument();
  });
});
