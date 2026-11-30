'use strict';

const MOODS = new Set(['auto', 'clean', 'editorial', 'cinematic', 'energetic', 'neon', 'playful', 'retro', 'educational']);
const FORMATS = new Set(['portrait', 'landscape', 'square']);
const layoutIntents = [
  { layout: 'top-kicker', pattern: /\b(top|upper|headline|header)\b/i },
  { layout: 'editorial-ribbon', pattern: /\b(lower.?third|ribbon|left.?aligned|side.?lower)\b/i },
  { layout: 'quote-slice', pattern: /\b(quote|asymmetric|off.?center|editorial)\b/i },
  { layout: 'quiet-minimal', pattern: /\b(minimal|subtle|understated|quiet|simple)\b/i },
  { layout: 'micro-caption', pattern: /\b(small|tiny|micro|unobtrusive|discreet)\b/i },
  { layout: 'vertical-stack', pattern: /\b(vertical|stacked|narrow|tall)\b/i },
  { layout: 'typewriter-card', pattern: /\b(typewriter|typed|terminal|monospace)\b/i },
  { layout: 'neon-halo', pattern: /\b(neon|glow|luminous|cyber)\b/i },
  { layout: 'paper-note', pattern: /\b(paper|note|warm card|cream card)\b/i },
  { layout: 'cinema-banner', pattern: /\b(banner|subtitle bar|full.?width|cinema strip)\b/i },
  { layout: 'highlight-pill', pattern: /\b(pill|rounded highlight|word pill)\b/i },
  { layout: 'word-punch', pattern: /\b(word.?by.?word|one word|punchy|kinetic)\b/i },
  { layout: 'highlight-slab', pattern: /\b(slab|block|bold card|color block)\b/i },
  { layout: 'cinema-title', pattern: /\b(serif|elegant|luxury|cinematic title)\b/i },
  { layout: 'broadcast-strip', pattern: /\b(broadcast|news|ticker)\b/i },
  { layout: 'side-label', pattern: /\b(side label|label|left side)\b/i },
  { layout: 'script-note', pattern: /\b(script|handwritten|personal)\b/i },
  { layout: 'soft-focus', pattern: /\b(soft.?focus|dreamy|gentle)\b/i },
  { layout: 'impact-outline', pattern: /\b(impact|outline|double stroke)\b/i },
  { layout: 'split-accent', pattern: /\b(split|two.?line|two line)\b/i },
];

const palettes = {
  clean: { ink: '#FFFFFF', accent: '#70DCC4', paper: '#171A20', card: '#E8EEF6', glow: '#70DCC4', outline: '#101218' },
  editorial: { ink: '#FFF8EE', accent: '#D9B879', paper: '#241A1D', card: '#EFE3CF', glow: '#D9B879', outline: '#211719' },
  cinematic: { ink: '#FFF4D8', accent: '#F5AE54', paper: '#211A18', card: '#F2D6AF', glow: '#F5AE54', outline: '#191412' },
  energetic: { ink: '#FFFFFF', accent: '#D7F64A', paper: '#171B17', card: '#E2F84D', glow: '#D7F64A', outline: '#10140D' },
  neon: { ink: '#F1FCFF', accent: '#40E9FF', paper: '#111926', card: '#B7F7FF', glow: '#40E9FF', outline: '#09111D' },
  playful: { ink: '#FFFFFF', accent: '#FF70A6', paper: '#25162A', card: '#FFD3E2', glow: '#8B70FF', outline: '#18121D' },
  retro: { ink: '#FFF0D0', accent: '#FF8A42', paper: '#2A1C18', card: '#F4D49A', glow: '#F8C94B', outline: '#19110D' },
  educational: { ink: '#FFFFFF', accent: '#61A9FF', paper: '#121B29', card: '#B7D7FF', glow: '#61A9FF', outline: '#0C111A' },
};

