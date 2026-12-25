import { useTranslation } from '../../hooks/useTranslation';
import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import useAppStore from '../../store/useAppStore';
import { authService } from '../../services/authService';

export default function Register() {
  const tr = useTranslation();
  const navigate = useNavigate();
  const setUser = useAppStore((s) => s.setUser);
  const language = useAppStore(s => s.language);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('citizen');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await authService.register({
        name,
        email,
        phone: phone.trim() || null,
        password,
        role,
        language,
      });
      if (role === 'responder') {
        authService.logout();
        setUser(null);
        // Responder accounts require admin approval before login
        navigate('/login', { state: { pendingApproval: true, role: 'responder' } });
      } else {
        setUser(res.user);
        navigate(rolePath(res.user?.role));
      }
    } catch (err) {
      setError(err.response?.data?.detail || 'Registration failed. Please try again.');
      setLoading(false);
    }
  };

  const rolePath = (userRole) => {
    if (userRole === 'responder') return '/rescue';
    if (userRole === 'admin') return '/admin';
    return '/dashboard';
  };

  return (
    <div className="min-h-[calc(100vh-64px)] flex items-center justify-center p-4 bg-rs-bg">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="w-12 h-12 rounded-xl bg-rs-blue flex items-center justify-center mx-auto mb-3 shadow-card-md">
            <svg viewBox="0 0 24 24" className="w-6 h-6 fill-white" width="24" height="24">
              <path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4z"/>
            </svg>
          </div>
          <h1 className="font-rajdhani font-bold text-2xl text-rs-text">{tr('ui.createYourAccount')}</h1>
          <p className="text-sm text-rs-text-3 mt-1">{tr('ui.joinTheEmergencyPreparednessNetwork')}</p>
        </div>

        <div className="card p-6">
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
              <label className="label" htmlFor="name">{tr('ui.fullName')}</label>
              <input id="name" type="text" required value={name} onChange={(e) => setName(e.target.value)}
                placeholder={tr('ui.rameshSharma')} className="input" autoComplete="name" />
            </div>

            <div>
              <label className="label" htmlFor="reg-email">{tr('ui.emailAddress')}</label>
              <input id="reg-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com" className="input" autoComplete="email" />
            </div>

            <div>
              <label className="label" htmlFor="phone">{tr('ui.phoneNumber')} <span className="normal-case font-normal text-rs-text-4">{tr('ui.optional')}</span></label>
              <input id="phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210" className="input" autoComplete="tel" />
            </div>

            <div>
              <label className="label" htmlFor="reg-password">{tr('ui.password')}</label>
              <input id="reg-password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)}
                placeholder={tr('ui.minimum8Characters')} className="input" autoComplete="new-password" minLength={8} />
            </div>

            <div>
              <label className="label" htmlFor="role">{tr('ui.accountType')}</label>
              <select id="role" value={role} onChange={(e) => setRole(e.target.value)} className="select">
                <option value="citizen">{tr('ui.citizenINeedHelpDuringEmergencies')}</option>
                <option value="responder">{tr('ui.responderIProvideEmergencyAssistance')}</option>
              </select>
              <p className="text-xs text-rs-text-4 mt-1">
                {role === 'responder' ? tr('ui.responderAccountsMayRequireApproval') : tr('ui.standardCitizenAccountWithFullAccess')}
              </p>
            </div>

            <button type="submit" disabled={loading} className="btn btn-primary w-full">
              {loading ? (
                <span className="flex items-center gap-2">
                  <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                  </svg>
                  {tr('ui.creatingAccount')}
                </span>
              ) : tr('ui.createAccount2')}
            </button>
          </form>

          <p className="mt-4 text-center text-sm text-rs-text-3">
            {tr('ui.alreadyHaveAnAccount')}{' '}
            <Link to="/login" className="text-rs-blue font-semibold hover:text-rs-blue-dark">{tr('ui.signIn')}</Link>
          </p>

          {role === 'responder' && (
            <div className="mt-6 p-4 rounded-lg bg-amber-900/20 border border-amber-800/50 text-amber-400 text-sm">
              <p className="font-semibold mb-1">{tr('ui.responderAccountsRequireAdminApproval')}</p>
              <p className="text-xs text-amber-300">
                {tr('ui.yourResponderAccountHasBeenCreatedBut2')}
              </p>
            </div>
          )}
        </div>

        <p className="text-center text-xs text-rs-text-4 mt-4">
          {tr('ui.byRegisteringYouAgreeToOurTerms')}
        </p>
      </div>
    </div>
  );
}
