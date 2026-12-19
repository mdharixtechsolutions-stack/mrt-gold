/**
 * MRT Gold - Indic Multi-Language Phonetic Transliteration Engine
 * Supports:
 * - English (en)
 * - Tamil / தமிழ் (ta)
 * - Telugu / తెలుగు (te)
 * - Malayalam / മലയാളം (ml)
 * - Kannada / ಕನ್ನಡ (kn)
 * - Hindi / हिंदी (hi)
 *
 * Provides instant 100% offline rule-based phonetic transliteration with
 * gold finance / pawn shop terminology dictionaries, and graceful async
 * enhancement from online input tools when available.
 */

export const SUPPORTED_LANGUAGES = [
  { code: 'en', label: 'English', native: 'English', itc: 'en', flag: '🇬🇧' },
  { code: 'ta', label: 'Tamil', native: 'தமிழ்', itc: 'ta-t-i0-und', flag: '🇮🇳' },
  { code: 'te', label: 'Telugu', native: 'తెలుగు', itc: 'te-t-i0-und', flag: '🇮🇳' },
  { code: 'ml', label: 'Malayalam', native: 'മലയാളം', itc: 'ml-t-i0-und', flag: '🇮🇳' },
  { code: 'kn', label: 'Kannada', native: 'ಕನ್ನಡ', itc: 'kn-t-i0-und', flag: '🇮🇳' },
  { code: 'hi', label: 'Hindi', native: 'हिंदी', itc: 'hi-t-i0-und', flag: '🇮🇳' }
];

export const LANGUAGE_MAP = SUPPORTED_LANGUAGES.reduce((acc, lang) => {
  acc[lang.code] = lang;
  return acc;
}, {});