const layouts = [
  {
    id: 'word-punch', name: 'Word Punch', fit: ['energetic', 'playful', 'neon'],
    description: 'Centered, one-word-at-a-time emphasis with a fast entrance.',
    style: { font: 'Arial Black', fontSize: 68, bold: true, outlineWidth: 4, shadowDepth: 3, wordMode: 'color', animation: 'pop', position: 78, maxChars: 18, uppercase: true },
  },
  {
    id: 'highlight-pill', name: 'Highlight Pill', fit: ['clean', 'playful', 'educational'],
    description: 'Readable phrase with the active spoken word set in a compact color pill.',
    style: { font: 'Segoe UI', fontSize: 57, bold: true, outlineWidth: 1, shadowDepth: 2, wordMode: 'pill', animation: 'fade', position: 80, maxChars: 22 },
  },
  {
    id: 'editorial-ribbon', name: 'Editorial Ribbon', fit: ['editorial', 'cinematic', 'retro'],
    description: 'Left-aligned lower third in a translucent ribbon.',
    style: { font: 'Georgia', fontSize: 48, bold: false, italic: false, boxOpacity: 84, boxRadius: 6, wordMode: 'color', animation: 'slide-left', position: 83, align: 'left', maxChars: 36 },
  },
  {
    id: 'top-kicker', name: 'Top Kicker', fit: ['editorial', 'educational', 'clean'],
    description: 'Compact uppercase headline near the top edge, leaving the subject clear.',
    style: { font: 'Bahnschrift', fontSize: 45, bold: true, spacing: 1.2, outlineWidth: 2, wordMode: 'none', animation: 'smooth-cross', position: 15, maxChars: 30, uppercase: true },
  },
  {
    id: 'cinema-title', name: 'Cinema Title', fit: ['cinematic', 'editorial', 'retro'],
    description: 'Elegant serif phrase with generous spacing and a soft cinematic entrance.',
    style: { font: 'Bodoni MT', fontSize: 61, bold: false, italic: true, spacing: 0.7, shadowDepth: 2, wordMode: 'none', animation: 'fade', position: 79, maxChars: 28 },
  },
  {
    id: 'impact-outline', name: 'Impact Outline', fit: ['energetic', 'neon', 'retro'],
    description: 'Tall stacked headline with a strong double outline.',
    style: { font: 'Impact', fontSize: 75, bold: false, outlineWidth: 4, outerOutlineWidth: 3, shadowDepth: 2, wordMode: 'color', animation: 'bounce', position: 76, maxChars: 15, uppercase: true },
  },
  {
    id: 'neon-halo', name: 'Neon Halo', fit: ['neon', 'energetic', 'playful'],
    description: 'Unboxed luminous type with a pulsing neon halo.',
    style: { font: 'Arial Black', fontSize: 60, bold: true, outlineWidth: 1, glowStrength: 7, wordMode: 'none', animation: 'glow-pulse', position: 79, maxChars: 23 },
  },
  {
    id: 'paper-note', name: 'Paper Note', fit: ['playful', 'retro', 'educational'],
    description: 'Ink-dark lettering on a warm, solid paper caption card.',
    style: { font: 'Georgia', fontSize: 52, bold: true, boxOpacity: 96, boxRadius: 8, wordMode: 'none', animation: 'slide-up', position: 78, maxChars: 25 },
  },
  {
    id: 'typewriter-card', name: 'Typewriter Card', fit: ['educational', 'editorial', 'retro'],
    description: 'Monospaced text revealed character-by-character inside a quiet dark card.',
    style: { font: 'Consolas', fontSize: 48, bold: false, boxOpacity: 80, boxRadius: 4, wordMode: 'none', animation: 'typewriter', position: 82, maxChars: 34 },
  },
  {
    id: 'cinema-banner', name: 'Cinema Banner', fit: ['cinematic', 'clean', 'editorial'],
    description: 'Centered subtitle in a full, dark headline strip with restrained contrast.',
    style: { font: 'Segoe UI', fontSize: 52, bold: true, boxOpacity: 90, boxRadius: 4, wordMode: 'karaoke-dim', animation: 'smooth-cross', position: 82, maxChars: 32 },
  },
  {
    id: 'split-accent', name: 'Split Accent', fit: ['playful', 'neon', 'energetic'],
    description: 'Two-line display with a bold active-word accent and crisp outline.',
    style: { font: 'Arial Black', fontSize: 64, bold: true, outlineWidth: 3, shadowDepth: 2, wordMode: 'karaoke-dim', animation: 'glitch', position: 77, maxChars: 16, uppercase: true },
  },
  {
    id: 'quiet-minimal', name: 'Quiet Minimal', fit: ['clean', 'editorial', 'educational'],
    description: 'Light, unboxed text with a soft shadow and no word-by-word effects.',
    style: { font: 'Segoe UI', fontSize: 50, bold: false, shadowDepth: 3, wordMode: 'none', animation: 'blur-in', position: 84, maxChars: 34 },
  },
  {
    id: 'vertical-stack', name: 'Vertical Stack', fit: ['energetic', 'neon', 'retro'],
    description: 'Tall, tightly wrapped display words anchored to one side.',
    style: { font: 'Impact', fontSize: 68, bold: false, outlineWidth: 4, outerOutlineWidth: 2, wordMode: 'color', animation: 'glitch', position: 31, align: 'left', maxChars: 12, uppercase: true },
  },
  {
    id: 'broadcast-strip', name: 'Broadcast Strip', fit: ['educational', 'cinematic', 'clean'],
    description: 'Broadcast-style caption bar with a bright active-word treatment.',
    style: { font: 'Franklin Gothic Medium', fontSize: 48, bold: true, boxOpacity: 94, boxRadius: 3, wordMode: 'karaoke-dim', animation: 'slide-up', position: 86, maxChars: 36 },
  },
  {
    id: 'quote-slice', name: 'Quote Slice', fit: ['editorial', 'cinematic', 'retro'],
    description: 'Asymmetric serif quote with a gentle shadow and no caption box.',
    style: { font: 'Georgia', fontSize: 54, bold: false, italic: true, shadowDepth: 3, wordMode: 'none', animation: 'smooth-cross', position: 72, align: 'left', maxChars: 32 },
  },
  {
    id: 'script-note', name: 'Script Note', fit: ['playful', 'editorial', 'retro'],
    description: 'Expressive script lettering for personal, intimate voiceovers.',
    style: { font: 'Segoe Script', fontSize: 52, bold: false, italic: true, glowStrength: 1, wordMode: 'none', animation: 'fade', position: 79, maxChars: 27 },
  },
  {
    id: 'highlight-slab', name: 'Highlight Slab', fit: ['playful', 'energetic', 'educational'],
    description: 'A high-contrast color slab with dark, compact display lettering.',
    style: { font: 'Arial Black', fontSize: 53, bold: true, boxOpacity: 96, boxRadius: 5, wordMode: 'none', animation: 'pop', position: 80, maxChars: 24, uppercase: true },
  },
  {
    id: 'micro-caption', name: 'Micro Caption', fit: ['clean', 'cinematic', 'editorial'],
    description: 'Small, calm, lower-safe captions that keep the frame unobstructed.',
    style: { font: 'Segoe UI', fontSize: 40, bold: false, outlineWidth: 1, shadowDepth: 3, wordMode: 'none', animation: 'fade', position: 90, maxChars: 42 },
  },
  {
    id: 'side-label', name: 'Side Label', fit: ['educational', 'neon', 'clean'],
    description: 'A left-anchored label with concise line breaks and a clear accent.',
    style: { font: 'Bahnschrift', fontSize: 49, bold: true, boxOpacity: 74, boxRadius: 4, wordMode: 'color', animation: 'slide-left', position: 68, align: 'left', maxChars: 20 },
  },
  {
    id: 'soft-focus', name: 'Soft Focus', fit: ['cinematic', 'playful', 'editorial'],
    description: 'Centered soft-focus lettering that resolves cleanly into view.',
    style: { font: 'Segoe UI', fontSize: 58, bold: false, italic: true, glowStrength: 2, shadowDepth: 1, wordMode: 'none', animation: 'blur-in', position: 80, maxChars: 26 },
  },
];

