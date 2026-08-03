import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import useAppStore from '../../store/useAppStore';
import { LANGUAGES } from '../../constants/languages';

const COUNTERS = [
  { label: 'Lives Protected', target: 248000, suffix: '+', color: '#00e5a0' },
  { label: 'Alerts Sent', target: 18400, suffix: '+', color: '#2dd4f5' },
  { label: 'Districts Covered', target: 742, suffix: '', color: '#a78bfa' },
];

const FEATURES = [
  {
    icon: '🤖', title: 'AI Prediction', badge: 'ASTRA Engine',
    desc: 'Claude-powered disaster prediction with 94% accuracy. Real-time analysis of weather, seismic, and terrain data across all of India.',
    color: '#a78bfa',
  },
  {
    icon: '📡', title: 'Offline Mode', badge: 'Works on 2G',
    desc: 'Core features work without internet. Mesh network mode lets nearby devices share alerts. SMS fallback for feature phones.',
    color: '#2dd4f5',
  },
  {
    icon: '🗣️', title: 'Multilingual', badge: '14 Languages',
    desc: 'Alerts and AI responses in Hindi, Bengali, Tamil, Telugu, Marathi, Gujarati, and 8 more Indian languages. Bhojpuri dialect supported.',
    color: '#f5a623',
  },
];

const TICKER_ALERTS = [
  '🌊 FLOOD WARNING issued for Brahmaputra Basin — 31 hours ago',
  '🌀 Cyclone DANA approaching Odisha coast — Landfall in 18h',
  '🔥 HEATWAVE alert active across Rajasthan & Gujarat — 48 hours',
  '🆘 247 SOS requests resolved in last 24 hours',
  '🚁 NDRF teams deployed at 12 locations across Assam',
  '🏠 84,000 people evacuated safely to 30 shelters',
];

function AnimatedCounter({ target, suffix, color }) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let start = 0;
    const duration = 2000;
    const step = target / (duration / 16);
    const timer = setInterval(() => {
      start += step;
      if (start >= target) { setCount(target); clearInterval(timer); }
      else setCount(Math.floor(start));
    }, 16);
    return () => clearInterval(timer);
  }, [target]);

  return (
    <span className="font-mono font-bold text-3xl sm:text-4xl" style={{ color }}>
      {count.toLocaleString('en-IN')}{suffix}
    </span>
  );
}

