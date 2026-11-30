// Hinglish policy: preserve Latin/English exactly; romanize only Hindi/Urdu
// script; never translate, paraphrase, or "correct" the speaker's wording.

const WORD_DICT = {
  // Pronouns & particles
  'मैं': 'main', 'में': 'mein', 'हूँ': 'hoon', 'हूं': 'hoon', 'है': 'hai', 'हैं': 'hain',
  'था': 'tha', 'थी': 'थी' === 'थी' ? 'thi' : 'thi', 'थे': 'the', 'हो': 'ho',
  'यह': 'yeh', 'ये': 'ye', 'वह': 'woh', 'वो': 'wo', 'इस': 'is', 'उस': 'us',
  'इन': 'in', 'उन': 'un', 'आप': 'aap', 'तुम': 'tum', 'तू': 'tu', 'हम': 'hum',
  'मेरा': 'mera', 'मेरी': 'meri', 'मेरे': 'mere', 'तेरा': 'tera', 'तेरी': 'teri', 'तेरे': 'tere',
  'हमारा': 'hamara', 'हमारी': 'hamari', 'हमारे': 'hamare',
  'तुम्हारा': 'tumhara', 'तुम्हारी': 'tumhari', 'तुम्हारे': 'tumhare',
  'आपका': 'aapka', 'आपकी': 'aapki', 'आपके': 'aapke',
  'इसका': 'iska', 'इसकी': 'iski', 'इसके': 'iske',
  'उसका': 'uska', 'उसकी': 'uski', 'उसके': 'uske',
  'अपना': 'apna', 'अपनी': 'apni', 'अपने': 'apne',
  'कौन': 'kaun', 'क्या': 'kya', 'क्यों': 'kyun', 'क्योंकि': 'kyunki',
  'कैसे': 'kaise', 'कैसा': 'kaisa', 'कैसी': 'kaisi',
  'कहाँ': 'kahan', 'कहां': 'kahan', 'यहाँ': 'yahan', 'यहां': 'yahan',
  'वहाँ': 'wahan', 'वहां': 'wahan', 'जहाँ': 'jahan', 'जहां': 'jahan',
  'कब': 'kab', 'जब': 'jab', 'तब': 'tab', 'अब': 'ab', 'अभी': 'abhi',
  'तभी': 'tabhi', 'कभी': 'kabhi', 'सभी': 'sabhi', 'सब': 'sab',
  'कोई': 'koi', 'कुछ': 'kuch', 'किसी': 'kisi',
  // Conjunctions & postpositions
  'और': 'aur', 'या': 'ya', 'पर': 'par', 'पे': 'pe', 'से': 'se', 'को': 'ko',
  'का': 'ka', 'की': 'ki', 'के': 'ke', 'ने': 'ne', 'तो': 'toh', 'भी': 'bhi',
  'ही': 'hi', 'ना': 'na', 'न': 'na', 'नहीं': 'nahi', 'नही': 'nahi', 'मत': 'mat',
  'अगर': 'agar', 'मगर': 'magar', 'लेकिन': 'lekin', 'फिर': 'phir',
  'इसलिए': 'isliye', 'ताकि': 'taaki', 'जैसे': 'jaise', 'वैसे': 'waise',
  'तक': 'tak', 'बिना': 'bina', 'साथ': 'saath', 'बाद': 'baad', 'पहले': 'pehle',
  'ऊपर': 'upar', 'नीचे': 'neeche', 'अंदर': 'andar', 'बाहर': 'bahar', 'आगे': 'aage', 'पीछे': 'peeche',
  // Common verbs & conversational words
  'कर': 'kar', 'करना': 'karna', 'करते': 'karte', 'करती': 'karti', 'करता': 'karta',
  'करो': 'karo', 'करें': 'karein', 'करेंगे': 'karenge', 'किया': 'kiya', 'किए': 'kiye',
  'होता': 'hota', 'होती': 'hoti', 'होते': 'hote', 'होना': 'hona', 'होगी': 'hogi', 'होगा': 'hoga', 'होंगे': 'honge',
  'हुआ': 'hua', 'हुई': 'hui', 'हुए': 'hue',
  'गया': 'gaya', 'गई': 'gayi', 'गये': 'gaye', 'गए': 'gaye',
  'आया': 'aaya', 'आई': 'aayi', 'आए': 'aaye', 'आना': 'aana', 'आओ': 'aao',
  'जाना': 'jaana', 'जाओ': 'jao', 'जाता': 'jaata', 'जाती': 'jaati', 'जाते': 'jaate',
  'रहा': 'raha', 'रही': 'rahi', 'रहे': 'rahe', 'रहना': 'rehna', 'रहो': 'raho',
  'सकता': 'sakta', 'सकती': 'sakti', 'सकते': 'sakte',
  'चाहिए': 'chahiye', 'चाहता': 'chahta', 'चाहती': 'chahti', 'चाहते': 'chahte',
  'देखो': 'dekho', 'देखिए': 'dekhiye', 'देखना': 'dekhna', 'देखा': 'dekha', 'देखते': 'dekhte',
  'सुनो': 'suno', 'सुनिए': 'suniye', 'सुना': 'suna', 'बोलो': 'bolo', 'बोला': 'bola',
  'बताओ': 'batao', 'बताइए': 'bataiye', 'बताया': 'bataya', 'बताना': 'batana',
  'समझ': 'samajh', 'समझा': 'samjha', 'समझो': 'samjho',
  'लगता': 'lagta', 'लगती': 'lagti', 'लगते': 'lagte', 'लगा': 'laga',
  'मिला': 'mila', 'मिली': 'mili', 'मिले': 'mile', 'मिलता': 'milta', 'मिलती': 'milti',
  'दिया': 'diya', 'दिए': 'diye', 'देना': 'dena', 'दो': 'do',
  'लिया': 'liya', 'लिए': 'liye', 'लेना': 'lena', 'लो': 'lo',
  'पता': 'pata', 'पूछा': 'poocha', 'सोचा': 'socha',
  // Adjectives & everyday creator vocabulary
  'अच्छा': 'accha', 'अच्छी': 'acchi', 'अच्छे': 'acche',
  'बहुत': 'bahut', 'बड़ा': 'bada', 'बड़ी': 'badi', 'बड़े': 'bade',
  'छोटा': 'chhota', 'छोटी': 'chhoti', 'छोटे': 'chhote',
  'नया': 'naya', 'नई': 'nayi', 'नए': 'naye', 'पुराना': 'purana',
  'सही': 'sahi', 'गलत': 'galat', 'ग़लत': 'galat', 'सच': 'sach', 'झूठ': 'jhooth',
  'पूरा': 'poora', 'पूरी': 'poori', 'पूरे': 'poore', 'आधा': 'aadha',
  'थोड़ा': 'thoda', 'थोड़ी': 'thodi', 'थोड़े': 'thode',
  'ज्यादा': 'zyada', 'ज़्यादा': 'zyada', 'कम': 'kam',
  'बिल्कुल': 'bilkul', 'बिलकुल': 'bilkul', 'सिर्फ': 'sirf', 'सिर्फ़': 'sirf',
  'जरूर': 'zaroor', 'ज़रूर': 'zaroor', 'जरूरी': 'zaroori', 'ज़रूरी': 'zaroori',
  'शायद': 'shayad', 'पक्का': 'pakka', 'असली': 'asli',
  'भाई': 'bhai', 'यार': 'yaar', 'दोस्त': 'dost', 'दोस्तों': 'doston', 'लोग': 'log', 'लोगों': 'logon',
  'बात': 'baat', 'बातें': 'baatein', 'काम': 'kaam', 'नाम': 'naam', 'चीज': 'cheez', 'चीज़': 'cheez', 'चीजें': 'cheezein',
  'पैसा': 'paisa', 'पैसे': 'paise', 'वक्त': 'waqt', 'वक़्त': 'waqt', 'समय': 'samay',
  'आज': 'aaj', 'कल': 'kal', 'दिन': 'din', 'रात': 'raat', 'साल': 'saal',
  'घर': 'ghar', 'दुनिया': 'duniya', 'जिंदगी': 'zindagi', 'ज़िंदगी': 'zindagi',
  'दिल': 'dil', 'दिमाग': 'dimaag', 'प्यार': 'pyaar', 'खुश': 'khush', 'खुशी': 'khushi',
  'शुरू': 'shuru', 'खत्म': 'khatam', 'ख़त्म': 'khatam', 'तरीका': 'tareeka', 'जगह': 'jagah',
  'वाला': 'wala', 'वाली': 'wali', 'वाले': 'wale',
  'नमस्ते': 'namaste', 'धन्यवाद': 'dhanyawad', 'शुक्रिया': 'shukriya', 'स्वागत': 'swagat',
  'पहला': 'pehla', 'पहली': 'pehli', 'दूसरा': 'doosra', 'दूसरी': 'doosri', 'एक': 'ek', 'तीनों': 'teenon',
  // Common English loanwords written in Devanagari by Whisper
  'वीडियो': 'video', 'वीडियोज': 'videos', 'चैनल': 'channel', 'सब्सक्राइब': 'subscribe',
  'लाइक': 'like', 'शेयर': 'share', 'कमेंट': 'comment', 'फॉलो': 'follow',
  'स्टूडियो': 'studio', 'कैंसर': 'cancer', 'पेशेंट्स': 'patients', 'पेशेंट': 'patient',
  'डॉक्टर': 'doctor', 'हॉस्पिटल': 'hospital', 'मोबाइल': 'mobile', 'फोन': 'phone',
  'इंस्टाग्राम': 'Instagram', 'यूट्यूब': 'YouTube', 'फेसबुक': 'Facebook', 'व्हाट्सएप': 'WhatsApp',
  'रील्स': 'Reels', 'रील': 'Reel', 'शॉर्ट्स': 'Shorts',
  'टाइम': 'time', 'प्रॉब्लम': 'problem', 'सिस्टम': 'system', 'बिजनेस': 'business',
  'ऑनलाइन': 'online', 'फ्री': 'free', 'बेस्ट': 'best', 'नंबर': 'number',
  'मुंबई': 'Mumbai', 'दिल्ली': 'Delhi', 'इंडिया': 'India', 'भारत': 'Bharat',
  'हेयर': 'hair', 'विग': 'wig', 'विग्स': 'wigs', 'कीमो': 'chemo', 'कीमोथेरेपी': 'chemotherapy',
  'ह्यूमन': 'human', 'लॉस': 'loss', 'क्वालिटी': 'quality', 'नैचुरल': 'natural',
  'टेंशन': 'tension', 'टेन्शन': 'tension', 'मीटिंग': 'meeting', 'मिटिंग': 'meeting',
  'लंच': 'lunch', 'ब्रेकफास्ट': 'breakfast', 'डिनर': 'dinner', 'कॉफी': 'coffee',
  'कन्फ्यूज': 'confuse', 'कन्फ्यूज्ड': 'confused', 'कन्फ्यूजन': 'confusion',
  'फील': 'feel', 'कॉल': 'call', 'मैसेज': 'message', 'अपडेट': 'update',
  'डाउनलोड': 'download', 'अपलोड': 'upload', 'ट्राय': 'try', 'यूज': 'use',
  'स्टार्ट': 'start', 'स्टॉप': 'stop', 'वर्क': 'work', 'ऑफिस': 'office',
  'प्रोजेक्ट': 'project', 'कंटेंट': 'content', 'क्रिएटर': 'creator',
  'एडिट': 'edit', 'एडिटिंग': 'editing', 'कैमरा': 'camera', 'ऑडियो': 'audio',
  'कंप्यूटर': 'computer', 'लैपटॉप': 'laptop', 'इंटरनेट': 'internet',
};

