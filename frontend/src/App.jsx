import { Routes, Route } from 'react-router-dom';
import { useEffect, useState } from 'react';
import useAppStore from './store/useAppStore';
import Navbar from './components/Navbar/Navbar';
import AlertBanner from './components/AlertBanner/AlertBanner';
import LoadingScreen from './components/LoadingScreen/LoadingScreen';
import OfflineBanner from './components/OfflineBanner/OfflineBanner';
import Home from './pages/Home/Home';
import Dashboard from './pages/Dashboard/Dashboard';
import MapPage from './pages/Map/Map';
import SOS from './pages/SOS/SOS';
import Evacuate from './pages/Evacuate/Evacuate';
import Family from './pages/Family/Family';
import Alerts from './pages/Alerts/Alerts';
import Shelters from './pages/Shelters/Shelters';
import Vani from './pages/Vani/Vani';
import Rescue from './pages/Rescue/Rescue';
import About from './pages/About/About';

function App() {
  const [loading, setLoading] = useState(true);
  const seedDemoData = useAppStore((s) => s.seedDemoData);
  const setIsOnline = useAppStore((s) => s.setIsOnline);

  useEffect(() => {
    // Seed demo data on first load
    seedDemoData();

    // Monitor online status
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Simulate ASTRA engine boot
    const timer = setTimeout(() => setLoading(false), 2000);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      clearTimeout(timer);
    };
  }, []);

  if (loading) return <LoadingScreen />;

  return (
    <div className="min-h-screen bg-raksha-bg">
      <Navbar />
      <AlertBanner />
      <main className="page-container">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/map" element={<MapPage />} />
          <Route path="/sos" element={<SOS />} />
          <Route path="/evacuate" element={<Evacuate />} />
          <Route path="/family" element={<Family />} />
          <Route path="/alerts" element={<Alerts />} />
          <Route path="/shelters" element={<Shelters />} />
          <Route path="/vani" element={<Vani />} />
          <Route path="/rescue" element={<Rescue />} />
          <Route path="/about" element={<About />} />
        </Routes>
      </main>
      <OfflineBanner />
    </div>
  );
}

export default App;
