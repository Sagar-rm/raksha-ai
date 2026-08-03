import { useState, useEffect } from 'react';
import MapView from '../../components/MapView/MapView';
import { fetchRiskMap, fetchEarthquakes } from '../../services/disasterService';
import { DISASTER_TYPES } from '../../constants/disasterTypes';
import useAppStore from '../../store/useAppStore';

const HISTORICAL_DISASTERS = [
  { id: 'uttarakhand2013', name: 'Uttarakhand Floods 2013', type: 'flood', description: 'Devastating flash floods in June 2013. ~5,700 lives lost.' },
  { id: 'kerala2018', name: 'Kerala Floods 2018', type: 'flood', description: 'Worst floods in 100 years. 483 deaths, 1.5M displaced.' },
  { id: 'amphan2020', name: 'Cyclone Amphan 2020', type: 'cyclone', description: 'Super cyclone hitting West Bengal and Odisha coast.' },
];

export default function MapPage() {
  const [hexagons, setHexagons] = useState([]);
  const [earthquakes, setEarthquakes] = useState([]);
  const [activeFilters, setActiveFilters] = useState(['flood', 'cyclone', 'earthquake', 'heatwave']);
  const [mapStyle, setMapStyle] = useState('dark');
  const [timeSlider, setTimeSlider] = useState(0);
  const [searchCity, setSearchCity] = useState('');
  const [replayMode, setReplayMode] = useState(null);
  const [replayPlaying, setReplayPlaying] = useState(false);
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const [replayDrawerOpen, setReplayDrawerOpen] = useState(false);
  const activeAlerts = useAppStore((s) => s.activeAlerts);

  useEffect(() => {
    fetchRiskMap({}).then(setHexagons);
    fetchEarthquakes().then(setEarthquakes);
  }, []);

  const toggleFilter = (type) => {
    setActiveFilters(prev =>
      prev.includes(type) ? prev.filter(t => t !== type) : [...prev, type]
    );
  };

  const startReplay = (disaster) => {
    setReplayMode(disaster);
    setReplayPlaying(true);
    setReplayDrawerOpen(false);
    let t = 0;
    const interval = setInterval(() => {
      t += 6;
      setTimeSlider(t);
      if (t >= 72) { clearInterval(interval); setReplayPlaying(false); }
    }, 300);
  };

  const filteredHexagons = hexagons.filter(h => activeFilters.length > 0);

  return (
    <div className="h-[calc(100vh-64px)] flex flex-col relative w-full overflow-hidden">

      {/* Mobile Top Controls Bar */}
      <div className="lg:hidden flex items-center justify-between p-2 bg-raksha-bg border-b border-raksha-border z-20 gap-2">
        <button
          onClick={() => setFilterDrawerOpen(!filterDrawerOpen)}
          className="flex-1 btn btn-ghost text-xs py-2 px-3 border-raksha-border flex items-center justify-center gap-1.5"
        >
          <span>🎯</span> Filters ({activeFilters.length})
        </button>
        <button
          onClick={() => setReplayDrawerOpen(!replayDrawerOpen)}
          className="flex-1 btn btn-ghost text-xs py-2 px-3 border-raksha-purple/30 text-raksha-purple flex items-center justify-center gap-1.5"
        >
          <span>🎬</span> Replay Mode
        </button>
      </div>

      {/* Filter Panel (Desktop Overlay & Mobile Drawer) */}
      <div className={`
        fixed lg:absolute left-3 top-16 lg:top-3 z-30 glass rounded-xl p-3 w-[calc(100vw-24px)] sm:w-64 max-w-sm lg:w-56 border border-raksha-border transition-all duration-300
        ${filterDrawerOpen ? 'translate-y-0 opacity-100' : '-translate-y-full lg:translate-y-0 opacity-0 lg:opacity-100 pointer-events-none lg:pointer-events-auto'}
      `}>
        <div className="flex items-center justify-between mb-2">
          <p className="section-title mb-0">FILTER DISASTERS</p>
          <button onClick={() => setFilterDrawerOpen(false)} className="lg:hidden text-raksha-text-muted text-xs p-1">✕</button>
        </div>
        <div className="flex flex-col gap-1">
          {Object.values(DISASTER_TYPES).map((dt) => (
            <button
              key={dt.id}
              onClick={() => toggleFilter(dt.id)}
              className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-rajdhani font-semibold transition-all text-left min-h-[36px]
                ${activeFilters.includes(dt.id)
                  ? 'bg-raksha-card-light border text-raksha-text'
                  : 'text-raksha-text-muted hover:text-raksha-text'
                }`}
              style={activeFilters.includes(dt.id) ? { borderColor: dt.color + '40' } : { border: '1px solid transparent' }}
            >
              <span>{dt.icon}</span>
              <span>{dt.name}</span>
              {activeFilters.includes(dt.id) && <span className="ml-auto w-2 h-2 rounded-full" style={{ background: dt.color }} />}
            </button>
          ))}
        </div>

        {/* Map Style */}
        <hr className="divider my-2.5" />
        <p className="section-title mb-1.5">MAP STYLE</p>
        <div className="flex gap-1">
          {['dark', 'satellite', 'terrain'].map((style) => (
            <button
              key={style}
              onClick={() => setMapStyle(style)}
              className={`flex-1 py-1 rounded text-[10px] font-mono uppercase transition-all min-h-[32px]
                ${mapStyle === style ? 'bg-raksha-blue/20 text-raksha-blue border border-raksha-blue/30' : 'text-raksha-text-muted hover:text-raksha-text border border-transparent'}`}
            >
              {style}
            </button>
          ))}
        </div>

        {/* City Search */}
        <hr className="divider my-2.5" />
        <p className="section-title mb-1.5">RISK BY CITY</p>
        <div className="flex gap-1">
          <input
            type="text"
            value={searchCity}
            onChange={(e) => setSearchCity(e.target.value)}
            placeholder="Enter city..."
            className="flex-1 bg-raksha-card-light border border-raksha-border rounded-lg px-2.5 py-1.5 text-xs text-raksha-text placeholder-raksha-text-muted focus:outline-none focus:border-raksha-blue/50"
          />
          <button className="btn btn-primary text-xs px-3 py-1.5 min-h-[34px]">Go</button>
        </div>
      </div>

      {/* Interactive Map */}
      <MapView
        center={[22.5, 82.0]}
        zoom={5}
        hexagons={filteredHexagons}
        sosMarkers={[]}
        teamMarkers={[]}
        shelterMarkers={[]}
        showLayers={['risk', 'evacuation', 'rescue']}
        height="100%"
        className="flex-1"
      />

      {/* Time Slider Bar */}
      <div className="absolute bottom-4 sm:bottom-6 left-1/2 -translate-x-1/2 glass rounded-xl px-3 sm:px-6 py-2.5 sm:py-3 border border-raksha-border w-[calc(100%-1.5rem)] max-w-md z-20">
        <div className="flex items-center justify-between mb-1.5 text-[10px] sm:text-xs font-mono text-raksha-text-muted">
          <span>Now</span>
          <span className="text-raksha-blue font-bold truncate max-w-[200px]">
            {timeSlider === 0 ? 'CURRENT' : `+${timeSlider}h prediction`}
            {replayPlaying && <span className="ml-2 text-raksha-amber animate-pulse">▶ REPLAY</span>}
          </span>
          <span>+72h</span>
        </div>
        <input
          type="range"
          min={0} max={72} step={6}
          value={timeSlider}
          onChange={(e) => setTimeSlider(parseInt(e.target.value))}
          className="w-full accent-raksha-blue cursor-pointer h-2"
        />
      </div>

      {/* Disaster Replay Panel */}
      <div className={`
        fixed lg:absolute right-3 top-16 lg:top-3 z-30 glass rounded-xl p-3 w-[calc(100vw-24px)] sm:w-64 max-w-sm lg:w-56 border border-raksha-purple/20 transition-all duration-300
        ${replayDrawerOpen ? 'translate-y-0 opacity-100' : '-translate-y-full lg:translate-y-0 opacity-0 lg:opacity-100 pointer-events-none lg:pointer-events-auto'}
      `}>
        <div className="flex items-center justify-between mb-2">
          <p className="section-title mb-0">🎬 DISASTER REPLAY</p>
          <button onClick={() => setReplayDrawerOpen(false)} className="lg:hidden text-raksha-text-muted text-xs p-1">✕</button>
        </div>
        <p className="text-[10px] text-raksha-text-muted mb-2.5">
          Watch historical disasters with RAKSHA AI alerts overlaid
        </p>
        <div className="flex flex-col gap-1.5">
          {HISTORICAL_DISASTERS.map((d) => (
            <button
              key={d.id}
              onClick={() => startReplay(d)}
              className={`text-left p-2 rounded-lg border text-xs transition-all min-h-[44px]
                ${replayMode?.id === d.id
                  ? 'border-raksha-purple/40 bg-raksha-purple/10 text-raksha-purple'
                  : 'border-raksha-border text-raksha-text-secondary hover:border-raksha-purple/30 hover:text-raksha-text'
                }`}
            >
              <p className="font-rajdhani font-bold">{d.name}</p>
              <p className="text-[10px] text-raksha-text-muted mt-0.5">{d.description}</p>
            </button>
          ))}
        </div>
        {replayMode && (
          <button
            onClick={() => { setReplayMode(null); setReplayPlaying(false); setTimeSlider(0); }}
            className="btn btn-ghost w-full text-xs mt-2 py-1.5 min-h-[34px]"
          >
            ✕ Stop Replay
          </button>
        )}
      </div>

      {/* Active Alerts overlay (Desktop only) */}
      <div className="hidden sm:flex absolute left-3 bottom-3 z-10 flex-col gap-1.5 max-w-[200px]">
        {activeAlerts.slice(0, 2).map((alert) => (
          <div key={alert.id} className="glass rounded-lg px-2.5 py-1.5 border border-raksha-border text-[11px]">
            <div className="flex items-center gap-1.5">
              <span className={`status-dot ${alert.severity === 'critical' ? 'critical' : 'high'}`} />
              <span className="font-rajdhani font-bold text-raksha-text truncate">{alert.name}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
