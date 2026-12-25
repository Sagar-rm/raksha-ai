import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Mock the shared api client so no network is required in unit tests.
vi.mock('./api', () => ({
  api: {
    get: vi.fn(),
  },
}));

import { fetchWeather } from './weatherService';
import { api } from './api';

describe('fetchWeather (Open-Meteo via backend)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    api.get.mockReset();
  });

  it('returns live weather payload for valid coordinates', async () => {
    const payload = {
      source: 'open-meteo',
      provider: 'Open-Meteo',
      cached: false,
      stale: false,
      provider_data_time: '2026-12-16T14:00',
      fetch_time: '2026-12-16T08:40:00Z',
      current: {
        temperature: 18.6,
        apparent_temperature: 17.0,
        relative_humidity: 46,
        precipitation: 0.0,
        rain: 0.0,
        weather_code: 0,
        wind_speed: 5.0,
        wind_direction: 105,
      },
      hourly: [{ time: '2026-12-16T14:00', temperature: 18.6 }],
      daily: [{ date: '2026-12-16', temperature_max: 20, temperature_min: 10, precipitation_sum: 0 }],
    };
    api.get.mockResolvedValueOnce({ data: payload });

    const data = await fetchWeather(28.61, 77.21);

    expect(api.get).toHaveBeenCalledTimes(1);
    expect(api.get).toHaveBeenCalledWith('/api/risk/weather', {
      params: { lat: 28.61, lng: 77.21 },
      timeout: 30000,
    });
    expect(data).toEqual(payload);
    expect(data.source).toBe('open-meteo');
    expect(data.current.temperature).toBe(18.6);
  });

  it('propagates provider errors instead of fabricating data', async () => {
    api.get.mockRejectedValueOnce(new Error('upstream failure'));
    await expect(fetchWeather(28.61, 77.21)).rejects.toThrow('upstream failure');
  });

  it.each([
    [null, 77.21],
    [28.61, null],
    [undefined, undefined],
    [91, 77.21],
    [28.61, 200],
    ['abc', 77.21],
  ])('throws for invalid coordinates: lat=%s, lng=%s', async (lat, lng) => {
    await expect(fetchWeather(lat, lng)).rejects.toThrow();
    expect(api.get).not.toHaveBeenCalled();
  });
});
