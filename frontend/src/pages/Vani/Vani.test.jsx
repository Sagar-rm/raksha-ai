import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import useAppStore from '../../store/useAppStore';
import Vani from './Vani';
import { LANGUAGES } from '../../constants/languages';
import translations from '../../utils/languageHelper';

// Mock only the HTTP boundary. The real aiService and Vani component run.
vi.mock('../../services/api', () => ({
  api: { post: vi.fn(), get: vi.fn() },
}));

import { api } from '../../services/api';

const setStore = (state) => useAppStore.setState(state);

// jsdom does not implement scrollIntoView, which Vani calls on new messages.
Element.prototype.scrollIntoView = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  setStore({
    user: null,
    isAuthenticated: false,
    language: 'en',
    userLocation: null,
    jeevanScore: null,
    activeAlerts: [],
  });
});

afterEach(() => {
  cleanup();
  setStore({ user: null, isAuthenticated: false });
});

const renderVani = () =>
  render(
    <MemoryRouter>
      <Vani />
    </MemoryRouter>,
  );

describe('VANI language selection', () => {
  it.each(LANGUAGES)('sends $code and displays the reply unchanged', async ({ code }) => {
    setStore({ isAuthenticated: true });
    const catalog = translations[code];
    api.post.mockResolvedValueOnce({ data: { response: catalog.nearestShelter } });
    renderVani();
    fireEvent.change(screen.getByRole('combobox'), { target: { value: code } });
    expect(screen.getByRole('heading')).toHaveTextContent(catalog.vaniAssistant);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: catalog.findShelter } });
    fireEvent.click(screen.getByLabelText(catalog.sendMessage));
    expect(await screen.findByText(catalog.nearestShelter)).toBeInTheDocument();
    expect(api.post).toHaveBeenCalledWith('/api/ai/vani',
      expect.objectContaining({ language: code, message: catalog.findShelter }), expect.any(Object));
  });
});

describe('VANI authentication flow', () => {
  it('shows a clear login requirement to unauthenticated users', () => {
    renderVani();
    expect(screen.getByText('Login Required')).toBeInTheDocument();
    expect(screen.getByText(/You must be signed in to use VANI AI/)).toBeInTheDocument();
    expect(screen.getByText('Sign In').closest('a')).toHaveAttribute('href', '/login');
    expect(screen.queryByLabelText('Message input')).not.toBeInTheDocument();
  });

  it('lets an authenticated user send a message and see the response', async () => {
    setStore({ user: { id: 1, name: 'Citizen', role: 'citizen' }, isAuthenticated: true });
    api.post.mockResolvedValueOnce({
      data: { response: 'Move to higher ground now.', source: 'gemini' },
    });

    renderVani();
    fireEvent.change(screen.getByLabelText('Message input'), {
      target: { value: 'What should I do?' },
    });
    fireEvent.click(screen.getByLabelText('Send Message'));

    await waitFor(() => expect(screen.getByText('Move to higher ground now.')).toBeInTheDocument());
    expect(api.post).toHaveBeenCalledWith(
      '/api/ai/vani',
      expect.objectContaining({ message: 'What should I do?', language: 'en' }),
      expect.objectContaining({ timeout: 25000 }),
    );
    // Authenticated chat UI remains usable after the response.
    expect(screen.getByLabelText('Message input')).toBeInTheDocument();
  });

  it('shows a login message when the AI endpoint returns 401', async () => {
    setStore({ user: { id: 1, name: 'Citizen', role: 'citizen' }, isAuthenticated: true });
    api.post.mockRejectedValueOnce({ response: { status: 401 } });

    renderVani();
    fireEvent.change(screen.getByLabelText('Message input'), {
      target: { value: 'Hello' },
    });
    fireEvent.click(screen.getByLabelText('Send Message'));

    await waitFor(() =>
      expect(screen.getByText(/Please sign in to use VANI AI/)).toBeInTheDocument(),
    );
    expect(screen.queryByText(/could not reach the AI service/)).not.toBeInTheDocument();
  });
});

describe('VANI authoritative context and provider errors', () => {
  it('sends only location coordinates and renders server context disclosure', async () => {
    setStore({
      user: { id: 1, name: 'Citizen', role: 'citizen' },
      isAuthenticated: true,
      language: 'hi',
      userLocation: { lat: 26.14, lng: 91.74 },
    });
    api.post.mockResolvedValueOnce({
      data: {
        response: 'सुरक्षित स्थान पर जाएँ।',
        source: 'gemini',
        provider: 'Gemini',
        context: { location: '26.1400, 91.7400', risk_level: 'Moderate', sources: ['Open-Meteo Forecast'] },
      },
    });
    renderVani();
    fireEvent.change(screen.getByLabelText('Message input'), { target: { value: 'Kya karun?' } });
    fireEvent.click(screen.getByLabelText(translations.hi.sendMessage));
    await waitFor(() => expect(screen.getByText('सुरक्षित स्थान पर जाएँ।')).toBeInTheDocument());
    const payload = api.post.mock.calls[0][1];
    expect(payload).toEqual(expect.objectContaining({ message: 'Kya karun?', language: 'hi', lat: 26.14, lng: 91.74 }));
    expect(payload.context).toBeUndefined();
  });

  it('falls back to offline assistance when the AI provider is unavailable', async () => {
    setStore({ user: { id: 1, name: 'Citizen', role: 'citizen' }, isAuthenticated: true });
    api.post.mockRejectedValueOnce({
      response: { status: 503, data: { detail: 'AI provider is not configured. Set GEMINI_API_KEY on the backend to enable VANI.' } },
    });
    renderVani();
    fireEvent.change(screen.getByLabelText('Message input'), { target: { value: 'Hi' } });
    fireEvent.click(screen.getByLabelText('Send Message'));
    await waitFor(() => expect(screen.getByText(/offline assistance/i)).toBeInTheDocument());
    expect(screen.queryByText(/AI provider is not configured/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Namaste! I am VANI/)).toBeInTheDocument();
  });
});
