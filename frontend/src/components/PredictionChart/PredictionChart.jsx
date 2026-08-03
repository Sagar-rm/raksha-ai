import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine, Legend } from 'recharts';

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
      <div className="glass rounded-lg px-3 py-2 border border-raksha-border text-xs">
        <p className="font-mono text-raksha-text-muted mb-1">{label}</p>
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
  const data = generate72hData();

  return (
    <div className="w-full">
      <p className="section-title mb-3">{title}</p>
      <ResponsiveContainer width="100%" height={140}>
        <LineChart data={data} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(30,45,69,0.8)" />
          <XAxis
            dataKey="hour"
            tick={{ fontSize: 9, fill: '#64748b', fontFamily: 'Space Mono' }}
            tickLine={false}
            axisLine={{ stroke: '#1e2d45' }}
          />
          <YAxis
            domain={[0, 100]}
            tick={{ fontSize: 9, fill: '#64748b', fontFamily: 'Space Mono' }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip content={<CustomTooltip />} />
          <ReferenceLine y={70} stroke="#ff3b5c" strokeDasharray="4 4" strokeWidth={1.5}
            label={{ value: 'CRITICAL', position: 'right', fontSize: 8, fill: '#ff3b5c', fontFamily: 'Space Mono' }}
          />
          <Line type="monotone" dataKey="flood" stroke="#ff3b5c" strokeWidth={2}
            dot={false} name="flood" activeDot={{ r: 4, fill: '#ff3b5c' }} />
          <Line type="monotone" dataKey="cyclone" stroke="#f5a623" strokeWidth={2}
            dot={false} name="cyclone" activeDot={{ r: 4, fill: '#f5a623' }} strokeDasharray="6 2" />
        </LineChart>
      </ResponsiveContainer>
      <div className="flex items-center gap-4 mt-1 justify-end">
        <span className="flex items-center gap-1 text-[10px] text-raksha-text-muted">
          <span className="w-4 h-0.5 bg-raksha-red inline-block" /> Flood
        </span>
        <span className="flex items-center gap-1 text-[10px] text-raksha-text-muted">
          <span className="w-4 h-0.5 bg-raksha-amber inline-block border-dashed" /> Cyclone
        </span>
      </div>
    </div>
  );
}