// Commercial Gold Finance & Indian Terminology Dictionary for instant exact transliteration
const COMMON_DICTIONARY = {
  ta: {
    // Gold & Jewellery
    thangam: 'தங்கம்',
    thanga: 'தங்க',
    valaiyal: 'வளையல்',
    valayal: 'வளையல்',
    sangili: 'சங்கிலி',
    chain: 'செயின்',
    modhiram: 'மோதிரம்',
    mothiram: 'மோதிரம்',
    ring: 'ரிங்',
    aaram: 'ஆரம்',
    haram: 'ஹாரம்',
    maalai: 'மாலை',
    kammal: 'கம்மல்',
    thodu: 'தோடு',
    jimiki: 'ஜிமிக்கி',
    kolusu: 'கொலுசு',
    kaasu: 'காசு',
    kasu: 'காசு',
    bangle: 'வளையல்',
    coin: 'நாணயம்',
    nanayam: 'நாணயம்',
    pathakkam: 'பதக்கம்',
    dollar: 'டாலர்',
    manikkal: 'மாணிக்கம்',
    vairam: 'வைரம்',
    muthu: 'முத்து',
    kallu: 'கல்',
    vellii: 'வெள்ளி',
    velli: 'வெள்ளி',

    // Finance & Loan Terms
    vaddi: 'வட்டி',
    asalu: 'அசல்',
    thavanai: 'தவணை',
    thavana: 'தவணை',
    adagu: 'அடகு',
    kadan: 'கடன்',
    rokka: 'ரொக்க',
    kaasolai: 'காசோலை',
    thirupputhal: 'திருப்புதல்',
    viduvithal: 'விடுவித்தல்',
    seluthu: 'செலுத்து',
    petti: 'பெட்டி',
    alumaari: 'அலமாரி',
    paathukaappu: 'பாதுகாப்பு',

    // Names & Places
    selvam: 'செல்வம்',
    kumar: 'குமார்',
    raja: 'ராஜா',
    rajan: 'ராஜன்',
    murugan: 'முருகன்',
    karthik: 'கார்த்திக்',
    ramesh: 'ரமேஷ்',
    suresh: 'சுரேஷ்',
    vijay: 'விஜய்',
    saravanan: 'சரவணன்',
    anand: 'ஆனந்த்',
    ganesh: 'கணேஷ்',
    prakash: 'பிரகாஷ்',
    lakshmi: 'லட்சுமி',
    priya: 'பிரியா',
    devika: 'தேவிகா',
    radha: 'ராதா',
    geetha: 'கீதா',
    shanthi: 'சாந்தி',
    chennai: 'சென்னை',
    madurai: 'மதுரை',
    coimbatore: 'கோயம்புத்தூர்',
    salem: 'சேலம்',
    trichy: 'திருச்சி',
    tirunelveli: 'திருநெல்வேலி',
    erode: 'ஈரோடு',
    vellore: 'வேலூர்',
    thanjavur: 'தஞ்சாவூர்',
    nagar: 'நகர்',
    theru: 'தெரு',
    saalai: 'சாலை',
    veedhi: 'வீதி',
    oor: 'ஊர்',
    tamil: 'தமிழ்',
    vanakkam: 'வணக்கம்',
    nandri: 'நன்றி'
  },
  te: {
    // Gold & Jewellery
    bangaram: 'బంగారం',
    bangaru: 'బంగారు',
    chain: 'చైన్',
    gajulu: 'గాజులు',
    ungaram: 'ఉంగరం',
    ring: 'రింగ్',
    golusu: 'గొలుసు',
    patteelu: 'పట్టీలు',
    kammalu: 'కమ్మలు',
    champasaralu: 'చంపసరాలు',
    haramu: 'హారము',
    haram: 'హారం',
    maala: 'మాల',
    kasu: 'కాసు',
    kaasulu: 'కాసులు',
    nanayam: 'నాణెం',
    vendi: 'వెండి',
    vajram: 'వజ్రం',
    muthyam: 'ముత్యం',
    ratnam: 'రత్నం',
    raallu: 'రాళ్ళు',

    // Finance & Loan Terms
    vaddi: 'వడ్డీ',
    asalu: 'అసలు',
    appu: 'అప్పు',
    runam: 'రుణం',
    thiruguchellimpu: 'తిరుగుచెల్లింపు',
    adamanamu: 'అడమానము',
    thakattu: 'తాకట్టు',
    vidudala: 'విడుదల',
    rokka: 'రొక్కం',

    // Names & Places
    raju: 'రాజు',
    kumar: 'కుమార్',
    ramesh: 'రమేష్',
    suresh: 'సురేష్',
    venkat: 'వెంకట్',
    venkatesh: 'వెంకటేష్',
    srinivas: 'శ్రీనివాస్',
    prasad: 'ప్రసాద్',
    naidu: 'నాయుడు',
    reddy: 'రెడ్డి',
    lakshmi: 'లక్ష్మి',
    priya: 'ప్రియ',
    sarada: 'శారద',
    padma: 'పద్మ',
    vijayawada: 'విజయవాడ',
    hyderabad: 'హైదరాబాద్',
    visakhapatnam: 'విశాఖపట్నం',
    guntur: 'గుంటూరు',
    tirupati: 'తిరుపతి',
    rajahmundry: 'రాజమండ్రి',
    kakinada: 'కాకినాడ',
    nellore: 'నెల్లూరు',
    veedhi: 'వీధి',
    nagar: 'నగర్',
    peta: 'పేట',
    namaskaram: 'నమస్కారం',
    dhanyavadalu: 'ధన్యవాదాలు'
  },
  ml: {
    // Gold & Jewellery
    swarnam: 'സ്വർണ്ണം',
    swarna: 'സ്വർണ്ണ',
    mala: 'മാല',
    chain: 'ചെയിൻ',
    vala: 'വള',
    valakal: 'വളകൾ',
    mothiram: 'മോതിരം',
    ring: 'റിംഗ്',
    kadiyaram: 'കടിയാരം',
    thodu: 'തോട്',
    jhimki: 'ജിമിക്കി',
    kolusu: 'കൊലുസ്സ്',
    patti: 'പട്ടി',
    kaasu: 'കാശ്',
    nanayam: 'നാണയം',
    velli: 'വെള്ളി',
    vairam: 'വൈരം',
    muthu: 'മുത്ത്',
    kallu: 'കല്ല്',

    // Finance & Loan Terms
    palisha: 'പലിശ',
    muthal: 'മുതൽ',
    kadam: 'കടം',
    panayam: 'പണയം',
    adaku: 'അടവ്',
    thirichedukkal: 'തിരിച്ചെടുക്കൽ',
    rokka: 'രൊക്കം',

    // Names & Places
    kumar: 'കുമാർ',
    suresh: 'സുരേഷ്',
    ramesh: 'രമേഷ്',
    mohanan: 'മോഹനൻ',
    vijayan: 'വിജയൻ',
    radhakrishnan: 'രാധാകൃഷ്ണൻ',
    nair: 'നായർ',
    menon: 'മേനോൻ',
    pillai: 'പിള്ള',
    lakshmi: 'ലക്ഷ്മി',
    parvathy: 'പാർവ്വതി',
    devi: 'ദേവി',
    kochi: 'കൊച്ചി',
    trivandrum: 'തിരുവനന്തപുരം',
    thiruvananthapuram: 'തിരുവനന്തപുരം',
    kozhikode: 'കോഴിക്കോട്',
    thrissur: 'തൃശ്ശൂർ',
    kollam: 'കൊല്ലം',
    palakkad: 'പാലക്കാട്',
    kottayam: 'കോട്ടയം',
    kannur: 'കണ്ണൂർ',
    road: 'റോഡ്',
    veethi: 'വീഥി',
    namaskaram: 'നമസ്കാരം',
    nandi: 'നന്ദി'
  },
  kn: {
    // Gold & Jewellery
    chinna: 'ಚಿನ್ನ',
    chinnada: 'ಚಿನ್ನದ',
    bale: 'ಬಳೆ',
    balegalu: 'ಬಳೆಗಳು',
    chain: 'ಚೈನ್',
    sara: 'ಸರ',
    ungura: 'ಉಂಗುರ',
    ring: 'ರಿಂಗ್',
    kiviyole: 'ಕಿವಿಯೋಲೆ',
    jumki: 'ಜುಮ್ಕಿ',
    kalungura: 'ಕಾಲುಂಗುರ',
    kaaluungura: 'ಕಾಲುಂಗುರ',
    kasina: 'ಕಾಸಿನ',
    harada: 'ಹಾರದ',
    nanaya: 'ನಾಣ್ಯ',
    belli: 'ಬೆಳ್ಳಿ',
    vajra: 'ವಜ್ರ',
    muthu: 'ಮುತ್ತು',
    kallu: 'ಕಲ್ಲು',

    // Finance & Loan Terms
    baddi: 'ಬಡ್ಡಿ',
    asalu: 'ಅಸಲು',
    saala: 'ಸಾಲ',
    giravi: 'ಗಿಡವಿ',
    adaku: 'ಅಡಮಾನ',
    adamaana: 'ಅಡಮಾನ',
    bidugade: 'ಬಿಡುಗಡೆ',
    rokka: 'ರೊಕ್ಕ',

    // Names & Places
    kumar: 'ಕುಮಾರ್',
    suresh: 'ಸುರೇಶ್',
    ramesh: 'ರಮೇಶ್',
    manjunath: 'ಮಂಜುನಾಥ್',
    gowda: 'ಗೌಡ',
    shetty: 'ಶೆಟ್ಟಿ',
    prasad: 'ಪ್ರಸಾದ್',
    lakshmi: 'ಲಕ್ಷ್ಮೀ',
    radha: 'ರಾಧಾ',
    shobha: 'ಶೋಭಾ',
    bengaluru: 'ಬೆಂಗಳೂರು',
    bangalore: 'ಬೆಂಗಳೂರು',
    mysuru: 'ಮೈಸೂರು',
    mysore: 'ಮೈಸೂರು',
    hubballi: 'ಹುಬ್ಬಳ್ಳಿ',
    mangaluru: 'ಮಂಗಳೂರು',
    belagavi: 'ಬೆಳಗಾವಿ',
    shivamogga: 'ಶಿವಮೊಗ್ಗ',
    bīdhi: 'ಬೀದಿ',
    badavane: 'ಬಡಾವಣೆ',
    ooru: 'ಊರು',
    namaskara: 'ನಮಸ್ಕಾರ',
    dhanyavadagalu: 'ಧನ್ಯವಾದಗಳು'
  },
  hi: {
    // Gold & Jewellery
    sona: 'सोना',
    sone: 'सोने',
    chandi: 'चांदी',
    kangan: 'कंगन',
    chudi: 'चूड़ी',
    chain: 'चेन',
    angoothi: 'अंगूठी',
    ring: 'रिंग',
    haar: 'हार',
    mala: 'माला',
    jhumka: 'झुमका',
    kundal: 'कुंडल',
    payal: 'पायल',
    bichhiya: 'बिछिया',
    sikka: 'सिक्का',
    nath: 'नथ',
    heera: 'हीरा',
    moti: 'मोती',
    nagina: 'नगीना',

    // Finance & Loan Terms
    byaaj: 'ब्याज',
    mool: 'मूल',
    mooladhan: 'मूलधन',
    karz: 'कर्ज',
    rin: 'ऋण',
    girvi: 'गिरवी',
    chhutkara: 'छुड़ाना',
    chhudana: 'छुड़ाना',
    kisht: 'किश्त',
    emi: 'ईएमआई',
    rokad: 'रोकड़',
    nakad: 'नकद',

    // Names & Places
    kumar: 'कुमार',
    ramesh: 'रमेश',
    suresh: 'सुरेश',
    rajesh: 'राजेश',
    amit: 'अमित',
    rahul: 'राहुल',
    vikram: 'विक्रम',
    sharma: 'शर्मा',
    verma: 'वर्मा',
    singh: 'सिंह',
    gupta: 'गुप्ता',
    patel: 'पटेल',
    lakshmi: 'लक्ष्मी',
    pooja: 'पूजा',
    sunita: 'सुनीता',
    rekha: 'रेखा',
    dilli: 'दिल्ली',
    delhi: 'दिल्ली',
    mumbai: 'मुंबई',
    jaipur: 'जयपुर',
    lucknow: 'लखनऊ',
    kanpur: 'कानपुर',
    patna: 'पटना',
    varanasi: 'वाराणसी',
    bhopal: 'भोपाल',
    nagar: 'नगर',
    gali: 'गली',
    rasta: 'रास्ता',
    sadak: 'सड़क',
    mohalla: 'मोहल्ला',
    namaste: 'नमस्ते',
    pranam: 'प्रणाम',
    dhanyawad: 'धन्यवाद',
    shukriya: 'शुक्रिया'
  }
};

