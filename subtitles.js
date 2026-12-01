const animations = ['none', 'fade', 'pop', 'slide-up', 'slide-left', 'zoom', 'bounce', 'glow', 'typewriter', 'karaoke', 'word-by-word', 'glow-pulse', 'shake', 'zoom-in', 'glitch', 'blur-in', 'shine', 'smooth-cross', 'slide', 'flicker'];
const wordModes = ['none', 'color', 'pill', 'karaoke-dim'];
const compositions = ['custom', 'centered', 'lower-third', 'top-title', 'side-label', 'full-width', 'stacked'];
const compositionDefaults = {
  centered: { align: 'center', position: 80, horizontalPosition: 50, maxChars: 24 },
  'lower-third': { align: 'left', position: 84, horizontalPosition: 8, maxChars: 36 },
  'top-title': { align: 'center', position: 18, horizontalPosition: 50, maxChars: 32 },
  'side-label': { align: 'left', position: 68, horizontalPosition: 8, maxChars: 20 },
  'full-width': { align: 'center', position: 84, horizontalPosition: 50, maxChars: 64 },
  stacked: { align: 'center', position: 76, horizontalPosition: 50, maxChars: 15 },
  custom: {},
};

const defaultStyle = {
  font: 'Segoe UI',
  fontSize: 58,
  bold: true,
  italic: false,
  color: '#FFFFFF',
  accent: '#80D8FF',
  outlineColor: '#101218',
  outlineWidth: 2,
  outerOutlineColor: '#000000',
  outerOutlineWidth: 0,
  shadowDepth: 2.5,
  boxOpacity: 0,
  boxColor: '#10131E',
  boxRadius: 6,
  boxPadding: 12,
  glowStrength: 0,
  glowColor: '#FF49B8',
  gradient: null,
  wordMode: 'none',
  position: 80,
  horizontalPosition: 50,
  composition: 'centered',
  align: 'center',
  animation: 'fade',
  animationDuration: 260,
  uppercase: false,
  lowercase: false,
  spacing: 0,
  maxChars: 22,
  rtl: false,
  lineHeight: 1.1,
};

function isLightHex(color) {
  const h = hex(color, '#6D4AFF').slice(1);
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 165;
}

function applyCase(str, style) {
  if (style.uppercase) return String(str).toLocaleUpperCase();
  if (style.lowercase) return String(str).toLocaleLowerCase();
  return String(str);
}

const clamp = (v, lo, hi) => {
  const n = Number(v);
  return Math.max(lo, Math.min(hi, Number.isFinite(n) ? n : lo));
};

