import { useTranslation } from '../../hooks/useTranslation';
import { useEffect, useState } from 'react';
import { getRiskLevel } from '../../utils/riskCalculator';

export default function RiskMeter({ score = 0, location = '', size = 'md', showLabel = true }) {
  const tr = useTranslation();
  const [displayScore, setDisplayScore] = useState(0);
  const level = getRiskLevel(score);

  useEffect(() => {
    let start = 0;
    const step = score / 40;
    const timer = setInterval(() => {
      start += step;
      if (start >= score) {
        setDisplayScore(score);
        clearInterval(timer);
      } else {
        setDisplayScore(Math.floor(start));
      }
    }, 25);
    return () => clearInterval(timer);
  }, [score]);

  const percentage = Math.min(100, Math.max(0, score));

  const sizeConfig = {
    sm: { scoreText: 'text-2xl', labelText: 'text-xs', barH: 'h-1.5' },
    md: { scoreText: 'text-4xl', labelText: 'text-sm', barH: 'h-2' },
    lg: { scoreText: 'text-6xl', labelText: 'text-base', barH: 'h-3' },
  };

  const cfg = sizeConfig[size] || sizeConfig.md;

  return (
    <div className="w-full">
      {location && (
        <p className="text-xs text-rs-text-3 mb-1 truncate">📍 {location}</p>
      )}

      <div className="flex items-end gap-3 mb-2">
        <span className={`font-mono font-bold leading-none ${cfg.scoreText}`}
          style={{ color: level.color }}>
          {String(displayScore).padStart(2, '0')}
        </span>
        <div className="flex flex-col pb-1">
          <span className="text-xs text-rs-text-3 font-mono">/100</span>
          {showLabel && (
            <span className={`font-semibold ${cfg.labelText} tracking-wide`}
              style={{ color: level.color }}>
              {tr(level.label)}
            </span>
          )}
        </div>
      </div>

      {/* Bar */}
      <div className={`w-full ${cfg.barH} bg-rs-border rounded-full overflow-hidden`}>
        <div
          className="h-full rounded-full transition-all duration-1000 ease-out"
          style={{
            width: `${percentage}%`,
            background: `linear-gradient(to right, ${level.color}99, ${level.color})`,
            boxShadow: `0 0 8px ${level.color}60`,
          }}
        />
      </div>

      {showLabel && (
        <p className="text-[10px] text-rs-text-3 mt-1">{tr(level.description)}</p>
      )}
    </div>
  );
}
