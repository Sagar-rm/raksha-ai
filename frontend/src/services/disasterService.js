import { api } from './api';

/**
 * Fetch the backend's deterministic, explainable Jeevan risk score.
 * Errors are propagated so the UI can show an honest unavailable state
 * instead of a simulated score.
 */
export const fetchRiskScore = async (lat, lng) => {
  if (lat == null || lng == null) {
    throw new Error('Latitude and longitude are required');
  }
  const res = await api.get('/api/risk/score', {
    params: { lat, lng },
    timeout: 30000,
  });
  return res.data;
};

/**
 * Fetch live risk markers derived from active, non-demo backend alerts.
 * No simulated/randomized risk polygons are generated on failure.
 */
export const fetchRiskMap = async (bounds = {}) => {
  const res = await api.get('/api/risk/map', { params: bounds, timeout: 20000 });
  return res.data;
};

/**
 * Fetch USGS-reported earthquakes for India and the user's surrounding region.
 *
 * No simulated or hardcoded events are returned. On provider/network failure
 * the error is propagated so the caller can show an unavailable state.
 */
export const fetchEarthquakes = async (lat = null, lng = null, radiusKm = null) => {
  const params = {};
  const hasLat = lat != null;
  const hasLng = lng != null;
  if (hasLat !== hasLng) {
    throw new Error('Both latitude and longitude are required together');
  }
  if (hasLat) {
    const nLat = Number(lat);
    const nLng = Number(lng);
    if (!Number.isFinite(nLat) || !Number.isFinite(nLng) ||
        nLat < -90 || nLat > 90 || nLng < -180 || nLng > 180) {
      throw new Error('Invalid latitude or longitude');
    }
    params.lat = nLat;
    params.lng = nLng;
  }
  if (radiusKm != null) {
    const nRadius = Number(radiusKm);
    if (!Number.isFinite(nRadius) || nRadius < 50 || nRadius > 2000) {
      throw new Error('radiusKm must be between 50 and 2000');
    }
    params.radius_km = nRadius;
  }
  const res = await api.get('/api/risk/earthquakes', { params, timeout: 30000 });
  return res.data;
};
