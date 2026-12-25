import { useLanguageCatalog, useTranslation } from './hooks/useTranslation';
import { Routes, Route, Link } from 'react-router-dom';
import { useEffect, useState } from 'react';
import useAppStore from './store/useAppStore';
import Navbar from './components/Navbar/Navbar';
import AlertBanner from './components/AlertBanner/AlertBanner';
import LoadingScreen from './components/LoadingScreen/LoadingScreen';
import OfflineBanner from './components/OfflineBanner/OfflineBanner';
import ProtectedRoute from './components/ProtectedRoute/ProtectedRoute';
import Home from './pages/Home/Home';
import Dashboard from './pages/Dashboard/Dashboard';
import MapPage from './pages/Map/Map';
import SOS from './pages/SOS/SOS';
import Evacuate from './pages/Evacuate/Evacuate';
import Family from './pages/Family/Family';
import Alerts from './pages/Alerts/Alerts';
import Shelters from './pages/Shelters/Shelters';
import Vani from './pages/Vani/Vani';
import Rescue from './pages/Rescue/Rescue';
import About from './pages/About/About';
import Admin from './pages/Admin/Admin';
import Login from './pages/Login/Login';
import Register from './pages/Register/Register';
import Profile from './pages/Profile/Profile';
import { getApiBase } from './utils/apiBase';
import { isRTL } from './constants/languages';
import { useDashboardSync } from './hooks/useUpdates';

function NotFound() {
  const tr = useTranslation();
  return (
    <div className="page-container bg-rs-bg flex items-center justify-center p-4">
      <div className="text-center max-w-md">
        <div className="w-14 h-14 rounded-2xl bg-rs-surface-2 border border-rs-border flex items-center justify-center mx-auto mb-4">
          <svg className="w-7 h-7 text-rs-text-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
        <h1 className="font-rajdhani font-bold text-2xl text-rs-text mb-2">{tr('ui.pageNotFound')}</h1>
        <p className="text-sm text-rs-text-3 mb-6">
          {tr('ui.thePageYouReLookingForDoesn')}
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link to="/" className="btn btn-primary no-underline">{tr('ui.goHome')}</Link>
          <Link to="/dashboard" className="btn btn-secondary no-underline">{tr('core.dashboard')}</Link>
        </div>
      </div>
    </div>
  );
}

function App() {
  const [loading, setLoading] = useState(true);
  useDashboardSync();
  const setIsOnline = useAppStore((s) => s.setIsOnline);
  const setAuthLoading = useAppStore((s) => s.setAuthLoading);
  const setBackendStatus = useAppStore((s) => s.setBackendStatus);
  const initAuth = useAppStore((s) => s.initAuth);
  const API_URL = getApiBase();

  // Apply RTL direction for Urdu, Sindhi, Kashmiri and any other RTL language.
  const language = useAppStore((s) => s.language);
  useLanguageCatalog(language);
  useEffect(() => {
    document.documentElement.dir = isRTL(language) ? 'rtl' : 'ltr';
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    let mounted = true;
    const init = async () => {
      try {
        await initAuth();
        try {
          const res = await fetch(`${API_URL}/health`, { signal: AbortSignal.timeout(3000) });
          if (mounted && res.ok) setBackendStatus('online');
          else if (mounted) setBackendStatus('offline');
        } catch {
          if (mounted) setBackendStatus('offline');
        }
      } catch {
        // auth init fails gracefully
      } finally {
        if (mounted) {
          setLoading(false);
          setAuthLoading(false);
        }
      }
    };
    init();

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    setIsOnline(navigator.onLine);

    const timer = setTimeout(() => {
      if (mounted) setLoading(false);
    }, 2500);

    return () => {
      mounted = false;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      clearTimeout(timer);
    };
  }, [initAuth, setAuthLoading, setBackendStatus, setIsOnline, API_URL]);

  if (loading) return <LoadingScreen />;

  return (
    <div className="min-h-screen bg-rs-bg">
      <Navbar />
      <AlertBanner />
      <main>
        <Routes>
          <Route path="/"          element={<Home />} />
          <Route path="/login"     element={<Login />} />
          <Route path="/register"  element={<Register />} />
          <Route path="/map"       element={<MapPage />} />
          <Route path="/alerts"    element={<Alerts />} />
          <Route path="/evacuate"  element={<Evacuate />} />
          <Route path="/shelters"  element={<Shelters />} />
          <Route path="/vani"      element={<Vani />} />
          <Route path="/about"     element={<About />} />

          {/* Citizen-only routes */}
          <Route path="/dashboard" element={<ProtectedRoute allowedRoles={['citizen']}><Dashboard /></ProtectedRoute>} />
          <Route path="/sos"       element={<ProtectedRoute allowedRoles={['citizen']}><SOS /></ProtectedRoute>} />
          <Route path="/family"    element={<ProtectedRoute allowedRoles={['citizen']}><Family /></ProtectedRoute>} />

          {/* Responder + Admin routes */}
          <Route path="/rescue"    element={<ProtectedRoute allowedRoles={['responder', 'admin']}><Rescue /></ProtectedRoute>} />

          {/* Admin-only routes */}
          <Route path="/admin"     element={<ProtectedRoute allowedRoles={['admin']}><Admin /></ProtectedRoute>} />

          {/* Any authenticated user */}
          <Route path="/profile"   element={<ProtectedRoute><Profile /></ProtectedRoute>} />
          <Route path="*"          element={<NotFound />} />
        </Routes>
      </main>
      <OfflineBanner />
    </div>
  );
}

export default App;
