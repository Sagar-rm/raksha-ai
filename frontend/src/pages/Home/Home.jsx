import { useTranslation } from '../../hooks/useTranslation';
import { Link } from 'react-router-dom';
import useAppStore from '../../store/useAppStore';
import { LANGUAGES } from '../../constants/languages';

const FEATURES = [
  {
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
      </svg>
    ),
    title: 'Risk assessment',
    desc: 'The experimental score uses available data. Follow official warnings.',
  },
  {
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
      </svg>
    ),
    title: 'Live Emergency Map',
    desc: 'Find nearby shelters, track active disasters, and access evacuation routes from an interactive map.',
  },
  {
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
      </svg>
    ),
    title: 'Family Safety',
    desc: 'Create family groups, check in during emergencies, and share your location with people you trust.',
  },
  {
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
      </svg>
    ),
    title: 'Instant Alerts',
    desc: 'Alerts depend on administrator updates and official feeds. Check official warnings directly.',
  },
];

const WORKFLOWS = [
  {
    role: 'Citizen',
    desc: 'Report an incident or trigger an SOS with your GPS location. Browse alerts, find shelters, and check in with your family group.',
    to: '/register',
    label: 'Get Started as Citizen',
  },
  {
    role: 'Responder / Rescue Team',
    desc: 'View the incident queue, acknowledge SOS requests, assign rescue teams, and update incident status from the operations console.',
    to: '/register',
    label: 'Join as Responder',
  },
  {
    role: 'Admin',
    desc: 'Manage users and roles, create and update platform alerts, view audit logs, and monitor rescue operations through the admin console.',
    to: '/login',
    label: 'Admin Sign In',
  },
];

const PREPAREDNESS_TIPS = [
  { title: 'Build an emergency kit', text: 'Water, non-perishable food, torch, batteries, medicines, documents, and a phone charger for at least 72 hours.' },
  { title: 'Know your nearest shelter', text: 'Use the Shelter Finder to locate designated evacuation shelters near your home and workplace.' },
  { title: 'Have a family plan', text: 'Agree on a meeting point. Share the eight-character family code privately.' },
  { title: 'Stay informed', text: 'Monitor active alerts and the disaster risk map. Follow official government warnings and directives at all times.' },
  { title: 'Save emergency numbers', text: '112 (National Emergency), 108 (Ambulance), 101 (Fire), 100 (Police), 1078 (NDMA Helpline).' },
];

const FAQS = [
  { q: 'How does SOS work?', a: 'Press and hold the SOS button to confirm, then submit. Your GPS location and message are sent to the backend, and responders can acknowledge and assign a rescue team. You can cancel the SOS once you are safe.' },
  { q: 'What happens offline?', a: 'You are offline. Emergency features are limited — call 112 for immediate help.' },
  { q: 'How do responders handle incidents?', a: 'Responders see the active incident queue, acknowledge SOS requests, assign a rescue team, and update the status until the incident is marked resolved.' },
  { q: 'How are shelters shown?', a: 'Reference directory. Confirm availability with the shelter before travelling.' },
  { q: 'How does family privacy work?', a: 'Location sharing is consent-based. You only share your location when you check in with a family group, and family chat is stored on the backend and synced to your group members.' },
  { q: 'Does Raksha AI show simulated data?', a: 'Shelter details are reference information and require local verification.' },
];