const VOWELS = {
  'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ee', 'उ': 'u', 'ऊ': 'oo',
  'ऋ': 'ri', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au', 'ऍ': 'e', 'ऑ': 'o',
};

const MATRAS = {
  'ा': 'aa', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo',
  'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॅ': 'e', 'ॉ': 'o',
};

const CONSONANTS = {
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'n',
  'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'n',
  'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n',
  'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
  'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm',
  'य': 'y', 'र': 'r', 'ल': 'l', 'ळ': 'l', 'व': 'v',
  'श': 'sh', 'ष': 'sh', 'स': 's', 'ह': 'h',
};

const NUKTA_CONSONANTS = {
  'क': 'q', 'ख': 'kh', 'ग': 'gh', 'ज': 'z', 'ड': 'd', 'ढ': 'rh', 'फ': 'f', 'य': 'y',
};

const PRECOMPOSED_NUKTA = {
  'क़': 'q', 'ख़': 'kh', 'ग़': 'gh', 'ज़': 'z', 'ड़': 'd', 'ढ़': 'rh', 'फ़': 'f', 'य़': 'y',
};

const DIGITS = {
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4',
  '५': '5', '६': '6', '७': '7', '८': '8', '९': '9',
};

const URDU_MAP = {
  'ا': 'a', 'آ': 'aa', 'ب': 'b', 'پ': 'p', 'ت': 't', 'ٹ': 't', 'ث': 's',
  'ج': 'j', 'چ': 'ch', 'ح': 'h', 'خ': 'kh', 'د': 'd', 'ڈ': 'd', 'ذ': 'z',
  'ر': 'r', 'ڑ': 'r', 'ز': 'z', 'ژ': 'zh', 'س': 's', 'ش': 'sh', 'ص': 's',
  'ض': 'z', 'ط': 't', 'ظ': 'z', 'ع': 'a', 'غ': 'gh', 'ف': 'f', 'ق': 'q',
  'ک': 'k', 'ك': 'k', 'گ': 'g', 'ل': 'l', 'م': 'm', 'ن': 'n', 'ں': 'n',
  'و': 'o', 'ہ': 'h', 'ھ': 'h', 'ه': 'h', 'ء': '', 'ی': 'i', 'ي': 'i', 'ے': 'e',
  '؟': '?', '،': ',', '۔': '.',
};

