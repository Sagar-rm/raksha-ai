import { api } from './api';

/**
 * AI/assistant service calls. All errors (including 429/503 and unavailable
 * provider states) are propagated so pages can display honest messages.
 * No mock/fake operational answers are returned here.
 */

export const getRecommendation = async (data) => {
  const res = await api.post('/api/ai/recommend', data, { timeout: 30000 });
  return res.data;
};

/**
 * Chat with VANI. Supports AbortSignal for cancellation and a per-call timeout
 * (default 25s, below the backend rate-limit window) to prevent infinite loading.
 */
export const chatWithVani = async (message, language = 'en', location = {}, history = [], { signal, timeoutMs = 25000 } = {}) => {
  const payload = { message, language, history };
  if (location.lat != null && location.lng != null) {
    payload.lat = location.lat;
    payload.lng = location.lng;
  }
  // Context is built server-side from authoritative backend data; the client
  // only supplies optional coordinates for the user's current location.
  const res = await api.post('/api/ai/vani', payload, { signal, timeout: timeoutMs });
  return res.data;
};

/**
 * Fetch AI provider status from the backend. Never throws — on any network
 * error returns a safe offline status so the UI can always render a badge.
 */
export const fetchAIStatus = async () => {
  try {
    const res = await api.get('/api/ai/status', { timeout: 5000 });
    return res.data;
  } catch {
    return {
      ai_available: false,
      provider: 'Raksha Offline Assistance',
      model: 'offline-kb-v1',
      reason: 'unreachable',
    };
  }
};

/**
 * Ask the backend to re-probe Gemini availability (auto-recover).
 * Never throws — returns a safe offline status on error.
 */
export const recoverAI = async () => {
  try {
    const res = await api.post('/api/ai/recover', {}, { timeout: 8000 });
    return res.data;
  } catch {
    return { ai_available: false, reason: 'unreachable' };
  }
};

export const getAIReport = async (alertId) => {
  const res = await api.get(`/api/ai/report/${alertId}`, { timeout: 30000 });
  return res.data;
};

export const optimizeTeams = async (sosRequests, teams) => {
  const res = await api.get('/api/rescue/optimize', { params: { sosRequests, teams } });
  return res.data;
};

export const getEvacuationRoute = async (fromLat, fromLng, disasterType, profile = 'foot', shelterId) => {
  const res = await api.get('/api/evacuate/route', {
    params: { from_lat: fromLat, from_lng: fromLng, disaster: disasterType, profile, shelter_id: shelterId },
    timeout: 20000,
  });
  return res.data;
};

export const getShelterRecommendation = async (userContext = {}) => {
  const payload = {
    type: 'shelter',
    lat: userContext.lat,
    lng: userContext.lng,
    has_elderly: userContext.hasElderly ?? userContext.has_elderly ?? false,
    family_size: userContext.familySize ?? userContext.family_size ?? 1,
  };
  const res = await api.post('/api/ai/recommend', payload, { timeout: 30000 });
  return res.data;
};