const hex = (v, fallback) => (/^#[0-9a-f]{6}$/i.test(v || '') ? v.toUpperCase() : fallback);

const assColor = (color, alpha = 0) => {
  const h = hex(color, '#FFFFFF').slice(1);
  return `&H${Math.round(clamp(alpha, 0, 255)).toString(16).padStart(2, '0')}${h.slice(4, 6)}${h.slice(2, 4)}${h.slice(0, 2)}`.toUpperCase();
};

const assBgr = (color) => {
  const h = hex(color, '#FFFFFF').slice(1);
  return `&H${h.slice(4, 6)}${h.slice(2, 4)}${h.slice(0, 2)}&`.toUpperCase();
};

// Interpolate between two hex colors by t in [0,1]
const lerpColor = (a, b, t) => {
  const ha = hex(a, '#FFFFFF').slice(1);
  const hb = hex(b, '#FFFFFF').slice(1);
  const r = Math.round(parseInt(ha.slice(0, 2), 16) + (parseInt(hb.slice(0, 2), 16) - parseInt(ha.slice(0, 2), 16)) * t);
  const g = Math.round(parseInt(ha.slice(2, 4), 16) + (parseInt(hb.slice(2, 4), 16) - parseInt(ha.slice(2, 4), 16)) * t);
  const bl = Math.round(parseInt(ha.slice(4, 6), 16) + (parseInt(hb.slice(4, 6), 16) - parseInt(ha.slice(4, 6), 16)) * t);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${bl.toString(16).padStart(2, '0')}`.toUpperCase();
};

// Spread a gradient across characters of text
const gradientText = (text, gradient) => {
  if (!Array.isArray(gradient) || gradient.length < 2) return text;
  const chars = [...text];
  const n = chars.length;
  if (!n) return text;
  return chars
    .map((ch, i) => {
      if (ch === ' ' || ch === '\\') return ch;
      const t = n > 1 ? i / (n - 1) : 0;
      const seg = t * (gradient.length - 1);
      const idx = Math.min(gradient.length - 2, Math.floor(seg));
      const localT = seg - idx;
      const c = lerpColor(gradient[idx], gradient[idx + 1], localT);
      return `{\\1c${assBgr(c)}}${ch}`;
    })
    .join('');
};

const assTime = (seconds) => {
  const cs = Math.max(0, Math.round(seconds * 100));
  return `${Math.floor(cs / 360000)}:${String(Math.floor(cs / 6000) % 60).padStart(2, '0')}:${String(Math.floor(cs / 100) % 60).padStart(2, '0')}.${String(cs % 100).padStart(2, '0')}`;
};

const safeText = (text) =>
  String(text || '')
    .replace(/\\/g, '＼')
    .replace(/[{}]/g, '')
    .replace(/\r/g, '')
    .trim();

const safeFont = (font) => String(font || 'Segoe UI').replace(/[\r\n,{}]/g, '').slice(0, 100);

function resolveFont(requested, availableFonts = []) {
  if (!availableFonts.length || availableFonts.includes(requested)) return requested;
  const fallbacks = {
    'Segoe UI': ['Arial', 'Calibri', 'Verdana'],
    'Arial Black': ['Impact', 'Segoe UI', 'Arial'],
    'Bahnschrift': ['Impact', 'Franklin Gothic Medium', 'Arial Narrow', 'Arial'],
    'Impact': ['Arial Black', 'Bahnschrift', 'Arial'],
    'Georgia': ['Cambria', 'Times New Roman', 'Palatino Linotype'],
    'Consolas': ['Courier New', 'Lucida Console'],
    'Segoe Script': ['Comic Sans MS', 'Gabriola', 'Segoe Print', 'Georgia'],
  };
  for (const candidate of fallbacks[requested] || []) {
    if (availableFonts.includes(candidate)) return candidate;
  }
  return availableFonts.includes('Segoe UI')
    ? 'Segoe UI'
    : availableFonts.includes('Arial')
      ? 'Arial'
      : availableFonts[0];
}

function normalizeStyle(raw = {}, availableFonts = []) {
  const input = raw && typeof raw === 'object' ? raw : {};
  const composition = compositions.includes(input.composition) ? input.composition : defaultStyle.composition;
  const s = {
    ...defaultStyle,
    ...(compositionDefaults[composition] || {}),
    ...input,
  };
  // Backwards compatibility: animation === 'karaoke' implies wordMode 'color' if wordMode wasn't explicitly set
  let wordMode = wordModes.includes(s.wordMode) ? s.wordMode : defaultStyle.wordMode;
  if (s.animation === 'karaoke' && !raw?.wordMode) wordMode = 'color';

  return {
    font: safeFont(resolveFont(s.font, availableFonts)),
    fontSize: clamp(s.fontSize, 18, 130),
    bold: !!s.bold,
    italic: !!s.italic,
    color: hex(s.color, defaultStyle.color),
    accent: hex(s.accent, defaultStyle.accent),
    outlineColor: hex(s.outlineColor, defaultStyle.outlineColor),
    outlineWidth: clamp(s.outlineWidth, 0, 10),
    outerOutlineColor: hex(s.outerOutlineColor, defaultStyle.outerOutlineColor),
    outerOutlineWidth: clamp(s.outerOutlineWidth, 0, 12),
    shadowDepth: clamp(s.shadowDepth, 0, 10),
    boxOpacity: clamp(s.boxOpacity, 0, 100),
    boxColor: hex(s.boxColor, defaultStyle.boxColor),
    boxRadius: clamp(s.boxRadius, 0, 40),
    boxPadding: clamp(s.boxPadding, 0, 48),
    glowStrength: clamp(s.glowStrength, 0, 12),
    glowColor: hex(s.glowColor, defaultStyle.glowColor),
    gradient: Array.isArray(s.gradient) && s.gradient.length ? s.gradient.map((c) => hex(c, defaultStyle.color)) : null,
    wordMode,
    position: clamp(s.position, 4, 96),
    horizontalPosition: clamp(
      input.horizontalPosition ?? (input.composition ? compositionDefaults[composition]?.horizontalPosition : undefined) ??
        (s.align === 'left' ? 8 : s.align === 'right' ? 92 : 50),
      2,
      98
    ),
    composition,
    align: ['left', 'center', 'right'].includes(s.align) ? s.align : 'center',
    animation: animations.includes(s.animation) ? s.animation : 'pop',
    animationDuration: clamp(s.animationDuration, 80, 1200),
    uppercase: !!s.uppercase,
    lowercase: !s.uppercase && !!s.lowercase,
    spacing: clamp(s.spacing, -2, 8),
    maxChars: clamp(s.maxChars, 10, 80),
    rtl: !!s.rtl,
    lineHeight: clamp(s.lineHeight, 0.8, 2.5),
  };
}

function normalizeCues(raw, duration = Infinity) {
  if (!Array.isArray(raw)) return [];
  const maxDur = Number.isFinite(duration) && duration > 0 ? duration : Infinity;
  return raw
    .slice(0, 20000)
    .map((cue, index) => {
      const start = clamp(cue?.start, 0, maxDur);
      const end = clamp(cue?.end, 0, maxDur);
      const text = String(cue?.text || '').slice(0, 2000).trim();
      const words = Array.isArray(cue?.words)
        ? cue.words
            .slice(0, 200)
            .map((w) => ({
              text: String(w?.text || '').slice(0, 100).trim(),
              start: Number(w?.start),
              end: Number(w?.end),
            }))
            .filter((w) => w.text && Number.isFinite(w.start) && Number.isFinite(w.end) && w.end > w.start)
        : [];
      return {
        id: String(cue?.id || index + 1).slice(0, 50),
        start,
        end,
        text,
        words,
      };
    })
    .filter((c) => c.text && c.end > c.start)
    .sort((a, b) => a.start - b.start || a.end - b.end);
}

function wrapLines(text, maxChars) {
  const paragraphs = String(text || '').replace(/\r/g, '').split('\n');
  const out = [];
  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (!words.length) continue;
    let line = '';
    for (const word of words) {
      if (line && `${line} ${word}`.length > maxChars && out.length < 3) {
        out.push(line);
        line = word;
      } else {
        line = line ? `${line} ${word}` : word;
      }
    }
    if (line) out.push(line);
  }
  return out;
}

function wrapText(text, maxChars) {
  return wrapLines(safeText(text), maxChars).join('\\N');
}

function estimateWords(cue) {
  const tokens = String(cue.text || '').trim().split(/\s+/).filter(Boolean);
  if (!tokens.length) return [];
  const totalDur = Math.max(0.1, cue.end - cue.start);
  const weights = tokens.map((w) => Math.max(1, w.length));
  const sum = weights.reduce((a, b) => a + b, 0);
  let cursor = cue.start;
  return tokens.map((text, idx) => {
    const share = (weights[idx] / sum) * totalDur;
    const start = cursor;
    const end = idx === tokens.length - 1 ? cue.end : cursor + share;
    cursor = end;
    return { text, start, end };
  });
}

// Group a flat word list into snappy, short phrases
const PHRASE_PRESETS = {
  single: { maxWords: 1, maxChars: 16, maxDur: 1.1, pauseGap: 0.14 },
  short: { maxWords: 3, maxChars: 20, maxDur: 1.75, pauseGap: 0.22 },
  medium: { maxWords: 5, maxChars: 30, maxDur: 2.6, pauseGap: 0.34 },
  classic: { maxWords: 8, maxChars: 42, maxDur: 3.8, pauseGap: 0.48 },
};

function groupWordsIntoCues(words, mode = 'short') {
  const cfg = PHRASE_PRESETS[mode] || PHRASE_PRESETS.short;
  const cues = [];
  let group = [];

  const push = () => {
    if (!group.length) return;
    const start = group[0].start;
    const end = Math.max(group[group.length - 1].end, start + 0.18);
    const text = group
      .map((w) => w.text)
      .join(' ')
      .replace(/\s+([.,!?;:।؟،])/g, '$1')
      .trim();
    if (text) {
      cues.push({
        id: String(cues.length + 1),
        start,
        end,
        text,
        words: group.map((w) => ({ ...w })),
      });
    }
    group = [];
  };

  for (let idx = 0; idx < words.length; idx++) {
    const word = words[idx];
    const next = idx < words.length - 1 ? words[idx + 1] : null;
    const current = group.map((w) => w.text).join(' ');
    const pause = group.length > 0 && word.start - group[group.length - 1].end >= cfg.pauseGap;

    // Avoid leaving a 1-word orphan right before punctuation or a natural pause
    const isClosingOrphan =
      mode !== 'single' &&
      group.length === cfg.maxWords &&
      word.text.length <= 8 &&
      (/[.!?।؟。！？,;:—–]["'”’)]*$/.test(word.text) || !next || next.start - word.end >= cfg.pauseGap);

    const tooLong =
      group.length > 0 &&
      !isClosingOrphan &&
      (group.length >= cfg.maxWords ||
        current.length + word.text.length + 1 > cfg.maxChars ||
        word.end - group[0].start > cfg.maxDur);

    if (pause || tooLong) push();
    group.push(word);

    const endsSentence = /[.!?।؟。！？]["'”’)]*$/.test(word.text);
    const endsClause = /[,;:—–]$/.test(word.text);
    if (endsSentence || (endsClause && group.length >= Math.min(2, cfg.maxWords))) {
      push();
    }
  }
  push();

  // Give ultra-brief interjections a comfortable reading hold into trailing silence without overlapping next cue
  const minHold = mode === 'single' ? 0.16 : 0.36;
  for (let i = 0; i < cues.length; i++) {
    const maxEnd = i < cues.length - 1 ? cues[i + 1].start - 0.03 : cues[i].end + 0.18;
    if (cues[i].end - cues[i].start < minHold && maxEnd > cues[i].end) {
      cues[i].end = Number(Math.min(cues[i].start + minHold, maxEnd).toFixed(3));
    }
    if (i < cues.length - 1 && cues[i].end > cues[i + 1].start) {
      cues[i].end = Math.max(cues[i].start + 0.08, Number((cues[i + 1].start - 0.01).toFixed(3)));
    }
  }
  return cues;
}

function posTag(style, width, height) {
  const x = Math.round(width * clamp(style.horizontalPosition ?? (style.align === 'left' ? 8 : style.align === 'right' ? 92 : 50), 2, 98) / 100);
  const y = Math.round((height * style.position) / 100);
  return { x, y, pos: `{\\pos(${x},${y})}` };
}

function motion(cue, style, width, height, skipFadeOut = false) {
  const ms = Math.max(100, Math.round((cue.end - cue.start) * 1000));
  const intro = Math.min(style.animationDuration || 260, Math.round(ms * 0.28));
  const outro = skipFadeOut ? 0 : Math.min(180, Math.round(ms * 0.18));
  const { x, y, pos } = posTag(style, width, height);

  switch (style.animation) {
    case 'fade':
      return `${pos}{\\fad(${intro},${outro})}`;
    case 'pop':
      return `${pos}{\\fscx78\\fscy78\\alpha&HFF&\\t(0,${intro},\\fscx100\\fscy100\\alpha&H00&)}${outro ? `{\\fad(0,${outro})}` : ''}`;
    case 'zoom':
      return `${pos}{\\fscx118\\fscy118\\alpha&HFF&\\t(0,${intro},\\fscx100\\fscy100\\alpha&H00&)}${outro ? `{\\fad(0,${outro})}` : ''}`;
    case 'bounce':
      return `${pos}{\\fscx64\\fscy64\\t(0,${Math.round(intro * 0.65)},\\fscx110\\fscy110)\\t(${Math.round(intro * 0.65)},${intro},\\fscx100\\fscy100)}${outro ? `{\\fad(0,${outro})}` : ''}`;
    case 'slide-up':
      return `{\\move(${x},${y + Math.round(height * 0.04)},${x},${y},0,${intro})\\fad(${intro},${outro})}`;
    case 'slide-left':
      return `{\\move(${x + Math.round(width * 0.04)},${y},${x},${y},0,${intro})\\fad(${intro},${outro})}`;
    case 'glow':
      return `${pos}{\\blur4\\t(0,${intro},\\blur0)\\fad(${intro},${outro})}`;
    case 'word-by-word':
      return `${pos}{\\alpha&HFF&\\t(0,${intro},\\alpha&H00&)\\fad(${intro},${outro})}`;
    case 'glow-pulse': {
      const g = Math.max(2, Math.round((style.glowStrength || 2) * 2.4 * (height / 1080) * 10) / 10);
      return `${pos}{\\blur${g}\\t(0,${intro},\\blur0)\\t(${intro},${ms},\\blur${g})\\fad(${intro},${outro})}`;
    }
    case 'shake': {
      const dx = Math.max(2, Math.round(width * 0.006));
      return `${pos}{\\t(0,${Math.round(intro * 0.2)},\\move(${x + dx},${y},${x},${y}))\\t(${Math.round(intro * 0.2)},${Math.round(intro * 0.4)},\\move(${x - dx},${y},${x},${y}))\\t(${Math.round(intro * 0.4)},${intro},\\move(${x + Math.round(dx / 2)},${y},${x},${y}))\\fad(${intro},${outro})}`;
    }
    case 'zoom-in':
      return `${pos}{\\fscx40\\fscy40\\alpha&HFF&\\t(0,${intro},\\fscx100\\fscy100\\alpha&H00&)\\fad(${intro},${outro})}`;
    case 'glitch': {
      const dx = Math.max(3, Math.round(width * 0.004));
      return `${pos}{\\fscx105\\fscy100\\frz-2\\t(0,${Math.round(intro / 2)},\\frz2\\fscx100\\fscy100)\\t(${Math.round(intro / 2)},${intro},\\frz0)\\fad(${intro},${outro})}`;
    }
    case 'blur-in':
      return `${pos}{\\blur8\\alpha&HFF&\\t(0,${intro},\\blur0\\alpha&H00&)\\fad(0,${outro})}`;
    case 'shine':
      return `${pos}{\\alpha&HFF&\\t(0,${intro},\\alpha&H00&)\\t(${intro},${ms},\\1c${assBgr(style.accent)})\\fad(0,${outro})}`;
    case 'smooth-cross':
      return `${pos}{\\fad(${Math.min(420, intro * 2)},${Math.min(360, outro * 2)})\\blur2\\t(0,${intro},\\blur0)}`;
    case 'slide':
      return `{\\move(${x},${y + Math.round(height * 0.025)},${x},${y},0,${intro})\\fad(${intro},${outro})}`;
    case 'flicker':
      return `${pos}{\\alpha&HFF&\\t(0,60,\\alpha&H00&)\\t(60,100,\\alpha&H88&)\\t(100,160,\\alpha&H00&)\\t(160,220,\\alpha&H55&)\\t(220,${intro},\\alpha&H00&)\\fad(0,${outro})}`;
    case 'typewriter': {
      const yTop = Math.max(0, Math.round(y - height * 0.25));
      const yBot = Math.min(height, Math.round(y + height * 0.25));
      const xStart = Math.round(width * 0.04);
      const xEnd = Math.round(width * 0.96);
      return `${pos}{\\clip(${xStart},${yTop},${xStart},${yBot})\\t(0,${Math.min(520, ms)},\\clip(${xStart},${yTop},${xEnd},${yBot}))}`;
    }
    default:
      return pos;
  }
}

// Build wrapped word layout so active-word events keep exact same line breaks across word transitions
function layoutCueWords(words, style) {
  const items = [];
  let lineLen = 0;
  let lineCount = 0;
  for (let i = 0; i < words.length; i++) {
    const raw = applyCase(words[i].text, style);
    const display = safeText(raw);
    if (!display) continue;
    let sep = '';
    if (items.length > 0) {
      if (lineLen + 1 + display.length > style.maxChars && lineCount < 3) {
        sep = '\\N';
        lineLen = 0;
        lineCount++;
      } else {
        sep = ' ';
        lineLen += 1;
      }
    }
    lineLen += display.length;
    items.push({ ...words[i], display, sep });
  }
  return items;
}

function buildActiveWordEvents(cue, style, width, height, scale) {
  const rawWords = cue.words?.length ? cue.words : estimateWords(cue);
  const items = layoutCueWords(rawWords, style);
  if (!items.length) return [];

  const { pos } = posTag(style, width, height);
  const baseOutline = Math.round(style.outlineWidth * scale * 10) / 10;
  const pillBorder = Math.max(Math.round(8 * scale), baseOutline + 4);
  const pillFg = isLightHex(style.accent) ? '&H121210&' : '&HFFFFFF&';
  const lines = [];

  for (let activeIdx = 0; activeIdx < items.length; activeIdx++) {
    const sliceStart = activeIdx === 0 ? cue.start : Math.max(cue.start, items[activeIdx].start);
    const sliceEnd =
      activeIdx === items.length - 1
        ? cue.end
        : Math.min(cue.end, Math.max(sliceStart + 0.04, items[activeIdx + 1].start));
    if (sliceEnd <= sliceStart + 0.01) continue;

    const prefix = activeIdx === 0 ? motion(cue, style, width, height, items.length > 1) : pos;

    const formatted = items
      .map((item, j) => {
        const isCurrent = j === activeIdx;
        const isSpokenOrCurrent = j <= activeIdx;
        if (style.wordMode === 'pill') {
          if (isCurrent) {
            return `${item.sep}{\\1c${pillFg}\\3c${assBgr(style.accent)}\\bord${pillBorder}\\fscx105\\fscy105}${item.display}{\\r}`;
          }
          return `${item.sep}${item.display}`;
        }
        if (style.wordMode === 'karaoke-dim') {
          const col = isSpokenOrCurrent ? style.accent : style.color;
          return `${item.sep}{\\1c${assBgr(col)}}${item.display}`;
        }
        // wordMode === 'color'
        if (isCurrent) {
          return `${item.sep}{\\1c${assBgr(style.accent)}\\fscx105\\fscy105}${item.display}{\\r}`;
        }
        return `${item.sep}${item.display}`;
      })
      .join('');

    if (style.glowStrength > 0) {
      const glowBlur = Math.round(style.glowStrength * 1.8 * scale * 10) / 10;
      const plainText = items.map((it) => `${it.sep}${it.display}`).join('');
      lines.push(
        `Dialogue: 0,${assTime(sliceStart)},${assTime(sliceEnd)},Glow,,0,0,0,,${pos}{\\blur${glowBlur}}${plainText}`
      );
    }
    lines.push(`Dialogue: 1,${assTime(sliceStart)},${assTime(sliceEnd)},Main,,0,0,0,,${prefix}${formatted}`);
  }
  return lines;
}

function buildAss(cues, rawStyle, dimensions = {}, fonts = []) {
  const style = normalizeStyle(rawStyle, fonts);
  const width = Math.max(320, Math.round(dimensions.width || 1920));
  const height = Math.max(240, Math.round(dimensions.height || 1080));
  const scale = height / 1080;
  const fontSize = Math.round(style.fontSize * scale);
  const outline = Math.round(style.outlineWidth * scale * 10) / 10;
  const shadow = Math.round(style.shadowDepth * scale * 10) / 10;
  const align = { left: 4, center: 5, right: 6 }[style.align] || 5;
  const box = style.boxOpacity > 0;
  const bgAlpha = Math.round(255 * (1 - style.boxOpacity / 100));

  const outlineCol = box ? assColor(style.boxColor, bgAlpha) : assColor(style.outlineColor);
  const backCol = box ? assColor(style.boxColor, bgAlpha) : assColor('#000000', 120);
  const glowBorder = Math.max(Math.round(style.glowStrength * 2.2 * scale), 4);

  const stylesBlock = [
    `Style: Main,${style.font},${fontSize},${assColor(style.color)},${assColor(style.accent)},${outlineCol},${backCol},${style.bold ? -1 : 0},${style.italic ? -1 : 0},0,0,100,100,${(style.spacing * scale).toFixed(2)},0,${box ? 3 : 1},${box ? Math.max(outline, Math.round(style.boxPadding * scale)) : outline},${box ? 0 : shadow},${align},24,24,24,1`,
    `Style: Glow,${style.font},${fontSize},${assColor(style.glowColor, 40)},${assColor(style.glowColor, 40)},${assColor(style.glowColor, 35)},&HFF000000,${style.bold ? -1 : 0},${style.italic ? -1 : 0},0,0,100,100,${(style.spacing * scale).toFixed(2)},0,1,${glowBorder},0,${align},24,24,24,1`,
  ].join('\n');

  const header = `[Script Info]
Title: Textcap
ScriptType: v4.00+
WrapStyle: 2
ScaledBorderAndShadow: yes
PlayResX: ${width}
PlayResY: ${height}
YCbCr Matrix: TV.709

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
${stylesBlock}

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;

  const events = [];
  for (const cue of normalizeCues(cues)) {
    let cueText = cue.text;
    if (style.rtl) cueText = cueText.split(/\s+/).reverse().join(' ');
    if (style.wordMode !== 'none') {
      events.push(...buildActiveWordEvents(cue, style, width, height, scale));
      continue;
    }
    let raw = applyCase(cueText, style);
    if (style.gradient) raw = gradientText(raw, style.gradient);
    const text = wrapText(raw, style.maxChars);
    const prefix = motion(cue, style, width, height);
    if (style.glowStrength > 0) {
      const { pos } = posTag(style, width, height);
      const glowBlur = Math.round(style.glowStrength * 1.8 * scale * 10) / 10;
      events.push(`Dialogue: 0,${assTime(cue.start)},${assTime(cue.end)},Glow,,0,0,0,,${pos}{\\blur${glowBlur}}${text}`);
    }
    // Outer stroke layer (double outline) on layer 0
    if (style.outerOutlineWidth > 0) {
      const outerBord = Math.round((style.outlineWidth + style.outerOutlineWidth) * scale * 10) / 10;
      events.push(`Dialogue: 0,${assTime(cue.start)},${assTime(cue.end)},Main,,0,0,0,,${prefix}{\\3c${assBgr(style.outerOutlineColor)}\\bord${outerBord}}${text}`);
    }
    events.push(`Dialogue: 1,${assTime(cue.start)},${assTime(cue.end)},Main,,0,0,0,,${prefix}${text}`);
  }

  return '\uFEFF' + header + events.join('\n') + '\n';
}

function srtTime(seconds) {
  const ms = Math.round(Math.max(0, seconds) * 1000);
  return `${String(Math.floor(ms / 3600000)).padStart(2, '0')}:${String(Math.floor(ms / 60000) % 60).padStart(2, '0')}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`;
}

function buildSrt(cues) {
  return normalizeCues(cues)
    .map((c, i) => `${i + 1}\n${srtTime(c.start)} --> ${srtTime(c.end)}\n${c.text}\n`)
    .join('\n');
}

function buildVtt(cues) {
  return 'WEBVTT\n\n' + buildSrt(cues).replace(/,(\d{3})/g, '.$1');
}

function parseTimestamp(str) {
  const m = String(str).trim().match(/^(?:(\d{1,2}):)?(\d{2}):(\d{2})[,.](\d{1,3})$/);
  if (!m) return NaN;
  const h = Number(m[1] || 0);
  const min = Number(m[2]);
  const sec = Number(m[3]);
  const ms = Number(m[4].padEnd(3, '0'));
  return h * 3600 + min * 60 + sec + ms / 1000;
}

function parseSrt(text) {
  const clean = String(text || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  return clean.split(/\n\s*\n/).flatMap((block, i) => {
    const lines = block.trim().split('\n').map((l) => l.trim()).filter(Boolean);
    if (!lines.length || /^(WEBVTT|NOTE|STYLE|REGION)\b/i.test(lines[0])) return [];
    const idx = lines.findIndex((l) => l.includes('-->'));
    if (idx < 0) return [];
    const parts = lines[idx].split('-->');
    if (parts.length < 2) return [];
    const start = parseTimestamp(parts[0].trim().split(/\s+/)[0]);
    const end = parseTimestamp(parts[1].trim().split(/\s+/)[0]);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return [];
    const body = lines
      .slice(idx + 1)
      .join('\n')
      .replace(/<\/?[^>]+>/g, '')
      .trim();
    if (!body) return [];
    return [{ id: String(i + 1), start, end, text: body, words: [] }];
  });
}

module.exports = {
  animations,
  wordModes,
  compositions,
  PHRASE_PRESETS,
  defaultStyle,
  normalizeStyle,
  normalizeCues,
  groupWordsIntoCues,
  wrapLines,
  wrapText,
  estimateWords,
  buildAss,
  buildSrt,
  buildVtt,
  parseSrt,
  posTag,
};