const HALANT = '्';
const NUKTA = '़';

function romanizeDevanagariWord(word) {
  const normalized = word.normalize('NFC');
  if (WORD_DICT[normalized]) return WORD_DICT[normalized];

  // Parse into phonetic units so we can apply accurate Hindi schwa deletion
  const chars = [...word.normalize('NFD')];
  const tokens = [];

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (DIGITS[ch]) {
      tokens.push({ kind: 'other', val: DIGITS[ch] });
      continue;
    }
    if (ch === '।' || ch === '॥') {
      tokens.push({ kind: 'other', val: '.' });
      continue;
    }
    if (VOWELS[ch]) {
      tokens.push({ kind: 'vowel', val: VOWELS[ch] });
      continue;
    }
    if (PRECOMPOSED_NUKTA[ch] || CONSONANTS[ch]) {
      let base = PRECOMPOSED_NUKTA[ch] || CONSONANTS[ch];
      if (chars[i + 1] === NUKTA) {
        base = NUKTA_CONSONANTS[ch] || base;
        i++;
      }
      // Special conjunct क्ष (ksh), त्र (tr), ज्ञ (gya)
      if (ch === 'क' && chars[i + 1] === HALANT && chars[i + 2] === 'ष') {
        base = 'ksh';
        i += 2;
      } else if (ch === 'ज' && chars[i + 1] === HALANT && chars[i + 2] === 'ञ') {
        base = 'gy';
        i += 2;
      }

      if (chars[i + 1] === HALANT) {
        i++;
        tokens.push({ kind: 'cons', base, vowel: '', conjunct: true });
      } else if (MATRAS[chars[i + 1]]) {
        const mv = MATRAS[chars[i + 1]];
        i++;
        tokens.push({ kind: 'cons', base, vowel: mv, explicitMatra: true });
      } else {
        tokens.push({ kind: 'cons', base, vowel: 'a', inherent: true });
      }
      continue;
    }
    if (ch === 'ं' || ch === 'ँ') {
      // Contextual nasal: 'm' before labial p/b/m, else 'n'
      const nextCh = chars[i + 1];
      const isLabial = nextCh === 'प' || nextCh === 'फ' || nextCh === 'ब' || nextCh === 'भ' || nextCh === 'म';
      tokens.push({ kind: 'nasal', val: isLabial ? 'm' : 'n' });
      continue;
    }
    if (ch === 'ः') {
      tokens.push({ kind: 'other', val: 'h' });
      continue;
    }
    if (MATRAS[ch]) {
      tokens.push({ kind: 'vowel', val: MATRAS[ch] });
      continue;
    }
    if (ch === HALANT || ch === NUKTA || ch === 'ऽ') continue;
    tokens.push({ kind: 'other', val: ch });
  }

  // Apply Hindi schwa deletion rules:
  // 1. Word-final inherent 'a' is dropped on multi-consonant words unless preceded by a conjunct cluster
  const consIndices = tokens.map((t, idx) => (t.kind === 'cons' ? idx : -1)).filter((idx) => idx >= 0);
  if (consIndices.length >= 2) {
    const lastIdx = tokens.length - 1;
    if (tokens[lastIdx]?.kind === 'cons' && tokens[lastIdx].inherent) {
      const prev = tokens[lastIdx - 1];
      const precededByConjunct = prev?.kind === 'cons' && prev.conjunct;
      if (!precededByConjunct && tokens[lastIdx].base !== 'y') {
        tokens[lastIdx].vowel = '';
      }
    }
  }

  // 2. Medial schwa deletion: V + C(inherent 'a') + C(with long vowel) -> drop middle inherent 'a' (e.g. samajhna, ladka)
  for (let i = 1; i < tokens.length - 1; i++) {
    const cur = tokens[i];
    const prev = tokens[i - 1];
    const next = tokens[i + 1];
    if (
      cur.kind === 'cons' &&
      cur.inherent &&
      cur.vowel === 'a' &&
      prev &&
      ((prev.kind === 'cons' && prev.vowel !== '') || prev.kind === 'vowel' || prev.kind === 'nasal') &&
      next &&
      next.kind === 'cons' &&
      next.vowel !== ''
    ) {
      cur.vowel = '';
    }
  }

  // Clean 'ee'/'oo' at end of multi-syllable words -> natural Hinglish 'i'/'u' (e.g. करती -> karti, बहुत -> bahut)
  if (consIndices.length >= 2) {
    const last = tokens[tokens.length - 1];
    if (last?.kind === 'cons' && last.explicitMatra) {
      if (last.vowel === 'ee') last.vowel = 'i';
      if (last.vowel === 'oo') last.vowel = 'u';
    }
  }

  return tokens.map((t) => (t.kind === 'cons' ? t.base + t.vowel : t.val)).join('');
}

