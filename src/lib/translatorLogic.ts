import type { LanguageOption } from '../types/cms';

export type SupportedLang = string;

export const DEFAULT_LANGUAGES: LanguageOption[] = [
  { code: 'en', label: 'English', englishName: 'English', speechLang: 'en-IN', isActive: true, sortOrder: 1 },
  { code: 'hi', label: 'हिन्दी', englishName: 'Hindi', speechLang: 'hi-IN', isActive: true, sortOrder: 2 },
  { code: 'mr', label: 'मराठी', englishName: 'Marathi', speechLang: 'mr-IN', isActive: true, sortOrder: 3 },
  { code: 'kn', label: 'ಕನ್ನಡ', englishName: 'Kannada', speechLang: 'kn-IN', isActive: true, sortOrder: 4 },
  { code: 'ta', label: 'தமிழ்', englishName: 'Tamil', speechLang: 'ta-IN', isActive: true, sortOrder: 5 },
];

export const LANGUAGE_PRESET_CATALOG: Omit<LanguageOption, 'isActive' | 'sortOrder'>[] = [
  { code: 'gu', label: 'ગુજરાતી', englishName: 'Gujarati', speechLang: 'gu-IN' },
  { code: 'te', label: 'తెలుగు', englishName: 'Telugu', speechLang: 'te-IN' },
  { code: 'bn', label: 'বাংলা', englishName: 'Bengali', speechLang: 'bn-IN' },
  { code: 'pa', label: 'ਪੰਜਾਬੀ', englishName: 'Punjabi', speechLang: 'pa-IN' },
  { code: 'ml', label: 'മലയാളം', englishName: 'Malayalam', speechLang: 'ml-IN' },
  { code: 'or', label: 'ଓଡ଼ିଆ', englishName: 'Odia', speechLang: 'or-IN' },
  { code: 'as', label: 'অসমীয়া', englishName: 'Assamese', speechLang: 'as-IN' },
  { code: 'sa', label: 'संस्कृतम्', englishName: 'Sanskrit', speechLang: 'sa-IN' },
  { code: 'ur', label: 'اردو', englishName: 'Urdu', speechLang: 'ur-IN' },
  { code: 'hi', label: 'हिन्दी', englishName: 'Hindi', speechLang: 'hi-IN' },
  { code: 'mr', label: 'मराठी', englishName: 'Marathi', speechLang: 'mr-IN' },
  { code: 'kn', label: 'ಕನ್ನಡ', englishName: 'Kannada', speechLang: 'kn-IN' },
  { code: 'ta', label: 'தமிழ்', englishName: 'Tamil', speechLang: 'ta-IN' },
  { code: 'fr', label: 'Français', englishName: 'French', speechLang: 'fr-FR' },
  { code: 'de', label: 'Deutsch', englishName: 'German', speechLang: 'de-DE' },
  { code: 'es', label: 'Español', englishName: 'Spanish', speechLang: 'es-ES' },
  { code: 'ja', label: '日本語', englishName: 'Japanese', speechLang: 'ja-JP' },
  { code: 'ar', label: 'العربية', englishName: 'Arabic', speechLang: 'ar-SA' },
  { code: 'zh-cn', label: '中文 (简体)', englishName: 'Chinese (Simplified)', speechLang: 'zh-CN' },
];

export const SUPPORTED_LANGUAGES: readonly string[] = ['en', 'hi', 'mr', 'kn', 'ta'] as const;

export const SPEECH_LANG_MAP: Record<string, string> = {
  en: 'en-IN',
  hi: 'hi-IN',
  mr: 'mr-IN',
  kn: 'kn-IN',
  ta: 'ta-IN',
  gu: 'gu-IN',
  te: 'te-IN',
  bn: 'bn-IN',
  pa: 'pa-IN',
  ml: 'ml-IN',
  or: 'or-IN',
  as: 'as-IN',
  sa: 'sa-IN',
  ur: 'ur-IN',
  fr: 'fr-FR',
  de: 'de-DE',
  es: 'es-ES',
  ja: 'ja-JP',
  ar: 'ar-SA',
  'zh-cn': 'zh-CN',
};

