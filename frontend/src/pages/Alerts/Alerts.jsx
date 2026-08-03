import { useState } from 'react';
import useAppStore from '../../store/useAppStore';
import AlertCard from '../../components/AlertCard/AlertCard';
import { getAIReport } from '../../services/aiService';
import { getTimeAgo, formatNumber } from '../../utils/riskCalculator';
import PredictionChart from '../../components/PredictionChart/PredictionChart';

const FILTER_TYPES = ['All', 'Flood', 'Cyclone', 'Earthquake', 'Heatwave'];
const FILTER_SEVERITY = ['All', 'Critical', 'High', 'Moderate', 'Low'];

export default function Alerts() {
  const activeAlerts = useAppStore((s) => s.activeAlerts);
  const [selectedAlert, setSelectedAlert] = useState(null);
  const [aiReport, setAiReport] = useState(null);
  const [loadingReport, setLoadingReport] = useState(false);
  const [typeFilter, setTypeFilter] = useState('All');
  const [severityFilter, setSeverityFilter] = useState('All');

  const handleSelectAlert = async (alert) => {
    setSelectedAlert(alert);
    setAiReport(null);
    setLoadingReport(true);
    const report = await getAIReport(alert.id);
    setAiReport(report);
    setLoadingReport(false);
  };

  const filteredAlerts = activeAlerts.filter(a => {
    const typeMatch = typeFilter === 'All' || a.type === typeFilter.toLowerCase();
    const sevMatch = severityFilter === 'All' || a.severity === severityFilter.toLowerCase();
    return typeMatch && sevMatch;
  });

  const DISASTER_ICONS = { flood: '🌊', cyclone: '🌀', earthquake: '🔴', heatwave: '🔥' };

  return (
    <div className="min-h-screen bg-raksha-bg overflow-x-hidden">
      <div className="max-w-6xl mx-auto px-4 py-6">

        {/* Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-6">
          <div>
            <h1 className="font-rajdhani font-bold text-2xl sm:text-3xl text-white">Alerts Center</h1>
            <p className="text-raksha-text-muted text-xs sm:text-sm">{activeAlerts.length} active alerts across India</p>
          </div>
          <button className="btn btn-primary text-xs sm:text-sm py-2 px-4 min-h-[44px] w-full sm:w-auto">🔔 Subscribe to Alerts</button>
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 mb-6 p-3 bg-raksha-card border border-raksha-border rounded-xl">
          <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
            <span className="text-xs text-raksha-text-muted font-mono mr-1">TYPE:</span>
            {FILTER_TYPES.map(f => (
              <button key={f} onClick={() => setTypeFilter(f)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-rajdhani font-semibold transition-all min-h-[36px]
                  ${typeFilter === f ? 'bg-raksha-blue/20 text-raksha-blue border border-raksha-blue/30' : 'text-raksha-text-muted hover:text-raksha-text border border-transparent'}`}>
                {f}
              </button>
            ))}
          </div>
          <div className="hidden sm:block h-4 w-px bg-raksha-border" />
          <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
            <span className="text-xs text-raksha-text-muted font-mono mr-1">SEVERITY:</span>
            {FILTER_SEVERITY.map(f => (
              <button key={f} onClick={() => setSeverityFilter(f)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-rajdhani font-semibold transition-all min-h-[36px]
                  ${severityFilter === f ? 'bg-raksha-blue/20 text-raksha-blue border border-raksha-blue/30' : 'text-raksha-text-muted hover:text-raksha-text border border-transparent'}`}>
                {f}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Alert List */}
          <div className="lg:col-span-5 flex flex-col gap-2.5">
            <p className="section-title mb-1">SELECT AN ALERT</p>
            {filteredAlerts.length === 0 ? (
              <div className="card text-center py-8">
                <p className="text-raksha-text-muted text-sm">No alerts matching filters</p>
              </div>
            ) : filteredAlerts.map(alert => (
              <div key={alert.id} onClick={() => handleSelectAlert(alert)} className={`cursor-pointer transition-all ${selectedAlert?.id === alert.id ? 'ring-2 ring-raksha-blue/50 rounded-xl' : ''}`}>
                <AlertCard alert={alert} />
              </div>
            ))}
          </div>

          {/* Alert Detail */}
          <div className="lg:col-span-7">
            {selectedAlert ? (
              <div className="flex flex-col gap-4 animate-fade-in">
                {/* Alert Header */}
                <div className="card border-raksha-border p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="flex items-start gap-3">
                      <div className="text-2xl sm:text-3xl flex-shrink-0">{DISASTER_ICONS[selectedAlert.type] || '⚠️'}</div>
                      <div>
                        <h2 className="font-rajdhani font-bold text-lg sm:text-xl text-white">{selectedAlert.name}</h2>
                        <p className="text-xs sm:text-sm text-raksha-text-muted">📍 {selectedAlert.location}</p>
                      </div>
                    </div>
                    <span className={`badge ${selectedAlert.severity === 'critical' ? 'badge-critical' : selectedAlert.severity === 'high' ? 'badge-high' : 'badge-data'} text-[10px]`}>
                      {selectedAlert.severity?.toUpperCase()}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-raksha-text-secondary mb-3 leading-relaxed">{selectedAlert.description}</p>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="card-inner rounded-lg p-2.5 text-center">
                      <p className="font-mono font-bold text-raksha-red text-xs sm:text-sm">{formatNumber(selectedAlert.affectedPopulation || 0)}</p>
                      <p className="text-[10px] text-raksha-text-muted">Affected</p>
                    </div>
                    <div className="card-inner rounded-lg p-2.5 text-center">
                      <p className="font-mono font-bold text-raksha-amber text-xs sm:text-sm">{getTimeAgo(selectedAlert.onsetTime)}</p>
                      <p className="text-[10px] text-raksha-text-muted">Duration</p>
                    </div>
                    <div className="card-inner rounded-lg p-2.5 text-center">
                      <p className="font-mono font-bold text-raksha-green text-xs sm:text-sm">{selectedAlert.source || 'IMD'}</p>
                      <p className="text-[10px] text-raksha-text-muted">Source</p>
                    </div>
                  </div>
                </div>

                {/* AI Situation Report */}
                <div className="card border-raksha-purple/30 bg-raksha-purple/5 p-4 sm:p-5">
                  <div className="flex items-center gap-2 mb-3">
                    <span className="badge badge-ai text-[10px]">⚡ AI SITUATION REPORT</span>
                    <span className="text-[10px] font-mono text-raksha-text-muted ml-auto">Updated every 30m</span>
                  </div>
                  {loadingReport ? (
                    <div className="space-y-2">
                      <div className="h-3 bg-raksha-border rounded animate-pulse w-full" />
                      <div className="h-3 bg-raksha-border rounded animate-pulse w-4/5" />
                      <div className="h-3 bg-raksha-border rounded animate-pulse w-full" />
                      <div className="h-3 bg-raksha-border rounded animate-pulse w-3/5" />
                    </div>
                  ) : aiReport ? (
                    <div>
                      <p className="text-xs sm:text-sm text-raksha-text-secondary leading-relaxed whitespace-pre-line">{aiReport.report}</p>
                      <div className="flex flex-wrap items-center gap-3 mt-3 pt-3 border-t border-raksha-border/50 text-[10px] font-mono text-raksha-text-muted">
                        <span>Confidence: <span className="text-raksha-green">{Math.round((aiReport.confidence || 0.9) * 100)}%</span></span>
                        <span>Sources: {aiReport.dataSources?.join(', ')}</span>
                      </div>
                    </div>
                  ) : null}
                </div>

                {/* Risk Chart */}
                <div className="card border-raksha-border p-4">
                  <PredictionChart title={`${selectedAlert.name} — 72h Forecast`} />
                </div>
              </div>
            ) : (
              <div className="card border-raksha-border flex items-center justify-center p-8 text-center min-h-[300px]">
                <div>
                  <div className="text-3xl sm:text-4xl mb-3">👆</div>
                  <p className="text-raksha-text-muted text-xs sm:text-sm">Select an alert from the list to view detailed AI report</p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
