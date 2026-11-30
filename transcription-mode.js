'use strict';

function resolveTranscriptionMode(language, legacyHinglish = false) {
  const requested = String(language || 'auto').trim().toLowerCase();
  const hinglish = requested === 'hinglish' || requested === 'hi-latn' || Boolean(legacyHinglish);
  const whisperLanguage = hinglish
    ? 'hi'
    : /^[a-z]{2,3}$/i.test(requested)
      ? requested
      : 'auto';
  return { hinglish, whisperLanguage };
}

module.exports = { resolveTranscriptionMode };
