import { useTranslation } from '../../hooks/useTranslation';
import { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import useAppStore from '../../store/useAppStore';
import authService from '../../services/authService';
import { t } from '../../utils/languageHelper';
import LanguageSwitcher from '../LanguageSwitcher/LanguageSwitcher';

const CITIZEN_NAV = [
  { path: '/dashboard', label: 'dashboard' },
  { path: '/alerts', label: 'alerts' },
  { path: '/shelters', label: 'shelters' },
  { path: '/evacuate', label: 'evacuate' },
  { path: '/map', label: 'map' },
  { path: '/family', label: 'family' },
  { path: '/sos', label: 'sos', highlight: true },
];

const RESPONDER_NAV = [
  { path: '/rescue', label: 'rescue' },
  { path: '/map', label: 'map' },
  { path: '/alerts', label: 'alerts' },
];

const ADMIN_NAV = [
  { path: '/admin', label: 'admin' },
  { path: '/rescue', label: 'rescue' },
  { path: '/alerts', label: 'alerts' },
];

export default function Navbar() {
  const tr = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const user = useAppStore((s) => s.user);
  const language = useAppStore((s) => s.language);
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const isAuthLoading = useAppStore((s) => s.isAuthLoading);
  const logout = useAppStore((s) => s.logout);
  const activeAlerts = useAppStore((s) => s.activeAlerts);
  const backendStatus = useAppStore((s) => s.backendStatus);
  const isOnline = useAppStore((s) => s.isOnline);

  const criticalCount = activeAlerts.filter((a) => a.severity === 'critical').length;

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [mobileOpen]);

  const handleLogout = () => {
    authService.logout();
    logout();
    navigate('/login');
    setMobileOpen(false);
  };

  const role = user?.role || 'citizen';
  const links = role === 'admin'
    ? ADMIN_NAV
    : role === 'responder'
    ? RESPONDER_NAV
    : CITIZEN_NAV;
  const navLinks = [...links, { path: '/vani', label: 'vani' }];

  const isActive = (path) => location.pathname === path;

  return (
    <>
      <nav className="fixed top-0 left-0 right-0 z-50 glass border-b border-rs-border h-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-full flex items-center justify-between gap-4">

          {/* Logo */}
          <Link to={isAuthenticated ? links[0].path : '/'} className="flex items-center gap-2.5 no-underline flex-shrink-0 group">
            <div className="w-8 h-8 rounded-lg bg-rs-blue flex items-center justify-center flex-shrink-0">
              <svg viewBox="0 0 24 24" className="w-4.5 h-4.5 text-white fill-white" width="18" height="18">
                <path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4z"/>
              </svg>
            </div>
            <div className="flex flex-col leading-none">
              <span className="font-rajdhani font-bold text-base text-rs-text tracking-wide">Raksha AI</span>
              <span className="text-[9px] text-rs-text-3 uppercase tracking-wider hidden sm:block">{tr('ui.emergencyPlatform')}</span>
            </div>
          </Link>

          {/* Desktop Nav */}
          <div className="hidden xl:flex flex-wrap justify-center items-center gap-x-1">
            {isAuthenticated && navLinks.map((link) => (
              <Link
                key={link.path}
                to={link.path}
                className={`px-2 py-1 whitespace-nowrap rounded-lg text-sm font-medium transition-all duration-150 no-underline flex items-center gap-1.5 ${
                  link.highlight
                    ? isActive(link.path)
                      ? 'bg-red-600 text-white'
                      : 'bg-red-900/20 text-red-400 hover:bg-red-800/30 hover:text-white border border-red-800/50'
                    : isActive(link.path)
                     ? 'bg-rs-blue text-white font-semibold'
                     : 'text-rs-text-3 hover:text-rs-text hover:bg-rs-surface-2'
                }`}
              >
                {t(link.label, language)}
                {link.label === 'alerts' && criticalCount > 0 && (
                  <span className="w-4 h-4 bg-red-600 text-white text-[10px] rounded-full flex items-center justify-center font-bold">
                    {criticalCount}
                  </span>
                )}
              </Link>
            ))}
            {!isAuthenticated && !isAuthLoading && (
              <>
                <Link to="/login" className="text-rs-text-3 hover:text-rs-text px-3 py-2 rounded-lg text-sm font-medium no-underline">{t('signIn', language)}</Link>
                <Link to="/register" className="btn btn-primary btn-sm no-underline">{t('signUp', language)}</Link>
              </>
            )}
          </div>

          {/* Right side */}
          <div className="flex shrink-0 items-center gap-2">
            {/* Backend status indicator */}
            <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rs-surface-2 border border-rs-border">
              <span className={`w-1.5 h-1.5 rounded-full ${
                !isOnline ? 'bg-gray-400' :
                backendStatus === 'online' ? 'bg-green-500' :
                backendStatus === 'offline' ? 'bg-amber-400' :
                'bg-gray-300'
              }`} />
              <span className="text-[10px] text-rs-text-3 font-medium">
                {!isOnline ? tr('ui.offline') : backendStatus === 'online' ? tr('ui.live') : backendStatus === 'offline' ? tr('ui.backendOffline') : '…'}
              </span>
            </div>

            <LanguageSwitcher />

            {isAuthenticated && (
              <div className="hidden xl:flex items-center gap-2">
                <Link to="/profile" className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-rs-surface-2 border border-rs-border hover:border-rs-blue/40 transition-colors no-underline">
                  <div className="w-6 h-6 rounded-full bg-rs-blue text-white text-xs flex items-center justify-center font-bold uppercase flex-shrink-0">
                    {user?.name?.[0] || 'U'}
                  </div>
                  <div className="flex flex-col leading-none">
                    <span className="text-xs font-medium text-rs-text">{user?.name || tr('ui.user')}</span>
                    <span className={`text-[10px] font-semibold capitalize ${
                      role === 'admin' ? 'text-purple-600' :
                      role === 'responder' ? 'text-amber-600' :
                      'text-rs-blue'
                    }`}>{tr(role)}</span>
                  </div>
                </Link>
                <button onClick={handleLogout} className="btn btn-ghost btn-sm text-red-500 hover:bg-red-900/20">
                  {t('signOut', language)}
                </button>
              </div>
            )}

            {/* Mobile menu button */}
            <button
              onClick={() => setMobileOpen(!mobileOpen)}
              className="xl:hidden p-2 rounded-lg text-rs-text-3 hover:text-rs-text hover:bg-rs-surface-2 transition-colors"
              aria-label={tr('ui.toggleMenu')}
            >
              {mobileOpen ? (
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              ) : (
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              )}
            </button>
          </div>
        </div>
      </nav>

      {/* Mobile Menu Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 xl:hidden" onClick={() => setMobileOpen(false)}>
          <div className="absolute inset-0 bg-black/20" />
          <div
            className="absolute top-16 left-0 right-0 max-h-[calc(100dvh-4rem)] overflow-y-auto bg-rs-surface border-b border-rs-border shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 space-y-1">
              {isAuthenticated ? (
                <>
                  {/* User info */}
                  <Link to="/profile" className="flex items-center gap-3 px-3 py-3 mb-2 bg-rs-surface-2 rounded-lg no-underline hover:bg-rs-border/40 transition-colors">
                    <div className="w-9 h-9 rounded-full bg-rs-blue text-white text-sm flex items-center justify-center font-bold uppercase flex-shrink-0">
                      {user?.name?.[0] || 'U'}
                    </div>
                    <div className="flex-1">
                      <p className="font-semibold text-sm text-rs-text">{user?.name || tr('ui.user')}</p>
                      <p className={`text-xs capitalize font-medium ${
                        role === 'admin' ? 'text-purple-600' :
                        role === 'responder' ? 'text-amber-600' :
                        'text-rs-blue'
                      }`}>{tr(role)}</p>
                    </div>
                    <span className="text-xs text-rs-text-3">{t('profile', language)} →</span>
                  </Link>

                  {navLinks.map((link) => (
                    <Link
                      key={link.path}
                      to={link.path}
                      className={`flex items-center px-3 py-3 rounded-lg text-sm font-medium no-underline transition-colors ${
                        link.highlight
                          ? 'bg-red-900/20 text-red-400 font-semibold'
                          : isActive(link.path)
                          ? 'bg-rs-blue-light text-rs-blue font-semibold'
                          : 'text-rs-text-2 hover:bg-rs-surface-2'
                      }`}
                    >
                      {t(link.label, language)}
                      {link.label === 'alerts' && criticalCount > 0 && (
                        <span className="ml-auto w-5 h-5 bg-red-600 text-white text-[10px] rounded-full flex items-center justify-center font-bold">
                          {criticalCount}
                        </span>
                      )}
                    </Link>
                  ))}

                  <LanguageSwitcher />

                  {/* Additional links */}
                  {(role === 'admin') && (
                    <Link to="/admin" className="flex items-center px-3 py-3 rounded-lg text-sm font-medium text-rs-text-2 hover:bg-rs-surface-2 no-underline">
                      {t('admin', language)}
                    </Link>
                  )}

                  <div className="pt-2 border-t border-rs-border mt-2">
                    <button onClick={handleLogout} className="w-full text-left px-3 py-3 text-sm font-medium text-red-500 hover:bg-red-900/20 rounded-lg transition-colors">
                      {t('signOut', language)}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <Link to="/login" className="flex items-center px-3 py-3 rounded-lg text-sm font-medium text-rs-text-2 no-underline">{t('signIn', language)}</Link>
                  <Link to="/register" className="flex items-center px-3 py-3 rounded-lg text-sm font-semibold text-rs-blue bg-rs-blue-light no-underline">{t('signUp', language)}</Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