// Character Mapping Tables for Phonetic Script Transliteration
const SCRIPTS = {
  ta: {
    vowels: {
      aa: 'ஆ', a: 'அ', ii: 'ஈ', ee: 'ஈ', i: 'இ', uu: 'ஊ', oo: 'ஊ', u: 'உ',
      ai: 'ஐ', ee2: 'ஏ', e: 'எ', au: 'ஔ', ou: 'ஔ', oo2: 'ஓ', o: 'ஒ'
    },
    vowelSigns: {
      aa: 'ா', a: '', ii: 'ீ', ee: 'ீ', i: 'ி', uu: 'ூ', oo: 'ூ', u: 'ு',
      ai: 'ை', e: 'ெ', ee2: 'ே', o: 'ொ', oo2: 'ோ', au: 'ௌ', ou: 'ௌ'
    },
    virama: '்',
    consonants: {
      shri: 'ஸ்ரீ', sri: 'ஸ்ரீ',
      k: 'க', kh: 'க', g: 'க', gh: 'க', ng: 'ங',
      ch: 'ச', chh: 'ச', s: 'ஸ', sh: 'ஷ', j: 'ஜ', jh: 'ஜ', nj: 'ஞ',
      th: 'த', d: 'ட', dh: 'த', t: 'ட',
      n: 'ந', nn: 'ண', n2: 'ன',
      p: 'ப', ph: 'ப', b: 'ப', bh: 'ப', m: 'ம',
      y: 'ய', r: 'ர', l: 'ல', v: 'வ', w: 'வ',
      zh: 'ழ', L: 'ள', lh: 'ள', R: 'ற', tr: 'ற',
      h: 'ஹ'
    }
  },
  te: {
    vowels: {
      aa: 'ఆ', a: 'అ', ii: 'ఈ', ee: 'ఈ', i: 'ఇ', uu: 'ఊ', oo: 'ఊ', u: 'ఉ',
      ai: 'ఐ', e: 'ఎ', ee2: 'ఏ', au: 'ఔ', ou: 'ఔ', o: 'ఒ', oo2: 'ఓ'
    },
    vowelSigns: {
      aa: 'ా', a: '', ii: 'ీ', ee: 'ీ', i: 'ి', uu: 'ూ', oo: 'ూ', u: 'ు',
      ai: 'ై', e: 'ె', ee2: 'ే', o: 'ొ', oo2: 'ో', au: 'ౌ', ou: 'ౌ'
    },
    virama: '్',
    consonants: {
      shri: 'శ్రీ', sri: 'శ్రీ',
      k: 'క', kh: 'ఖ', g: 'గ', gh: 'ఘ', ng: 'ఙ',
      ch: 'చ', chh: 'ఛ', j: 'జ', jh: 'ఝ', nj: 'ఞ',
      t: 'ట', th: 'ఠ', d: 'డ', dh: 'ఢ', nn: 'ణ',
      th2: 'త', thh: 'థ', d2: 'ద', dh2: 'ధ', n: 'న',
      p: 'ప', ph: 'ఫ', f: 'ఫ', b: 'బ', bh: 'భ', m: 'మ',
      y: 'య', r: 'ర', l: 'ల', v: 'వ', w: 'వ',
      sh: 'శ', s: 'స', h: 'హ', L: 'ళ', ksh: 'క్ష', R: 'ఱ'
    }
  },
  ml: {
    vowels: {
      aa: 'ആ', a: 'അ', ii: 'ഈ', ee: 'ഈ', i: 'ഇ', uu: 'ഊ', oo: 'ഊ', u: 'ഉ',
      ai: 'ഐ', e: 'എ', ee2: 'ഏ', au: 'ഔ', ou: 'ഔ', o: 'ഒ', oo2: 'ഓ'
    },
    vowelSigns: {
      aa: 'ാ', a: '', ii: 'ീ', ee: 'ീ', i: 'ി', uu: 'ൂ', oo: 'ൂ', u: 'ു',
      ai: 'ൈ', e: 'െ', ee2: 'േ', o: 'ൊ', oo2: 'ോ', au: 'ൌ', ou: 'ൌ'
    },
    virama: '്',
    consonants: {
      shri: 'ശ്രീ', sri: 'ശ്രീ',
      k: 'ക', kh: 'ഖ', g: 'ഗ', gh: 'ഘ', ng: 'ങ',
      ch: 'ച', chh: 'ഛ', j: 'ജ', jh: 'ഝ', nj: 'ഞ',
      t: 'ട', th: 'ഠ', d: 'ഡ', dh: 'ഢ', nn: 'ണ',
      th2: 'ത', thh: 'ഥ', d2: 'ദ', dh2: 'ധ', n: 'ന',
      p: 'പ', ph: 'ഫ', f: 'ഫ', b: 'ബ', bh: 'ഭ', m: 'മ',
      y: 'യ', r: 'ര', l: 'ല', v: 'വ', w: 'വ',
      sh: 'ശ', s: 'സ', h: 'ഹ', L: 'ള', zh: 'ഴ', R: 'റ'
    }
  },
  kn: {
    vowels: {
      aa: 'ಆ', a: 'ಅ', ii: 'ಈ', ee: 'ಈ', i: 'ಇ', uu: 'ಊ', oo: 'ಊ', u: 'ಉ',
      ai: 'ಐ', e: 'ಎ', ee2: 'ಏ', au: 'ಔ', ou: 'ಔ', o: 'ಒ', oo2: 'ಓ'
    },
    vowelSigns: {
      aa: 'ಾ', a: '', ii: 'ೀ', ee: 'ೀ', i: 'ಿ', uu: 'ೂ', oo: 'ೂ', u: 'ು',
      ai: 'ೈ', e: 'ೆ', ee2: 'ೇ', o: 'ೊ', oo2: 'ೋ', au: 'ೌ', ou: 'ೌ'
    },
    virama: '್',
    consonants: {
      shri: 'ಶ್ರೀ', sri: 'ಶ್ರೀ',
      k: 'ಕ', kh: 'ಖ', g: 'ಗ', gh: 'ಘ', ng: 'ಙ',
      ch: 'ಚ', chh: 'ಛ', j: 'ಜ', jh: 'ಝ', nj: 'ಞ',
      t: 'ಟ', th: 'ಠ', d: 'ಡ', dh: 'ಢ', nn: 'ಣ',
      th2: 'ತ', thh: 'ಥ', d2: 'ದ', dh2: 'ಧ', n: 'ನ',
      p: 'ಪ', ph: 'ಫ', f: 'ಫ', b: 'ಬ', bh: 'ಭ', m: 'ಮ',
      y: 'ಯ', r: 'ರ', l: 'ಲ', v: 'ವ', w: 'ವ',
      sh: 'ಶ', s: 'ಸ', h: 'ಹ', L: 'ಳ', ksh: 'ಕ್ಷ', R: 'ಱ'
    }
  },
  hi: {
    vowels: {
      aa: 'आ', a: 'अ', ii: 'ई', ee: 'ई', i: 'इ', uu: 'ऊ', oo: 'ऊ', u: 'उ',
      ai: 'ऐ', e: 'ए', au: 'औ', ou: 'औ', o: 'ओ'
    },
    vowelSigns: {
      aa: 'ा', a: '', ii: 'ी', ee: 'ी', i: 'ि', uu: 'ू', oo: 'ू', u: 'ु',
      ai: 'ै', e: 'े', o: 'ो', au: 'ौ', ou: 'ौ'
    },
    virama: '्',
    consonants: {
      shri: 'श्री', sri: 'श्री', ksh: 'क्ष', tr: 'त्र', gya: 'ज्ञ',
      k: 'क', kh: 'ख', g: 'ग', gh: 'घ', ng: 'ङ',
      ch: 'च', chh: 'छ', j: 'ज', jh: 'झ', nj: 'ञ',
      t: 'ट', th: 'ठ', d: 'ड', dh: 'ढ', nn: 'ण',
      t2: 'त', th2: 'थ', d2: 'द', dh2: 'ध', n: 'न',
      p: 'प', ph: 'फ', f: 'फ़', b: 'ब', bh: 'भ', m: 'म',
      y: 'य', r: 'र', l: 'ल', v: 'व', w: 'व',
      sh: 'श', sh2: 'ष', s: 'स', h: 'ह'
    }
  }
};