export default function Home() {
  const activeAlerts = useAppStore((s) => s.activeAlerts);

  return (
    <div className="min-h-screen bg-raksha-bg overflow-x-hidden">

      {/* Live Ticker */}
      <div className="bg-raksha-red/10 border-b border-raksha-red/20 py-1.5 overflow-hidden">
        <div className="flex gap-8 sm:gap-12 animate-ticker whitespace-nowrap">
          {[...TICKER_ALERTS, ...TICKER_ALERTS].map((t, i) => (
            <span key={i} className="text-xs font-mono text-raksha-text-secondary flex-shrink-0">
              <span className="text-raksha-red font-bold mr-2">LIVE</span>
              {t}
              <span className="mx-4 sm:mx-8 text-raksha-border">|</span>
            </span>
          ))}
        </div>
      </div>

      {/* Hero Section */}
      <section className="relative overflow-hidden py-12 sm:py-20 lg:py-24">
        {/* Background Effects */}
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[300px] sm:w-[600px] h-[300px] sm:h-[600px] rounded-full opacity-5"
            style={{ background: 'radial-gradient(circle, #2dd4f5, transparent 70%)' }} />
          <div className="absolute top-1/4 right-1/4 w-48 sm:w-64 h-48 sm:h-64 rounded-full opacity-5"
            style={{ background: 'radial-gradient(circle, #ff3b5c, transparent 70%)' }} />
          <div className="absolute bottom-1/4 left-1/4 w-36 sm:w-48 h-36 sm:h-48 rounded-full opacity-5"
            style={{ background: 'radial-gradient(circle, #a78bfa, transparent 70%)' }} />
        </div>

        <div className="relative max-w-5xl mx-auto px-4 sm:px-6 text-center">
          {/* Badge */}
          <div className="inline-flex items-center gap-2 px-3 sm:px-4 py-1.5 rounded-full bg-raksha-blue/10 border border-raksha-blue/30 mb-4 sm:mb-6 animate-fade-in max-w-full">
            <span className="w-2 h-2 bg-raksha-green rounded-full animate-pulse-green flex-shrink-0" />
            <span className="text-[10px] sm:text-xs font-mono text-raksha-blue tracking-widest uppercase truncate">
              ASTRA Engine Active · {activeAlerts.length} Live Alerts
            </span>
          </div>

          {/* Heading */}
          <h1 className="font-rajdhani font-bold text-white mb-4 animate-slide-up text-3xl min-[400px]:text-4xl sm:text-5xl lg:text-6xl tracking-tight leading-tight">
            India's AI Disaster
            <br />
            <span style={{ background: 'linear-gradient(135deg, #ff3b5c, #f5a623, #2dd4f5)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
              Response Platform
            </span>
          </h1>

          <p className="text-raksha-text-secondary text-sm sm:text-base lg:text-lg max-w-2xl mx-auto mb-4 leading-relaxed animate-fade-in px-2">
            RAKSHA AI combines real-time weather data, seismic feeds, and Claude AI to predict disasters,
            calculate your personal risk score, and guide 1.2 billion Indians to safety.
          </p>

          <p className="font-rajdhani font-bold text-lg sm:text-xl lg:text-2xl tracking-widest text-raksha-text-muted mb-8 animate-fade-in">
            PREDICT &nbsp;·&nbsp; PROTECT &nbsp;·&nbsp; SURVIVE
          </p>

          {/* CTAs */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-4 max-w-md sm:max-w-none mx-auto animate-fade-in">
            <Link to="/dashboard" className="btn btn-primary text-sm sm:text-base w-full sm:w-auto px-6 sm:px-8 py-3 no-underline">
              🗺️ View Live Map
            </Link>
            <Link to="/sos" className="btn btn-danger text-sm sm:text-base w-full sm:w-auto px-6 sm:px-8 py-3 no-underline">
              🆘 Send SOS
            </Link>
            <Link to="/vani" className="btn btn-ai text-sm sm:text-base w-full sm:w-auto px-6 sm:px-8 py-3 no-underline">
              🎙️ Talk to VANI
            </Link>
          </div>
        </div>
      </section>

      {/* Animated Counters */}
      <section className="border-y border-raksha-border bg-raksha-card py-8 sm:py-12">
        <div className="max-w-4xl mx-auto px-4 sm:px-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 sm:gap-8 text-center">
            {COUNTERS.map((c) => (
              <div key={c.label} className="p-2">
                <AnimatedCounter target={c.target} suffix={c.suffix} color={c.color} />
                <p className="font-rajdhani font-semibold text-raksha-text-secondary mt-1 text-sm sm:text-base tracking-wide">{c.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Feature Cards */}
      <section className="py-12 sm:py-16 max-w-5xl mx-auto px-4 sm:px-6">
        <p className="section-title text-center mb-2">PLATFORM CAPABILITIES</p>
        <h2 className="font-rajdhani font-bold text-2xl sm:text-3xl text-center text-raksha-text mb-8 sm:mb-10">
          Built for India's Real-World Emergencies
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {FEATURES.map((f) => (
            <div key={f.title} className="card hover:scale-[1.02] transition-transform p-5 sm:p-6"
              style={{ borderColor: f.color + '30' }}>
              <div className="w-12 h-12 rounded-xl flex items-center justify-center text-2xl mb-4"
                style={{ background: f.color + '15', border: `1px solid ${f.color}30` }}>
                {f.icon}
              </div>
              <div className="flex items-center gap-2 mb-2 flex-wrap">
                <h3 className="font-rajdhani font-bold text-lg text-raksha-text">{f.title}</h3>
                <span className="badge badge-ai text-[10px]">{f.badge}</span>
              </div>
              <p className="text-xs sm:text-sm text-raksha-text-secondary leading-relaxed">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Jeevan Score Explainer */}
      <section className="py-12 sm:py-16 bg-raksha-card border-y border-raksha-border">
        <div className="max-w-4xl mx-auto px-4 sm:px-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 items-center">
            <div>
              <p className="section-title mb-2">INNOVATION SPOTLIGHT</p>
              <h2 className="font-rajdhani font-bold text-2xl sm:text-3xl text-raksha-text mb-4">
                What is a <span style={{ color: '#00e5a0' }}>Jeevan Score</span>?
              </h2>
              <p className="text-xs sm:text-sm text-raksha-text-secondary mb-4 leading-relaxed">
                India's first hyperlocal disaster risk score — calculated for your exact street corner, not just your district.
                Updated every 30 minutes using real weather data, seismic feeds, and ASTRA AI analysis.
              </p>
              <div className="space-y-2">
                {[
                  'Current rainfall intensity & river water levels',
                  'Historical disaster patterns for your location',
                  'Terrain elevation & proximity to flood zones',
                  'Building density & drainage infrastructure',
                ].map((item, i) => (
                  <div key={i} className="flex items-start gap-2 text-xs sm:text-sm text-raksha-text-secondary">
                    <span className="text-raksha-green mt-0.5 flex-shrink-0">✓</span>
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </div>
            {/* Score Demo Visual */}
            <div className="card border-raksha-green/30 bg-raksha-green/5 p-5 sm:p-6">
              <p className="section-title mb-3">SAMPLE JEEVAN SCORE</p>
              <div className="flex items-end gap-3 mb-3">
                <span className="font-mono font-bold text-5xl sm:text-6xl" style={{ color: '#f5a623' }}>73</span>
                <div className="pb-1">
                  <p className="font-mono text-raksha-text-muted text-xs sm:text-sm">/100</p>
                  <p className="font-rajdhani font-bold text-raksha-amber text-sm sm:text-base">Very High Risk</p>
                </div>
              </div>
              <div className="h-3 w-full bg-raksha-border rounded-full overflow-hidden mb-3">
                <div className="h-full rounded-full w-[73%]"
                  style={{ background: 'linear-gradient(to right, #f5a62399, #f5a623)', boxShadow: '0 0 10px #f5a62380' }} />
              </div>
              <p className="text-xs text-raksha-text-muted">📍 Guwahati, Assam · Updated 2 min ago</p>
              <p className="text-xs text-raksha-green mt-2">⚡ Powered by ASTRA Engine</p>
            </div>
          </div>
        </div>
      </section>

      {/* Supported Languages */}
      <section className="py-12 sm:py-16 max-w-5xl mx-auto px-4 sm:px-6">
        <p className="section-title text-center mb-2">LANGUAGE SUPPORT</p>
        <h2 className="font-rajdhani font-bold text-2xl sm:text-3xl text-center text-raksha-text mb-8">
          Alerts in Your Language
        </h2>
        <div className="flex flex-wrap justify-center gap-2.5 sm:gap-3">
          {LANGUAGES.map((lang) => (
            <div key={lang.code}
              className="flex items-center gap-2 px-3 sm:px-4 py-2 rounded-xl bg-raksha-card border border-raksha-border hover:border-raksha-blue/30 transition-colors text-xs sm:text-sm">
              <span className="text-base sm:text-lg">{lang.flag}</span>
              <span className="font-rajdhani font-semibold text-raksha-text">{lang.native}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-raksha-border py-8 bg-raksha-card">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left">
          <div className="flex items-center gap-2">
            <span className="text-xl">🛡️</span>
            <div>
              <p className="font-rajdhani font-bold text-raksha-text">RAKSHA AI</p>
              <p className="text-[10px] text-raksha-text-muted">Built by Sagar · BIT Bengaluru</p>
            </div>
          </div>
          <div className="flex items-center gap-4 text-xs sm:text-sm text-raksha-text-muted">
            <Link to="/about" className="hover:text-raksha-blue no-underline transition-colors">About</Link>
            <a href="https://github.com/Sagar-rm/raksha-ai" target="_blank" rel="noopener noreferrer"
              className="hover:text-raksha-blue no-underline transition-colors flex items-center gap-1">
              <span>GitHub</span> ↗
            </a>
            <Link to="/dashboard" className="btn btn-primary text-xs py-1.5 px-4 no-underline">Launch App</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