function romanizeUrduWord(word) {
  let out = '';
  for (const ch of word) {
    if (/[\u064B-\u065F\u0670]/.test(ch)) continue; // skip harakat diacritics
    out += ch in URDU_MAP ? URDU_MAP[ch] : ch;
  }
  return out;
}

function toHinglishWord(rawWord) {
  const str = String(rawWord || '');
  if (!str) return str;
  // Preserve leading/trailing punctuation while converting core script runs
  return str
    .replace(/।/g, '.')
    .replace(/॥/g, '.')
    .replace(/[\u0900-\u097F]+/gu, (match) => romanizeDevanagariWord(match))
    .replace(/[\u0600-\u06FF]+/gu, (match) => romanizeUrduWord(match));
}

function toHinglishCues(cues) {
  let capitalizeNext = true;
  const formatWord = (raw) => {
    let w = toHinglishWord(raw);
    if (capitalizeNext && /^[a-z]/.test(w)) {
      w = w[0].toUpperCase() + w.slice(1);
      capitalizeNext = false;
    } else if (/[a-zA-Z0-9]/.test(w)) {
      capitalizeNext = false;
    }
    if (/[.!?]["'”’)]*$/.test(w)) {
      capitalizeNext = true;
    }
    return w;
  };

  return cues.map((cue) => {
    if (Array.isArray(cue.words) && cue.words.length) {
      const words = cue.words.map((w) => ({ ...w, text: formatWord(w.text) }));
      let text = words
        .map((w) => w.text)
        .join(' ')
        .replace(/\s+([.,!?;:])/g, '$1')
        .trim();
      // Some Whisper builds emit segment-level text that is more complete than
      // their token stream. Convert that too, rather than letting a raw sentence
      // leak through when individual tokens were incomplete or malformed.
      if (/[\u0900-\u097f\u0600-\u06ff]/u.test(String(cue.text || ''))) {
        text = toHinglishWord(cue.text)
          .replace(/\s+([.,!?;:])/g, '$1')
          .replace(/(^|[.!?]\s+)([a-z])/gi, (_match, lead, letter) => `${lead}${letter.toUpperCase()}`)
          .trim();
      }
      return { ...cue, text, words };
    }
    const parts = String(cue.text || '').split(/(\s+)/);
    const converted = parts.map((p) => (/^\s+$/.test(p) ? p : formatWord(p))).join('');
    return { ...cue, text: converted.replace(/\s+([.,!?;:])/g, '$1').trim() };
  });
}

module.exports = {
  toHinglishWord,
  toHinglishCues,
};
