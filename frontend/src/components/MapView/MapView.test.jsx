import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import MapView from './MapView';

vi.mock('react-leaflet', () => ({
  MapContainer: ({ children }) => <div data-testid="map-container">{children}</div>,
  TileLayer: () => null,
  CircleMarker: ({ children, center }) => (
    <div data-testid="circle-marker" data-lat={center?.[0]} data-lng={center?.[1]}>
      {children}
    </div>
  ),
  Popup: ({ children }) => <div data-testid="popup">{children}</div>,
  Polyline: () => null,
  Marker: ({ position, children }) => (
    <div
      data-testid="leaflet-marker"
      data-lat={position?.[0]}
      data-lng={position?.[1]}
    >
      {children}
    </div>
  ),
  useMap: () => ({ setView: vi.fn() }),
}));

vi.mock('leaflet', () => ({
  default: {
    Icon: { Default: { prototype: {}, mergeOptions: vi.fn() } },
    divIcon: vi.fn(() => ({})),
  },
}));

const earthquake = {
  id: 'us7000u8c3',
  magnitude: 5.0,
  location: '17 km NNE of Dharamsala, India',
  lat: 32.3667,
  lng: 76.39,
  depth_km: 10.0,
  time: '2026-06-15T10:30:00+00:00',
  url: 'https://earthquake.usgs.gov/earthquakes/eventpage/us7000u8c3',
  distance_km: 425.0,
};

describe('MapView earthquake markers', () => {
  it('renders valid USGS epicenters with magnitude, depth, distance, time and link', () => {
    render(
      <MapView
        center={[22.5, 82.0]}
        zoom={5}
        earthquakeMarkers={[earthquake]}
      />,
    );

    const markers = screen.getAllByTestId('leaflet-marker');
    expect(markers).toHaveLength(1);
    expect(markers[0]).toHaveAttribute('data-lat', '32.3667');
    expect(markers[0]).toHaveAttribute('data-lng', '76.39');
    expect(screen.getByText(/M 5.0 Earthquake/)).toBeInTheDocument();
    expect(screen.getByText('17 km NNE of Dharamsala, India')).toBeInTheDocument();
    const popupText = screen.getByTestId('popup').textContent;
    expect(popupText).toMatch(/Depth: 10 km/);
    expect(popupText).toMatch(/Distance: 425 km/);
    expect(popupText).toMatch(/2026/);
    const link = screen.getByRole('link', { name: /USGS event/ });
    expect(link).toHaveAttribute('href', earthquake.url);
    expect(link).toHaveAttribute('target', '_blank');
    expect(screen.getAllByText('USGS Earthquakes').length).toBeGreaterThan(0);
  });

  it('skips earthquake markers with invalid coordinates', () => {
    render(
      <MapView
        center={[22.5, 82.0]}
        zoom={5}
        earthquakeMarkers={[{ ...earthquake, id: 'bad', lat: 999, lng: 77 }]}
      />,
    );
    expect(screen.queryByTestId('leaflet-marker')).not.toBeInTheDocument();
  });
});

describe('MapView Jeevan score overlay', () => {
  it('renders the live Jeevan marker with score, level, sources and missing inputs', () => {
    render(
      <MapView
        center={[26.14, 91.74]}
        zoom={11}
        jeevanMarker={{
          lat: 26.14,
          lng: 91.74,
          score: 64,
          level: 'Very High',
          location: 'Guwahati',
          sources: ['Open-Meteo Forecast', 'USGS'],
          missing_inputs: ['flood'],
        }}
      />,
    );
    const marker = screen.getByTestId('circle-marker');
    expect(marker).toHaveAttribute('data-lat', '26.14');
    expect(marker).toHaveAttribute('data-lng', '91.74');
    const text = screen.getByTestId('popup').textContent;
    expect(text).toMatch(/64\/100/);
    expect(text).toMatch(/Very High/);
    expect(text).toMatch(/Open-Meteo Forecast/);
    expect(text).toMatch(/Unavailable inputs: flood/);
    expect(screen.getByText(/Jeevan Score \(your location\)/)).toBeInTheDocument();
  });

  it('does not render a Jeevan marker without a numeric score', () => {
    render(
      <MapView
        center={[26.14, 91.74]}
        zoom={11}
        jeevanMarker={{ lat: 26.14, lng: 91.74, score: null, level: 'Unknown' }}
      />,
    );
    expect(screen.queryByTestId('circle-marker')).not.toBeInTheDocument();
  });
});
