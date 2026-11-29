import { api } from './api';

export const fetchRiskScore = async (lat, lng) => {
  try {
    const res = await api.get('/api/risk/score', { params: { lat, lng }, timeout: 10000 });
    return res.data;
  } catch {
    return {
      score: 73,
      level: 'Very High',
      location: 'Current Location',
      factors: [
        { name: 'Rainfall', value: 85, impact: 'high' },
        { name: 'River Level', value: 72, impact: 'high' },
        { name: 'Soil Saturation', value: 68, impact: 'moderate' },
        { name: 'Wind Speed', value: 45, impact: 'moderate' },
      ],
      updatedAt: new Date().toISOString(),
      source: 'demo-fallback',
    };
  }
};

export const fetchRiskMap = async (bounds) => {
  try {
    const res = await api.get('/api/risk/map', { params: bounds, timeout: 10000 });
    return res.data;
  } catch {
    return generateMockHexagons();
  }
};

// Generate mock risk hexagons for India map — clearly demo data
const generateMockHexagons = () => {
  const hexagons = [];
  const hotspots = [
    { lat: 26.14, lng: 91.74, risk: 85, name: 'Guwahati' },
    { lat: 26.75, lng: 94.20, risk: 78, name: 'Jorhat' },
    { lat: 24.83, lng: 92.78, risk: 72, name: 'Silchar' },
    { lat: 19.81, lng: 85.83, risk: 68, name: 'Puri' },
    { lat: 20.27, lng: 85.84, risk: 65, name: 'Bhubaneswar' },
    { lat: 22.57, lng: 88.36, risk: 55, name: 'Kolkata' },
    { lat: 19.08, lng: 72.88, risk: 42, name: 'Mumbai' },
    { lat: 13.08, lng: 80.27, risk: 35, name: 'Chennai' },
    { lat: 28.61, lng: 77.21, risk: 25, name: 'Delhi' },
    { lat: 26.85, lng: 80.95, risk: 48, name: 'Lucknow' },
    { lat: 25.61, lng: 85.14, risk: 62, name: 'Patna' },
    { lat: 17.69, lng: 83.22, risk: 38, name: 'Visakhapatnam' },
  ];

  hotspots.forEach((spot) => {
    for (let i = 0; i < 5; i++) {
      hexagons.push({
        lat: spot.lat + (Math.random() - 0.5) * 0.5,
        lng: spot.lng + (Math.random() - 0.5) * 0.5,
        risk: Math.max(10, spot.risk + Math.floor((Math.random() - 0.5) * 20)),
        name: spot.name + ' Zone ' + (i + 1),
        source: 'demo-fallback',
      });
    }
  });

  return hexagons;
};

export const fetchEarthquakes = async () => {
  try {
    const res = await api.get('/api/risk/earthquakes');
    return res.data;
  } catch {
    return [
      { lat: 34.1, lng: 77.6, magnitude: 4.2, depth: 15, location: 'Ladakh', time: new Date(Date.now() - 7200000).toISOString(), source: 'demo-fallback' },
      { lat: 28.2, lng: 84.7, magnitude: 3.8, depth: 10, location: 'Nepal Border', time: new Date(Date.now() - 14400000).toISOString(), source: 'demo-fallback' },
      { lat: 25.4, lng: 91.9, magnitude: 3.1, depth: 22, location: 'Meghalaya', time: new Date(Date.now() - 36000000).toISOString(), source: 'demo-fallback' },
    ];
  }
};