export const UI_TRANSLATION_KEYS: Record<string, Record<string, string>> = {
  en: {
    home: 'Home',
    about: 'About HEI',
    administration: 'Administration',
    academics: 'Academics',
    admissions: 'Admissions & Fee',
    research: 'Research',
    studentLife: 'Student Life',
    infoAlumni: 'Info & Alumni',
    quickLinks: 'Quick Links',
    gallery: 'Gallery',
    contact: 'Contact Us',
    searchPlaceholder: 'Search UGC disclosures, faculty, notices, fee structure...',
    listenPage: 'Listen',
    stopListening: 'Stop Audio',
    skipToContent: 'Skip to main content',
    latestUpdates: 'Latest Notices',
    exploreDepts: 'Academic Departments',
    ugcDisclosure: 'UGC NEP 2020 Public Self-Disclosure',
  },
  hi: {
    home: 'मुख्य पृष्ठ',
    about: 'संस्थान परिचय',
    administration: 'प्रशासन',
    academics: 'शैक्षणिक',
    admissions: 'प्रवेश एवं शुल्क',
    research: 'अनुसंधान',
    studentLife: 'छात्र जीवन',
    infoAlumni: 'सूचना व पूर्व छात्र',
    quickLinks: 'त्वरित लिंक',
    gallery: 'चित्र दीर्घा',
    contact: 'संपर्क करें',
    searchPlaceholder: 'यूजीसी प्रकटीकरण, संकाय, सूचनाएं, शुल्क खोजें...',
    listenPage: 'सुनें',
    stopListening: 'रोकें',
    skipToContent: 'मुख्य सामग्री पर जाएं',
    latestUpdates: 'ताज़ा सूचनाएं',
    exploreDepts: 'शैक्षणिक विभाग',
    ugcDisclosure: 'यूजीसी एनईपी 2020 सार्वजनिक स्व-प्रकटीकरण',
  },
  mr: {
    home: 'मुख्यपृष्ठ',
    about: 'संस्थेविषयी',
    administration: 'प्रशासन',
    academics: 'शैक्षणिक',
    admissions: 'प्रवेश व शुल्क',
    research: 'संशोधन',
    studentLife: 'विद्यार्थी जीवन',
    infoAlumni: 'माहिती व माजी विद्यार्थी',
    quickLinks: 'त्वरित दुवे',
    gallery: 'छायाचित्र दालन',
    contact: 'संपर्क',
    searchPlaceholder: 'UGC माहिती, प्राध्यापक, परिपत्रके, शुल्क शोधा...',
    listenPage: 'ऐका',
    stopListening: 'थांबवा',
    skipToContent: 'मुख्य मजकुरावर जा',
    latestUpdates: 'ताज्या सूचना',
    exploreDepts: 'शैक्षणिक विभाग',
    ugcDisclosure: 'UGC NEP 2020 सार्वजनिक स्वयं-प्रकटीकरण',
  },
  kn: {
    home: 'ಮುಖಪುಟ',
    about: 'ಸಂಸ್ಥೆಯ ಬಗ್ಗೆ',
    administration: 'ಆಡಳಿತ',
    academics: 'ಶೈಕ್ಷಣಿಕ',
    admissions: 'ಪ್ರವೇಶ ಮತ್ತು ಶುಲ್ಕ',
    research: 'ಸಂಶೋಧನೆ',
    studentLife: 'ವಿದ್ಯಾರ್ಥಿ ಜೀವನ',
    infoAlumni: 'ಮಾಹಿತಿ ಮತ್ತು ಹಳೆಯ ವಿದ್ಯಾರ್ಥಿಗಳು',
    quickLinks: 'ತ್ವರಿತ ಕೊಂಡಿಗಳು',
    gallery: 'ಚಿತ್ರ ಗ್ಯಾಲರಿ',
    contact: 'ಸಂಪರ್ಕಿಸಿ',
    searchPlaceholder: 'UGC ಮಾಹಿತಿ, ಅಧ್ಯಾಪಕರು, ಶುಲ್ಕ ಹುಡುಕಿ...',
    listenPage: 'ಆಲಿಸಿ',
    stopListening: 'ನಿಲ್ಲಿಸಿ',
    skipToContent: 'ಮುಖ್ಯ ವಿಷಯಕ್ಕೆ ಹೋಗಿ',
    latestUpdates: 'ಇತ್ತೀಚಿನ ಪ್ರಕಟಣೆಗಳು',
    exploreDepts: 'ಶೈಕ್ಷಣಿಕ ವಿಭಾಗಗಳು',
    ugcDisclosure: 'UGC NEP 2020 ಸಾರ್ವಜನಿಕ ಸ್ವಯಂ-ಪ್ರಕಟಣೆ',
  },
  ta: {
    home: 'முகப்பு',
    about: 'நிறுவனம் பற்றி',
    administration: 'நிர்வாகம்',
    academics: 'கல்வி',
    admissions: 'சேர்க்கை & கட்டணம்',
    research: 'ஆராய்ச்சி',
    studentLife: 'மாணவர் நலம்',
    infoAlumni: 'தகவல் & முன்னாள் மாணவர்',
    quickLinks: 'விரைவு இணைப்புகள்',
    gallery: 'படத்தொகுப்பு',
    contact: 'தொடர்பு கொள்ள',
    searchPlaceholder: 'UGC தகவல்கள், ஆசிரியர்கள், கட்டணம் தேடுங்கள்...',
    listenPage: 'கேட்கவும்',
    stopListening: 'நிறுத்து',
    skipToContent: 'முதன்மை உள்ளடக்கத்திற்குச் செல்லவும்',
    latestUpdates: 'சமீபத்திய அறிவிப்புகள்',
    exploreDepts: 'கல்வித் துறைகள்',
    ugcDisclosure: 'UGC NEP 2020 பொது சுய-வெளிப்பாடு',
  },
  sa: {
    home: 'मुख्यपृष्ठम्',
    about: 'संस्थानपरिचयः',
    administration: 'प्रशासनम्',
    academics: 'शैक्षणिकम्',
    admissions: 'प्रवेशः शुल्कं च',
    research: 'अनुसन्धानम्',
    studentLife: 'छात्रजीवनम्',
    infoAlumni: 'सूचना पूर्वछात्राश्च',
    quickLinks: 'त्वरितसम्पर्काः',
    gallery: 'चित्रवीथिका',
    contact: 'सम्पर्कः',
    searchPlaceholder: 'UGC सूचनाः, प्राध्यापकाः, शुल्कं च अन्विष्यताम्...',
    listenPage: 'श्रूयताम्',
    stopListening: 'विरमतु',
    skipToContent: 'मुख्यविषयं प्रति गच्छतु',
    latestUpdates: 'नवीनसूचनाः',
    exploreDepts: 'शैक्षणिकविभागाः',
    ugcDisclosure: 'UGC NEP 2020 सार्वजनिकस्वप्रकटीकरणम्',
  },
};

