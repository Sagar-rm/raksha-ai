import { useState, useRef, useEffect } from 'react';
import useAppStore from '../../store/useAppStore';
import { chatWithVani } from '../../services/aiService';
import { LANGUAGES } from '../../constants/languages';

const QUICK_ACTIONS = [
  { label: 'What is my risk level?', prompt: 'What is my current risk level?' },
  { label: 'Find nearest shelter', prompt: 'Where is the nearest shelter to me?' },
  { label: 'Evacuation guidance', prompt: 'How do I evacuate from my location safely?' },
  { label: 'Emergency contacts', prompt: 'What are the important emergency contact numbers?' },
  { label: 'What should I do now?', prompt: 'What should I do right now for safety?' },
];

export default function Vani() {
  const [messages, setMessages] = useState([
    {
      id: 0,
      role: 'assistant',
      text: "Namaste! I am VANI, your AI emergency assistant. I can help you in 14 Indian languages. Ask me about risk levels, evacuation routes, shelters, or emergency preparedness. How can I help you today?",
      time: new Date().toISOString(),
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const language = useAppStore((s) => s.language);
  const setLanguage = useAppStore((s) => s.setLanguage);
  const userLocation = useAppStore((s) => s.userLocation);
  const jeevanScore = useAppStore((s) => s.jeevanScore);
  const activeAlerts = useAppStore((s) => s.activeAlerts);
  const messagesEndRef = useRef(null);

  // Build dynamic context for VANI
  const buildContext = () => {
    const criticalAlerts = activeAlerts.filter((a) => a.severity === 'critical');
    const activeDisaster = criticalAlerts.length > 0
      ? criticalAlerts.map((a) => `${a.name} (${a.severity})`).join('; ')
      : 'No critical alerts in your area';

    const locationStr = userLocation?.city
      ? `${userLocation.city} (${userLocation.lat.toFixed(4)}, ${userLocation.lng.toFixed(4)})`
      : 'Location not available (enable GPS for accurate guidance)';

    const riskScore = jeevanScore?.score;
    const riskLevel = riskScore !== null
      ? (riskScore >= 70 ? 'High' : riskScore >= 40 ? 'Moderate' : 'Low')
      : 'Unknown (Jeevan Score not available)';

    const nearestShelter = 'Use "Find nearest shelter" quick action for real-time data';

    return {
      location: locationStr,
      riskScore: riskScore ?? null,
      riskLevel,
      nearestShelter,
      activeDisaster,
      hasLocation: !!userLocation?.lat && !!userLocation?.lng,
      isDemoData: riskScore === null || !userLocation?.lat,
    };
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendMessage = async (text) => {
    if (!text?.trim() || loading) return;
    const userMsg = { id: Date.now(), role: 'user', text, time: new Date().toISOString() };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const context = buildContext();
      const result = await chatWithVani(text, language, context);
      const aiMsg = {
        id: Date.now() + 1,
        role: 'assistant',
        text: result.response,
        time: new Date().toISOString(),
        source: result.source || 'unknown',
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch {
      setMessages((prev) => [...prev, {
        id: Date.now() + 1,
        role: 'assistant',
        text: 'Sorry, I could not reach the AI service. Please try again or call 112 for immediate help.',
        time: new Date().toISOString(),
        isError: true,
      }]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendMessage(input);
  };

  const formatTime = (iso) => {
    try { return new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }); }
    catch { return ''; }
  };

  const context = buildContext();

  return (
    <div className="page-container bg-rs-bg">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 h-[calc(100vh-64px)] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between mb-4 flex-shrink-0">
          <div>
            <h1 className="page-title">VANI AI Assistant</h1>
            <p className="page-subtitle">Your multilingual emergency guidance assistant</p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="select text-xs w-32 py-2"
              aria-label="Select language"
            >
              {(LANGUAGES || []).map((lang) => (
                <option key={lang.code} value={lang.code}>{lang.flag} {lang.native}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Context status */}
        {(context.isDemoData || !context.hasLocation) && (
          <div className="alert-banner-warning mb-4 text-sm">
            <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <div className="flex-1">
              {!context.hasLocation && <span>Location unavailable — responses may be less accurate. </span>}
              {context.isDemoData && <span>Using demo data — Jeevan Score and alerts not live.</span>}
            </div>
          </div>
        )}

        {/* Chat area */}
        <div className="card flex-1 flex flex-col overflow-hidden">
          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {messages.map((msg) => (
              <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                {msg.role === 'assistant' && (
                  <div className="w-7 h-7 rounded-full bg-rs-blue text-white text-xs flex items-center justify-center font-bold flex-shrink-0 mr-2 mt-0.5">V</div>
                )}
                <div className={`max-w-[80%] ${msg.role === 'user' ? 'order-first' : ''}`}>
                  <div className={`px-4 py-3 rounded-2xl text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-rs-blue text-white rounded-br-sm'
                      : msg.isError
                      ? 'bg-red-900/20 text-red-400 border border-red-800/50 rounded-bl-sm'
                      : 'bg-rs-surface-2 text-rs-text-2 border border-rs-border rounded-bl-sm'
                  }`}>
                    {msg.text}
                    {msg.role === 'assistant' && msg.source && msg.source !== 'unknown' && (
                      <div className="flex items-center gap-1 mt-2 pt-2 border-t border-current/20">
                        <span className="text-[10px] text-rs-text-4">Source:</span>
                        <span className={`text-[10px] px-1.5 py-0.5 rounded ${
                          msg.source.includes('demo') ? 'bg-amber-900/30 text-amber-400' : 'bg-emerald-900/30 text-emerald-400'
                        }`}>
                          {msg.source === 'demo-fallback' ? 'Demo Fallback' : msg.source}
                        </span>
                      </div>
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
                <button key={action.label} onClick={() => sendMessage(action.prompt)}
                  className="pill text-xs whitespace-nowrap cursor-pointer hover:bg-rs-blue hover:text-white hover:border-rs-blue transition-colors flex-shrink-0">
                  {action.label}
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
                placeholder="Ask VANI anything about emergency preparedness…"
                className="input flex-1 text-sm"
                disabled={loading}
                aria-label="Message input"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                className="btn btn-primary flex-shrink-0"
                aria-label="Send message"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                </svg>
              </button>
            </form>
            <p className="text-[10px] text-rs-text-4 mt-2 text-center">
              VANI provides guidance only. For life-threatening emergencies, call <strong>112</strong>.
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
