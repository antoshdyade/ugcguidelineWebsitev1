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
    stopPhpSpeech();
    var listenBtn = document.getElementById('a11y-listen-btn');
    var lbl = LISTEN_LABELS[activeLang] || LISTEN_LABELS.en;
    if (listenBtn) {
      listenBtn.textContent = activeLang === 'en' ? (TTS_CFG.buttonLabel || lbl.listen) : lbl.listen;
    }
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

  var TTS_RAW = (window.SVCOER_TTS_CONFIG && typeof window.SVCOER_TTS_CONFIG === 'object') ? window.SVCOER_TTS_CONFIG : {};
  var TTS_CFG = {
    enabled: TTS_RAW.enabled !== false,
    showFloatingBar: TTS_RAW.showFloatingBar !== false,
    engineMode: (TTS_RAW.engineMode === 'cloud_audio' || TTS_RAW.engineMode === 'browser_only') ? TTS_RAW.engineMode : 'hybrid',
    defaultRate: Math.min(2.0, Math.max(0.5, Number(TTS_RAW.defaultRate) || 1.0)),
    defaultPitch: Math.min(2.0, Math.max(0.5, Number(TTS_RAW.defaultPitch) || 1.0)),
    defaultVolume: Math.min(1.0, Math.max(0.1, Number(TTS_RAW.defaultVolume) || 1.0)),
    maxChars: Math.min(25000, Math.max(500, Number(TTS_RAW.maxChars) || 8000)),
    autoTranslateBeforeSpeak: TTS_RAW.autoTranslateBeforeSpeak !== false,
    buttonLabel: (typeof TTS_RAW.buttonLabel === 'string' && TTS_RAW.buttonLabel.trim()) ? TTS_RAW.buttonLabel.trim() : 'Listen',
    excludeSelectors: typeof TTS_RAW.excludeSelectors === 'string' ? TTS_RAW.excludeSelectors.trim() : '',
  };

  var speaking = false;
  var ttsSession = null;
  var ttsSessionSeq = 0;

  function updateListenButtonUi(isActive) {
    var btn = document.getElementById('a11y-listen-btn');
    var lbl = LISTEN_LABELS[activeLang] || LISTEN_LABELS.en;
    if (btn) {
      btn.classList.toggle('is-speaking', Boolean(isActive));
      btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
      btn.textContent = isActive
        ? lbl.stop
        : (activeLang === 'en' ? (TTS_CFG.buttonLabel || lbl.listen) : lbl.listen);
    }
  }

  function removeFloatingTtsBar() {
    var bar = document.getElementById('svcoer-tts-bar');
    if (bar && bar.parentNode) bar.parentNode.removeChild(bar);
  }

  function renderFloatingTtsBar(statusText, previewText, current, total, paused, currentRate) {
    if (!TTS_CFG.showFloatingBar) {
      removeFloatingTtsBar();
      return;
    }
    var bar = document.getElementById('svcoer-tts-bar');
    if (!bar) {
      bar = document.createElement('aside');
      bar.id = 'svcoer-tts-bar';
      bar.className = 'svcoer-tts-bar notranslate';
      bar.setAttribute('aria-label', 'Audio Read-Aloud Controller');
      bar.setAttribute('data-no-listen', '1');
      bar.setAttribute('data-no-translate', '1');
      bar.setAttribute('translate', 'no');
      document.body.appendChild(bar);
    }
    var pct = total > 0 ? Math.min(100, Math.round((current / total) * 100)) : 0;
    bar.innerHTML =
      '<div class="svcoer-tts-top">' +
        '<span>' + escHtml(statusText || 'Reading Page') + '</span>' +
        '<button type="button" class="svcoer-tts-btn" onclick="window.svcoerStopSpeech()" aria-label="Close reader">&times;</button>' +
      '</div>' +
      (previewText ? '<div class="svcoer-tts-preview">' + escHtml(previewText) + '</div>' : '') +
      (total > 0 ? '<div class="svcoer-tts-progress-track"><div class="svcoer-tts-progress-fill" style="width:' + pct + '%"></div></div>' : '') +
      '<div class="svcoer-tts-actions">' +
        '<div style="display:flex;gap:4px;">' +
          '<button type="button" class="svcoer-tts-btn" onclick="window.svcoerTtsPrev()" ' + (current <= 1 ? 'disabled' : '') + ' title="Previous">&#9664;&#9664;</button>' +
          (paused
            ? '<button type="button" class="svcoer-tts-btn svcoer-tts-btn-primary" onclick="window.svcoerTtsResume()">Resume</button>'
            : '<button type="button" class="svcoer-tts-btn svcoer-tts-btn-primary" onclick="window.svcoerTtsPause()">Pause</button>') +
          '<button type="button" class="svcoer-tts-btn" onclick="window.svcoerTtsNext()" ' + (current >= total ? 'disabled' : '') + ' title="Next">&#9654;&#9654;</button>' +
        '</div>' +
        '<div style="display:flex;gap:4px;align-items:center;">' +
          '<select class="svcoer-tts-btn" aria-label="Reading speed" onchange="window.svcoerTtsSetRate(this.value)">' +
            [0.75, 0.9, 1.0, 1.15, 1.25, 1.5].map(function (r) {
              var sel = Math.abs(r - currentRate) < 0.03 ? ' selected' : '';
              return '<option value="' + r + '"' + sel + '>' + r + 'x</option>';
            }).join('') +
          '</select>' +
          '<button type="button" class="svcoer-tts-btn svcoer-tts-btn-stop" onclick="window.svcoerStopSpeech()">Stop</button>' +
        '</div>' +
      '</div>';
  }

  function stopPhpSpeech() {
    ttsSessionSeq += 1;
    if (ttsSession) {
      if (ttsSession.keepAliveTimer) {
        clearInterval(ttsSession.keepAliveTimer);
      }
      if (ttsSession.audioEl) {
        try {
          ttsSession.audioEl.onended = null;
          ttsSession.audioEl.onerror = null;
          ttsSession.audioEl.pause();
          ttsSession.audioEl.src = '';
        } catch (e) {}
      }
      if (ttsSession.audioUrl) {
        try { URL.revokeObjectURL(ttsSession.audioUrl); } catch (e) {}
      }
      ttsSession = null;
    }
    if ('speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch (e) {}
    }
    speaking = false;
    updateListenButtonUi(false);
    removeFloatingTtsBar();
  }
  window.svcoerStopSpeech = stopPhpSpeech;

  function splitPhpSpeechChunks(text, maxLen) {
    var cap = Math.max(40, Math.min(350, maxLen || 175));
    var norm = String(text || '').replace(/\r\n/g, '\n').replace(/[ \t\f\v]+/g, ' ').replace(/\n{2,}/g, '\n').trim();
    if (!norm) return [];
    var units = [];
    norm.split('\n').forEach(function (line) {
      var ln = line.trim();
      if (!ln) return;
      ln.split(/([.!?।॥。！？;]+\s+)/).reduce(function (acc, tok) {
        if (/^[.!?।॥。！？;]+\s+$/.test(tok)) {
          if (acc.length) acc[acc.length - 1] += tok.trim();
        } else if (tok.trim()) {
          acc.push(tok.trim());
        }
        return acc;
      }, units);
    });
    var bounded = [];
    units.forEach(function (u) {
      if (u.length <= cap) {
        bounded.push(u);
        return;
      }
      var words = u.split(/\s+/);
      var buf = '';
      words.forEach(function (w) {
        if (!buf) buf = w;
        else if (buf.length + 1 + w.length <= cap) buf += ' ' + w;
        else { bounded.push(buf); buf = w; }
      });
      if (buf) bounded.push(buf);
    });
    return bounded.filter(Boolean);
  }

  function extractPhpMainMatter(rootEl) {
    if (!rootEl) return [];
    var excl = ['nav', 'footer', 'script', 'style', 'noscript', 'svg', 'button', 'select', 'input', 'textarea', 'label', '[aria-hidden="true"]', '[hidden]', '.sr-only', '.sr-only-focus', '[data-no-listen="1"]', '[data-svcoer-creator-lock="1"]', '.cms-share-bar'];
    if (TTS_CFG.excludeSelectors) {
      TTS_CFG.excludeSelectors.split(',').forEach(function (s) {
        if (s.trim()) excl.push(s.trim());
      });
    }
    function isExcl(el) {
      for (var i = 0; i < excl.length; i++) {
        try {
          if (el.matches && (el.matches(excl[i]) || el.closest(excl[i]))) return true;
        } catch (e) {}
      }
      return false;
    }
    function isVis(el) {
      var cur = el;
      while (cur) {
        if (cur.hasAttribute && (cur.hasAttribute('hidden') || cur.getAttribute('aria-hidden') === 'true')) return false;
        var cs = window.getComputedStyle(cur);
        if (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse') return false;
        if (cur === document.body) break;
        cur = cur.parentElement;
      }
      return true;
    }
    var blocks = rootEl.querySelectorAll('h1, h2, h3, h4, h5, p, li, blockquote, figcaption, tr');
    var segs = [];
    var total = 0;
    for (var i = 0; i < blocks.length; i++) {
      if (total >= TTS_CFG.maxChars) break;
      var el = blocks[i];
      if (isExcl(el) || !isVis(el)) continue;
      if (el.tagName === 'LI' && el.querySelector('p, h1, h2, h3, h4, ul, ol')) continue;
      if (el.closest('td, th') && el.tagName !== 'TR') continue;
      var txt = '';
      if (el.tagName === 'TR') {
        var cells = el.querySelectorAll('th, td');
        var cellParts = [];
        for (var c = 0; c < cells.length; c++) {
          if (!isExcl(cells[c])) {
            var cv = (cells[c].textContent || '').replace(/\s+/g, ' ').trim();
            if (cv) cellParts.push(cv);
          }
        }
        txt = cellParts.join(', ');
      } else {
        var w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
        var nd;
        var buf = '';
        while ((nd = w.nextNode())) {
          if (nd.parentElement && !isExcl(nd.parentElement)) buf += (nd.nodeValue || '') + ' ';
        }
        txt = buf.replace(/\s+/g, ' ').trim();
      }
      if (!txt || txt.length < 2) continue;
      if (segs.length && segs[segs.length - 1] === txt) continue;
      segs.push(txt.slice(0, TTS_CFG.maxChars - total));
      total += txt.length;
    }
    if (!segs.length && rootEl.innerText) {
      segs.push(rootEl.innerText.replace(/\s+/g, ' ').trim().slice(0, TTS_CFG.maxChars));
    }
    return segs;
  }

  function pickPhpVoice(voices, locale, code) {
    if (!voices || !voices.length) return null;
    var normLoc = String(locale || '').toLowerCase().replace('_', '-');
    var base = String(code || 'en').toLowerCase().split('-')[0];
    var exact = voices.find(function (v) { return (v.lang || '').toLowerCase().replace('_', '-') === normLoc; });
    if (exact) return exact;
    return voices.find(function (v) {
      var vl = (v.lang || '').toLowerCase().replace('_', '-');
      return vl === base || vl.indexOf(base + '-') === 0;
    }) || null;
  }

  function fetchPhpTtsBlob(session, idx) {
    if (idx < 0 || idx >= session.chunks.length) return Promise.resolve(null);
    if (session.blobCache[idx]) return session.blobCache[idx];
    var p = fetch(buildUrl('tts.php'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lang: session.lang, text: session.chunks[idx] })
    })
      .then(function (r) { return r.ok ? r.blob() : null; })
      .then(function (b) { return (b && b.size > 64) ? b : null; })
      .catch(function () { return null; });
    session.blobCache[idx] = p;
    return p;
  }

  function playPhpChunk(session, idx) {
    if (session.id !== ttsSessionSeq) return;
    if (session.keepAliveTimer) { clearInterval(session.keepAliveTimer); session.keepAliveTimer = null; }
    if (session.audioEl) {
      try { session.audioEl.onended = null; session.audioEl.onerror = null; session.audioEl.pause(); session.audioEl.src = ''; } catch (e) {}
      session.audioEl = null;
    }
    if (session.audioUrl) {
      try { URL.revokeObjectURL(session.audioUrl); } catch (e) {}
      session.audioUrl = null;
    }
    if ('speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch (e) {}
    }

    if (idx < 0 || idx >= session.chunks.length) {
      stopPhpSpeech();
      return;
    }
    session.index = idx;
    session.paused = false;
    var chunk = session.chunks[idx];
    var hasApi = ('speechSynthesis' in window);
    var voices = hasApi ? window.speechSynthesis.getVoices() : [];
    var voice = hasApi ? pickPhpVoice(voices, session.locale, session.lang) : null;
    var useCloud = session.forceCloud || session.engineMode === 'cloud_audio' || (session.engineMode === 'hybrid' && (!hasApi || !voice));

    var statusTxt = session.lang.toUpperCase() + ' · ' + (useCloud ? 'Cloud Audio' : 'Device Voice') + ' (' + (idx + 1) + '/' + session.chunks.length + ')';
    renderFloatingTtsBar(statusTxt, chunk, idx + 1, session.chunks.length, false, session.rate);

    if (useCloud) {
      if (idx + 1 < session.chunks.length) fetchPhpTtsBlob(session, idx + 1);
      fetchPhpTtsBlob(session, idx).then(function (blob) {
        if (session.id !== ttsSessionSeq) return;
        if (!blob) {
          stopPhpSpeech();
          return;
        }
        var url = URL.createObjectURL(blob);
        var audio = new Audio(url);
        audio.playbackRate = session.rate;
        audio.volume = session.volume;
        session.audioEl = audio;
        session.audioUrl = url;
        audio.onended = function () {
          if (session.id === ttsSessionSeq && !session.paused) playPhpChunk(session, idx + 1);
        };
        audio.onerror = function () {
          if (session.id === ttsSessionSeq) playPhpChunk(session, idx + 1);
        };
        audio.play().catch(function () {
          renderFloatingTtsBar(session.lang.toUpperCase() + ' · Click Resume to Play', chunk, idx + 1, session.chunks.length, true, session.rate);
          session.paused = true;
        });
      });
      return;
    }

    var utt = new SpeechSynthesisUtterance(chunk);
    if (voice) utt.voice = voice;
    utt.lang = session.locale;
    utt.rate = session.rate;
    utt.pitch = session.pitch;
    utt.volume = session.volume;
    utt.onend = function () {
      if (session.keepAliveTimer) { clearInterval(session.keepAliveTimer); session.keepAliveTimer = null; }
      if (session.id === ttsSessionSeq && !session.paused) playPhpChunk(session, idx + 1);
    };
    utt.onerror = function () {
      if (session.keepAliveTimer) { clearInterval(session.keepAliveTimer); session.keepAliveTimer = null; }
      if (session.id !== ttsSessionSeq) return;
      if (session.engineMode === 'hybrid' && !session.forceCloud) {
        session.forceCloud = true;
        playPhpChunk(session, idx);
        return;
      }
      stopPhpSpeech();
    };
    session.keepAliveTimer = setInterval(function () {
      if (session.id === ttsSessionSeq && !session.paused && window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
        window.speechSynthesis.pause();
        window.speechSynthesis.resume();
      }
    }, 10000);
    window.speechSynthesis.speak(utt);
  }

  window.svcoerTtsPause = function () {
    if (!ttsSession || ttsSession.paused) return;
    ttsSession.paused = true;
    if (ttsSession.audioEl) { try { ttsSession.audioEl.pause(); } catch (e) {} }
    if ('speechSynthesis' in window) { try { window.speechSynthesis.pause(); } catch (e) {} }
    renderFloatingTtsBar(ttsSession.lang.toUpperCase() + ' · Paused (' + (ttsSession.index + 1) + '/' + ttsSession.chunks.length + ')', ttsSession.chunks[ttsSession.index], ttsSession.index + 1, ttsSession.chunks.length, true, ttsSession.rate);
  };

  window.svcoerTtsResume = function () {
    if (!ttsSession || !ttsSession.paused) return;
    ttsSession.paused = false;
    if (ttsSession.audioEl) {
      ttsSession.audioEl.playbackRate = ttsSession.rate;
      ttsSession.audioEl.play().catch(function () { playPhpChunk(ttsSession, ttsSession.index); });
      renderFloatingTtsBar(ttsSession.lang.toUpperCase() + ' · Cloud Audio (' + (ttsSession.index + 1) + '/' + ttsSession.chunks.length + ')', ttsSession.chunks[ttsSession.index], ttsSession.index + 1, ttsSession.chunks.length, false, ttsSession.rate);
      return;
    }
    if ('speechSynthesis' in window && window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
      renderFloatingTtsBar(ttsSession.lang.toUpperCase() + ' · Device Voice (' + (ttsSession.index + 1) + '/' + ttsSession.chunks.length + ')', ttsSession.chunks[ttsSession.index], ttsSession.index + 1, ttsSession.chunks.length, false, ttsSession.rate);
      return;
    }
    playPhpChunk(ttsSession, ttsSession.index);
  };

  window.svcoerTtsNext = function () {
    if (!ttsSession) return;
    playPhpChunk(ttsSession, Math.min(ttsSession.chunks.length - 1, ttsSession.index + 1));
  };

  window.svcoerTtsPrev = function () {
    if (!ttsSession) return;
    playPhpChunk(ttsSession, Math.max(0, ttsSession.index - 1));
  };

  window.svcoerTtsSetRate = function (val) {
    var r = Math.min(2.0, Math.max(0.5, Number(val) || 1.0));
    if (ttsSession) {
      ttsSession.rate = r;
      if (ttsSession.audioEl) ttsSession.audioEl.playbackRate = r;
    }
  };

  function startPhpSpeech(segments, opts) {
    stopPhpSpeech();
    if (!segments || !segments.length) return;
    var seq = ++ttsSessionSeq;
    var targetLang = (opts && opts.lang) ? String(opts.lang).toLowerCase() : activeLang;
    var engineMode = (opts && opts.engineMode) ? opts.engineMode : TTS_CFG.engineMode;
    var rate = (opts && opts.rate) ? Number(opts.rate) : TTS_CFG.defaultRate;
    var pitch = (opts && opts.pitch) ? Number(opts.pitch) : TTS_CFG.defaultPitch;
    var volume = (opts && opts.volume) ? Number(opts.volume) : TTS_CFG.defaultVolume;
    var autoTrans = (opts && typeof opts.autoTranslate === 'boolean') ? opts.autoTranslate : TTS_CFG.autoTranslateBeforeSpeak;

    speaking = true;
    updateListenButtonUi(true);
    renderFloatingTtsBar('Preparing ' + targetLang.toUpperCase() + ' audio...', '', 0, 0, false, rate);

    var prepPromise = Promise.resolve(segments);
    if (targetLang !== 'en' && autoTrans) {
      var needTrans = [];
      segments.forEach(function (s) {
        if (/[A-Za-z]{2,}/.test(s) && !/[^\u0000-\u024F]/.test(s)) needTrans.push(s);
      });
      if (needTrans.length) {
        prepPromise = fetch(buildUrl('translate.php'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ targetLang: targetLang, texts: needTrans.slice(0, 50) })
        })
          .then(function (r) { return r.json(); })
          .then(function (d) {
            var map = (d && d.translations) ? d.translations : {};
            return segments.map(function (s) { return map[s] || s; });
          })
          .catch(function () { return segments; });
      }
    }

    prepPromise.then(function (finalSegs) {
      if (seq !== ttsSessionSeq) return;
      var joined = finalSegs.join('. ').slice(0, TTS_CFG.maxChars);
      var chunks = splitPhpSpeechChunks(joined, 175);
      if (!chunks.length) {
        stopPhpSpeech();
        return;
      }
      ttsSession = {
        id: seq,
        chunks: chunks,
        index: 0,
        lang: targetLang,
        locale: SPEECH_LANG_MAP[targetLang] || (targetLang + '-IN'),
        engineMode: engineMode,
        forceCloud: false,
        rate: rate,
        pitch: pitch,
        volume: volume,
        audioEl: null,
        audioUrl: null,
        blobCache: {},
        keepAliveTimer: null,
        paused: false
      };
      playPhpChunk(ttsSession, 0);
    });
  }

  window.svcoerSpeak = function (customText) {
    if (speaking) {
      stopPhpSpeech();
      return;
    }
    if (!TTS_CFG.enabled) return;
    var selObj = window.getSelection ? window.getSelection() : null;
    var sel = selObj ? selObj.toString().trim() : '';
    var segs = [];
    if (sel) {
      segs = [sel];
    } else if (typeof customText === 'string' && customText.trim()) {
      segs = [customText.trim()];
    } else {
      var main = document.getElementById('main-content');
      segs = extractPhpMainMatter(main);
    }
    if (!segs.length && document.title) segs = [document.title];
    startPhpSpeech(segs, {});
  };

  window.svcoerSpeakText = function (text, opts) {
    if (!text) return;
    startPhpSpeech([String(text)], opts || {});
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
