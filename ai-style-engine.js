'use strict';

const { animations, wordModes, defaultStyle, normalizeStyle } = require('./subtitles');
const { compositions } = require('./subtitles');

const fields = Object.freeze({
  font: { type: 'string', maxLength: 100, description: 'Installed font name; unavailable fonts safely fall back.' },
  fontSize: { type: 'number', min: 18, max: 130, unit: 'px' },
  bold: { type: 'boolean' },
  italic: { type: 'boolean' },
  color: { type: 'hex-color' },
  accent: { type: 'hex-color' },
  outlineColor: { type: 'hex-color' },
  outlineWidth: { type: 'number', min: 0, max: 10 },
  outerOutlineColor: { type: 'hex-color' },
  outerOutlineWidth: { type: 'number', min: 0, max: 12 },
  shadowDepth: { type: 'number', min: 0, max: 10 },
  boxOpacity: { type: 'number', min: 0, max: 100, unit: '%' },
  boxColor: { type: 'hex-color' },
  boxPadding: { type: 'number', min: 0, max: 48, unit: 'px', description: 'Caption card interior padding.' },
  glowStrength: { type: 'number', min: 0, max: 12 },
  glowColor: { type: 'hex-color' },
  gradient: { type: ['null', 'array'], items: 'hex-color', minItems: 2, maxItems: 5 },
  wordMode: { type: 'enum', values: wordModes },
  position: { type: 'number', min: 15, max: 94, unit: '% from top' },
  horizontalPosition: { type: 'number', min: 4, max: 96, unit: '% from left' },
  composition: { type: 'enum', values: compositions, description: 'Semantic layout; provides defaults for alignment, position and line width.' },
  align: { type: 'enum', values: ['left', 'center', 'right'] },
  animation: { type: 'enum', values: animations },
  animationDuration: { type: 'number', min: 80, max: 1200, unit: 'ms' },
  uppercase: { type: 'boolean' },
  lowercase: { type: 'boolean' },
  spacing: { type: 'number', min: -2, max: 8, unit: 'px' },
  maxChars: { type: 'number', min: 10, max: 80, description: 'Line wrapping target, not a hard text limit.' },
  rtl: { type: 'boolean' },
});

function getStyleContract() {
  return {
    version: 1,
    purpose: 'Create Textcap-native subtitle looks. This is a style renderer contract, not a prompt-to-image or video model.',
    output: {
      name: 'Short, descriptive style name',
      description: 'One-sentence creative intent',
      style: 'Object containing only the style fields below',
    },
    fields,
    defaults: Object.fromEntries(Object.keys(fields).map((key) => [key, defaultStyle[key]])),
    enums: { animations, wordModes, compositions, align: ['left', 'center', 'right'] },
    limits: {
      requestBytes: 8192,
      gradientStops: '2–5 valid #RRGGBB colors, or null',
      unknownFields: 'Dropped with a warning',
      invalidValues: 'Clamped or replaced with safe defaults',
      previewOnly: ['boxRadius', 'lineHeight'],
      fonts: 'Any installed font name; missing fonts fall back safely.',
    },
    workflow: [
      'Read the brief and source format.',
      'Design semantic composition, exact X/Y anchor, line wrapping, typography, contrast, word emphasis and motion as one coherent system.',
      'Return JSON only using the output shape; do not include invented renderer keys.',
      'POST the result to /api/ai/style/validate, then save the returned style through /api/templates.',
    ],
  };
}

function validateAiStyle(input = {}, fontNames = []) {
  const raw = input.style && typeof input.style === 'object' && !Array.isArray(input.style)
    ? input.style
    : null;
  if (!raw) throw new TypeError('Expected a JSON object with a style object.');

  const allowed = new Set(Object.keys(fields));
  const unknownFields = Object.keys(raw).filter((key) => !allowed.has(key));
  const source = { ...raw };
  const warnings = [];
  if (unknownFields.length) warnings.push(`Ignored unsupported fields: ${unknownFields.join(', ')}`);
  for (const [key, value] of Object.entries(source)) {
    const field = fields[key];
    if (!field) continue;
    if (field.type === 'number' && typeof value === 'number' && (value < field.min || value > field.max)) {
      warnings.push(`${key} was clamped to ${field.min}–${field.max}.`);
    } else if (field.type === 'enum' && !field.values.includes(value)) {
      warnings.push(`${key} was not supported; the renderer default was used.`);
    } else if (field.type === 'hex-color' && (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value))) {
      warnings.push(`${key} was not a valid #RRGGBB color; the renderer default was used.`);
    }
  }

  if (source.gradient != null && (!Array.isArray(source.gradient) || source.gradient.length < 2)) {
    source.gradient = null;
    warnings.push('Gradient needs 2–5 colors; disabled the invalid gradient.');
  } else if (Array.isArray(source.gradient) && source.gradient.length > 5) {
    source.gradient = source.gradient.slice(0, 5);
    warnings.push('Gradient was limited to 5 color stops.');
  }

  const style = normalizeStyle(source, fontNames);
  if (fontNames.length && source.font && !fontNames.includes(source.font)) {
    warnings.push(`Font "${String(source.font).slice(0, 80)}" is not installed; using "${style.font}".`);
  }
  return {
    version: 1,
    name: String(input.name || 'AI-created style').trim().slice(0, 80) || 'AI-created style',
    description: String(input.description || 'AI-created caption style').trim().slice(0, 160),
    style,
    warnings,
  };
}

module.exports = { getStyleContract, validateAiStyle, fields };
