import { useTranslation } from '../../hooks/useTranslation';
import { useEffect, useState } from 'react';
import { getRiskLevel } from '../../utils/riskCalculator';
import { formatAbsoluteTime } from '../../utils/timestamp';

export default function JeevanScoreCard({ score, location = '', updatedAt, showAstra = true }) {
  const tr = useTranslation();
  const [displayScore, setDisplayScore] = useState(0);
  const level = getRiskLevel(score || 0);

  useEffect(() => {
    if (!score) return;
    let current = 0;
    const target = score;
    const increment = target / 50;
    const timer = setInterval(() => {
      current += increment;
      if (current >= target) {
        setDisplayScore(target);
        clearInterval(timer);
      } else {
        setDisplayScore(Math.floor(current));
      }
    }, 20);
    return () => clearInterval(timer);
  }, [score]);

  if (!score) {
    return (
      <div className="card animate-pulse">
        <div className="h-4 w-24 bg-rs-border rounded mb-3" />
        <div className="h-10 w-16 bg-rs-border rounded mb-2" />
        <div className="h-2 w-full bg-rs-border rounded" />
      </div>
    );
  }

  const percentage = Math.min(100, score);
  const now = updatedAt ? formatAbsoluteTime(updatedAt, { hour: '2-digit', minute: '2-digit' }) : '';

  return (
    <div
      className="card relative overflow-hidden"
      style={{
        borderColor: level.color + '40',
        background: level.color + '08',
        boxShadow: `0 0 20px ${level.color}10`,
      }}
    >
      {/* Subtle background glow */}
      <div
        className="absolute inset-0 opacity-5 pointer-events-none"
        style={{ background: `radial-gradient(circle at center, ${level.color}, transparent 70%)` }}
      />

      <div className="relative">
        {/* Header */}
        <div className="flex items-center justify-between mb-3">
          <div>
            <p className="section-title mb-0">{tr('ui.jeevanScore')}</p>
            {location && <p className="text-xs text-rs-text-3 mt-0.5 truncate">📍 {location}</p>}
          </div>
          {showAstra && (
            <span className="badge badge-info text-[10px]">⚡ ASTRA</span>
          )}
        </div>

        {/* Score */}
        <div className="flex items-end gap-2 mb-3">
          <span
            className="font-mono font-bold text-5xl leading-none"
            style={{ color: level.color }}
          >
            {String(displayScore).padStart(2, '0')}
          </span>
          <div className="flex flex-col pb-1">
            <span className="text-sm text-rs-text-3 font-mono">/100</span>
            <span className="font-semibold text-sm tracking-wide" style={{ color: level.color }}>
              {tr(level.label)}
            </span>
          </div>
        </div>

        {/* Bar */}
        <div className="h-2 w-full bg-rs-border rounded-full overflow-hidden mb-2">
          <div
            className="h-full rounded-full transition-all duration-1000 ease-out"
            style={{
              width: `${percentage}%`,
              background: `linear-gradient(to right, ${level.color}99, ${level.color})`,
              boxShadow: `0 0 10px ${level.color}80`,
            }}
          />
        </div>

        {/* Description + time */}
        <div className="flex items-center justify-between">
          <p className="text-[10px] text-rs-text-3">{tr(level.description)}</p>
          {now && <p className="text-[10px] font-mono text-rs-text-3">{tr('ui.updated')} {now}</p>}
        </div>
      </div>
    </div>
  );
}