// Exact institutional glossary so navigation, controls & domain terms translate accurately & offline
export const STATIC_PHRASE_GLOSSARY: Record<Exclude<SupportedLang, 'en'>, Record<string, string>> = {
  hi: {
    Home: 'मुख्य पृष्ठ',
    'About HEI': 'संस्थान परिचय',
    Administration: 'प्रशासन',
    Academics: 'शैक्षणिक',
    'Admissions & Fee': 'प्रवेश एवं शुल्क',
    'IQAC / NAAC': 'आईक्यूएसी / नैक',
    Research: 'अनुसंधान',
    'Student Life': 'छात्र जीवन',
    'Info & Alumni': 'सूचना व पूर्व छात्र',
    'Information Corner': 'सूचना केंद्र',
    'More Portals': 'अन्य पोर्टल',
    'Quick Links': 'त्वरित लिंक',
    Gallery: 'चित्र दीर्घा',
    'Contact Us': 'संपर्क करें',
    Contrast: 'कंट्रास्ट',
    'Dark Mode': 'डार्क मोड',
    'Dyslexia Font': 'डिस्लेक्सिया फ़ॉन्ट',
    Highlight: 'हाइलाइट',
    Listen: 'सुनें',
    'Stop Audio': 'ऑडियो रोकें',
    Theme: 'थीम',
    'CMS Admin': 'सीएमएस एडमिन',
    'Institute Code': 'संस्थान कोड',
    'Latest Notices': 'ताज़ा सूचनाएं',
    'Academic Departments': 'शैक्षणिक विभाग',
    'Skip to main content': 'मुख्य सामग्री पर जाएं',
    'Tenders, Quotations & Purchase Notices': 'निविदाएं, कोटेशन एवं क्रय सूचनाएं',
    'Conferences, Workshops & Events': 'सम्मेलन, कार्यशालाएं एवं कार्यक्रम',
    'Training & Placement Hub': 'प्रशिक्षण एवं प्लेसमेंट केंद्र',
    'Training & Placement (T&P) Hub': 'प्रशिक्षण एवं प्लेसमेंट (टी एंड पी) केंद्र',
    'Sports, Athletics & Recreation': 'खेल, एथलेटिक्स एवं मनोरंजन',
    'Online Grievance Redressal': 'ऑनलाइन शिकायत निवारण',
    'Alumni Portal': 'पूर्व छात्र पोर्टल',
    'Campus Facilities': 'परिसर सुविधाएं',
    'Read More': 'और पढ़ें',
    'View All': 'सभी देखें',
    Download: 'डाउनलोड करें',
    Print: 'प्रिंट करें',
    'Back to Home': 'मुख्य पृष्ठ पर लौटें',
    'Website Visit Counter:': 'वेबसाइट विज़िट काउंटर:',
    'Today:': 'आज:',
    'Unique Visitors:': 'विशिष्ट आगंतुक:',
    'Designed & Developed by': 'डिज़ाइन एवं विकास:',
    'View Developers & Contributors': 'डेवलपर्स व योगदानकर्ता देखें',
    'Menu': 'मेनू',
    'Search disclosures, faculty, documents...': 'प्रकटीकरण, संकाय, दस्तावेज़ खोजें...',
    'Search UGC disclosures, faculty, notices, fee structure...': 'यूजीसी प्रकटीकरण, संकाय, सूचनाएं, शुल्क खोजें...',
  },
  mr: {
    Home: 'मुख्यपृष्ठ',
    'About HEI': 'संस्थेविषयी',
    Administration: 'प्रशासन',
    Academics: 'शैक्षणिक',
    'Admissions & Fee': 'प्रवेश व शुल्क',
    'IQAC / NAAC': 'आयक्वूएसी / नॅक',
    Research: 'संशोधन',
    'Student Life': 'विद्यार्थी जीवन',
    'Info & Alumni': 'माहिती व माजी विद्यार्थी',
    'Information Corner': 'माहिती कक्ष',
    'More Portals': 'इतर पोर्टल्स',
    'Quick Links': 'त्वरित दुवे',
    Gallery: 'छायाचित्र दालन',
    'Contact Us': 'संपर्क साधा',
    Contrast: 'कॉन्ट्रास्ट',
    'Dark Mode': 'डार्क मोड',
    'Dyslexia Font': 'डिस्लेक्सिया फॉन्ट',
    Highlight: 'हायलाइट',
    Listen: 'ऐका',
    'Stop Audio': 'ऑडिओ थांबवा',
    Theme: 'थीम',
    'CMS Admin': 'सीएमएस अ‍ॅडमिन',
    'Institute Code': 'संस्था कोड',
    'Latest Notices': 'ताज्या सूचना',
    'Academic Departments': 'शैक्षणिक विभाग',
    'Skip to main content': 'मुख्य मजकुरावर जा',
    'Tenders, Quotations & Purchase Notices': 'निविदा, दरपत्रके व खरेदी सूचना',
    'Conferences, Workshops & Events': 'परिषदा, कार्यशाळा व उपक्रम',
    'Training & Placement Hub': 'प्रशिक्षण व प्लेसमेंट कक्ष',
    'Training & Placement (T&P) Hub': 'प्रशिक्षण व प्लेसमेंट (टी अँड पी) कक्ष',
    'Sports, Athletics & Recreation': 'क्रीडा, मैदानी खेळ व मनोरंजन',
    'Online Grievance Redressal': 'ऑनलाइन तक्रार निवारण',
    'Alumni Portal': 'माजी विद्यार्थी पोर्टल',
    'Campus Facilities': 'परिसर सुविधा',
    'Read More': 'अधिक वाचा',
    'View All': 'सर्व पहा',
    Download: 'डाउनलोड करा',
    Print: 'प्रिंट करा',
    'Back to Home': 'मुख्यपृष्ठावर परत जा',
    'Website Visit Counter:': 'संकेतस्थळ भेट मोजणी:',
    'Today:': 'आज:',
    'Unique Visitors:': 'विशिष्ट अभ्यागत:',
    'Designed & Developed by': 'रचना व विकास:',
    'View Developers & Contributors': 'डेव्हलपर्स व योगदानकर्ते पहा',
    'Menu': 'मेनू',
    'Search disclosures, faculty, documents...': 'माहिती, प्राध्यापक, दस्तऐवज शोधा...',
    'Search UGC disclosures, faculty, notices, fee structure...': 'UGC माहिती, प्राध्यापक, परिपत्रके, शुल्क शोधा...',
  },
  kn: {
    Home: 'ಮುಖಪುಟ',
    'About HEI': 'ಸಂಸ್ಥೆಯ ಬಗ್ಗೆ',
    Administration: 'ಆಡಳಿತ',
    Academics: 'ಶೈಕ್ಷಣಿಕ',
    'Admissions & Fee': 'ಪ್ರವೇಶ ಮತ್ತು ಶುಲ್ಕ',
    'IQAC / NAAC': 'ಐಕ್ಯೂಎಸಿ / ನ್ಯಾಕ್',
    Research: 'ಸಂಶೋಧನೆ',
    'Student Life': 'ವಿದ್ಯಾರ್ಥಿ ಜೀವನ',
    'Info & Alumni': 'ಮಾಹಿತಿ ಮತ್ತು ಹಳೆಯ ವಿದ್ಯಾರ್ಥಿಗಳು',
    'Information Corner': 'ಮಾಹಿತಿ ಕೇಂದ್ರ',
    'More Portals': 'ಇನ್ನಷ್ಟು ಪೋರ್ಟಲ್‌ಗಳು',
    'Quick Links': 'ತ್ವರಿತ ಕೊಂಡಿಗಳು',
    Gallery: 'ಚಿತ್ರ ಗ್ಯಾಲರಿ',
    'Contact Us': 'ಸಂಪರ್ಕಿಸಿ',
    Contrast: 'ಕಾಂಟ್ರಾಸ್ಟ್',
    'Dark Mode': 'ಡಾರ್ಕ್ ಮೋಡ್',
    'Dyslexia Font': 'ಡಿಸ್ಲೆಕ್ಸಿಯಾ ಫಾಂಟ್',
    Highlight: 'ಹೈಲೈಟ್',
    Listen: 'ಆಲಿಸಿ',
    'Stop Audio': 'ಧ್ವನಿ ನಿಲ್ಲಿಸಿ',
    Theme: 'ಥೀಮ್',
    'CMS Admin': 'ಸಿಎಂಎಸ್ ಅಡ್ಮಿನ್',
    'Institute Code': 'ಸಂಸ್ಥೆಯ ಕೋಡ್',
    'Latest Notices': 'ಇತ್ತೀಚಿನ ಪ್ರಕಟಣೆಗಳು',
    'Academic Departments': 'ಶೈಕ್ಷಣಿಕ ವಿಭಾಗಗಳು',
    'Skip to main content': 'ಮುಖ್ಯ ವಿಷಯಕ್ಕೆ ಹೋಗಿ',
    'Tenders, Quotations & Purchase Notices': 'ಟೆಂಡರ್‌ಗಳು, ದರಪಟ್ಟಿಗಳು ಮತ್ತು ಖರೀದಿ ಪ್ರಕಟಣೆಗಳು',
    'Conferences, Workshops & Events': 'ಸಮ್ಮೇಳನಗಳು, ಕಾರ್ಯಾಗಾರಗಳು ಮತ್ತು ಕಾರ್ಯಕ್ರಮಗಳು',
    'Training & Placement Hub': 'ತರಬೇತಿ ಮತ್ತು ಉದ್ಯೋಗ ಕೇಂದ್ರ',
    'Training & Placement (T&P) Hub': 'ತರಬೇತಿ ಮತ್ತು ಉದ್ಯೋಗ ಕೇಂದ್ರ',
    'Sports, Athletics & Recreation': 'ಕ್ರೀಡೆ, ಅಥ್ಲೆಟಿಕ್ಸ್ ಮತ್ತು ಮನರಂಜನೆ',
    'Online Grievance Redressal': 'ಆನ್‌ಲೈನ್ ಕುಂದುಕೊರತೆ ನಿವಾರಣೆ',
    'Alumni Portal': 'ಹಳೆಯ ವಿದ್ಯಾರ್ಥಿಗಳ ಪೋರ್ಟಲ್',
    'Campus Facilities': 'ಕ್ಯಾಂಪಸ್ ಸೌಲಭ್ಯಗಳು',
    'Read More': 'ಇನ್ನಷ್ಟು ಓದಿ',
    'View All': 'ಎಲ್ಲಾ ನೋಡಿ',
    Download: 'ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ',
    Print: 'ಮುದ್ರಿಸಿ',
    'Back to Home': 'ಮುಖಪುಟಕ್ಕೆ ಹಿಂತಿರುಗಿ',
    'Website Visit Counter:': 'ವೆಬ್‌ಸೈಟ್ ಭೇಟಿ ಸಂಖ್ಯೆ:',
    'Today:': 'ಇಂದು:',
    'Unique Visitors:': 'ವಿಶಿಷ್ಟ ಸಂದರ್ಶಕರು:',
    'Designed & Developed by': 'ವಿನ್ಯಾಸ ಮತ್ತು ಅಭಿವೃದ್ಧಿ:',
    'View Developers & Contributors': 'ಡೆವಲಪರ್‌ಗಳು ಮತ್ತು ಕೊಡುಗೆದಾರರನ್ನು ನೋಡಿ',
    'Menu': 'ಮೆನು',
    'Search disclosures, faculty, documents...': 'ಮಾಹಿತಿ, ಅಧ್ಯಾಪಕರು, ದಾಖಲೆಗಳನ್ನು ಹುಡುಕಿ...',
    'Search UGC disclosures, faculty, notices, fee structure...': 'UGC ಮಾಹಿತಿ, ಅಧ್ಯಾಪಕರು, ಶುಲ್ಕ ಹುಡುಕಿ...',
  },
  ta: {
    Home: 'முகப்பு',
    'About HEI': 'நிறுவனம் பற்றி',
    Administration: 'நிர்வாகம்',
    Academics: 'கல்வி',
    'Admissions & Fee': 'சேர்க்கை & கட்டணம்',
    'IQAC / NAAC': 'IQAC / NAAC',
    Research: 'ஆராய்ச்சி',
    'Student Life': 'மாணவர் நலம்',
    'Info & Alumni': 'தகவல் & முன்னாள் மாணவர்',
    'Information Corner': 'தகவல் மையம்',
    'More Portals': 'மேலும் தளங்கள்',
    'Quick Links': 'விரைவு இணைப்புகள்',
    Gallery: 'படத்தொகுப்பு',
    'Contact Us': 'தொடர்பு கொள்ள',
    Contrast: 'நிற மாறுபாடு',
    'Dark Mode': 'இருள் பயன்முறை',
    'Dyslexia Font': 'டிஸ்லெக்ஸியா எழுத்துரு',
    Highlight: 'சிறப்பம்சம்',
    Listen: 'கேட்கவும்',
    'Stop Audio': 'ஒலியை நிறுத்து',
    Theme: 'தீம்',
    'CMS Admin': 'CMS நிர்வாகம்',
    'Institute Code': 'நிறுவன குறியீடு',
    'Latest Notices': 'சமீபத்திய அறிவிப்புகள்',
    'Academic Departments': 'கல்வித் துறைகள்',
    'Skip to main content': 'முதன்மை உள்ளடக்கத்திற்குச் செல்லவும்',
    'Tenders, Quotations & Purchase Notices': 'ஒப்பந்தப்புள்ளிகள் & கொள்முதல் அறிவிப்புகள்',
    'Conferences, Workshops & Events': 'மாநாடுகள், பயிலரங்குகள் & நிகழ்வுகள்',
    'Training & Placement Hub': 'பயிற்சி மற்றும் வேலைவாய்ப்பு மையம்',
    'Training & Placement (T&P) Hub': 'பயிற்சி மற்றும் வேலைவாய்ப்பு மையம்',
    'Sports, Athletics & Recreation': 'விளையாட்டு, தடகளம் & பொழுதுபோக்கு',
    'Online Grievance Redressal': 'ஆன்லைன் குறைதீர் மையம்',
    'Alumni Portal': 'முன்னாள் மாணவர் தளம்',
    'Campus Facilities': 'வளாக வசதிகள்',
    'Read More': 'மேலும் படிக்க',
    'View All': 'அனைத்தையும் காண்க',
    Download: 'பதிவிறக்கம்',
    Print: 'அச்சிடுக',
    'Back to Home': 'முகப்புக்குத் திரும்பு',
    'Website Visit Counter:': 'இணையதள வருகை எண்ணிக்கை:',
    'Today:': 'இன்று:',
    'Unique Visitors:': 'தனிப்பட்ட பார்வையாளர்கள்:',
    'Designed & Developed by': 'வடிவமைப்பு & உருவாக்கம்:',
    'View Developers & Contributors': 'உருவாக்குநர்கள் & பங்களிப்பாளர்களைக் காண்க',
    'Menu': 'பட்டியல்',
    'Search disclosures, faculty, documents...': 'தகவல்கள், ஆசிரியர்கள், ஆவணங்களைத் தேடுங்கள்...',
    'Search UGC disclosures, faculty, notices, fee structure...': 'UGC தகவல்கள், ஆசிரியர்கள், கட்டணம் தேடுங்கள்...',
  },
  sa: {
    Home: 'मुख्यपृष्ठम्',
    'About HEI': 'संस्थानपरिचयः',
    Administration: 'प्रशासनम्',
    Academics: 'शैक्षणिकम्',
    'Admissions & Fee': 'प्रवेशः शुल्कं च',
    'IQAC / NAAC': 'IQAC / NAAC',
    Research: 'अनुसन्धानम्',
    'Student Life': 'छात्रजीवनम्',
    'Info & Alumni': 'सूचना पूर्वछात्राश्च',
    'Information Corner': 'सूचनाकेन्द्रम्',
    'More Portals': 'अन्यपोर्टल्स्',
    'Quick Links': 'त्वरितसम्पर्काः',
    Gallery: 'चित्रवीथिका',
    'Contact Us': 'सम्पर्कः क्रियताम्',
    Contrast: 'वैषम्यम्',
    'Dark Mode': 'तमोमोडः',
    'Dyslexia Font': 'डिस्लेक्सिया-अक्षरः',
    Highlight: 'प्रकाशयतु',
    Listen: 'श्रूयताम्',
    'Stop Audio': 'श्रवणं विरमतु',
    Theme: 'वर्णविन्यासः',
    'CMS Admin': 'CMS प्रबन्धनम्',
    'Institute Code': 'संस्थानसङ्केतः',
    'Latest Notices': 'नवीनसूचनाः',
    'Academic Departments': 'शैक्षणिकविभागाः',
    'Skip to main content': 'मुख्यविषयं प्रति गच्छतु',
    'Tenders, Quotations & Purchase Notices': 'निविदाः क्रयसूचनाश्च',
    'Conferences, Workshops & Events': 'सम्मेलनानि कार्यशालाश्च',
    'Training & Placement Hub': 'प्रशिक्षण-नियोजनकेन्द्रम्',
    'Training & Placement (T&P) Hub': 'प्रशिक्षण-नियोजनकेन्द्रम्',
    'Sports, Athletics & Recreation': 'क्रीडा व्यायामः मनोरञ्जनं च',
    'Online Grievance Redressal': 'ऑनलाइन-परिवेदननिवारणम्',
    'Alumni Portal': 'पूर्वछात्रपोर्टल्',
    'Campus Facilities': 'परिसरसुविधाः',
    'Read More': 'अधिकं पठतु',
    'View All': 'सर्वं पश्यतु',
    Download: 'अवतारयतु',
    Print: 'मुद्रयतु',
    'Back to Home': 'मुख्यपृष्ठं प्रति गच्छतु',
    'Website Visit Counter:': 'जालस्थानदर्शकसङ्ख्या:',
    'Today:': 'अद्य:',
    'Unique Visitors:': 'विशिष्टदर्शकाः:',
    'Designed & Developed by': 'रचना विकासश्च:',
    'View Developers & Contributors': 'निर्मातॄन् योगदानकर्तॄंश्च पश्यतु',
    'Menu': 'सूची',
    'Search disclosures, faculty, documents...': 'प्रकटीकरणानि, प्राध्यापकान्, प्रपत्राणि अन्विष्यताम्...',
    'Search UGC disclosures, faculty, notices, fee structure...': 'UGC सूचनाः, प्राध्यापकाः, शुल्कं च अन्विष्यताम्...',
  },
};

