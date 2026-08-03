import { Link } from 'react-router-dom';

const TECH_STACK = [
  { name: 'React 19', role: 'Frontend Framework', icon: '⚛️', color: '#61dafb' },
  { name: 'FastAPI', role: 'Backend API', icon: '⚡', color: '#009688' },
  { name: 'Claude AI', role: 'AI Engine (ASTRA)', icon: '🤖', color: '#a78bfa' },
  { name: 'OpenWeatherMap', role: 'Real-time Weather', icon: '🌤️', color: '#2dd4f5' },
  { name: 'USGS Feed', role: 'Earthquake Data', icon: '🔴', color: '#e74c3c' },
  { name: 'PostgreSQL', role: 'Primary Database', icon: '🐘', color: '#336791' },
  { name: 'Leaflet.js', role: 'Interactive Maps', icon: '🗺️', color: '#00e5a0' },
  { name: 'Tailwind CSS', role: 'Styling', icon: '🎨', color: '#38bdf8' },
  { name: 'Recharts', role: 'Data Visualization', icon: '📈', color: '#f5a623' },
  { name: 'Zustand', role: 'State Management', icon: '🐻', color: '#ff6b35' },
  { name: 'Vercel', role: 'Frontend Deploy', icon: '▲', color: '#ffffff' },
  { name: 'Render', role: 'Backend Deploy', icon: '🚀', color: '#46e3b7' },
];

const JEEVAN_FACTORS = [
  { factor: 'Rainfall Intensity', weight: '25%', icon: '🌧️' },
  { factor: 'River Water Levels', weight: '20%', icon: '🌊' },
  { factor: 'Historical Disasters', weight: '15%', icon: '📊' },
  { factor: 'Terrain Elevation', weight: '15%', icon: '⛰️' },
  { factor: 'Soil Saturation', weight: '10%', icon: '🌱' },
  { factor: 'Building Density', weight: '10%', icon: '🏘️' },
  { factor: 'ASTRA AI Analysis', weight: '5%', icon: '⚡' },
];

const FEATURES_LIST = [
  { icon: '🎯', name: 'Jeevan Score', desc: 'Hyperlocal 0-100 disaster risk score, updated every 30 minutes' },
  { icon: '⚡', name: 'ASTRA Engine', desc: 'Claude-powered AI prediction with 94% accuracy' },
  { icon: '🎬', name: 'Disaster Replay', desc: 'Historical disaster time-lapse with RAKSHA alerts overlaid' },
  { icon: '📰', name: 'AI Situation Report', desc: 'Auto-generated 2-paragraph briefings per active disaster' },
  { icon: '🛣️', name: 'Route Crowd Verification', desc: 'Community-verified evacuation routes in real time' },
  { icon: '👻', name: 'Ghost Member Detection', desc: 'Auto-flags missing family members during active disasters' },
  { icon: '🗣️', name: 'VANI Dialect Support', desc: 'Understands informal Hindi, Bhojpuri, and regional dialects' },
  { icon: '📱', name: 'SMS Backup Generator', desc: 'Emergency SMS for feature phones without internet' },
  { icon: '🏠', name: 'AI Shelter Recommender', desc: 'Picks best shelter based on family size, elderly status, distance' },
  { icon: '🚁', name: 'AI Task Optimizer', desc: 'Optimizes rescue team assignments, saves ~34 minutes response time' },
];

