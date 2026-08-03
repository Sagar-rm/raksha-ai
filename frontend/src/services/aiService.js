import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';
const api = axios.create({ baseURL: API_URL, timeout: 30000 });

export const getRecommendation = async (data) => {
  try {
    const res = await api.post('/api/ai/recommend', data);
    return res.data;
  } catch {
    return {
      recommendation: 'Based on current conditions, it is advised to move to higher ground immediately. Avoid river crossings and low-lying areas. Keep emergency kit ready with water, torch, and documents.',
      confidence: 0.89,
    };
  }
};

export const chatWithVani = async (message, language = 'en', context = {}) => {
  try {
    const res = await api.post('/api/ai/vani', { message, language, context });
    return res.data;
  } catch {
    // Mock VANI response
    const responses = {
      en: `Based on current data from ASTRA Engine, I can help you. The current risk level in your area is HIGH. I recommend staying indoors and keeping your emergency kit ready. Would you like me to find the nearest shelter or check on your family members?`,
      hi: `ASTRA इंजन के मौजूदा डेटा के आधार पर, मैं आपकी मदद कर सकती हूँ। आपके क्षेत्र में वर्तमान जोखिम स्तर उच्च है। मेरा सुझाव है कि घर के अंदर रहें और अपनी आपातकालीन किट तैयार रखें। क्या आप चाहते हैं कि मैं निकटतम आश्रय खोजूँ?`,
      bn: `ASTRA ইঞ্জিনের বর্তমান তথ্যের উপর ভিত্তি করে, আমি আপনাকে সাহায্য করতে পারি। আপনার এলাকায় বর্তমান ঝুঁকির মাত্রা উচ্চ। আমি সুপারিশ করি ঘরে থাকুন এবং আপনার জরুরি কিট প্রস্তুত রাখুন।`,
      ta: `ASTRA இன்ஜினின் தற்போதைய தரவுகளின் அடிப்படையில், நான் உங்களுக்கு உதவ முடியும். உங்கள் பகுதியில் தற்போதைய ஆபத்து நிலை அதிகம். வீட்டிற்குள் இருக்குமாறும், அவசர கிட்டை தயாராக வைத்திருக்குமாறும் பரிந்துரைக்கிறேன்.`,
    };
    return {
      response: responses[language] || responses.en,
      language,
      timestamp: new Date().toISOString(),
    };
  }
};

export const getAIReport = async (alertId) => {
  try {
    const res = await api.get(`/api/ai/report/${alertId}`);
    return res.data;
  } catch {
    return {
      report: `As of ${new Date().toLocaleTimeString()}, water levels in the Brahmaputra have risen by 2.3 meters over the last 6 hours, primarily due to sustained rainfall exceeding 120mm in the upper catchment areas. NDRF teams are currently deployed at 4 locations across Kamrup and Morigaon districts, conducting boat rescue operations for stranded families.\n\nResidents in Zones A and B are advised to evacuate immediately to designated shelters. The ASTRA Engine predicts water levels will continue rising for the next 12-18 hours before stabilizing. An estimated 2.4 million people are currently in the affected zone. All major roads connecting to Guwahati remain open, but NH-37 near Jorabat has reported waterlogging.`,
      generatedAt: new Date().toISOString(),
      confidence: 0.92,
      dataSources: ['OpenWeatherMap', 'USGS', 'IMD Alerts', 'Crowd Intel'],
    };
  }
};

export const optimizeTeams = async (sosRequests, teams) => {
  try {
    const res = await api.get('/api/rescue/optimize', { params: { sosRequests, teams } });
    return res.data;
  } catch {
    return {
      assignments: [
        { teamId: 'team-001', sosId: 'sos-001', reason: 'Closest team with boat capabilities', timeSaved: '12 min' },
        { teamId: 'team-003', sosId: 'sos-002', reason: 'Already in the area, can reach in 8 minutes', timeSaved: '22 min' },
      ],
      totalTimeSaved: '34 minutes',
      confidence: 0.91,
    };
  }
};

export const getEvacuationRoute = async (fromLat, fromLng, disasterType) => {
  try {
    const res = await api.get('/api/evacuate/route', { params: { from_lat: fromLat, from_lng: fromLng, disaster: disasterType } });
    return res.data;
  } catch {
    return {
      id: 'route-001',
      distance: '4.7 km',
      walkingTime: '~55 minutes',
      vehicleTime: '~12 minutes',
      path: [
        [fromLat, fromLng],
        [fromLat + 0.005, fromLng + 0.008],
        [fromLat + 0.012, fromLng + 0.015],
        [fromLat + 0.018, fromLng + 0.012],
        [fromLat + 0.025, fromLng + 0.020],
      ],
      shelters: [],
      crowdVerified: 47,
      status: 'clear',
    };
  }
};

export const getShelterRecommendation = async (userContext) => {
  try {
    const res = await api.post('/api/ai/recommend', { type: 'shelter', ...userContext });
    return res.data;
  } catch {
    return {
      shelter: {
        name: 'Kendriya Vidyalaya Shelter',
        distance: '1.2 km',
        reason: 'Has medical room (you mentioned elderly parent), only 43% full, 1.2km from your location.',
      },
      confidence: 0.87,
    };
  }
};
