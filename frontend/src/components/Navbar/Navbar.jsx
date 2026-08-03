import { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import useAppStore from '../../store/useAppStore';
import LanguageSwitcher from '../LanguageSwitcher/LanguageSwitcher';

const NAV_LINKS = [
  { path: '/dashboard', label: 'Dashboard', icon: '📊' },
  { path: '/map', label: 'Map', icon: '🗺️' },
  { path: '/sos', label: 'SOS', icon: '🆘' },
  { path: '/evacuate', label: 'Evacuate', icon: '🚨' },
  { path: '/family', label: 'Family', icon: '👨‍👩‍👧‍👦' },
  { path: '/alerts', label: 'Alerts', icon: '⚠️' },
  { path: '/shelters', label: 'Shelters', icon: '🏠' },
  { path: '/vani', label: 'VANI', icon: '🎙️' },
];

export default function Navbar() {
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const activeAlerts = useAppStore((s) => s.activeAlerts);
  const astraStatus = useAppStore((s) => s.astraStatus);

  const criticalCount = activeAlerts.filter(a => a.severity === 'critical').length;
  const totalActive = activeAlerts.filter(a => a.status === 'active').length;

  // Prevent background scroll when mobile menu is open
  useEffect(() => {
    if (mobileMenuOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [mobileMenuOpen]);

  // Close mobile menu on route change
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 glass-strong h-16 w-full border-b border-raksha-border/60">
      <div className="flex items-center justify-between h-full px-3 sm:px-4 lg:px-6 max-w-[1920px] mx-auto w-full gap-2">

        {/* Logo — flex-shrink-0 so it never collapses */}
        <Link to="/" className="flex items-center gap-2 no-underline group flex-shrink-0">
          <div className="relative flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-gradient-to-br from-raksha-red/20 to-raksha-red/5 border border-raksha-red/30 group-hover:border-raksha-red/60 transition-colors">
            <span className="text-base sm:text-lg">🛡️</span>
            <span className="absolute -top-0.5 -right-0.5 w-2 h-2 sm:w-2.5 sm:h-2.5 bg-raksha-red rounded-full animate-pulse-red" />
          </div>
          <div className="flex flex-col">
            <span className="font-rajdhani font-bold text-base sm:text-lg text-raksha-text leading-none tracking-wider group-hover:text-raksha-blue transition-colors">
              RAKSHA AI
            </span>
            <span className="text-[8px] sm:text-[9px] font-mono text-raksha-text-muted tracking-widest uppercase hidden min-[380px]:inline-block mt-0.5">
              Predict · Protect · Survive
            </span>
          </div>
        </Link>

        {/* Desktop Nav Links — hidden below lg (1024px) */}
        {/* min-w-0 + overflow-hidden prevents links from pushing the right section */}
        <div className="hidden lg:flex items-center gap-0.5 xl:gap-1 min-w-0 flex-shrink overflow-hidden">
          {NAV_LINKS.map((link) => {
            const isActive = location.pathname === link.path;
            return (
              <Link
                key={link.path}
                to={link.path}
                className={`flex items-center gap-1 lg:px-2 xl:px-2.5 py-1.5 rounded-lg text-[11px] xl:text-xs font-rajdhani font-semibold tracking-wide transition-all no-underline whitespace-nowrap flex-shrink-0
                  ${isActive
                    ? 'bg-raksha-blue/15 text-raksha-blue border border-raksha-blue/30 shadow-[0_0_12px_rgba(45,212,245,0.15)]'
                    : 'text-raksha-text-secondary hover:text-raksha-text hover:bg-raksha-card-light/50'
                  }`}
              >
                {/* Icon hidden at lg, visible at xl to save space */}
                <span className="hidden xl:inline text-xs">{link.icon}</span>
                <span>{link.label}</span>
                {link.label === 'SOS' && (
                  <span className="w-1.5 h-1.5 bg-raksha-red rounded-full animate-pulse-red flex-shrink-0" />
                )}
              </Link>
            );
          })}
        </div>

        {/* Right Section — flex-shrink-0 so controls never get squished */}
        <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">

          {/* Active Disasters Badge — hidden on xs, visible sm+ */}
          {totalActive > 0 && (
            <div className={`badge ${criticalCount > 0 ? 'badge-critical' : 'badge-high'} hidden sm:flex text-[10px] py-1 px-2 items-center gap-1 whitespace-nowrap`}>
              <span className={`status-dot ${criticalCount > 0 ? 'critical' : 'high'}`} />
              <span>{totalActive} ACTIVE</span>
            </div>
          )}

          {/* ASTRA Status Badge — desktop only (lg+) */}
          <div className="hidden lg:flex items-center gap-1.5 px-2 py-1 rounded-md bg-raksha-green/5 border border-raksha-green/20 whitespace-nowrap">
            <span className="w-2 h-2 bg-raksha-green rounded-full animate-pulse-green flex-shrink-0" />
            <span className="text-[10px] font-mono text-raksha-green font-bold tracking-wider">
              ASTRA {astraStatus.online ? 'ONLINE' : 'OFFLINE'}
            </span>
          </div>

          {/* Language Switcher */}
          <LanguageSwitcher />

          {/* About Link — desktop only (lg+) */}
          <Link
            to="/about"
            className={`hidden lg:flex items-center gap-1 px-2 xl:px-2.5 py-1.5 rounded-lg text-[11px] xl:text-xs font-rajdhani font-semibold tracking-wide transition-all no-underline whitespace-nowrap
              ${location.pathname === '/about'
                ? 'bg-raksha-blue/15 text-raksha-blue border border-raksha-blue/30'
                : 'text-raksha-text-secondary hover:text-raksha-text hover:bg-raksha-card-light/50'
              }`}
          >
            ℹ️ About
          </Link>

          {/* Hamburger Button — visible below lg */}
          <button
            className="lg:hidden flex items-center justify-center w-10 h-10 rounded-lg hover:bg-raksha-card-light transition-colors border border-raksha-border/50 focus:outline-none focus:ring-1 focus:ring-raksha-blue/40 flex-shrink-0"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileMenuOpen}
          >
            <div className="relative w-5 h-4 flex flex-col justify-between items-center">
              <span className={`w-full h-0.5 bg-raksha-text transition-all duration-300 transform origin-center ${mobileMenuOpen ? 'rotate-45 translate-y-1.5' : ''}`} />
              <span className={`w-full h-0.5 bg-raksha-text transition-all duration-200 ${mobileMenuOpen ? 'opacity-0 scale-x-0' : ''}`} />
              <span className={`w-full h-0.5 bg-raksha-text transition-all duration-300 transform origin-center ${mobileMenuOpen ? '-rotate-45 -translate-y-2.5' : ''}`} />
            </div>
          </button>
        </div>
      </div>

      {/* Mobile / Tablet Slide Drawer (< lg) */}
      <div
        className={`lg:hidden fixed inset-x-0 top-16 bottom-0 bg-raksha-bg/95 backdrop-blur-2xl border-t border-raksha-border/60 transition-all duration-300 ease-in-out z-50 overflow-y-auto flex flex-col justify-between p-4 sm:p-6
          ${mobileMenuOpen ? 'opacity-100 translate-y-0 pointer-events-auto' : 'opacity-0 -translate-y-4 pointer-events-none'}`}
      >
        <div className="flex flex-col gap-4">

          {/* Navigation Grid */}
          <div>
            <p className="section-title mb-2.5 px-1">MAIN NAVIGATION</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {NAV_LINKS.map((link) => {
                const isActive = location.pathname === link.path;
                return (
                  <Link
                    key={link.path}
                    to={link.path}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center gap-3 px-4 py-3 rounded-xl text-base font-rajdhani font-bold tracking-wide transition-all no-underline min-h-[48px]
                      ${isActive
                        ? 'bg-raksha-blue/15 text-raksha-blue border border-raksha-blue/40 shadow-[0_0_15px_rgba(45,212,245,0.15)]'
                        : 'text-raksha-text-secondary hover:text-raksha-text bg-raksha-card-light/40 border border-raksha-border/40'
                      }`}
                  >
                    <span className="text-xl flex-shrink-0">{link.icon}</span>
                    <span className="flex-1">{link.label}</span>
                    {link.label === 'SOS' && (
                      <span className="badge badge-critical text-[10px] px-2 py-0.5">SOS</span>
                    )}
                  </Link>
                );
              })}

              {/* About inside mobile menu */}
              <Link
                to="/about"
                onClick={() => setMobileMenuOpen(false)}
                className={`flex items-center gap-3 px-4 py-3 rounded-xl text-base font-rajdhani font-bold tracking-wide transition-all no-underline min-h-[48px] sm:col-span-2
                  ${location.pathname === '/about'
                    ? 'bg-raksha-blue/15 text-raksha-blue border border-raksha-blue/40'
                    : 'text-raksha-text-secondary hover:text-raksha-text bg-raksha-card-light/40 border border-raksha-border/40'
                  }`}
              >
                <span className="text-xl flex-shrink-0">ℹ️</span>
                <span className="flex-1">About RAKSHA AI</span>
              </Link>
            </div>
          </div>
        </div>

        {/* Footer Status Panel */}
        <div className="mt-6 pt-4 border-t border-raksha-border/60 flex flex-col gap-3">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-mono text-raksha-text-muted">ASTRA AI ENGINE</span>
            <span className="text-xs font-mono text-raksha-green font-bold flex items-center gap-1.5">
              <span className="w-2 h-2 bg-raksha-green rounded-full animate-pulse-green" />
              {astraStatus.confidence}% CONFIDENCE
            </span>
          </div>

          {totalActive > 0 && (
            <div className={`badge ${criticalCount > 0 ? 'badge-critical' : 'badge-high'} w-full justify-center py-2.5 text-xs font-rajdhani tracking-wider`}>
              <span className={`status-dot ${criticalCount > 0 ? 'critical' : 'high'}`} />
              {totalActive} ACTIVE DISASTER ALERTS
            </div>
          )}
        </div>
      </div>
    </nav>
  );
}
