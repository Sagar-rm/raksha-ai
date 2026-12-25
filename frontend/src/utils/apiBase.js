// Normalize the configured API origin/base so both direct origins
// (http://localhost:8000) and same-origin relative deployments (/) work
// with template-literal fetch calls and axios baseURL.
export const normalizeApiBase = (raw) => (raw || 'http://localhost:8000').replace(/\/+$/, '');

export const getApiBase = () => normalizeApiBase(import.meta.env.VITE_API_URL);
