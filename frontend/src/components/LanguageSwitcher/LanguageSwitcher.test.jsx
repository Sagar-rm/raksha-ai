import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Navbar from '../Navbar/Navbar';
import Dashboard from '../../pages/Dashboard/Dashboard';
import { LANGUAGES } from '../../constants/languages';
import translations from '../../utils/languageHelper';
import useAppStore from '../../store/useAppStore';

vi.mock('../../hooks/useUpdates', () => ({ useUpdates: vi.fn() }));
vi.mock('../../services/sosService', () => ({ fetchMySOS: async () => [], isOpenSOS: () => false }));
vi.mock('../EarthquakePanel/EarthquakePanel', () => ({ default: () => null }));

afterEach(() => {
  cleanup();
  useAppStore.setState(useAppStore.getInitialState());
  localStorage.clear();
});

it('switches navigation and dashboard actions in place and persists each language', async () => {
  useAppStore.setState({ isAuthenticated: true, isAuthLoading: false, user: { role: 'citizen' } });
  const { container } = render(<MemoryRouter><Navbar /><Dashboard /></MemoryRouter>);
  await act(async () => {});
  for (const { code, name } of LANGUAGES) {
    const current = translations[useAppStore.getState().language];
    fireEvent.click(screen.getByLabelText(current.selectLanguage));
    fireEvent.click(screen.getAllByText(name)[0]);
    const catalog = translations[code];
    expect(JSON.parse(localStorage.getItem('raksha-store')).state.language).toBe(code);
    expect(screen.getByLabelText(catalog.selectLanguage)).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText(catalog.quickActions)).toBeInTheDocument();
    expect(container.querySelector('nav a[href="/vani"]')).toHaveTextContent(catalog.vani);
    for (const key of ['evacuate', 'sos', 'alerts', 'shelters', 'family']) {
      const links = container.querySelectorAll(`a[href="/${key}"]`);
      expect([...links].filter(link => link.textContent === catalog[key]).length).toBeGreaterThanOrEqual(2);
    }
  }
}, 15000);