// Memory Cache for transliterated words to ensure instant typing response
const transliterationCache = new Map();

/**
 * Phonetic syllabic parser: breaks an English word into syllables and maps to Indic script
 */
export function transliterateWordOffline(word, langCode = 'ta') {
  if (!word || langCode === 'en') return word;
  const script = SCRIPTS[langCode];
  if (!script) return word;

  const lower = word.toLowerCase().trim();
  if (!lower) return word;

  // 1. Direct dictionary lookup
  if (COMMON_DICTIONARY[langCode] && COMMON_DICTIONARY[langCode][lower]) {
    return COMMON_DICTIONARY[langCode][lower];
  }

  // 2. Phonetic Syllable Transliteration
  let result = '';
  let i = 0;
  const len = lower.length;

  while (i < len) {
    // Check multi-character consonant matches (e.g., 'shri', 'ksh', 'chh', 'zh', 'th', 'sh', 'ch', 'dh', 'kh', 'gh', 'ph', 'bh', 'ng', 'nj')
    let matchedConsonant = null;
    let consonantLen = 0;

    const testKeys = ['shri', 'sri', 'ksh', 'gya', 'chh', 'zh', 'th2', 'dh2', 'thh', 'th', 'dh', 'ch', 'sh', 'kh', 'gh', 'ph', 'bh', 'ng', 'nj', 'nn', 'n2', 'tr', 'lh'];
    for (const key of testKeys) {
      if (lower.startsWith(key, i) && script.consonants[key]) {
        matchedConsonant = script.consonants[key];
        consonantLen = key.length;
        break;
      }
    }

    if (!matchedConsonant) {
      const singleChar = lower[i];
      if (script.consonants[singleChar]) {
        matchedConsonant = script.consonants[singleChar];
        consonantLen = 1;
      }
    }

    if (matchedConsonant) {
      i += consonantLen;
      // Now inspect subsequent vowel sign
      let matchedVowelSign = null;
      let vowelLen = 0;

      const vowelKeys = ['aa', 'ii', 'ee', 'uu', 'oo', 'ai', 'au', 'ou', 'a', 'i', 'u', 'e', 'o'];
      for (const vKey of vowelKeys) {
        if (lower.startsWith(vKey, i)) {
          matchedVowelSign = script.vowelSigns[vKey] ?? '';
          vowelLen = vKey.length;
          break;
        }
      }

      if (matchedVowelSign !== null) {
        result += matchedConsonant + matchedVowelSign;
        i += vowelLen;
      } else {
        // Consonant not followed by a vowel => pure consonant with virama / halant / pulli
        result += matchedConsonant + script.virama;
      }
    } else {
      // Standalone vowel check (beginning of word or after another vowel)
      let matchedIndependentVowel = null;
      let indVowelLen = 0;
      const indVowelKeys = ['aa', 'ii', 'ee', 'uu', 'oo', 'ai', 'au', 'ou', 'a', 'i', 'u', 'e', 'o'];
      for (const vKey of indVowelKeys) {
        if (lower.startsWith(vKey, i) && script.vowels[vKey]) {
          matchedIndependentVowel = script.vowels[vKey];
          indVowelLen = vKey.length;
          break;
        }
      }

      if (matchedIndependentVowel) {
        result += matchedIndependentVowel;
        i += indVowelLen;
      } else {
        // Punctuation, number, or untransliterable character
        result += word[i] || lower[i];
        i++;
      }
    }
  }

  return result || word;
}

