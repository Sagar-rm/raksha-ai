// Minimal UI translations for core elements
// Full content translation is handled by Claude AI on the backend

const translations = {
  en: {
    dashboard: 'Dashboard', map: 'Map', sos: 'SOS', evacuate: 'Evacuate',
    family: 'Family', alerts: 'Alerts', shelters: 'Shelters', about: 'About',
    jeevanScore: 'Jeevan Score', riskLevel: 'Risk Level', sendSOS: 'Send SOS',
    iAmSafe: 'I Am Safe', findShelter: 'Find Shelter', evacuateNow: 'Evacuate Now',
    activeAlerts: 'Active Alerts', rescueTeams: 'Rescue Teams',
    nearestShelter: 'Nearest Shelter', familyStatus: 'Family Status',
    helpOnWay: 'Help is on the way', noInternet: 'You are offline',
  },
  hi: {
    dashboard: 'डैशबोर्ड', map: 'मानचित्र', sos: 'आपातकालीन', evacuate: 'निकासी',
    family: 'परिवार', alerts: 'चेतावनी', shelters: 'आश्रय', about: 'जानकारी',
    jeevanScore: 'जीवन स्कोर', riskLevel: 'जोखिम स्तर', sendSOS: 'SOS भेजें',
    iAmSafe: 'मैं सुरक्षित हूँ', findShelter: 'आश्रय खोजें', evacuateNow: 'अभी निकासी करें',
    activeAlerts: 'सक्रिय चेतावनियाँ', rescueTeams: 'बचाव दल',
    nearestShelter: 'निकटतम आश्रय', familyStatus: 'परिवार की स्थिति',
    helpOnWay: 'मदद आ रही है', noInternet: 'आप ऑफलाइन हैं',
  },
  bn: {
    dashboard: 'ড্যাশবোর্ড', map: 'মানচিত্র', sos: 'জরুরি', evacuate: 'সরিয়ে নেওয়া',
    family: 'পরিবার', alerts: 'সতর্কতা', shelters: 'আশ্রয়', about: 'সম্পর্কে',
    jeevanScore: 'জীবন স্কোর', riskLevel: 'ঝুঁকির মাত্রা', sendSOS: 'SOS পাঠান',
    iAmSafe: 'আমি নিরাপদ', findShelter: 'আশ্রয় খুঁজুন', evacuateNow: 'এখনই সরে যান',
    activeAlerts: 'সক্রিয় সতর্কতা', rescueTeams: 'উদ্ধার দল',
    nearestShelter: 'নিকটতম আশ্রয়', familyStatus: 'পরিবারের অবস্থা',
    helpOnWay: 'সাহায্য আসছে', noInternet: 'আপনি অফলাইন',
  },
  te: {
    dashboard: 'డాష్‌బోర్డ్', map: 'మ్యాప్', sos: 'అత్యవసరం', evacuate: 'ఖాళీ చేయండి',
    family: 'కుటుంబం', alerts: 'హెచ్చరికలు', shelters: 'ఆశ్రయం', about: 'గురించి',
    jeevanScore: 'జీవన్ స్కోర్', riskLevel: 'ప్రమాద స్థాయి', sendSOS: 'SOS పంపండి',
    iAmSafe: 'నేను సురక్షితం', findShelter: 'ఆశ్రయం కనుగొనండి', evacuateNow: 'ఇప్పుడు ఖాళీ చేయండి',
    activeAlerts: 'యాక్టివ్ హెచ్చరికలు', rescueTeams: 'రెస్క్యూ టీమ్‌లు',
    nearestShelter: 'సమీప ఆశ్రయం', familyStatus: 'కుటుంబ స్థితి',
    helpOnWay: 'సహాయం వస్తోంది', noInternet: 'మీరు ఆఫ్‌లైన్‌లో ఉన్నారు',
  },
  ta: {
    dashboard: 'டாஷ்போர்டு', map: 'வரைபடம்', sos: 'அவசரம்', evacuate: 'வெளியேற்றம்',
    family: 'குடும்பம்', alerts: 'எச்சரிக்கை', shelters: 'தங்குமிடம்', about: 'பற்றி',
    jeevanScore: 'ஜீவன் ஸ்கோர்', riskLevel: 'ஆபத்து நிலை', sendSOS: 'SOS அனுப்பு',
    iAmSafe: 'நான் பாதுகாப்பாக இருக்கிறேன்', findShelter: 'தங்குமிடம் கண்டறி', evacuateNow: 'இப்போது வெளியேறுங்கள்',
    activeAlerts: 'செயலில் உள்ள எச்சரிக்கைகள்', rescueTeams: 'மீட்புக் குழுக்கள்',
    nearestShelter: 'அருகிலுள்ள தங்குமிடம்', familyStatus: 'குடும்ப நிலை',
    helpOnWay: 'உதவி வருகிறது', noInternet: 'நீங்கள் ஆஃப்லைன் நிலையில் உள்ளீர்கள்',
  },
};

export const t = (key, lang = 'en') => {
  const langTranslations = translations[lang] || translations.en;
  return langTranslations[key] || translations.en[key] || key;
};

export default translations;
