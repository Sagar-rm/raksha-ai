import { useTranslation } from '../../hooks/useTranslation';
import { useState, useEffect } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import useAppStore from '../../store/useAppStore';
import { authService } from '../../services/authService';
import { LANGUAGES } from '../../constants/languages';

export default function Login() {
  const tr = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const setUser = useAppStore((s) => s.setUser);
  const setAuthLoading = useAppStore((s) => s.setAuthLoading);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [pendingApproval, setPendingApproval] = useState(false);

  useEffect(() => {
    const state = location.state;
    if (state?.pendingApproval) {
      setPendingApproval(true);
    }
  }, [location]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { user } = await authService.login({ email, password });
      setUser(user);
      if (LANGUAGES.some(l => l.code === user?.language)) {
        useAppStore.getState().setLanguage(user.language);
      }
      setAuthLoading(false);
      navigate(rolePath(user?.role));
    } catch (err) {
      const detail = err.response?.data?.detail;
      setError(
        detail && typeof detail === 'string'
          ? detail
          : 'Invalid email or password. Please try again.'
      );
      setLoading(false);
    }
  };

  const rolePath = (role) => {
    if (role === 'responder') return '/rescue';
    if (role === 'admin') return '/admin';
    return '/dashboard';
  };

  return (
    <div className="min-h-[calc(100vh-64px)] flex items-center justify-center p-4 bg-rs-bg">
      <div className="w-full max-w-sm">
        {/* Logo mark */}
        <div className="text-center mb-8">
          <div className="w-12 h-12 rounded-xl bg-rs-blue flex items-center justify-center mx-auto mb-3 shadow-card-md">
            <svg viewBox="0 0 24 24" className="w-6 h-6 fill-white" width="24" height="24">
              <path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4z"/>
            </svg>
          </div>
          <h1 className="font-rajdhani font-bold text-2xl text-rs-text">{tr('ui.signInToRakshaAi')}</h1>
          <p className="text-sm text-rs-text-3 mt-1">{tr('ui.emergencyPreparednessPlatform')}</p>
        </div>

        <div className="card p-6">
          {pendingApproval && (
            <div className="alert-banner-warning mb-4 text-sm" role="alert">
              <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <div>
                <p className="font-semibold">{tr('ui.responderAccountPendingApproval')}</p>
                <p className="text-xs text-amber-300 mt-0.5">
                  {tr('ui.yourResponderAccountHasBeenCreatedBut')}
                </p>
              </div>
            </div>
          )}

          {error && (
            <div className="alert-banner-critical mb-4 text-sm">
              <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              {tr(error)}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="label" htmlFor="email">{tr('ui.emailAddress')}</label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="input"
                autoComplete="email"
              />
            </div>

            <div>
              <label className="label" htmlFor="password">{tr('ui.password')}</label>
              <div className="relative">
                <input
                  id="password"
                  type={showPass ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={tr('ui.enterYourPassword')}
                  className="input pr-10"
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-rs-text-3 hover:text-rs-text"
                  tabIndex={-1}
                >
                  {showPass ? (
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                    </svg>
                  ) : (
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            <button type="submit" disabled={loading} className="btn btn-primary w-full">
              {loading ? (
                <span className="flex items-center gap-2">
                  <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                  </svg>
                  {tr('ui.signingIn')}
                </span>
              ) : tr('core.signIn')}
            </button>
          </form>

          <p className="mt-4 text-center text-sm text-rs-text-3">
            {tr('ui.newToRakshaAi')}{' '}
            <Link to="/register" className="text-rs-blue font-semibold hover:text-rs-blue-dark">
              {tr('ui.createAccount')}
            </Link>
          </p>
        </div>

        <p className="text-center text-xs text-rs-text-4 mt-4">
          {tr('ui.emergencyCall')} <span className="font-bold text-red-600">112</span>
        </p>
      </div>
    </div>
  );
}