export default function Home() {
  const tr = useTranslation();
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const activeAlerts = useAppStore((s) => s.activeAlerts);
  const criticalCount = activeAlerts.filter((a) => a.severity === 'critical').length;

  return (
    <div className="min-h-[calc(100vh-64px)] bg-rs-bg">
      {/* Hero */}
      <section className="relative overflow-hidden bg-rs-surface border-b border-rs-border">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-16 sm:py-24 text-center">
          {criticalCount > 0 && (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-red-900/20 border border-red-800/50 text-red-400 text-xs font-semibold mb-6">
              <span className="w-1.5 h-1.5 bg-red-600 rounded-full animate-pulse" />
              {criticalCount} {tr('ui.criticalWeather')} {tr('ui.activeRightNow')}
            </div>
          )}

          <h1 className="font-rajdhani font-bold text-4xl sm:text-5xl lg:text-6xl text-rs-text leading-tight mb-4">
            {tr('ui.indiaSEmergency')}<br />
            <span className="text-rs-blue">{tr('ui.preparednessPlatform')}</span>
          </h1>
          <p className="text-lg text-rs-text-3 max-w-xl mx-auto mb-8 leading-relaxed">
            {tr('ui.aiPoweredDisasterPreparednessAndEmergencyResponse')}
          </p>

          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            {isAuthenticated ? (
              <>
                <Link to="/dashboard" className="btn btn-primary btn-lg no-underline">
                  {tr('ui.goToDashboard')}
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </Link>
                <Link to="/sos" className="btn btn-danger btn-lg no-underline">
                  {tr('ui.sosEmergency')}
                </Link>
              </>
            ) : (
              <>
                <Link to="/register" className="btn btn-primary btn-lg no-underline">
                  {tr('ui.getStartedItSFree')}
                </Link>
                <Link to="/login" className="btn btn-secondary btn-lg no-underline">
                  {tr('core.signIn')}
                </Link>
              </>
            )}
          </div>

          <div className="flex items-center justify-center gap-4 mt-6 text-xs text-rs-text-4">
            <span>{tr('ui.freeForCitizens')}</span>
            <span>·</span>
            <span>{tr('ui.limitedOfflineAccess')}</span>
            <span>·</span>
            <span>{LANGUAGES.length} {tr('ui.languageOptions')}</span>
          </div>
        </div>
      </section>

      {/* Active Alerts Preview */}
      {activeAlerts.length > 0 && (
        <section className="py-8 max-w-5xl mx-auto px-4 sm:px-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-rajdhani font-bold text-lg text-rs-text">{tr('core.activeAlerts')}</h2>
            <Link to="/alerts" className="text-sm text-rs-blue hover:text-rs-blue-dark font-medium no-underline">
              {tr('ui.viewAll2')}
            </Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {activeAlerts.slice(0, 3).map((alert) => (
              <div key={alert.id} className="card p-4">
                <div className="flex items-start justify-between gap-2 mb-2">
                  <h3 className="font-semibold text-sm text-rs-text leading-tight">{alert.name}</h3>
                  <span className={`badge flex-shrink-0 ${
                    alert.severity === 'critical' ? 'badge-critical' :
                    alert.severity === 'high' ? 'badge-high' :
                    'badge-moderate'
                  }`}>
                    {tr(alert.severity)}
                  </span>
                </div>
                <p className="text-xs text-rs-text-3 mb-1">{alert.location}</p>
                <p className="text-xs text-rs-text-3 line-clamp-2">{alert.description}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Why Raksha AI */}
      <section className="py-10 max-w-5xl mx-auto px-4 sm:px-6">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="font-rajdhani font-bold text-2xl text-rs-text">{tr('ui.whyRakshaAi')}</h2>
            <p className="text-sm text-rs-text-3 mt-1">
              {tr('ui.emergencyResponseInIndiaIsFragmentedRaksha')}
            </p>
          </div>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { title: 'Fragmented emergency information', text: 'Warnings, shelters, and helplines are scattered across sources. Raksha AI puts alerts, shelters, and SOS in one place.' },
            { title: 'Delayed incident communication', text: 'Confirm your location and send a request to the responder queue. This does not guarantee dispatch.' },
            { title: 'Preparedness gaps', text: 'Risk maps, shelter locations, and family check-ins help households prepare before a disaster strikes.' },
            { title: 'Hard-to-access safety information', text: 'Choose a preferred language for VANI replies. Translation quality can vary by language.' },
          ].map((item) => (
            <div key={item.title} className="card p-5">
              <h3 className="font-semibold text-sm text-rs-text mb-2">{tr(item.title)}</h3>
              <p className="text-xs text-rs-text-3 leading-relaxed">{tr(item.text)}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Features */}
      <section className="py-10 max-w-5xl mx-auto px-4 sm:px-6">
        <h2 className="font-rajdhani font-bold text-2xl text-rs-text text-center mb-8">
          {tr('ui.builtForRealEmergencies')}
        </h2>
        <div className="grid sm:grid-cols-2 gap-4">
          {FEATURES.map((f) => (
            <div key={f.title} className="card p-5 flex gap-4">
              <div className="w-10 h-10 rounded-lg bg-rs-blue-light text-rs-blue flex items-center justify-center flex-shrink-0">
                {f.icon}
              </div>
              <div>
                <h3 className="font-semibold text-sm text-rs-text mb-1">{tr(f.title)}</h3>
                <p className="text-xs text-rs-text-3 leading-relaxed">{tr(f.desc)}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* How Raksha AI Works */}
      <section className="py-10 max-w-5xl mx-auto px-4 sm:px-6 bg-rs-surface-2 border border-rs-border rounded-xl">
        <div className="text-center mb-8">
          <h2 className="font-rajdhani font-bold text-2xl text-rs-text">{tr('ui.howRakshaAiWorks')}</h2>
          <p className="text-sm text-rs-text-3 mt-1">
            {tr('ui.theSupportedIncidentLifecycleFromReportTo')}
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-6 justify-center items-center text-center">
          {[
            { num: '1', title: 'Citizen reports', text: 'A citizen triggers an SOS or an alert is raised, with GPS location and a description.' },
            { num: '2', title: 'Responder acknowledges', text: 'A responder reviews the incident queue, acknowledges the SOS, and assigns a rescue team.' },
            { num: '3', title: 'Status updates', text: 'The responder updates the incident status (responding → resolved) so the citizen can see progress.' },
            { num: '4', title: 'Citizen tracks', text: 'The citizen views their SOS status and receives acknowledgment and assignment updates.' },
          ].map((step) => (
            <div key={step.num} className="flex flex-col items-center gap-3 w-full sm:w-64">
              <div className="w-10 h-10 rounded-full bg-rs-blue text-white flex items-center justify-center font-bold font-rajdhani text-lg">
                {step.num}
              </div>
              <h3 className="font-semibold text-sm text-rs-text">{tr(step.title)}</h3>
              <p className="text-xs text-rs-text-3 leading-relaxed">{tr(step.text)}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Role Workflows */}
      <section className="py-10 max-w-5xl mx-auto px-4 sm:px-6">
        <div className="text-center mb-8">
          <h2 className="font-rajdhani font-bold text-2xl text-rs-text">{tr('ui.roleBasedWorkflows')}</h2>
          <p className="text-sm text-rs-text-3 mt-1">
            {tr('ui.whatEachRoleCanDoOnRaksha')}
          </p>
        </div>
        <div className="grid sm:grid-cols-3 gap-4">
          {WORKFLOWS.map((w) => (
            <div key={w.role} className="card p-5">
              <h3 className="font-semibold text-sm text-rs-text mb-2">{tr(w.role)}</h3>
              <p className="text-xs text-rs-text-3 leading-relaxed mb-4">{tr(w.desc)}</p>
              <Link to={w.to} className="btn btn-primary w-full no-underline text-xs">{tr(w.label)}</Link>
            </div>
          ))}
        </div>
      </section>

      {/* Emergency Preparedness */}
      <section className="py-10 max-w-5xl mx-auto px-4 sm:px-6">
        <div className="text-center mb-8">
          <h2 className="font-rajdhani font-bold text-2xl text-rs-text">{tr('ui.bePrepared')}</h2>
          <p className="text-sm text-rs-text-3 mt-1">
            {tr('ui.practicalStepsToProtectYourselfAndYour')}
          </p>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {PREPAREDNESS_TIPS.map((tip, i) => (
            <div key={i} className="card p-5">
              <div className="w-8 h-8 rounded-lg bg-rs-blue text-white flex items-center justify-center font-bold text-sm mb-3 flex-shrink-0">
                {i + 1}
              </div>
              <h3 className="font-semibold text-sm text-rs-text mb-2">{tr(tip.title)}</h3>
              <p className="text-xs text-rs-text-3 leading-relaxed">{tr(tip.text)}</p>
            </div>
          ))}
        </div>
        <div className="mt-8 card p-5 border-amber-800/50 bg-amber-900/20">
          <h3 className="font-semibold text-sm text-amber-400 mb-2">{tr('ui.officialHelplines')}</h3>
          <p className="text-xs text-amber-300 leading-relaxed">
            {tr('ui.inAnyLifeThreateningEmergencyCall')} <strong className="text-amber-200">112</strong> {tr('ui.nationalEmergencyImmediatelyGovernmentWarningsAndOfficial')}
          </p>
        </div>
      </section>

      {/* Safety, Privacy and Transparency */}
      <section className="py-10 max-w-5xl mx-auto px-4 sm:px-6 bg-rs-surface-2 border border-rs-border rounded-xl">
        <h2 className="font-rajdhani font-bold text-2xl text-rs-text text-center mb-8">{tr('ui.safetyPrivacyTransparency')}</h2>
        <div className="grid sm:grid-cols-2 gap-6">
          <div className="space-y-4">
            <div className="p-4 rounded-lg bg-rs-surface border border-rs-border">
              <h3 className="font-semibold text-sm text-rs-text mb-2">{tr('ui.consentBasedLocationSharing')}</h3>
              <p className="text-xs text-rs-text-3 leading-relaxed">
                {tr('ui.locationMayBeSentToMapWeather')}
              </p>
            </div>
            <div className="p-4 rounded-lg bg-rs-surface border border-rs-border">
              <h3 className="font-semibold text-sm text-rs-text mb-2">{tr('ui.dataTransparency')}</h3>
              <p className="text-xs text-rs-text-3 leading-relaxed">
                {tr('ui.alertsSheltersWeatherFloodAndRiskData')}
              </p>
            </div>
          </div>
          <div className="space-y-4">
            <div className="p-4 rounded-lg bg-rs-surface border border-rs-border">
              <h3 className="font-semibold text-sm text-rs-text mb-2">{tr('ui.liveVsUnavailable')}</h3>
              <p className="text-xs text-rs-text-3 leading-relaxed">
                {tr('ui.whenTheBackendIsUnreachableRakshaAi')}
              </p>
            </div>
            <div className="p-4 rounded-lg bg-rs-surface border border-rs-border">
              <h3 className="font-semibold text-sm text-rs-text mb-2">{tr('ui.notAReplacementForEmergencyServices')}</h3>
              <p className="text-xs text-rs-text-3 leading-relaxed">
                {tr('ui.rakshaAiIsAPreparednessAndCoordination')}
                <strong className="text-rs-text">112</strong> {tr('ui.orContactOfficialHelplinesDirectly')}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="py-10 max-w-5xl mx-auto px-4 sm:px-6">
        <div className="text-center mb-8">
          <h2 className="font-rajdhani font-bold text-2xl text-rs-text">{tr('ui.frequentlyAskedQuestions')}</h2>
          <p className="text-sm text-rs-text-3 mt-1">
            {tr('ui.commonQuestionsAboutRakshaAi')}
          </p>
        </div>
        <div className="space-y-3">
          {FAQS.map((faq) => (
            <div key={faq.q} className="card p-4 border border-rs-border">
              <button className="w-full text-left flex items-center justify-between py-3 text-sm font-medium text-rs-text hover:text-rs-blue transition-colors no-underline">
                {tr(faq.q)}
                <svg className="w-4 h-4 text-rs-text-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>
              <p className="text-xs text-rs-text-3 pb-2 leading-relaxed">{tr(faq.a)}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Existing CTA (preserved) */}
      {!isAuthenticated && (
        <section className="py-10 bg-rs-blue mx-4 sm:mx-6 lg:mx-auto max-w-5xl rounded-rs-xl mb-8">
          <div className="text-center px-6">
            <h2 className="font-rajdhani font-bold text-2xl text-white mb-2">
              {tr('ui.readyWhenDisasterStrikes')}
            </h2>
            <p className="text-blue-100 text-sm mb-6">
              {tr('ui.setUpYourProfileEnableAlertsAnd')}
            </p>
            <Link to="/register" className="btn bg-white text-rs-blue hover:bg-blue-50 no-underline font-semibold">
              {tr('ui.createFreeAccount')}
            </Link>
          </div>
        </section>
      )}

      {/* Enhanced CTA */}
      <section className="py-10 max-w-5xl mx-auto px-4 sm:px-6 text-center">
        <h2 className="font-rajdhani font-bold text-2xl text-rs-text mb-3">{tr('ui.getStartedInMinutes')}</h2>
        <p className="text-sm text-rs-text-3 mb-6">
          {tr('ui.createYourProfileAddYourFamilyAnd')}
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          {isAuthenticated ? (
            <Link to="/dashboard" className="btn btn-primary no-underline">{tr('ui.goToDashboard')}</Link>
          ) : (
            <Link to="/register" className="btn btn-primary no-underline">{tr('ui.createFreeAccount')}</Link>
          )}
          <Link to="/sos" className="btn btn-danger no-underline">{tr('ui.emergencySos')}</Link>
        </div>
      </section>

      {/* Emergency Quick Help */}
      <section className="py-8 bg-rs-surface border-t border-rs-border">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 text-center">
          <p className="text-sm text-rs-text-3">
            <strong className="text-rs-text">{tr('ui.inAnImmediateEmergency')}</strong>{' '}
            {tr('ui.call')}{' '}
            <a href="tel:112" className="font-bold text-red-500 hover:text-red-400">112</a>
            {' '}{tr('ui.nationalEmergency')}{' '}
            <a href="tel:1078" className="font-bold text-rs-blue hover:text-rs-blue">1078</a>
            {' '}(NDMA) ·{' '}
            <a href="tel:108" className="font-bold text-emerald-500 hover:text-emerald-400">108</a>
            {' '}{tr('ui.ambulance')}
          </p>
        </div>
      </section>

      {/* Structured Footer */}
      <footer className="border-t border-rs-border bg-rs-surface mt-auto">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
          <div className="grid sm:grid-cols-4 gap-8 mb-6">
            <div className="col-span-1 sm:col-span-1">
              <div className="flex items-center gap-2 mb-3">
                <div className="w-7 h-7 rounded-lg bg-rs-blue flex items-center justify-center flex-shrink-0">
                  <svg viewBox="0 0 24 24" className="w-4 h-4 fill-white" width="16" height="16">
                    <path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4z"/>
                  </svg>
                </div>
                <span className="font-rajdhani font-bold text-sm text-rs-text tracking-wide">Raksha AI</span>
              </div>
              <p className="text-xs text-rs-text-3 leading-relaxed">
                {tr('ui.aiPoweredDisasterPreparednessAndEmergencyResponse')}
              </p>
            </div>
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-rs-text-3 mb-3">{tr('ui.platform')}</h4>
              <ul className="space-y-2 text-xs text-rs-text-3">
                <li><Link to="/dashboard" className="hover:text-rs-blue no-underline">{tr('core.dashboard')}</Link></li>
                <li><Link to="/alerts" className="hover:text-rs-blue no-underline">{tr('core.alerts')}</Link></li>
                <li><Link to="/map" className="hover:text-rs-blue no-underline">{tr('ui.riskMap')}</Link></li>
                <li><Link to="/shelters" className="hover:text-rs-blue no-underline">{tr('core.shelters')}</Link></li>
                <li><Link to="/family" className="hover:text-rs-blue no-underline">{tr('ui.familySafety')}</Link></li>
                <li><Link to="/vani" className="hover:text-rs-blue no-underline">{tr('ui.vaniAssistant')}</Link></li>
              </ul>
            </div>
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-rs-text-3 mb-3">{tr('core.emergency')}</h4>
              <ul className="space-y-2 text-xs text-rs-text-3">
                <li><Link to="/sos" className="hover:text-rs-blue no-underline">{tr('ui.sosEmergency')}</Link></li>
                <li><a href="tel:112" className="hover:text-rs-blue no-underline">{tr('ui.n112NationalEmergency')}</a></li>
                <li><a href="tel:1078" className="hover:text-rs-blue no-underline">{tr('ui.n1078NdmaHelpline')}</a></li>
                <li><a href="tel:108" className="hover:text-rs-blue no-underline">{tr('ui.n108Ambulance')}</a></li>
                <li><Link to="/about" className="hover:text-rs-blue no-underline">{tr('core.about')}</Link></li>
              </ul>
            </div>
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-rs-text-3 mb-3">{tr('ui.legalSafety')}</h4>
              <ul className="space-y-2 text-xs text-rs-text-3">
                <li><Link to="/about" className="hover:text-rs-blue no-underline">{tr('ui.disclaimer2')}</Link></li>
                <li className="text-xs text-rs-text-4">{tr('ui.unavailableStatesShownHonestly')}</li>
                <li><a href="#" className="hover:text-rs-blue no-underline">{tr('ui.privacy')}</a></li>
                <li><a href="#" className="hover:text-rs-blue no-underline">{tr('ui.terms')}</a></li>
              </ul>
            </div>
          </div>
          <div className="border-t border-rs-border pt-6 flex flex-col sm:flex-row justify-between items-center gap-3">
            <p className="text-[10px] text-rs-text-4">
              {tr('ui.rakshaAiAcademicDemonstrationPlatformNotA')}
            </p>
            <div className="flex gap-4 text-[10px] text-rs-text-4">
              <span>{LANGUAGES.length} {tr('ui.languageOptions')}</span>
              <span>·</span>
              <span>{tr('ui.limitedOfflineAccess')}</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