/**
 * Returns synchronous offline transliteration suggestions immediately (0ms latency).
 * Guarantees zero cursor race conditions or delays while typing offline or quickly.
 */
export function getTransliterationSuggestionsSync(word, langCode = 'ta') {
  if (!word || typeof word !== 'string' || langCode === 'en') {
    return [word];
  }

  const cleanWord = word.trim();
  if (!cleanWord) return [word];

  const cacheKey = `${langCode}:${cleanWord.toLowerCase()}`;
  if (transliterationCache.has(cacheKey)) {
    return transliterationCache.get(cacheKey);
  }

  const offlinePrimary = transliterateWordOffline(cleanWord, langCode);
  const candidates = [offlinePrimary];

  if (COMMON_DICTIONARY[langCode] && COMMON_DICTIONARY[langCode][cleanWord.toLowerCase()]) {
    const dictWord = COMMON_DICTIONARY[langCode][cleanWord.toLowerCase()];
    if (!candidates.includes(dictWord)) {
      candidates.unshift(dictWord);
    }
  }

  const lowerWord = cleanWord.toLowerCase();
  const variations = [];
  if (lowerWord.includes('th')) {
    variations.push(lowerWord.replace(/th/g, 't'));
  } else if (lowerWord.includes('t')) {
    variations.push(lowerWord.replace(/t/g, 'th'));
  }
  if (lowerWord.includes('dh')) {
    variations.push(lowerWord.replace(/dh/g, 'd'));
  } else if (lowerWord.includes('d')) {
    variations.push(lowerWord.replace(/d/g, 'dh'));
  }
  if (lowerWord.includes('ee')) {
    variations.push(lowerWord.replace(/ee/g, 'i'));
  } else if (lowerWord.includes('i')) {
    variations.push(lowerWord.replace(/i/g, 'ee'));
  }
  if (lowerWord.includes('oo')) {
    variations.push(lowerWord.replace(/oo/g, 'u'));
  } else if (lowerWord.includes('u')) {
    variations.push(lowerWord.replace(/u/g, 'oo'));
  }

  for (const v of variations) {
    if (v !== lowerWord) {
      const varResult = transliterateWordOffline(v, langCode);
      if (varResult && !candidates.includes(varResult)) {
        candidates.push(varResult);
      }
    }
  }

  if (!candidates.includes(cleanWord)) {
    candidates.push(cleanWord);
  }

  return candidates.slice(0, 5);
}

