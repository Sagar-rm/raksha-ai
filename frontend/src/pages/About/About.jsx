import { useTranslation } from '../../hooks/useTranslation';
import { Link } from 'react-router-dom';

const FEATURES = [
  { title: 'Risk assessment', desc: 'The experimental score uses available data. Follow official warnings.', icon: 'M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z' },
  { title: 'Emergency SOS', desc: 'Confirm your location and send a request to the responder queue. This does not guarantee dispatch.', icon: 'M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9' },
  { title: 'VANI AI Chat', desc: 'Choose a preferred language for questions about evacuation, shelters and risk. AI response quality can vary by language.', icon: 'M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z' },
  { title: 'Shelter Discovery', desc: 'Reference directory. Confirm availability with the shelter before travelling.', icon: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6' },
  { title: 'Family Safety', desc: 'Create a family group and share its eight-character code privately.', icon: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z' },
  { title: 'Responder Operations', desc: 'Responders can acknowledge requests, assign rescue teams and update incident status.', icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2' },
];

const TECH_STACK = [
  { name: 'React 19', role: 'Frontend' },
  { name: 'FastAPI', role: 'Backend API' },
  { name: 'Google Gemini', role: 'VANI guidance' },
  { name: 'PostgreSQL', role: 'Database' },
  { name: 'Leaflet.js', role: 'Maps' },
  { name: 'Tailwind CSS', role: 'UI' },
  { name: 'Zustand', role: 'State Management' },
  { name: 'Recharts', role: 'Data Visualization' },
];

export default function About() {
  const tr = useTranslation();
  return (
    <div className="page-container bg-rs-bg">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10">

        {/* Hero */}
        <div className="text-center mb-12">
          <div className="w-16 h-16 rounded-2xl bg-rs-blue flex items-center justify-center mx-auto mb-4 shadow-card-md">
            <svg viewBox="0 0 24 24" className="w-8 h-8 fill-white" width="32" height="32">
              <path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4z"/>
            </svg>
          </div>
          <h1 className="font-rajdhani font-bold text-4xl text-rs-text mb-3">{tr('ui.aboutRakshaAi')}</h1>
          <p className="text-rs-text-3 max-w-2xl mx-auto leading-relaxed">
            {tr('ui.rakshaAiIsAnAiPoweredDisaster')}
          </p>
          <div className="flex flex-wrap justify-center gap-3 mt-6">
            <Link to="/register" className="btn btn-primary no-underline">{tr('ui.getStarted')}</Link>
            <Link to="/dashboard" className="btn btn-secondary no-underline">{tr('ui.goToDashboard')}</Link>
          </div>
        </div>

        {/* Features */}
        <div className="mb-12">
          <h2 className="font-rajdhani font-bold text-2xl text-rs-text text-center mb-6">{tr('ui.platformFeatures')}</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            {FEATURES.map((f) => (
              <div key={f.title} className="card p-5 flex gap-4">
                <div className="w-10 h-10 rounded-lg bg-rs-blue-light text-rs-blue flex items-center justify-center flex-shrink-0">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d={f.icon} />
                  </svg>
                </div>
                <div>
                  <h3 className="font-semibold text-sm text-rs-text mb-1">{tr(f.title)}</h3>
                  <p className="text-xs text-rs-text-3 leading-relaxed">{tr(f.desc)}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Tech Stack */}
        <div className="mb-12">
          <h2 className="font-rajdhani font-bold text-2xl text-rs-text text-center mb-6">{tr('ui.technologyStack')}</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {TECH_STACK.map((t) => (
              <div key={t.name} className="card p-4 text-center">
                <p className="font-semibold text-sm text-rs-text">{t.name}</p>
                <p className="text-xs text-rs-text-3 mt-0.5">{tr(t.role)}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Emergency Numbers */}
        <div className="card p-6 border-red-800/50 bg-red-900/20">
          <h2 className="font-rajdhani font-bold text-xl text-rs-text mb-4">{tr('ui.emergencyHelplines')}</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {[
              { name: 'National Emergency', num: '112' },
              { name: 'NDMA Helpline',      num: '1078' },
              { name: 'Ambulance',          num: '108' },
              { name: 'Fire & Rescue',      num: '101' },
              { name: 'Police',             num: '100' },
              { name: 'Flood Relief',       num: '1800-180-5999' },
            ].map((c) => (
              <a key={c.num} href={`tel:${c.num}`}
                className="p-3 rounded-lg border border-red-800/50 text-center no-underline hover:bg-red-900/20 transition-colors">
                <p className="text-xs text-rs-text-3">{tr(c.name)}</p>
                <p className="font-rajdhani font-bold text-lg text-red-600">{c.num}</p>
              </a>
            ))}
          </div>
        </div>

        {/* Disclaimer */}
        <div className="mt-6 p-4 bg-rs-surface-2 border border-rs-border rounded-lg">
          <p className="text-xs text-rs-text-3 leading-relaxed">
            <strong className="text-rs-text">{tr('ui.disclaimer')}</strong> {tr('ui.rakshaAiIsAnAcademicDemonstrationPlatform')} <strong>112</strong> {tr('ui.nationalEmergencyOrOtherOfficialHelplinesDo')}
          </p>
        </div>
      </div>
    </div>
  );
}