function hashSeed(text) {
  let h = 2166136261;
  for (const ch of String(text)) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function layoutSignature(style = {}) {
  const position = Number(style.position || 80);
  const placement = position < 25 ? 'top' : position < 45 ? 'upper' : position >= 86 ? 'bottom' : 'lower';
  const boxed = Number(style.boxOpacity || 0) > 0;
  const boxShape = !boxed ? 'none' : Number(style.boxRadius ?? 6) >= 8 ? 'pill' : 'card';
  const maxChars = Number(style.maxChars || 22);
  const lineShape = maxChars < 16 ? 'narrow' : maxChars >= 32 ? 'wide' : 'regular';
  return JSON.stringify([style.align || 'center', placement, boxShape, lineShape]);
}

function inferMood(brief, requested) {
  if (MOODS.has(requested) && requested !== 'auto') return requested;
  const text = String(brief || '').toLowerCase();
  if (/luxury|elegant|editorial|fashion|beauty|premium|serif/.test(text)) return 'editorial';
  if (/cinema|movie|dramatic|documentary|film|story/.test(text)) return 'cinematic';
  if (/neon|cyber|tech|sci.?fi|glow|electric/.test(text)) return 'neon';
  if (/retro|vintage|nostalgic|old.?school/.test(text)) return 'retro';
  if (/learn|lesson|tutorial|explain|education|how.?to/.test(text)) return 'educational';
  if (/fun|cute|playful|comedy|meme/.test(text)) return 'playful';
  if (/hype|fast|bold|sport|energy|punchy|viral/.test(text)) return 'energetic';
  return 'clean';
}

function intentScore(layoutId, brief) {
  let score = 0;
  for (const intent of layoutIntents) {
    if (intent.layout === layoutId && intent.pattern.test(brief)) score += 3;
  }
  if (layoutId === 'top-kicker' && /\b(top|upper)\b/i.test(brief)) score += 3;
  if (layoutId === 'editorial-ribbon' && /\blower.?third\b/i.test(brief)) score += 3;
  if (/\b(face|faces|don't cover|do not cover|keep clear|safe area)\b/i.test(brief) &&
      ['top-kicker', 'micro-caption', 'quiet-minimal', 'side-label'].includes(layoutId)) score += 1;
  return score;
}

function generateLayouts(input = {}) {
  const brief = String(input.brief || input.b || '').trim().slice(0, 240);
  const mood = inferMood(brief, String(input.mood || input.m || 'auto').toLowerCase());
  const requestedFormat = input.format || input.f;
  const format = FORMATS.has(requestedFormat) ? requestedFormat : 'portrait';
  const requestedCount = input.count ?? input.n;
  const count = Math.max(1, Math.min(6, Math.floor(Number(requestedCount) || 4)));
  const seedHint = input.seed || input.k || '';
  const seed = hashSeed(`${mood}|${format}|${brief}|${seedHint}`);
  const palette = palettes[mood] || palettes.clean;
  const ranked = layouts
    .map((layout, index) => ({
      layout,
      index,
      intent: intentScore(layout.id, brief),
      score: hashSeed(`${seed}:${layout.id}`),
    }))
    .sort((a, b) => {
      if (a.intent !== b.intent) return b.intent - a.intent;
      const af = a.layout.fit.includes(mood) ? 0 : 1;
      const bf = b.layout.fit.includes(mood) ? 0 : 1;
      return af - bf || a.score - b.score;
    });
  const chosen = [];
  const signatures = new Set();
  for (const { layout } of ranked) {
    const vertical = format === 'portrait';
    const style = {
      font: 'Segoe UI', fontSize: 58, bold: true, italic: false,
      color: palette.ink, accent: palette.accent, outlineColor: palette.outline,
      outlineWidth: 2, outerOutlineColor: palette.outline, outerOutlineWidth: 0,
      shadowDepth: 2, boxOpacity: 0, boxColor: palette.paper, boxRadius: 6,
      glowStrength: 0, glowColor: palette.glow, gradient: null,
      wordMode: 'none', position: vertical ? 80 : 84, align: 'center',
      animation: 'fade', uppercase: false, lowercase: false, spacing: 0,
      maxChars: format === 'portrait' ? 22 : 34, rtl: false, lineHeight: 1.1,
      ...layout.style,
    };
    if (layout.id === 'paper-note') {
      style.boxColor = palette.card;
      style.color = '#252019';
    } else if (layout.id === 'highlight-slab') {
      style.boxColor = palette.accent;
      style.color = palette.outline;
    }
    const signature = layoutSignature(style);
    if (signatures.has(signature)) continue;
    signatures.add(signature);
    const moodLabel = mood.charAt(0).toUpperCase() + mood.slice(1);
    chosen.push({
      id: `ai-${layout.id}-${seed.toString(36)}`,
      name: `${moodLabel} · ${layout.name}`,
      category: 'AI Design',
      description: layout.description,
      layout: layout.id,
      mood,
      format,
      style,
    });
    if (chosen.length >= count) break;
  }
  return { mood, format, designs: chosen };
}

function resolveLayout(input = {}) {
  const id = String(input.id || '');
  const result = generateLayouts({ ...input, count: 6 });
  return result.designs.find((design) => design.id === id) || null;
}

module.exports = { generateLayouts, resolveLayout, layoutSignature, intentScore, MOODS, FORMATS };