/**
 * Returns up to 5 transliteration suggestions for a word.
 * Uses synchronous offline phonetic rules first, then optionally enriches from
 * online Input Tools with a fast timeout (350ms) when connected.
 */
export async function getTransliterationSuggestions(word, langCode = 'ta') {
  if (!word || typeof word !== 'string' || langCode === 'en') {
    return [word];
  }

  const cleanWord = word.trim();
  if (!cleanWord) return [word];

  const cacheKey = `${langCode}:${cleanWord.toLowerCase()}`;
  if (transliterationCache.has(cacheKey)) {
    return transliterationCache.get(cacheKey);
  }

  const candidates = [...getTransliterationSuggestionsSync(cleanWord, langCode)];

  // Attempt Google Input Tools async fetch with 350ms timeout ONLY if online
  const isOnline = typeof navigator === 'undefined' || navigator.onLine !== false;
  const langConfig = LANGUAGE_MAP[langCode];
  if (isOnline && langConfig && langConfig.itc && typeof fetch === 'function' && typeof window !== 'undefined') {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 350);

      const url = `https://inputtools.google.com/request?text=${encodeURIComponent(cleanWord)}&itc=${langConfig.itc}&num=5&cp=0&cs=1&ie=utf-8&oe=utf-8&app=demopage`;
      const response = await fetch(url, { signal: controller.signal });
      clearTimeout(timeoutId);

      if (response.ok) {
        const data = await response.json();
        if (Array.isArray(data) && data[0] === 'SUCCESS' && data[1] && data[1][0] && Array.isArray(data[1][0][1])) {
          const remoteList = data[1][0][1];
          for (const item of remoteList) {
            if (typeof item === 'string' && !candidates.includes(item)) {
              candidates.push(item);
            }
          }
        }
      }
    } catch {
      // Graceful fallback to offline suggestions without error
    }
  }

  if (!candidates.includes(cleanWord)) {
    candidates.push(cleanWord);
  }

  const finalResults = candidates.slice(0, 5);
  transliterationCache.set(cacheKey, finalResults);
  return finalResults;
}

/**
 * Transliterates an entire text paragraph word by word
 */
export function transliterateTextOffline(text = '', langCode = 'ta') {
  if (!text || langCode === 'en') return text;
  return text.replace(/[a-zA-Z]+/g, (match) => {
    return transliterateWordOffline(match, langCode);
  });
}