const LOWER_GLOSSARY_INDEX: Record<string, Map<string, string>> = {
  hi: new Map(Object.entries(STATIC_PHRASE_GLOSSARY.hi).map(([k, v]) => [k.trim().toLowerCase(), v])),
  mr: new Map(Object.entries(STATIC_PHRASE_GLOSSARY.mr).map(([k, v]) => [k.trim().toLowerCase(), v])),
  kn: new Map(Object.entries(STATIC_PHRASE_GLOSSARY.kn).map(([k, v]) => [k.trim().toLowerCase(), v])),
  ta: new Map(Object.entries(STATIC_PHRASE_GLOSSARY.ta).map(([k, v]) => [k.trim().toLowerCase(), v])),
  sa: new Map(Object.entries(STATIC_PHRASE_GLOSSARY.sa).map(([k, v]) => [k.trim().toLowerCase(), v])),
};

export function isValidLanguageCode(code: unknown): boolean {
  const val = String(code || '').trim().toLowerCase();
  return /^[a-z]{2,3}(?:-[a-z0-9]{2,8})?$/.test(val);
}

/**
 * Resolves either an ISO language code ("sa") OR a language name ("Sanskrit", "संस्कृतम्")
 * against LANGUAGE_PRESET_CATALOG & DEFAULT_LANGUAGES so typing a name manually still succeeds.
 */