export default function About() {
  return (
    <div className="min-h-screen bg-raksha-bg overflow-x-hidden">
      <div className="max-w-5xl mx-auto px-4 py-8 sm:py-10">

        {/* Header */}
        <div className="text-center mb-8 sm:mb-12">
          <div className="text-4xl sm:text-5xl mb-3 sm:mb-4">🛡️</div>
          <h1 className="font-rajdhani font-bold text-3xl sm:text-4xl text-white mb-2 sm:mb-3">How RAKSHA AI Works</h1>
          <p className="text-raksha-text-muted text-xs sm:text-sm max-w-2xl mx-auto px-2">
            A full-stack disaster prediction and emergency response platform built for India's 1.2 billion people.
            Built by Sagar · BIT Bengaluru.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 mt-4 sm:mt-6">
            <a href="https://github.com/Sagar-rm/raksha-ai" target="_blank" rel="noopener noreferrer"
              className="btn btn-ghost text-xs sm:text-sm border-raksha-border hover:border-raksha-blue min-h-[44px] w-full sm:w-auto">
              ⭐ View on GitHub
            </a>
            <Link to="/dashboard" className="btn btn-primary text-xs sm:text-sm no-underline min-h-[44px] w-full sm:w-auto">
              🗺️ Live Dashboard
            </Link>
          </div>
        </div>

        {/* Architecture */}
        <section className="mb-10 sm:mb-12">
          <p className="section-title text-center mb-4">SYSTEM ARCHITECTURE</p>
          <div className="card border-raksha-border p-4 sm:p-6">
            <div className="flex flex-col items-center gap-3 sm:gap-4">
              {/* User Layer */}
              <div className="flex flex-wrap justify-center gap-2 sm:gap-4 w-full">
                {['Web Browser', 'Mobile Phone', 'Feature Phone (SMS)'].map(l => (
                  <div key={l} className="card-inner rounded-xl px-3 sm:px-4 py-2 text-[11px] sm:text-xs text-center text-raksha-text-secondary flex-1 min-w-[120px]">{l}</div>
                ))}
              </div>
              <div className="text-raksha-text-muted text-xs">↕ HTTPS / WebSocket</div>
              {/* Frontend */}
              <div className="w-full card-inner rounded-xl p-3 text-center border border-raksha-blue/20">
                <p className="text-xs sm:text-sm font-bold text-raksha-blue">React + Tailwind + Leaflet.js (Vercel)</p>
                <p className="text-[10px] sm:text-xs text-raksha-text-muted mt-0.5">Dashboard · Map · SOS · VANI · Family · Shelters</p>
              </div>
              <div className="text-raksha-text-muted text-xs">↕ REST API</div>
              {/* Backend */}
              <div className="w-full card-inner rounded-xl p-3 text-center border border-raksha-green/20">
                <p className="text-xs sm:text-sm font-bold text-raksha-green">FastAPI + Python (Render)</p>
                <p className="text-[10px] sm:text-xs text-raksha-text-muted mt-0.5">Risk · Alerts · SOS · Evacuation · Family · AI · Rescue</p>
              </div>
              <div className="flex flex-wrap justify-center items-center gap-3 sm:gap-6 text-raksha-text-muted text-xs sm:text-sm">
                <span>↕ SQL</span>
                <span>↕ API</span>
                <span>↕ API</span>
                <span>↕ Claude</span>
              </div>
              {/* Data Sources */}
              <div className="flex gap-2 sm:gap-3 flex-wrap justify-center w-full">
                {['PostgreSQL (Supabase)', 'OpenWeatherMap', 'USGS Earthquakes', 'Claude AI (ASTRA)'].map(s => (
                  <div key={s} className="card-inner rounded-lg px-2.5 sm:px-3 py-1.5 text-[10px] text-raksha-text-muted text-center">{s}</div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Jeevan Score */}
        <section className="mb-10 sm:mb-12">
          <p className="section-title text-center mb-4">JEEVAN SCORE CALCULATION</p>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div>
              <p className="text-xs sm:text-sm text-raksha-text-secondary mb-4 leading-relaxed">
                The Jeevan Score is India's first hyperlocal disaster risk score. It combines multiple real-world
                data streams and runs them through ASTRA's AI model to produce a single 0-100 score for your exact location.
              </p>
              <div className="flex flex-col gap-2.5">
                {JEEVAN_FACTORS.map((f) => (
                  <div key={f.factor} className="flex items-center gap-3">
                    <span className="text-base flex-shrink-0">{f.icon}</span>
                    <div className="flex-1">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-raksha-text-secondary">{f.factor}</span>
                        <span className="font-mono text-raksha-blue font-bold">{f.weight}</span>
                      </div>
                      <div className="h-1.5 bg-raksha-border rounded-full overflow-hidden">
                        <div className="h-full bg-raksha-blue/60 rounded-full" style={{ width: f.weight }} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="card border-raksha-green/20 flex flex-col justify-center items-center p-6 sm:p-8">
              <div className="font-mono font-bold text-6xl sm:text-7xl text-raksha-amber mb-2">73</div>
              <div className="font-rajdhani font-bold text-raksha-amber text-lg sm:text-xl mb-1">Very High Risk</div>
              <p className="text-xs text-raksha-text-muted text-center">Guwahati, Assam · ASTRA update 2 min ago</p>
              <div className="h-2 w-full bg-raksha-border rounded-full overflow-hidden mt-4">
                <div className="h-full w-[73%] rounded-full" style={{ background: 'linear-gradient(to right, #f5a62399, #f5a623)', boxShadow: '0 0 10px #f5a62380' }} />
              </div>
              <p className="text-[10px] text-raksha-green mt-3">⚡ Powered by Claude AI + OpenWeatherMap + IMD</p>
            </div>
          </div>
        </section>

        {/* Key Features */}
        <section className="mb-10 sm:mb-12">
          <p className="section-title text-center mb-4">10 SIGNATURE FEATURES</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {FEATURES_LIST.map((f) => (
              <div key={f.name} className="card border-raksha-border p-3.5">
                <div className="flex items-start gap-3">
                  <span className="text-xl sm:text-2xl flex-shrink-0">{f.icon}</span>
                  <div>
                    <p className="font-rajdhani font-bold text-raksha-text text-xs sm:text-sm">{f.name}</p>
                    <p className="text-[11px] text-raksha-text-muted leading-snug mt-0.5">{f.desc}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Tech Stack */}
        <section className="mb-10 sm:mb-12">
          <p className="section-title text-center mb-4">TECHNOLOGY STACK</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {TECH_STACK.map((tech) => (
              <div key={tech.name} className="card border-raksha-border text-center p-3">
                <div className="text-xl sm:text-2xl mb-1">{tech.icon}</div>
                <p className="font-rajdhani font-bold text-raksha-text text-xs sm:text-sm">{tech.name}</p>
                <p className="text-[10px] text-raksha-text-muted">{tech.role}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Team */}
        <section>
          <p className="section-title text-center mb-4">BUILT BY</p>
          <div className="card border-raksha-border text-center p-6 sm:p-8 max-w-sm mx-auto">
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-gradient-to-br from-raksha-blue/30 to-raksha-purple/30 border border-raksha-blue/30 flex items-center justify-center text-2xl mx-auto mb-3">
              👨‍💻
            </div>
            <h2 className="font-rajdhani font-bold text-lg sm:text-xl text-white mb-1">Sagar</h2>
            <p className="text-xs sm:text-sm text-raksha-text-muted mb-4">BIT Bengaluru · Full Stack & AI</p>
            <div className="flex gap-2 justify-center">
              <a href="https://github.com/Sagar-rm" target="_blank" rel="noopener noreferrer"
                className="btn btn-ghost text-xs py-2 px-3 no-underline min-h-[36px]">GitHub ↗</a>
              <a href="https://linkedin.com/in/sagar-rm" target="_blank" rel="noopener noreferrer"
                className="btn btn-primary text-xs py-2 px-3 no-underline min-h-[36px]">LinkedIn ↗</a>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
