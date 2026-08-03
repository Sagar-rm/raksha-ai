import { useState, useRef, useEffect } from 'react';
import useAppStore from '../../store/useAppStore';
import { chatWithVani } from '../../services/aiService';
import { LANGUAGES } from '../../constants/languages';

const QUICK_ACTIONS = [
  { label: 'My Risk Level', prompt: 'What is my current risk level?' },
  { label: 'Nearest Shelter', prompt: 'Where is the nearest shelter?' },
  { label: 'Evacuation Route', prompt: 'How do I evacuate from my location?' },
  { label: 'Family Status', prompt: 'Are my family members safe?' },
  { label: 'What to do?', prompt: 'What should I do right now?' },
];

const SAMPLE_PROMPTS = {
  en: ['What is the risk in my area?', 'Where is the nearest shelter?', 'How do I evacuate?'],
  hi: ['मेरे क्षेत्र में जोखिम क्या है?', 'निकटतम आश्रय कहाँ है?', 'paani aa gaya kya?'],
  bn: ['আমার এলাকায় ঝুঁকি কী?', 'নিকটতম আশ্রয় কোথায়?', 'কীভাবে নিরাপদ স্থানে যাব?'],
};

export default function Vani() {
  const [messages, setMessages] = useState([
    {
      id: 0, role: 'assistant',
      text: "Namaste! I am VANI — your AI emergency assistant. I can help you in 14 Indian languages. Ask me about risk levels, evacuation routes, shelters, or family safety. How can I help you?",
      time: new Date().toISOString(),
      lang: 'en',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const language = useAppStore((s) => s.language);
  const setLanguage = useAppStore((s) => s.setLanguage);
  const messagesEndRef = useRef(null);
  const recognitionRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendMessage = async (text) => {
    if (!text?.trim()) return;
    const userMsg = { id: messages.length, role: 'user', text, time: new Date().toISOString(), lang: language };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    const result = await chatWithVani(text, language, { location: 'Guwahati, Assam', riskScore: 73 });
    const aiMsg = { id: messages.length + 1, role: 'assistant', text: result.response, time: new Date().toISOString(), lang: language };
    setMessages(prev => [...prev, aiMsg]);
    setLoading(false);

    // Text to speech
    if ('speechSynthesis' in window) {
      const utterance = new SpeechSynthesisUtterance(result.response);
      utterance.lang = language === 'hi' ? 'hi-IN' : language === 'bn' ? 'bn-IN' : 'en-IN';
      utterance.rate = 0.9;
      window.speechSynthesis.speak(utterance);
    }
  };

  const startListening = () => {
    if (!('webkitSpeechRecognition' in window)) {
      alert('Voice input not supported in this browser. Please type your message.');
      return;
    }
    const recognition = new window.webkitSpeechRecognition();
    recognition.lang = language === 'hi' ? 'hi-IN' : language === 'bn' ? 'bn-IN' : 'en-IN';
    recognition.onresult = (e) => setInput(e.results[0][0].transcript);
    recognition.onend = () => setListening(false);
    recognition.start();
    setListening(true);
    recognitionRef.current = recognition;
  };

  const speakText = (text) => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = language === 'hi' ? 'hi-IN' : 'en-IN';
      u.rate = 0.9;
      window.speechSynthesis.speak(u);
    }
  };

  const currentLang = LANGUAGES.find(l => l.code === language) || LANGUAGES[0];
  const samples = SAMPLE_PROMPTS[language] || SAMPLE_PROMPTS.en;

  return (
    <div className="min-h-[calc(100vh-64px)] flex flex-col lg:flex-row bg-raksha-bg overflow-x-hidden">
      
      {/* Mobile Top Controls Bar */}
      <div className="lg:hidden flex items-center justify-between p-3 bg-raksha-card border-b border-raksha-border">
        <div className="flex items-center gap-2">
          <span className="text-xl">🎙️</span>
          <span className="font-rajdhani font-bold text-raksha-text">VANI Assistant</span>
          <span className="text-xs text-raksha-text-muted">({currentLang.native})</span>
        </div>
        <button
          onClick={() => setSidebarOpen(!sidebarOpen)}
          className="btn btn-ghost text-xs py-1.5 px-3 border-raksha-border min-h-[36px]"
        >
          {sidebarOpen ? '✕ Close' : '🌐 Settings'}
        </button>
      </div>

      {/* Sidebar */}
      <div className={`
        w-full lg:w-72 border-b lg:border-b-0 lg:border-r border-raksha-border p-3 sm:p-4 flex-col gap-4 bg-raksha-bg
        ${sidebarOpen ? 'flex' : 'hidden lg:flex'}
      `}>
        {/* Language Selection */}
        <div>
          <p className="section-title mb-2">SELECT LANGUAGE</p>
          <div className="grid grid-cols-2 lg:grid-cols-1 gap-1 max-h-48 lg:max-h-64 overflow-y-auto pr-1">
            {LANGUAGES.map(lang => (
              <button
                key={lang.code}
                onClick={() => { setLanguage(lang.code); setSidebarOpen(false); }}
                className={`flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs sm:text-sm transition-all text-left min-h-[38px]
                  ${language === lang.code ? 'bg-raksha-purple/15 text-raksha-purple border border-raksha-purple/30' : 'text-raksha-text-secondary hover:bg-raksha-card-light hover:text-raksha-text border border-transparent'}`}
              >
                <span>{lang.flag}</span>
                <span className="font-rajdhani font-semibold truncate">{lang.native}</span>
              </button>
            ))}
          </div>
        </div>

        <hr className="divider my-1" />

        {/* Quick Actions */}
        <div>
          <p className="section-title mb-2">QUICK ACTIONS</p>
          <div className="flex flex-wrap lg:flex-col gap-1.5">
            {QUICK_ACTIONS.map(action => (
              <button
                key={action.label}
                onClick={() => { sendMessage(action.prompt); setSidebarOpen(false); }}
                className="text-xs text-left px-2.5 py-2 rounded-lg bg-raksha-card-light border border-raksha-border text-raksha-text-secondary hover:text-raksha-text hover:border-raksha-purple/30 transition-all font-rajdhani font-semibold min-h-[36px]"
              >
                {action.label}
              </button>
            ))}
          </div>
        </div>

        <hr className="divider my-1" />

        {/* Sample Prompts */}
        <div className="hidden lg:block">
          <p className="section-title mb-2">TRY IN {currentLang.native.toUpperCase()}</p>
          {samples.map((s, i) => (
            <button key={i} onClick={() => sendMessage(s)}
              className="block text-left text-[11px] text-raksha-text-muted hover:text-raksha-text mb-1.5 transition-colors leading-snug">
              "{s}"
            </button>
          ))}
        </div>
      </div>

      {/* Chat Area */}
      <div className="flex-1 flex flex-col h-[calc(100vh-120px)] lg:h-[calc(100vh-64px)]">
        {/* Header (Desktop) */}
        <div className="hidden lg:flex border-b border-raksha-border px-6 py-3 items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="relative w-10 h-10 rounded-full bg-gradient-to-br from-raksha-purple/30 to-raksha-blue/30 border border-raksha-purple/30 flex items-center justify-center text-xl">
              🎙️
              <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-raksha-green rounded-full border border-raksha-bg animate-pulse-green" />
            </div>
            <div>
              <p className="font-rajdhani font-bold text-raksha-text">VANI</p>
              <p className="text-[10px] text-raksha-text-muted">Voice & AI Navigation Intelligence · {currentLang.native}</p>
            </div>
          </div>
          <span className="badge badge-ai">⚡ Claude AI</span>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {messages.map((msg) => (
            <div key={msg.id} className={`flex gap-2.5 sm:gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}>
              <div className={`w-8 h-8 rounded-full flex items-center justify-center text-base sm:text-lg flex-shrink-0
                ${msg.role === 'assistant' ? 'bg-raksha-purple/20 border border-raksha-purple/30' : 'bg-raksha-blue/20 border border-raksha-blue/30'}`}>
                {msg.role === 'assistant' ? '🎙️' : '👤'}
              </div>
              <div className={`max-w-[85%] sm:max-w-xl ${msg.role === 'user' ? 'items-end' : 'items-start'} flex flex-col`}>
                <div className={`px-3.5 sm:px-4 py-2.5 sm:py-3 rounded-2xl text-xs sm:text-sm leading-relaxed
                  ${msg.role === 'assistant'
                    ? 'bg-raksha-card border border-raksha-purple/20 text-raksha-text rounded-tl-none'
                    : 'bg-raksha-blue/15 border border-raksha-blue/20 text-raksha-text rounded-tr-none'
                  }`}>
                  {msg.text}
                </div>
                <div className={`flex items-center gap-2 mt-1 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}>
                  <span className="text-[10px] font-mono text-raksha-text-muted">
                    {new Date(msg.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                  {msg.role === 'assistant' && (
                    <button onClick={() => speakText(msg.text)} className="text-[10px] text-raksha-text-muted hover:text-raksha-purple transition-colors p-1">
                      🔊
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
          {loading && (
            <div className="flex gap-3">
              <div className="w-8 h-8 rounded-full bg-raksha-purple/20 border border-raksha-purple/30 flex items-center justify-center">🎙️</div>
              <div className="bg-raksha-card border border-raksha-purple/20 px-4 py-3 rounded-2xl rounded-tl-none">
                <div className="flex gap-1.5">
                  <span className="w-2 h-2 bg-raksha-purple rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                  <span className="w-2 h-2 bg-raksha-purple rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                  <span className="w-2 h-2 bg-raksha-purple rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                </div>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input Bar */}
        <div className="border-t border-raksha-border p-3 sm:p-4 bg-raksha-bg">
          <div className="flex gap-2 max-w-3xl mx-auto items-center">
            <button
              onClick={startListening}
              className={`btn text-sm px-3.5 flex-shrink-0 min-h-[44px] ${listening ? 'btn-danger animate-pulse-red' : 'btn-ghost border-raksha-purple/30 text-raksha-purple hover:bg-raksha-purple/5'}`}
              title="Voice Input"
              aria-label="Voice Input"
            >
              {listening ? '🔴' : '🎙️'}
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && sendMessage(input)}
              placeholder={`Ask VANI in ${currentLang.native}...`}
              className="flex-1 bg-raksha-card-light border border-raksha-border rounded-xl px-3.5 sm:px-4 py-2.5 text-xs sm:text-sm text-raksha-text placeholder-raksha-text-muted focus:outline-none focus:border-raksha-purple/50 min-h-[44px]"
            />
            <button onClick={() => sendMessage(input)} disabled={!input.trim() || loading}
              className="btn btn-ai text-xs sm:text-sm px-4 sm:px-6 min-h-[44px]">
              Send
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