export function resolveLanguageInput(
  rawCodeOrName: unknown,
  rawLabel?: unknown,
  rawEnglishName?: unknown,
  rawSpeechLang?: unknown,
): { code: string; label: string; englishName?: string; speechLang: string } | null {
  const token = String(rawCodeOrName || '').trim().toLowerCase();
  const catalog = [...DEFAULT_LANGUAGES, ...LANGUAGE_PRESET_CATALOG];
  const presetMatch = catalog.find(
    (p) =>
      p.code.toLowerCase() === token ||
      (p.englishName && p.englishName.toLowerCase() === token) ||
      p.label.toLowerCase() === token,
  );
  const resolvedCode = presetMatch ? presetMatch.code.toLowerCase() : token;
  if (!isValidLanguageCode(resolvedCode)) return null;
  const label = String(rawLabel || '').trim() || presetMatch?.label || resolvedCode.toUpperCase();
  const englishName = String(rawEnglishName || '').trim() || presetMatch?.englishName || undefined;
  const speechLang =
    String(rawSpeechLang || '').trim() ||
    presetMatch?.speechLang ||
    SPEECH_LANG_MAP[resolvedCode] ||
    `${resolvedCode}-IN`;
  return { code: resolvedCode, label, englishName, speechLang };
}

export function normalizeLanguages(input?: LanguageOption[] | null): LanguageOption[] {
  const source = Array.isArray(input) && input.length > 0 ? input : DEFAULT_LANGUAGES;
  const seen = new Set<string>();
  const out: LanguageOption[] = [];

  for (let i = 0; i < source.length; i++) {
    const raw = source[i];
    if (!raw) continue;
    const resolved = resolveLanguageInput(raw.code, raw.label, raw.englishName, raw.speechLang);
    if (!resolved || seen.has(resolved.code)) continue;
    seen.add(resolved.code);
    out.push({
      code: resolved.code,
      label: resolved.label,
      englishName: resolved.englishName,
      speechLang: resolved.speechLang,
      isActive: resolved.code === 'en' ? true : raw.isActive !== false,
      sortOrder: Number.isFinite(Number(raw.sortOrder)) ? Number(raw.sortOrder) : i + 1,
    });
  }

  if (!seen.has('en')) {
    out.unshift({ ...DEFAULT_LANGUAGES[0], sortOrder: 1 });
  }

  return out
    .sort((a, b) => {
      if (a.code === 'en') return -1;
      if (b.code === 'en') return 1;
      return (a.sortOrder ?? 999) - (b.sortOrder ?? 999);
    })
    .map((item, idx) => ({ ...item, sortOrder: idx + 1 }));
}

