import { useTranslation } from '../../hooks/useTranslation';
import { useState } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine } from 'recharts';

const generate72hData = () => {
  const data = [];
  let floodBase = 45, cycloneBase = 30;
  for (let h = 0; h <= 72; h += 6) {
    floodBase += (Math.random() - 0.3) * 8;
    cycloneBase += (Math.random() - 0.2) * 10;
    floodBase = Math.max(20, Math.min(95, floodBase));
    cycloneBase = Math.max(10, Math.min(90, cycloneBase));
    data.push({
      hour: h === 0 ? 'Now' : `+${h}h`,
      flood: Math.round(floodBase),
      cyclone: Math.round(cycloneBase),
    });
  }
  return data;
};

const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-rs-surface border border-rs-border rounded-lg px-3 py-2 text-xs shadow-md">
        <p className="font-mono text-rs-text-3 mb-1">{label}</p>
        {payload.map((p) => (
          <p key={p.name} style={{ color: p.color }} className="font-mono">
            {p.name === 'flood' ? '🌊' : '🌀'} {p.name}: {p.value}
          </p>
        ))}
      </div>
    );
  }
  return null;
};

export default function PredictionChart({ title = '72-Hour Risk Forecast' }) {
  const tr = useTranslation();
  const [data] = useState(() => generate72hData());

  return (
    <div className="w-full">
      <p className="section-title mb-3">{tr(title)}</p>
      <ResponsiveContainer width="100%" height={140}>
        <LineChart data={data} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E6ED" />
          <XAxis
            dataKey="hour"
            tick={{ fontSize: 9, fill: '#94A3B8', fontFamily: 'Inter, sans-serif' }}
            tickLine={false}
            axisLine={{ stroke: '#E2E6ED' }}
          />
          <YAxis
            domain={[0, 100]}
            tick={{ fontSize: 9, fill: '#94A3B8', fontFamily: 'Inter, sans-serif' }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip content={<CustomTooltip />} />
          <ReferenceLine y={70} stroke="#DC2626" strokeDasharray="4 4" strokeWidth={1.5}
            label={{ value: 'CRITICAL', position: 'right', fontSize: 8, fill: '#DC2626', fontFamily: 'Inter, sans-serif' }}
          />
          <Line type="monotone" dataKey="flood" stroke="#DC2626" strokeWidth={2}
            dot={false} name="flood" activeDot={{ r: 4, fill: '#DC2626' }} />
          <Line type="monotone" dataKey="cyclone" stroke="#D97706" strokeWidth={2}
            dot={false} name="cyclone" activeDot={{ r: 4, fill: '#D97706' }} strokeDasharray="6 2" />
        </LineChart>
      </ResponsiveContainer>
      <div className="flex items-center gap-4 mt-1 justify-end">
        <span className="flex items-center gap-1 text-[10px] text-rs-text-3">
          <span className="w-4 h-0.5 bg-red-600 inline-block" /> {tr('core.flood')}
        </span>
        <span className="flex items-center gap-1 text-[10px] text-rs-text-3">
          <span className="w-4 h-0.5 bg-amber-500 inline-block" /> {tr('ui.cyclone')}
        </span>
      </div>
    </div>
  );
}
