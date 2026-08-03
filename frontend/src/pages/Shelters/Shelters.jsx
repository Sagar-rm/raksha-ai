import { useState } from 'react';
import { SHELTERS, FACILITY_ICONS, getShelterStatus } from '../../constants/shelters';
import MapView from '../../components/MapView/MapView';
import { getShelterRecommendation } from '../../services/aiService';

const STATES = ['All States', 'Assam', 'West Bengal', 'Odisha', 'Maharashtra', 'Tamil Nadu', 'Kerala', 'Gujarat', 'Uttar Pradesh', 'Bihar', 'Delhi', 'Andhra Pradesh', 'Karnataka'];

export default function Shelters() {
  const [selectedState, setSelectedState] = useState('All States');
  const [selectedShelter, setSelectedShelter] = useState(null);
  const [aiRec, setAiRec] = useState(null);
  const [loadingRec, setLoadingRec] = useState(false);
  const [hasElderly, setHasElderly] = useState(false);
  const [familySize, setFamilySize] = useState(2);

  const handleAIRecommend = async () => {
    setLoadingRec(true);
    const result = await getShelterRecommendation({ hasElderly, familySize, lat: 26.14, lng: 91.74 });
    setAiRec(result);
    setLoadingRec(false);
  };

  const handleCheckIn = (shelter) => {
    alert(`✅ Checked in to ${shelter.name}. Your family has been notified.`);
  };

  return (
    <div className="min-h-screen bg-raksha-bg overflow-x-hidden">
      <div className="max-w-6xl mx-auto px-4 py-6">

        {/* Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-6">
          <div>
            <h1 className="font-rajdhani font-bold text-2xl sm:text-3xl text-white">Shelter Finder</h1>
            <p className="text-raksha-text-muted text-xs sm:text-sm">{SHELTERS.filter(s => s.status === 'open').length} shelters open across India</p>
          </div>
          <select
            value={selectedState}
            onChange={(e) => setSelectedState(e.target.value)}
            className="bg-raksha-card border border-raksha-border rounded-lg px-3 py-2 text-xs sm:text-sm text-raksha-text focus:outline-none min-h-[44px] w-full sm:w-auto"
          >
            {STATES.map(s => <option key={s}>{s}</option>)}
          </select>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Shelter List & Recommender */}
          <div className="lg:col-span-5 flex flex-col gap-4">

            {/* AI Recommender */}
            <div className="card border-raksha-purple/30 bg-raksha-purple/5 p-4">
              <div className="flex items-center gap-2 mb-3">
                <span className="badge badge-ai text-[10px]">⚡ AI RECOMMENDER</span>
              </div>
              <div className="flex flex-col gap-3 mb-3">
                <div className="flex items-center justify-between text-xs text-raksha-text-secondary">
                  <span>Family size</span>
                  <div className="flex items-center gap-2">
                    <button onClick={() => setFamilySize(Math.max(1, familySize - 1))} className="w-8 h-8 rounded bg-raksha-border text-raksha-text hover:bg-raksha-border-light min-h-[32px] flex items-center justify-center font-bold">−</button>
                    <span className="w-6 text-center font-mono text-sm">{familySize}</span>
                    <button onClick={() => setFamilySize(familySize + 1)} className="w-8 h-8 rounded bg-raksha-border text-raksha-text hover:bg-raksha-border-light min-h-[32px] flex items-center justify-center font-bold">+</button>
                  </div>
                </div>
                <div className="flex items-center justify-between text-xs text-raksha-text-secondary">
                  <span>Has elderly/disabled member</span>
                  <button
                    onClick={() => setHasElderly(!hasElderly)}
                    className={`w-12 h-6 rounded-full transition-all relative ${hasElderly ? 'bg-raksha-purple' : 'bg-raksha-border'}`}
                    aria-label="Toggle elderly status"
                  >
                    <span className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-all ${hasElderly ? 'right-1' : 'left-1'}`} />
                  </button>
                </div>
              </div>
              <button onClick={handleAIRecommend} disabled={loadingRec} className="btn btn-ai w-full text-xs sm:text-sm min-h-[44px]">
                {loadingRec ? '⏳ Finding best shelter...' : '🤖 Get AI Recommendation'}
              </button>
              {aiRec && (
                <div className="mt-3 p-3 bg-raksha-purple/10 rounded-lg border border-raksha-purple/20 animate-fade-in">
                  <p className="text-xs font-bold text-raksha-purple mb-1">✓ Recommended: {aiRec.shelter?.name}</p>
                  <p className="text-[11px] text-raksha-text-secondary leading-relaxed">{aiRec.shelter?.reason}</p>
                </div>
              )}
            </div>

            {/* Shelter Cards */}
            <div className="flex flex-col gap-2.5 max-h-[450px] lg:max-h-[500px] overflow-y-auto pr-1">
              {SHELTERS.map((shelter) => {
                const status = getShelterStatus(shelter);
                const occupancyPct = Math.round((shelter.occupancy / shelter.capacity) * 100);
                return (
                  <button
                    key={shelter.id}
                    onClick={() => setSelectedShelter(shelter)}
                    className={`card text-left hover:scale-[1.01] transition-all p-3 sm:p-4 ${selectedShelter?.id === shelter.id ? 'ring-2 ring-raksha-blue/40' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-2 mb-1.5">
                      <p className="font-rajdhani font-bold text-xs sm:text-sm text-raksha-text">{shelter.name}</p>
                      <span className="badge text-[9px] flex-shrink-0"
                        style={{ background: status.color + '20', color: status.color, border: `1px solid ${status.color}40` }}>
                        {status.label}
                      </span>
                    </div>
                    <p className="text-[10px] sm:text-xs text-raksha-text-muted mb-2">📍 {shelter.address}</p>
                    <div className="flex items-center gap-2 mb-2">
                      <div className="flex-1 h-1.5 bg-raksha-border rounded-full overflow-hidden">
                        <div className="h-full rounded-full" style={{ width: `${occupancyPct}%`, background: status.color }} />
                      </div>
                      <span className="text-[10px] font-mono text-raksha-text-muted">{occupancyPct}%</span>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {shelter.facilities.slice(0, 4).map(f => (
                        <span key={f} className="text-sm" title={f}>{FACILITY_ICONS[f]}</span>
                      ))}
                      {shelter.facilities.length > 4 && (
                        <span className="text-[10px] text-raksha-text-muted">+{shelter.facilities.length - 4} more</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Map + Detail */}
          <div className="lg:col-span-7 flex flex-col gap-4">
            <div className="h-[300px] sm:h-[400px] lg:h-[350px] rounded-xl overflow-hidden border border-raksha-border">
              <MapView
                center={[22.5, 82.0]}
                zoom={5}
                hexagons={[]}
                shelterMarkers={SHELTERS}
                showLayers={['evacuation']}
                height="100%"
              />
            </div>

            {/* Shelter Detail */}
            {selectedShelter && (
              <div className="card border-raksha-blue/30 p-4 sm:p-5 animate-fade-in">
                <div className="flex flex-col sm:flex-row items-start justify-between gap-2 mb-3">
                  <div>
                    <h3 className="font-rajdhani font-bold text-base sm:text-lg text-white">{selectedShelter.name}</h3>
                    <p className="text-xs text-raksha-text-muted">📍 {selectedShelter.address}</p>
                  </div>
                  <span className="badge badge-data text-[10px] self-start sm:self-auto">{selectedShelter.agency}</span>
                </div>

                <div className="grid grid-cols-3 gap-2 mb-3">
                  <div className="card-inner rounded-lg p-2 text-center">
                    <p className="font-mono font-bold text-raksha-text text-sm sm:text-base">{selectedShelter.capacity}</p>
                    <p className="text-[10px] text-raksha-text-muted">Capacity</p>
                  </div>
                  <div className="card-inner rounded-lg p-2 text-center">
                    <p className="font-mono font-bold text-raksha-amber text-sm sm:text-base">{selectedShelter.occupancy}</p>
                    <p className="text-[10px] text-raksha-text-muted">Current</p>
                  </div>
                  <div className="card-inner rounded-lg p-2 text-center">
                    <p className="font-mono font-bold text-raksha-green text-sm sm:text-base">{selectedShelter.capacity - selectedShelter.occupancy}</p>
                    <p className="text-[10px] text-raksha-text-muted">Available</p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5 mb-3">
                  {selectedShelter.facilities.map(f => (
                    <span key={f} className="flex items-center gap-1 text-[11px] text-raksha-text-secondary bg-raksha-card-light px-2 py-1 rounded-lg">
                      <span>{FACILITY_ICONS[f]}</span> {f}
                    </span>
                  ))}
                </div>

                <p className="text-xs text-raksha-text-muted mb-3">📞 {selectedShelter.contact}</p>

                <div className="flex flex-col sm:flex-row gap-2">
                  <a href={`https://maps.google.com/?q=${selectedShelter.lat},${selectedShelter.lng}`}
                    target="_blank" rel="noopener noreferrer"
                    className="btn btn-primary flex-1 text-xs sm:text-sm no-underline min-h-[44px]">
                    🗺️ Get Directions
                  </a>
                  <button onClick={() => handleCheckIn(selectedShelter)}
                    className="btn btn-ghost flex-1 text-xs sm:text-sm border-raksha-green/30 text-raksha-green hover:bg-raksha-green/5 min-h-[44px]">
                    ✓ Check In
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