export function normalizeSupportedLang(
  input: unknown,
  configuredLanguages?: LanguageOption[] | string[],
): SupportedLang {
  const val = String(input || '').trim().toLowerCase();
  if (!val || val === 'en') return 'en';
  if (Array.isArray(configuredLanguages) && configuredLanguages.length > 0) {
    for (const item of configuredLanguages) {
      if (typeof item === 'string') {
        if (item.trim().toLowerCase() === val) return val;
      } else if (item && item.isActive !== false) {
        const c = String(item.code || '').trim().toLowerCase();
        const eng = String(item.englishName || '').trim().toLowerCase();
        if (c === val || (eng && eng === val)) return c;
      }
    }
    return 'en';
  }
  if (val === 'hi' || val === 'mr' || val === 'kn' || val === 'ta') return val;
  return 'en';
}

export function getSpeechLangForCode(code: string, configuredLanguages?: LanguageOption[]): string {
  const normalized = String(code || '').trim().toLowerCase();
  if (Array.isArray(configuredLanguages)) {
    const match = configuredLanguages.find((l) => String(l.code || '').trim().toLowerCase() === normalized);
    if (match?.speechLang) return match.speechLang;
  }
  return SPEECH_LANG_MAP[normalized] || 'en-IN';
}

export function lookupStaticTranslation(lang: SupportedLang, rawCore: string): string | null {
  if (lang === 'en') return rawCore;
  const trimmed = rawCore.trim();
  if (!trimmed) return null;
  const glossaryBucket = (STATIC_PHRASE_GLOSSARY as Record<string, Record<string, string>>)[lang];
  const direct = glossaryBucket?.[trimmed];
  if (direct) return direct;
  const collapsed = trimmed.replace(/\s+/g, ' ').toLowerCase();
  return LOWER_GLOSSARY_INDEX[lang]?.get(collapsed) ?? null;
}

