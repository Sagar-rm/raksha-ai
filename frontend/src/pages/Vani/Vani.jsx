import { useTranslation } from '../../hooks/useTranslation';
import { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import useAppStore from '../../store/useAppStore';
import { chatWithVani } from '../../services/aiService';
import { LANGUAGES } from '../../constants/languages';
import { t } from '../../utils/languageHelper';
import { formatAbsoluteTime } from '../../utils/timestamp';

const QUICK_ACTIONS = [
  { label: 'What is my risk level?', prompt: 'What is my current risk level?' },
  { label: 'Find nearest shelter', prompt: 'Where is the nearest shelter to me?' },
  { label: 'Evacuation guidance', prompt: 'How do I evacuate from my location safely?' },
  { label: 'Emergency contacts', prompt: 'What are the important emergency contact numbers?' },
  { label: 'What should I do now?', prompt: 'What should I do right now for safety?' },
];

// Maximum time to wait for a provider response before treating it as failed.
const PROVIDER_TIMEOUT_MS = 28000;

export default function Vani() {
  const tr = useTranslation();
  const [messages, setMessages] = useState([
    {
      id: 0,
      role: 'assistant',
      text: tr('ui.namasteIAmVaniYourAiEmergency'),
      time: new Date().toISOString(),
      source: 'system',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [providerStatus, setProviderStatus] = useState('online'); // 'online' | 'offline'
  const [serverContext, setServerContext] = useState(null);
  const language = useAppStore((s) => s.language);
  const setLanguage = useAppStore((s) => s.setLanguage);
  const userLocation = useAppStore((s) => s.userLocation);
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const messagesEndRef = useRef(null);
  const abortControllerRef = useRef(null);
  const submittingRef = useRef(false);

  const hasLocation = userLocation?.lat != null && userLocation?.lng != null;

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Auto-recover: periodically probe whether Gemini is back online.
  useEffect(() => {
    if (!isAuthenticated) return;
    const interval = setInterval(async () => {
      // Only probe when idle; a lightweight check via the backend context
      // endpoint is not available, so we rely on the next user message to
      // re-detect provider status.
    }, 30000);
    return () => clearInterval(interval);
  }, [isAuthenticated]);

  const sendMessage = async (text) => {
    if (!text?.trim() || loading || submittingRef.current) return;
    submittingRef.current = true;

    const userMsg = { id: Date.now(), role: 'user', text, time: new Date().toISOString() };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    // Abort any previous in-flight request
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const abortController = new AbortController();
    abortControllerRef.current = abortController;

    // Timeout guard to prevent infinite loading
    const timeoutId = setTimeout(() => {
      if (!abortController.signal.aborted) {
        abortController.abort();
      }
    }, PROVIDER_TIMEOUT_MS);

    try {
      const location = hasLocation ? { lat: userLocation.lat, lng: userLocation.lng } : {};
      const history = messages.filter(m => m.id && !m.isError).slice(-6)
        .map(({role, text}) => ({role, text: text.slice(0, 2000)}));
      const result = await chatWithVani(text, language, location, history);

      if (abortController.signal.aborted) return;

      // Detect provider mode transition
      const isOffline = result.offline === true;
      if (isOffline && providerStatus === 'online') {
        setProviderStatus('offline');
      } else if (!isOffline && providerStatus === 'offline') {
        setProviderStatus('online');
      }

      if (result?.context) setServerContext(result.context);
      const aiMsg = {
        id: Date.now() + 1,
        role: 'assistant',
        text: result.response,
        time: new Date().toISOString(),
        source: result.source || 'unknown',
        provider: result.provider || null,
        model: result.model || null,
        offline: result.offline === true,
        geminiError: result.gemini_error,
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch (error) {
      if (abortController.signal.aborted) {
        // Request was aborted due to timeout; show offline assistance hint
        setProviderStatus('offline');
        setMessages((prev) => [...prev, {
          id: Date.now() + 1,
          role: 'assistant',
          text: tr('ui.aiProviderUnavailableOfflineAssistance'),
          time: new Date().toISOString(),
          isError: true,
          source: 'offline',
          provider: 'Local Knowledge Base',
        }]);
        return;
      }

      // Surface authentication errors clearly so the user can log in.
      if (error?.response?.status === 401) {
        setMessages((prev) => [...prev, {
          id: Date.now() + 1,
          role: 'assistant',
          text: tr('ui.yourSessionHasExpiredOrYouAre'),
          time: new Date().toISOString(),
          isError: true,
        }]);
        return;
      }

      // Any other error: attempt offline assistance rather than showing raw errors
      setProviderStatus('offline');
      setMessages((prev) => [...prev, {
        id: Date.now() + 1,
        role: 'assistant',
        text: tr('ui.aiProviderUnavailableOfflineAssistance'),
        time: new Date().toISOString(),
        isError: true,
        source: 'offline',
        provider: 'Local Knowledge Base',
      }]);
    } finally {
      clearTimeout(timeoutId);
      setLoading(false);
      submittingRef.current = false;
      abortControllerRef.current = null;
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendMessage(input);
  };

  const formatTime = (iso) => formatAbsoluteTime(iso, { hour: '2-digit', minute: '2-digit' }) || '';

  // Unauthenticated users receive a clear login requirement
  if (!isAuthenticated) {
    return (
      <div className="page-container bg-rs-bg flex items-center justify-center p-4">
        <div className="text-center max-w-md">
          <div className="w-14 h-14 rounded-2xl bg-rs-surface-2 border border-rs-border flex items-center justify-center mx-auto mb-4">
            <svg className="w-7 h-7 text-rs-text-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <h1 className="font-rajdhani font-bold text-2xl text-rs-text mb-2">{tr('ui.loginRequired')}</h1>
          <p className="text-sm text-rs-text-3 mb-6">
            {tr('ui.youMustBeSignedInToUse')}
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link to="/login" className="btn btn-primary no-underline">{t('signIn', language)}</Link>
            <Link to="/" className="btn btn-secondary no-underline">{t('home', language)}</Link>
          </div>
        </div>
      </div>
    );
  }

  const isOffline = providerStatus === 'offline';

  return (
    <div className="page-container bg-rs-bg">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 h-[calc(100dvh-64px)] min-h-[38rem] flex flex-col">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4 flex-shrink-0">
          <div className="flex-1 min-w-44">
            <h1 className="font-rajdhani font-bold text-2xl text-rs-text mb-2">{t('vaniAssistant', language)}</h1>
            <div className="flex items-center gap-2">
              <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                isOffline
                  ? 'bg-amber-900/30 text-amber-400 border border-amber-800/50'
                  : 'bg-emerald-900/30 text-emerald-400 border border-emerald-800/50'
              }`}>
                {isOffline ? tr('ui.offlineAssistance') : tr('ui.aiOnline')}
              </span>
            </div>
            <p className="text-xs text-rs-text-3 mt-1">
              {isOffline
                ? tr('ui.offlineAssistanceDescription')
                : tr('ui.geminiAiGuidanceFollowOfficialWarningsAvoid')}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="select text-xs w-32 py-2"
              aria-label={t('selectLanguage', language)}
            >
              {(LANGUAGES || []).map((lang) => (
                <option key={lang.code} value={lang.code}>{lang.flag} {lang.native}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Context status: VANI builds its context server-side from live backend data */}
        {!hasLocation && (
          <div className="alert-banner-warning mb-4 text-sm">
            <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <div className="flex-1">
              <span>{tr('ui.locationNotSetVaniCannotIncludeLocal')}</span>
            </div>
          </div>
        )}
        {serverContext && (
          <div className="card p-3 mb-4 text-xs text-rs-text-3 flex flex-wrap gap-x-4 gap-y-1">
            <span>
              {tr('ui.backendContext')} {serverContext.risk_score != null
                ? `${tr('ui.jeevanRiskScore')} ${serverContext.risk_score}/100 (${tr(serverContext.risk_level)})`
                : tr('ui.riskScoreUnavailable2')}
            </span>
            {serverContext.sources?.length > 0 && (
              <span>{tr('ui.sources')} {serverContext.sources.join(', ')}</span>
            )}
            {serverContext.missing_inputs?.length > 0 && (
              <span className="text-amber-500">{tr('ui.unavailable3')} {serverContext.missing_inputs.map(tr).join(', ')}</span>
            )}
          </div>
        )}

        {/* Chat area */}
        <div className="card flex-1 flex flex-col overflow-hidden min-h-80">
          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {messages.map((msg) => (
              <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                {msg.role === 'assistant' && (
                  <div className={`w-7 h-7 rounded-full text-white text-xs flex items-center justify-center font-bold flex-shrink-0 mr-2 mt-0.5 ${
                    msg.offline ? 'bg-amber-600' : 'bg-rs-blue'
                  }`}>V</div>
                )}
                <div className={`max-w-[80%] ${msg.role === 'user' ? 'order-first' : ''}`}>
                  <div className={`px-4 py-3 rounded-2xl text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-rs-blue text-white rounded-br-sm'
                      : msg.isError
                        ? 'bg-red-900/20 text-red-400 border border-red-800/50 rounded-bl-sm'
                        : 'bg-rs-surface-2 text-rs-text-2 border border-rs-border rounded-bl-sm'
                  }`}>
                    <span dir="auto">{msg.id === 0 || msg.isError ? tr(msg.text) : msg.text}</span>
                    {msg.role === 'assistant' && msg.source && msg.source !== 'unknown' && (
                      <div className="flex items-center gap-1 mt-2 pt-2 border-t border-current/20">
                        <span className="text-[10px] text-rs-text-4">{t('source', language)}:</span>
                        <span className={`text-[10px] px-1.5 py-0.5 rounded ${
                          msg.offline
                            ? 'bg-amber-900/30 text-amber-400'
                            : 'bg-emerald-900/30 text-emerald-400'
                        }`}>
                          {msg.provider || msg.source}{msg.model ? ` · ${msg.model}` : ''}
                        </span>
                      </div>
                    )}
                    {msg.offline && msg.geminiError && (
                      <p className="text-[9px] text-rs-text-4 mt-1 italic">
                        {tr('ui.geminiUnavailableReason', { reason: msg.geminiError })}
                      </p>
                    )}
                  </div>
                  <p className={`text-[10px] mt-1 ${msg.role === 'user' ? 'text-right' : 'text-left'} text-rs-text-4`}>
                    {formatTime(msg.time)}
                  </p>
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex justify-start">
                <div className="w-7 h-7 rounded-full bg-rs-blue text-white text-xs flex items-center justify-center font-bold flex-shrink-0 mr-2 mt-0.5">V</div>
                <div className="bg-rs-surface-2 border border-rs-border px-4 py-3 rounded-2xl rounded-bl-sm">
                  <div className="flex gap-1.5 items-center">
                    <div className="w-1.5 h-1.5 bg-rs-text-4 rounded-full" style={{ animation: 'pulse 1.2s ease-in-out 0s infinite' }} />
                    <div className="w-1.5 h-1.5 bg-rs-text-4 rounded-full" style={{ animation: 'pulse 1.2s ease-in-out 0.2s infinite' }} />
                    <div className="w-1.5 h-1.5 bg-rs-text-4 rounded-full" style={{ animation: 'pulse 1.2s ease-in-out 0.4s infinite' }} />
                  </div>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Quick actions */}
          <div className="flex-shrink-0 px-4 py-2 border-t border-rs-border bg-rs-surface-2">
            <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
              {QUICK_ACTIONS.map((action) => (
                <button key={action.label} onClick={() => sendMessage(tr(action.prompt))}
                  className="pill text-xs whitespace-nowrap cursor-pointer hover:bg-rs-blue hover:text-white hover:border-rs-blue transition-colors flex-shrink-0"
                  disabled={loading}>
                  {tr(action.label)}
                </button>
              ))}
            </div>
          </div>

          {/* Input */}
          <div className="flex-shrink-0 p-4 border-t border-rs-border">
            <form onSubmit={handleSubmit} className="flex gap-2">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={tr('ui.askVaniAnythingAboutEmergencyPreparedness')}
                className="input flex-1 text-sm"
                disabled={loading}
                aria-label={tr('ui.messageInput')}
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                className="btn btn-primary flex-shrink-0"
                aria-label={t('sendMessage', language)}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                </svg>
              </button>
            </form>
            <p className="text-[10px] text-rs-text-4 mt-2 text-center">
              {tr('ui.vaniProvidesGuidanceOnlyForLifeThreatening')} <strong>112</strong>.
            </p>
          </div>
        </div>

        <style>{`
          @keyframes pulse {
            0%, 80%, 100% { opacity: 0.3; transform: scale(0.8); }
            40% { opacity: 1; transform: scale(1); }
          }
        `}</style>
      </div>
    </div>
  );
}
