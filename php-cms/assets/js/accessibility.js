/**
 * SVCOER Accessibility, Live Color Theme Switcher, Full-Page Multi-Language Translator,
 * Web Speech Audio Listener, Hero Slider, Notice Ticker Controls, Mobile Navigation & Global AJAX Search
 */
(function () {
  var BASE_URL = (typeof window.SVCOER_BASE_URL === 'string') ? window.SVCOER_BASE_URL : '';
  function buildUrl(path) {
    if (!path) return BASE_URL || '/';
    if (/^(https?:)?\/\//i.test(path) || path.indexOf('data:') === 0) return path;
    if (BASE_URL && (path === BASE_URL || path.indexOf(BASE_URL + '/') === 0)) return path;
    var clean = String(path).replace(/^\/+/, '');
    return (BASE_URL ? BASE_URL : '') + '/' + clean;
  }
  function escHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  var STORAGE_KEY = 'svcoer_php_a11y';
  var I18N_CACHE_KEY = 'svcoer_php_i18n_cache_v1';
  var prefs = {};
  try {
    prefs = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {};
  } catch (e) {
    prefs = {};
  }
  var fontScale = typeof prefs.fontScale === 'number' ? prefs.fontScale : 1;

  var SPEECH_LANG_MAP = {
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

  var ALLOWED_LANGS = { en: true };
  if (Array.isArray(window.SVCOER_LANGUAGES) && window.SVCOER_LANGUAGES.length > 0) {
    window.SVCOER_LANGUAGES.forEach(function (item) {
      if (!item || !item.code) return;
      var code = String(item.code).trim().toLowerCase();
      if (!/^[a-z]{2,3}(?:-[a-z0-9]{2,8})?$/.test(code)) return;
      if (item.isActive === false && code !== 'en') return;
      ALLOWED_LANGS[code] = true;
      if (item.speechLang) SPEECH_LANG_MAP[code] = String(item.speechLang);
    });
  } else {
    ALLOWED_LANGS = { en: true, hi: true, mr: true, kn: true, ta: true };
  }

  function normalizeLang(val) {
    var s = String(val || '').trim().toLowerCase();
    return ALLOWED_LANGS[s] ? s : 'en';
  }
  var activeLang = normalizeLang(prefs.language);
  if (prefs.language && activeLang !== prefs.language) {
    prefs.language = activeLang;
  }

  var LISTEN_LABELS = {
    en: { listen: 'Listen', stop: 'Stop Audio' },
    hi: { listen: 'सुनें', stop: 'रोकें' },
    mr: { listen: 'ऐका', stop: 'थांबवा' },
    kn: { listen: 'ಆಲಿಸಿ', stop: 'ನಿಲ್ಲಿಸಿ' },
    ta: { listen: 'கேட்கவும்', stop: 'நிறுத்து' },
    sa: { listen: 'श्रूयताम्', stop: 'विरमतु' },
  };

  var STATIC_GLOSSARY = {
    hi: {
      'Home': 'मुख्य पृष्ठ',
      'About HEI': 'संस्थान परिचय',
      'Administration': 'प्रशासन',
      'Academics': 'शैक्षणिक',
      'Admissions & Fee': 'प्रवेश एवं शुल्क',
      'IQAC / NAAC': 'आईक्यूएसी / नैक',
      'Research': 'अनुसंधान',
      'Student Life': 'छात्र जीवन',
      'Info & Alumni': 'सूचना व पूर्व छात्र',
      'Information Corner': 'सूचना केंद्र',
      'More Portals': 'अन्य पोर्टल',
      'Quick Links': 'त्वरित लिंक',
      'Gallery': 'चित्र दीर्घा',
      'Contact Us': 'संपर्क करें',
      'Contrast': 'कंट्रास्ट',
      'Dark Mode': 'डार्क मोड',
      'Dyslexia Font': 'डिस्लेक्सिया फ़ॉन्ट',
      'Highlight': 'हाइलाइट',
      'Listen': 'सुनें',
      'Stop Audio': 'ऑडियो रोकें',
      'Theme…': 'थीम…',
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
      'Read More': 'और पढ़ें',
      'View All': 'सभी देखें',
      'Download': 'डाउनलोड करें',
      'Website Visit Counter:': 'वेबसाइट विज़िट काउंटर:',
      'Today:': 'आज:',
      'Unique:': 'विशिष्ट:',
      'Designed & Developed by': 'डिज़ाइन एवं विकास:',
      'View Developers & Contributors': 'डेवलपर्स व योगदानकर्ता देखें',
      'Search disclosures, faculty, documents...': 'प्रकटीकरण, संकाय, दस्तावेज़ खोजें...',
    },
    mr: {
      'Home': 'मुख्यपृष्ठ',
      'About HEI': 'संस्थेविषयी',
      'Administration': 'प्रशासन',
      'Academics': 'शैक्षणिक',
      'Admissions & Fee': 'प्रवेश व शुल्क',
      'IQAC / NAAC': 'आयक्वूएसी / नॅक',
      'Research': 'संशोधन',
      'Student Life': 'विद्यार्थी जीवन',
      'Info & Alumni': 'माहिती व माजी विद्यार्थी',
      'Information Corner': 'माहिती कक्ष',
      'More Portals': 'इतर पोर्टल्स',
      'Quick Links': 'त्वरित दुवे',
      'Gallery': 'छायाचित्र दालन',
      'Contact Us': 'संपर्क साधा',
      'Contrast': 'कॉन्ट्रास्ट',
      'Dark Mode': 'डार्क मोड',
      'Dyslexia Font': 'डिस्लेक्सिया फॉन्ट',
      'Highlight': 'हायलाइट',
      'Listen': 'ऐका',
      'Stop Audio': 'ऑडिओ थांबवा',
      'Theme…': 'थीम…',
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
      'Read More': 'अधिक वाचा',
      'View All': 'सर्व पहा',
      'Download': 'डाउनलोड करा',
      'Website Visit Counter:': 'संकेतस्थळ भेट मोजणी:',
      'Today:': 'आज:',
      'Unique:': 'विशिष्ट:',
      'Designed & Developed by': 'रचना व विकास:',
      'View Developers & Contributors': 'डेव्हलपर्स व योगदानकर्ते पहा',
      'Search disclosures, faculty, documents...': 'माहिती, प्राध्यापक, दस्तऐवज शोधा...',
    },
    kn: {
      'Home': 'ಮುಖಪುಟ',
      'About HEI': 'ಸಂಸ್ಥೆಯ ಬಗ್ಗೆ',
      'Administration': 'ಆಡಳಿತ',
      'Academics': 'ಶೈಕ್ಷಣಿಕ',
      'Admissions & Fee': 'ಪ್ರವೇಶ ಮತ್ತು ಶುಲ್ಕ',
      'IQAC / NAAC': 'ಐಕ್ಯೂಎಸಿ / ನ್ಯಾಕ್',
      'Research': 'ಸಂಶೋಧನೆ',
      'Student Life': 'ವಿದ್ಯಾರ್ಥಿ ಜೀವನ',
      'Info & Alumni': 'ಮಾಹಿತಿ ಮತ್ತು ಹಳೆಯ ವಿದ್ಯಾರ್ಥಿಗಳು',
      'Information Corner': 'ಮಾಹಿತಿ ಕೇಂದ್ರ',
      'More Portals': 'ಇನ್ನಷ್ಟು ಪೋರ್ಟಲ್‌ಗಳು',
      'Quick Links': 'ತ್ವರಿತ ಕೊಂಡಿಗಳು',
      'Gallery': 'ಚಿತ್ರ ಗ್ಯಾಲರಿ',
      'Contact Us': 'ಸಂಪರ್ಕಿಸಿ',
      'Contrast': 'ಕಾಂಟ್ರಾಸ್ಟ್',
      'Dark Mode': 'ಡಾರ್ಕ್ ಮೋಡ್',
      'Dyslexia Font': 'ಡಿಸ್ಲೆಕ್ಸಿಯಾ ಫಾಂಟ್',
      'Highlight': 'ಹೈಲೈಟ್',
      'Listen': 'ಆಲಿಸಿ',
      'Stop Audio': 'ಧ್ವನಿ ನಿಲ್ಲಿಸಿ',
      'Theme…': 'ಥೀಮ್…',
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
      'Read More': 'ಇನ್ನಷ್ಟು ಓದಿ',
      'View All': 'ಎಲ್ಲಾ ನೋಡಿ',
      'Download': 'ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ',
      'Website Visit Counter:': 'ವೆಬ್‌ಸೈಟ್ ಭೇಟಿ ಸಂಖ್ಯೆ:',
      'Today:': 'ಇಂದು:',
      'Unique:': 'ವಿಶಿಷ್ಟ:',
      'Designed & Developed by': 'ವಿನ್ಯಾಸ ಮತ್ತು ಅಭಿವೃದ್ಧಿ:',
      'View Developers & Contributors': 'ಡೆವಲಪರ್‌ಗಳು ಮತ್ತು ಕೊಡುಗೆದಾರರನ್ನು ನೋಡಿ',
      'Search disclosures, faculty, documents...': 'ಮಾಹಿತಿ, ಅಧ್ಯಾಪಕರು, ದಾಖಲೆಗಳನ್ನು ಹುಡುಕಿ...',
    },
    ta: {
      'Home': 'முகப்பு',
      'About HEI': 'நிறுவனம் பற்றி',
      'Administration': 'நிர்வாகம்',
      'Academics': 'கல்வி',
      'Admissions & Fee': 'சேர்க்கை & கட்டணம்',
      'IQAC / NAAC': 'IQAC / NAAC',
      'Research': 'ஆராய்ச்சி',
      'Student Life': 'மாணவர் நலம்',
      'Info & Alumni': 'தகவல் & முன்னாள் மாணவர்',
      'Information Corner': 'தகவல் மையம்',
      'More Portals': 'மேலும் தளங்கள்',
      'Quick Links': 'விரைவு இணைப்புகள்',
      'Gallery': 'படத்தொகுப்பு',
      'Contact Us': 'தொடர்பு கொள்ள',
      'Contrast': 'நிற மாறுபாடு',
      'Dark Mode': 'இருள் பயன்முறை',
      'Dyslexia Font': 'டிஸ்லெக்ஸியா எழுத்துரு',
      'Highlight': 'சிறப்பம்சம்',
      'Listen': 'கேட்கவும்',
      'Stop Audio': 'ஒலியை நிறுத்து',
      'Theme…': 'தீம்…',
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
      'Read More': 'மேலும் படிக்க',
      'View All': 'அனைத்தையும் காண்க',
      'Download': 'பதிவிறக்கம்',
      'Website Visit Counter:': 'இணையதள வருகை எண்ணிக்கை:',
      'Today:': 'இன்று:',
      'Unique:': 'தனிப்பட்ட:',
      'Designed & Developed by': 'வடிவமைப்பு & உருவாக்கம்:',
      'View Developers & Contributors': 'உருவாக்குநர்கள் & பங்களிப்பாளர்களைக் காண்க',
      'Search disclosures, faculty, documents...': 'தகவல்கள், ஆசிரியர்கள், ஆவணங்களைத் தேடுங்கள்...',
    },
    sa: {
      'Home': 'मुख्यपृष्ठम्',
      'About HEI': 'संस्थानपरिचयः',
      'Administration': 'प्रशासनम्',
      'Academics': 'शैक्षणिकम्',
      'Admissions & Fee': 'प्रवेशः शुल्कं च',
      'IQAC / NAAC': 'IQAC / NAAC',
      'Research': 'अनुसन्धानम्',
      'Student Life': 'छात्रजीवनम्',
      'Info & Alumni': 'सूचना पूर्वछात्राश्च',
      'Information Corner': 'सूचनाकेन्द्रम्',
      'More Portals': 'अन्ये पोर्टलाः',
      'Quick Links': 'त्वरितसम्पर्काः',
      'Gallery': 'चित्रवीथिका',
      'Contact Us': 'सम्पर्कः',
      'Contrast': 'वैषम्यम्',
      'Dark Mode': 'कृष्णपटलम्',
      'Dyslexia Font': 'डिस्लेक्सिया लिपिः',
      'Highlight': 'उद्भासयतु',
      'Listen': 'श्रूयताम्',
      'Stop Audio': 'श्रवणं विरमतु',
      'Theme…': 'वर्णविन्यासः…',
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
      'Read More': 'अधिकं पठतु',
      'View All': 'सर्वं पश्यतु',
      'Download': 'अवतारयतु',
      'Website Visit Counter:': 'जालस्थानदर्शकसङ्ख्या:',
      'Today:': 'अद्य:',
      'Unique:': 'विशिष्टः:',
      'Designed & Developed by': 'रचना विकासश्च:',
      'View Developers & Contributors': 'निर्मातॄन् योगदानकर्तॄंश्च पश्यतु',
      'Search disclosures, faculty, documents...': 'प्रकटीकरणानि, प्राध्यापकान्, प्रपत्राणि अन्विष्यताम्...',
    },
  };

  function applyPrefs() {
    var root = document.documentElement;
    root.style.setProperty('--font-scale', String(fontScale));
    if (prefs.primaryColor) root.style.setProperty('--primary-color', prefs.primaryColor);
    if (prefs.secondaryColor) root.style.setProperty('--secondary-color', prefs.secondaryColor);
    root.classList.toggle('dark', Boolean(prefs.dark));
    root.classList.toggle('high-contrast', Boolean(prefs.contrast));
    root.classList.toggle('dyslexia-font', Boolean(prefs.dyslexia));
    root.classList.toggle('highlight-links', Boolean(prefs.highlight));
    root.lang = activeLang;

    var langSel = document.getElementById('lang-switcher');
    if (langSel && langSel.value !== activeLang) {
      langSel.value = activeLang;
    }

    var map = {
      'a11y-contrast-btn': Boolean(prefs.contrast),
      'a11y-dark-btn': Boolean(prefs.dark),
      'a11y-dyslexia-btn': Boolean(prefs.dyslexia),
      'a11y-highlight-btn': Boolean(prefs.highlight),
    };
    Object.keys(map).forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.classList.toggle('is-active', map[id]);
    });

    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(Object.assign({}, prefs, { fontScale: fontScale, language: activeLang }))
      );
    } catch (e) {}
  }

  applyPrefs();

  window.svcoerFont = function (delta) {
    fontScale = delta === 'reset' ? 1 : Math.min(1.25, Math.max(0.85, fontScale + delta));
    applyPrefs();
  };

  window.svcoerToggle = function (key) {
    prefs[key] = !prefs[key];
    applyPrefs();
  };

  window.svcoerPalette = function (primary, secondary) {
    prefs.primaryColor = primary;
    prefs.secondaryColor = secondary;
    var pInput = document.getElementById('picker-primary');
    var sInput = document.getElementById('picker-secondary');
    if (pInput) pInput.value = primary;
    if (sInput) sInput.value = secondary;
    applyPrefs();
  };

  window.svcoerThemeSelect = function (val) {
    if (!val || val.indexOf('|') === -1) return;
    var parts = val.split('|');
    window.svcoerPalette(parts[0], parts[1]);
  };

  // --- Full-Page Multi-Language DOM Translator ---
  var originalTextMap = typeof WeakMap === 'function' ? new WeakMap() : null;
  var appliedTextMap = typeof WeakMap === 'function' ? new WeakMap() : null;
  var originalAttrMap = typeof WeakMap === 'function' ? new WeakMap() : null;
  var appliedAttrMap = typeof WeakMap === 'function' ? new WeakMap() : null;
  var TRANSLATABLE_ATTRS = ['placeholder', 'title', 'aria-label'];
  var i18nCache = {};
  try {
    var savedCache = JSON.parse(localStorage.getItem(I18N_CACHE_KEY) || '{}');
    if (savedCache && typeof savedCache === 'object') {
      Object.keys(savedCache).forEach(function (code) {
        var cleanCode = String(code || '').trim().toLowerCase();
        if (!cleanCode || cleanCode === 'en') return;
        if (savedCache[code] && typeof savedCache[code] === 'object') {
          i18nCache[cleanCode] = savedCache[code];
        }
      });
    }
  } catch (e) {}

  function persistI18nCache() {
    try {
      var trimmed = {};
      Object.keys(i18nCache).forEach(function (code) {
        if (!code || code === 'en') return;
        var bucket = i18nCache[code] || {};
        var keys = Object.keys(bucket);
        if (!keys.length) return;
        if (keys.length > 900) keys = keys.slice(keys.length - 900);
        trimmed[code] = {};
        keys.forEach(function (k) { trimmed[code][k] = bucket[k]; });
      });
      localStorage.setItem(I18N_CACHE_KEY, JSON.stringify(trimmed));
    } catch (e) {}
  }

  function splitWs(str) {
    var m = String(str || '').match(/^(\s*)([\s\S]*?)(\s*)$/);
    return m ? { lead: m[1] || '', core: m[2] || '', trail: m[3] || '' } : { lead: '', core: str, trail: '' };
  }

  function shouldTranslate(core) {
    var t = String(core || '').trim();
    if (!t || t.length < 2) return false;
    if (!/[A-Za-z]{2,}/.test(t)) return false;
    if (/^(https?:\/\/|mailto:|tel:|\/uploads\/|\/assets\/)/i.test(t)) return false;
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t)) return false;
    return true;
  }

  function isSkippedEl(el) {
    if (!el) return true;
    var tag = el.tagName;
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'TEXTAREA' || tag === 'CODE' || tag === 'PRE' || tag === 'SVG' || tag === 'SELECT' || tag === 'OPTION') {
      return true;
    }
    if (el.closest && el.closest('script, style, noscript, textarea, code, pre, svg, select, option, [data-no-translate], .notranslate, [contenteditable="true"]')) {
      return true;
    }
    return false;
  }

  function lookupTranslation(lang, core) {
    if (lang === 'en') return core;
    var dict = STATIC_GLOSSARY[lang];
    if (dict && dict[core]) return dict[core];
    if (dict) {
      var low = core.replace(/\s+/g, ' ').toLowerCase();
      var keys = Object.keys(dict);
      for (var i = 0; i < keys.length; i++) {
        if (keys[i].toLowerCase() === low) return dict[keys[i]];
      }
    }
    return (i18nCache[lang] && i18nCache[lang][core]) || null;
  }

  var attemptedSessionMap = {};
  var domObserver = null;
  var i18nGen = 0;
  var i18nTimer = null;

  function restoreOriginalPhpDom() {
    if (!originalTextMap || !appliedTextMap || !document.body) return;
    var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    var n;
    while ((n = walker.nextNode())) {
      var orig = originalTextMap.get(n);
      var app = appliedTextMap.get(n);
      if (orig !== undefined && app !== undefined && n.nodeValue === app) {
        n.nodeValue = orig;
      }
      appliedTextMap.delete(n);
    }
    var els = document.body.querySelectorAll('[placeholder], [title], [aria-label]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      var oAttr = originalAttrMap.get(el);
      var aAttr = appliedAttrMap.get(el);
      if (!oAttr || !aAttr) continue;
      TRANSLATABLE_ATTRS.forEach(function (attr) {
        if (oAttr[attr] !== undefined && aAttr[attr] !== undefined && el.getAttribute(attr) === aAttr[attr]) {
          el.setAttribute(attr, oAttr[attr]);
        }
      });
      appliedAttrMap.delete(el);
    }
    if (domObserver) domObserver.takeRecords();
  }

  function translatePhpDom(lang, gen) {
    if (!originalTextMap || !appliedTextMap || !document.body || lang === 'en') return;
    if (!attemptedSessionMap[lang]) attemptedSessionMap[lang] = {};
    var attemptedBucket = attemptedSessionMap[lang];
    var missingMap = {};
    var missingList = [];

    function applyPass() {
      if (i18nGen !== gen) return;
      var nodes = [];
      var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      var n;
      while ((n = walker.nextNode())) {
        if (!isSkippedEl(n.parentElement)) nodes.push(n);
      }

      for (var i = 0; i < nodes.length; i++) {
        var tn = nodes[i];
        var cur = tn.nodeValue || '';
        var pOrig = originalTextMap.get(tn);
        var pApp = appliedTextMap.get(tn);
        if (pOrig === undefined || (pApp !== undefined && cur !== pApp)) {
          originalTextMap.set(tn, cur);
          appliedTextMap.delete(tn);
        }
        var orig = originalTextMap.get(tn);
        var parts = splitWs(orig);
        if (!shouldTranslate(parts.core)) continue;
        var hit = lookupTranslation(lang, parts.core);
        if (hit) {
          var nextVal = parts.lead + hit + parts.trail;
          if (tn.nodeValue !== nextVal) tn.nodeValue = nextVal;
          appliedTextMap.set(tn, nextVal);
        } else if (!attemptedBucket[parts.core] && !missingMap[parts.core]) {
          missingMap[parts.core] = true;
          missingList.push(parts.core);
        }
      }

      var attrEls = document.body.querySelectorAll('[placeholder], [title], [aria-label]');
      for (var j = 0; j < attrEls.length; j++) {
        var el = attrEls[j];
        if (isSkippedEl(el)) continue;
        var oAttr = originalAttrMap.get(el) || {};
        var aAttr = appliedAttrMap.get(el) || {};
        var oChanged = false;
        var aChanged = false;
        for (var k = 0; k < TRANSLATABLE_ATTRS.length; k++) {
          var attr = TRANSLATABLE_ATTRS[k];
          var cVal = el.getAttribute(attr);
          if (!cVal) continue;
          if (oAttr[attr] === undefined || (aAttr[attr] !== undefined && cVal !== aAttr[attr])) {
            oAttr[attr] = cVal;
            delete aAttr[attr];
            oChanged = true;
          }
          var ap = splitWs(oAttr[attr]);
          if (!shouldTranslate(ap.core)) continue;
          var aHit = lookupTranslation(lang, ap.core);
          if (aHit) {
            var nAttr = ap.lead + aHit + ap.trail;
            if (cVal !== nAttr) el.setAttribute(attr, nAttr);
            aAttr[attr] = nAttr;
            aChanged = true;
          } else if (!attemptedBucket[ap.core] && !missingMap[ap.core]) {
            missingMap[ap.core] = true;
            missingList.push(ap.core);
          }
        }
        if (oChanged) originalAttrMap.set(el, oAttr);
        if (aChanged) appliedAttrMap.set(el, aAttr);
      }

      if (domObserver) domObserver.takeRecords();
    }

    applyPass();
    if (!missingList.length) return;

    var langSelect = document.getElementById('lang-switcher');
    if (langSelect) langSelect.setAttribute('aria-busy', 'true');

    var batches = [];
    for (var idx = 0; idx < missingList.length; idx += 40) {
      batches.push(missingList.slice(idx, idx + 40));
    }

    var chain = Promise.resolve();
    batches.forEach(function (batch) {
      batch.forEach(function (src) { attemptedBucket[src] = true; });
      chain = chain.then(function () {
        if (i18nGen !== gen) return;
        return fetch(buildUrl('translate.php'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ targetLang: lang, texts: batch }),
        })
          .then(function (resp) { return resp.ok ? resp.json() : null; })
          .then(function (data) {
            if (i18nGen !== gen || !data || !data.translations) return;
            if (!i18nCache[lang]) i18nCache[lang] = {};
            var changed = false;
            Object.keys(data.translations).forEach(function (src) {
              attemptedBucket[src] = true;
              var dst = data.translations[src];
              if (dst && dst !== src) {
                i18nCache[lang][src] = dst;
                changed = true;
              }
            });
            if (changed) persistI18nCache();
          })
          .catch(function () {});
      });
    });

    chain.then(function () {
      if (langSelect) langSelect.removeAttribute('aria-busy');
      if (i18nGen === gen) {
        missingMap = {};
        missingList = [];
        applyPass();
      }
    });
  }

  function startPhpTranslation(lang) {
    i18nGen += 1;
    var gen = i18nGen;
    if (i18nTimer) { clearTimeout(i18nTimer); i18nTimer = null; }
    if (domObserver) { domObserver.disconnect(); domObserver = null; }

    if (lang === 'en') {
      restoreOriginalPhpDom();
      return;
    }

    if (typeof MutationObserver === 'function' && document.body) {
      domObserver = new MutationObserver(function () {
        if (i18nGen !== gen) return;
        if (i18nTimer) clearTimeout(i18nTimer);
        i18nTimer = setTimeout(function () {
          translatePhpDom(lang, gen);
        }, 120);
      });
      domObserver.observe(document.body, { childList: true, subtree: true, characterData: true });
    }
    translatePhpDom(lang, gen);
  }

  window.svcoerLanguage = function (lang) {
    activeLang = normalizeLang(lang);
    prefs.language = activeLang;
    applyPrefs();
    var listenBtn = document.getElementById('a11y-listen-btn');
    var lbl = LISTEN_LABELS[activeLang] || LISTEN_LABELS.en;
    if (listenBtn) listenBtn.textContent = speaking ? lbl.stop : lbl.listen;
    startPhpTranslation(activeLang);
  };

  if (activeLang !== 'en') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () {
        startPhpTranslation(activeLang);
      });
    } else {
      startPhpTranslation(activeLang);
    }
  }

  var speaking = false;
  window.svcoerSpeak = function () {
    var btn = document.getElementById('a11y-listen-btn');
    var lbl = LISTEN_LABELS[activeLang] || LISTEN_LABELS.en;
    if (!('speechSynthesis' in window)) {
      if (btn) btn.textContent = 'Audio Unsupported';
      return;
    }
    if (speaking) {
      window.speechSynthesis.cancel();
      speaking = false;
      if (btn) {
        btn.classList.remove('is-speaking');
        btn.textContent = lbl.listen;
      }
      return;
    }
    var selObj = window.getSelection ? window.getSelection() : null;
    var sel = selObj ? selObj.toString().trim() : '';
    var main = document.getElementById('main-content');
    var text = sel || (main ? main.innerText.slice(0, 3000) : document.title);
    var utt = new SpeechSynthesisUtterance(text);
    utt.lang = SPEECH_LANG_MAP[activeLang] || 'en-IN';
    utt.onend = function () {
      speaking = false;
      if (btn) {
        btn.classList.remove('is-speaking');
        btn.textContent = lbl.listen;
      }
    };
    utt.onerror = function () {
      speaking = false;
      if (btn) {
        btn.classList.remove('is-speaking');
        btn.textContent = lbl.listen;
      }
    };
    speaking = true;
    if (btn) {
      btn.classList.add('is-speaking');
      btn.textContent = lbl.stop;
    }
    window.speechSynthesis.speak(utt);
  };

  window.svcoerToggleMobileNav = function () {
    var list = document.getElementById('main-nav-list');
    if (list) list.classList.toggle('is-open');
  };

  // Interactive Hero Slider
  var slides = document.querySelectorAll('.hero-slide');
  var currentSlide = 0;
  function showSlide(idx) {
    if (!slides.length) return;
    currentSlide = (idx + slides.length) % slides.length;
    slides.forEach(function (el, i) {
      el.classList.toggle('is-active', i === currentSlide);
    });
    var counter = document.getElementById('hero-slide-counter');
    if (counter) counter.textContent = (currentSlide + 1) + ' / ' + slides.length;
  }
  window.svcoerSlidePrev = function () { showSlide(currentSlide - 1); };
  window.svcoerSlideNext = function () { showSlide(currentSlide + 1); };
  if (slides.length > 1) {
    setInterval(function () { showSlide(currentSlide + 1); }, 6500);
  }

  // Ticker Play/Pause & Prev/Next
  var tickerPaused = false;
  var tickerTrack = document.getElementById('php-ticker-track');
  window.svcoerTickerToggle = function () {
    tickerPaused = !tickerPaused;
    if (tickerTrack) tickerTrack.classList.toggle('is-paused', tickerPaused);
    var btn = document.getElementById('ticker-pause-btn');
    if (btn) btn.textContent = tickerPaused ? 'Play' : 'Pause';
  };
  window.svcoerTickerStep = function (dir) {
    var vp = document.getElementById('php-ticker-viewport');
    if (!vp) return;
    tickerPaused = true;
    if (tickerTrack) tickerTrack.classList.add('is-paused');
    var btn = document.getElementById('ticker-pause-btn');
    if (btn) btn.textContent = 'Play';
    vp.scrollBy({ left: dir * 240, behavior: 'smooth' });
  };

  // Global AJAX Live Search
  var searchInput = document.getElementById('global-search-input');
  var searchDropdown = document.getElementById('global-search-dropdown');
  if (searchInput && searchDropdown) {
    var timer = null;
    searchInput.addEventListener('input', function () {
      var q = searchInput.value.trim();
      clearTimeout(timer);
      if (q.length < 2) {
        searchDropdown.style.display = 'none';
        return;
      }
      timer = setTimeout(function () {
        fetch(buildUrl('search.php?ajax=1&q=' + encodeURIComponent(q)))
          .then(function (resp) { return resp.json(); })
          .then(function (items) {
            if (!items || !items.length) {
              searchDropdown.innerHTML = '<div style="padding:10px;font-size:13px;color:var(--text-muted);">No matching records found.</div>';
            } else {
              searchDropdown.innerHTML = items.map(function (it) {
                return '<a href="' + escHtml(buildUrl(it.url)) + '" style="display:block;padding:8px 12px;border-bottom:1px solid var(--border-color);text-decoration:none;color:inherit;">' +
                  '<strong>' + escHtml(it.title) + '</strong><br><small style="color:var(--text-muted);">' + escHtml(it.type) + '</small></a>';
              }).join('');
            }
            searchDropdown.style.display = 'block';
          })
          .catch(function () {
            searchDropdown.style.display = 'none';
          });
      }, 180);
    });
    document.addEventListener('click', function (ev) {
      if (!searchInput.contains(ev.target) && !searchDropdown.contains(ev.target)) {
        searchDropdown.style.display = 'none';
      }
    });
  }

  // Interactive Custom Image Slider Component (.cms-prose .cms-slider)
  function initCmsSliders() {
    var sliders = document.querySelectorAll('.cms-prose .cms-slider');
    for (var sIdx = 0; sIdx < sliders.length; sIdx++) {
      (function (slider) {
        if (slider.dataset.sliderBound === '1') return;
        slider.dataset.sliderBound = '1';
        var slides = slider.querySelectorAll('.cms-slide');
        var dots = slider.querySelectorAll('.cms-slider-dot');
        if (!slides.length) return;
        var current = 0;
        var timer = null;
        var paused = false;
        var autoplaySec = Math.max(0, parseInt(slider.getAttribute('data-autoplay') || '5', 10) || 0);

        function show(idx) {
          current = ((idx % slides.length) + slides.length) % slides.length;
          for (var i = 0; i < slides.length; i++) {
            slides[i].classList.toggle('is-active', i === current);
          }
          for (var j = 0; j < dots.length; j++) {
            dots[j].classList.toggle('is-active', j === current);
          }
        }
        function resetTimer() {
          if (timer) { clearInterval(timer); timer = null; }
          if (slides.length > 1 && autoplaySec > 0) {
            timer = setInterval(function () { if (!paused) show(current + 1); }, autoplaySec * 1000);
          }
        }
        var prevBtn = slider.querySelector('.cms-slider-prev');
        var nextBtn = slider.querySelector('.cms-slider-next');
        if (prevBtn) prevBtn.addEventListener('click', function () { show(current - 1); resetTimer(); });
        if (nextBtn) nextBtn.addEventListener('click', function () { show(current + 1); resetTimer(); });
        for (var dIdx = 0; dIdx < dots.length; dIdx++) {
          (function (idxVal) {
            dots[dIdx].addEventListener('click', function () { show(idxVal); resetTimer(); });
          })(dIdx);
        }
        slider.addEventListener('mouseenter', function () { paused = true; });
        slider.addEventListener('mouseleave', function () { paused = false; });
        show(0);
        resetTimer();
      })(sliders[sIdx]);
    }
  }
  initCmsSliders();
  window.svcoerInitCmsSliders = initCmsSliders;
})();