export function splitLeadingTrailingWs(raw: string): { lead: string; core: string; trail: string } {
  const match = raw.match(/^(\s*)([\s\S]*?)(\s*)$/);
  if (!match) return { lead: '', core: raw, trail: '' };
  return { lead: match[1] || '', core: match[2] || '', trail: match[3] || '' };
}

export function shouldTranslateText(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length < 2) return false;
  // Must contain at least two Latin letters (skips A-, A+, pure digits, dates, symbols, and already-translated non-Latin scripts)
  if (!/[A-Za-z]{2,}/.test(trimmed)) return false;
  // Skip pure URLs, email addresses, and technical file paths
  if (/^(https?:\/\/|mailto:|tel:|\/uploads\/|\/assets\/)/i.test(trimmed)) return false;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return false;
  return true;
}

export function chunkTextsForTranslation(
  texts: string[],
  maxItems = 25,
  maxQueryLen = 1400,
): string[][] {
  const chunks: string[][] = [];
  let current: string[] = [];
  let currentLen = 0;

  for (const item of texts) {
    const clean = item.trim();
    if (!clean) continue;
    const encodedLen = encodeURIComponent(clean).length + 3; // "&q="
    if (
      current.length > 0 &&
      (current.length >= maxItems || currentLen + encodedLen > maxQueryLen)
    ) {
      chunks.push(current);
      current = [];
      currentLen = 0;
    }
    current.push(clean);
    currentLen += encodedLen;
  }

  if (current.length > 0) chunks.push(current);
  return chunks;
}

