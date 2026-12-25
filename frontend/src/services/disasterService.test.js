import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./api', () => ({
  api: { get: vi.fn() },
}));

import { fetchEarthquakes } from './disasterService';
import { api } from './api';

describe('fetchEarthquakes (USGS via backend)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns the backend payload and sends location params', async () => {
    const payload = {
      source: 'USGS',
      status: 'available',
      events: [{ id: 'us1', magnitude: 5.0 }],
      count: 1,
      stale: false,
      cached: false,
      last_fetched_at: '2026-06-15T11:00:00+00:00',
    };
    api.get.mockResolvedValueOnce({ data: payload });

    const data = await fetchEarthquakes(28.61, 77.21);

    expect(api.get).toHaveBeenCalledWith('/api/risk/earthquakes', {
      params: { lat: 28.61, lng: 77.21 },
      timeout: 30000,
    });
    expect(data).toEqual(payload);
  });

  it('omits location params when no location is provided', async () => {
    api.get.mockResolvedValueOnce({ data: { events: [], status: 'no_events' } });

    await fetchEarthquakes();

    expect(api.get).toHaveBeenCalledWith('/api/risk/earthquakes', {
      params: {},
      timeout: 30000,
    });
  });

  it('propagates provider errors instead of returning fake events', async () => {
    api.get.mockRejectedValueOnce(new Error('upstream failure'));

    await expect(fetchEarthquakes(28.61, 77.21)).rejects.toThrow('upstream failure');
  });

  it.each([
    [28.61, null],
    [null, 77.21],
    [91, 77.21],
    [28.61, 200],
    ['abc', 77.21],
    [undefined, undefined],
  ])('throws for invalid coordinate pair: lat=%s, lng=%s', async (lat, lng) => {
    // undefined/undefined means both absent, which is valid (India-wide).
    if (lat === undefined && lng === undefined) {
      api.get.mockResolvedValueOnce({ data: { events: [] } });
      await expect(fetchEarthquakes(lat, lng)).resolves.toEqual({ events: [] });
      return;
    }
    await expect(fetchEarthquakes(lat, lng)).rejects.toThrow();
    expect(api.get).not.toHaveBeenCalled();
  });

  it('validates radius bounds before calling the API', async () => {
    for (const radius of [10, 5000, 'abc']) {
      await expect(fetchEarthquakes(28.61, 77.21, radius)).rejects.toThrow();
    }
    expect(api.get).not.toHaveBeenCalled();
  });
});
