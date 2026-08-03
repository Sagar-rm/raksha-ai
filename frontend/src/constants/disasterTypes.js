export const DISASTER_TYPES = {
  FLOOD: {
    id: 'flood',
    name: 'Flood',
    icon: '🌊',
    color: '#ff3b5c',
    bgColor: 'rgba(255, 59, 92, 0.15)',
    borderColor: 'rgba(255, 59, 92, 0.3)',
    description: 'River overflow, flash floods, urban flooding',
    riskFactors: ['Rainfall intensity', 'River proximity', 'Drainage capacity', 'Terrain elevation'],
  },
  CYCLONE: {
    id: 'cyclone',
    name: 'Cyclone',
    icon: '🌀',
    color: '#f5a623',
    bgColor: 'rgba(245, 166, 35, 0.15)',
    borderColor: 'rgba(245, 166, 35, 0.3)',
    description: 'Tropical cyclones, storm surges, high-speed winds',
    riskFactors: ['Wind speed', 'Coastal proximity', 'Storm surge height', 'Pressure drop'],
  },
  EARTHQUAKE: {
    id: 'earthquake',
    name: 'Earthquake',
    icon: '🔴',
    color: '#e74c3c',
    bgColor: 'rgba(231, 76, 60, 0.15)',
    borderColor: 'rgba(231, 76, 60, 0.3)',
    description: 'Seismic activity, aftershocks, ground displacement',
    riskFactors: ['Magnitude', 'Depth', 'Fault proximity', 'Soil type'],
  },
  HEATWAVE: {
    id: 'heatwave',
    name: 'Heatwave',
    icon: '🔥',
    color: '#ff6b35',
    bgColor: 'rgba(255, 107, 53, 0.15)',
    borderColor: 'rgba(255, 107, 53, 0.3)',
    description: 'Extreme temperature events, heat stress conditions',
    riskFactors: ['Temperature', 'Humidity', 'Duration', 'Urban heat island effect'],
  },
  LANDSLIDE: {
    id: 'landslide',
    name: 'Landslide',
    icon: '⛰️',
    color: '#8b6914',
    bgColor: 'rgba(139, 105, 20, 0.15)',
    borderColor: 'rgba(139, 105, 20, 0.3)',
    description: 'Mudslides, rockfalls, debris flows in hilly terrain',
    riskFactors: ['Slope angle', 'Soil saturation', 'Vegetation cover', 'Rainfall'],
  },
};

export const SEVERITY_LEVELS = {
  CRITICAL: { id: 'critical', label: 'Critical', color: '#ff3b5c', priority: 4 },
  HIGH: { id: 'high', label: 'High', color: '#f5a623', priority: 3 },
  MODERATE: { id: 'moderate', label: 'Moderate', color: '#2dd4f5', priority: 2 },
  LOW: { id: 'low', label: 'Low', color: '#00e5a0', priority: 1 },
};

export const RISK_LEVELS = [
  { min: 0, max: 20, label: 'Low', color: '#00e5a0', description: 'Minimal risk. Normal conditions.' },
  { min: 21, max: 40, label: 'Moderate', color: '#2dd4f5', description: 'Some risk factors present. Stay informed.' },
  { min: 41, max: 60, label: 'High', color: '#f5a623', description: 'Significant risk. Prepare for evacuation.' },
  { min: 61, max: 80, label: 'Very High', color: '#ff6b35', description: 'Severe danger. Begin evacuation.' },
  { min: 81, max: 100, label: 'Critical', color: '#ff3b5c', description: 'Extreme danger. Evacuate immediately.' },
];