export function parseClients5BatchResponse(raw: unknown, expectedCount: number): string[] | null {
  if (typeof raw === 'string' && expectedCount === 1) {
    return [raw];
  }
  if (!Array.isArray(raw)) return null;

  // Case 1: Single item returned as [["translated", "en"]] or ["translated"]
  if (expectedCount === 1 && raw.length >= 1) {
    const first = raw[0];
    if (typeof first === 'string') return [first];
    if (Array.isArray(first) && typeof first[0] === 'string') return [first[0]];
  }

  // Case 2: Multiple items returned as ["t1", "t2", ...] or [["t1", "en"], ["t2", "en"], ...]
  if (raw.length === expectedCount) {
    const out: string[] = [];
    for (const entry of raw) {
      if (typeof entry === 'string') {
        out.push(entry);
      } else if (Array.isArray(entry) && typeof entry[0] === 'string') {
        out.push(entry[0]);
      } else {
        return null;
      }
    }
    return out;
  }

  return null;
}

export function parseGoogleGtxSingleResponse(raw: unknown): string | null {
  if (!Array.isArray(raw) || !Array.isArray(raw[0])) return null;
  const parts: string[] = [];
  for (const seg of raw[0] as unknown[]) {
    if (Array.isArray(seg) && typeof seg[0] === 'string') {
      parts.push(seg[0]);
    }
  }
  return parts.length > 0 ? parts.join('') : null;
}

export async function translateBatchViaUpstream(
  targetLang: Exclude<SupportedLang, 'en'>,
  texts: string[],
  fetchImpl: typeof fetch = fetch,
): Promise<{ translations: Record<string, string>; liveTranslatedCount: number; fallbackCount: number }> {
  const translations: Record<string, string> = {};
  const uniqueMissing: string[] = [];
  const seen = new Set<string>();

  for (const raw of texts) {
    const clean = String(raw || '').trim();
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    const glossaryHit = lookupStaticTranslation(targetLang, clean);
    if (glossaryHit) {
      translations[clean] = glossaryHit;
    } else if (shouldTranslateText(clean)) {
      uniqueMissing.push(clean.slice(0, 1200));
    } else {
      translations[clean] = clean;
    }
  }

  let liveTranslatedCount = 0;
  let fallbackCount = 0;
  const chunks = chunkTextsForTranslation(uniqueMissing, 24, 1400);

  for (const chunk of chunks) {
    const query = chunk.map((q) => `q=${encodeURIComponent(q)}`).join('&');
    const url = `https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=en&tl=${encodeURIComponent(targetLang)}&${query}`;
    let chunkResolved = false;

    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 6000);
      const resp = await fetchImpl(url, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      if (resp.ok) {
        const json = await resp.json();
        const parsed = parseClients5BatchResponse(json, chunk.length);
        if (parsed && parsed.length === chunk.length) {
          for (let i = 0; i < chunk.length; i++) {
            translations[chunk[i]] = parsed[i] || chunk[i];
            liveTranslatedCount += 1;
          }
          chunkResolved = true;
        }
      }
    } catch {
      // Fall through to GTX fallback / original text
    }

    if (!chunkResolved) {
      // Fallback per-item via translate.googleapis.com gtx
      for (const item of chunk) {
        try {
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), 4000);
          const gtxUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(item)}`;
          const resp = await fetchImpl(gtxUrl, {
            headers: { 'User-Agent': 'Mozilla/5.0' },
            signal: ctrl.signal,
          });
          clearTimeout(timer);
          if (resp.ok) {
            const json = await resp.json();
            const gtxText = parseGoogleGtxSingleResponse(json);
            if (gtxText) {
              translations[item] = gtxText;
              liveTranslatedCount += 1;
              continue;
            }
          }
        } catch {
          // Non-fatal fallback
        }
        translations[item] = item;
        fallbackCount += 1;
      }
    }
  }

  return { translations, liveTranslatedCount, fallbackCount };
}
