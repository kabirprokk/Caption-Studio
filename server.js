const http = require('node:http');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const os = require('node:os');
const { spawn, execFileSync } = require('node:child_process');
const fontkit = require('fontkit');
const ffmpeg = require('ffmpeg-static');
const ffprobe = require('ffprobe-static').path;
const { presets: builtInPresets } = require('./presets');
const { generateLayouts, resolveLayout } = require('./ai-layout-engine');
const { toHinglishCues } = require('./hinglish');
const { resolveTranscriptionMode } = require('./transcription-mode');
const {
  animations,
  wordModes,
  PHRASE_PRESETS,
  defaultStyle,
  normalizeStyle,
  normalizeCues,
  groupWordsIntoCues,
  estimateWords,
  buildAss,
  buildSrt,
  buildVtt,
  parseSrt,
} = require('./subtitles');

const root = __dirname;
const dataDir = path.join(root, 'data', 'projects');
const templateFile = path.join(root, 'data', 'templates.json');
const publicDir = path.join(root, 'public');
const modelDir = path.join(root, 'models');
const toolsDir = path.join(root, 'tools');
const whisper =
  process.env.WHISPER_BIN ||
  path.join(toolsDir, process.platform === 'win32' ? 'whisper-cli.exe' : 'whisper-cli');
const PORT = Number(process.env.PORT || 4177);
const MAX_UPLOAD = 8 * 1024 ** 3;

const jobs = new Map();
const mediaTypes = new Set([
  '.mp4', '.mov', '.mkv', '.webm', '.avi', '.m4v',
  '.mp3', '.wav', '.flac', '.m4a', '.aac', '.ogg',
]);

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.ttc': 'font/collection',
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.mkv': 'video/x-matroska',
  '.avi': 'video/x-msvideo',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.flac': 'audio/flac',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.ogg': 'audio/ogg',
};

const MODEL_PRIORITY = [
  'large-v3-turbo-q5_0',
  'large-v3-turbo-q8_0',
  'large-v3-turbo',
  'large-v3-q5_0',
  'large-v3',
  'medium-q5_0',
  'medium',
  'small-q5_1',
  'small',
  'base-q5_1',
  'base',
  'tiny-q5_1',
  'tiny',
];

function dtwPresetFor(modelName) {
  const m = String(modelName || '').toLowerCase();
  if (m.includes('large-v3-turbo')) return 'large.v3.turbo';
  if (m.includes('large-v3')) return 'large.v3';
  if (m.includes('large-v2')) return 'large.v2';
  if (m.includes('medium.en')) return 'medium.en';
  if (m.includes('medium')) return 'medium';
  if (m.includes('small.en')) return 'small.en';
  if (m.includes('small')) return 'small';
  if (m.includes('base.en')) return 'base.en';
  if (m.includes('base')) return 'base';
  if (m.includes('tiny.en')) return 'tiny.en';
  if (m.includes('tiny')) return 'tiny';
  return null;
}

function scanFonts() {
  const dirs =
    process.platform === 'win32'
      ? [
          path.join(process.env.WINDIR || 'C:\\Windows', 'Fonts'),
          path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'Windows', 'Fonts'),
        ]
      : ['/usr/share/fonts', '/usr/local/share/fonts', path.join(os.homedir(), '.local/share/fonts')];

  const files = [];
  function walk(d) {
    if (!d || !fs.existsSync(d)) return;
    let entries;
    try {
      entries = fs.readdirSync(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const p = path.join(d, entry.name);
      if (entry.isDirectory()) walk(p);
      else if (/\.(ttf|otf|ttc)$/i.test(entry.name)) files.push(p);
    }
  }
  for (const dir of dirs) walk(dir);

  const found = new Map();
  for (const file of files) {
    try {
      const collection = fontkit.openSync(file);
      for (const face of collection.fonts || [collection]) {
        const family = face.familyName?.trim();
        if (!family || /symbol|wingding|webding|emoji|icon/i.test(family)) continue;
        const isRegular = /^regular$|^normal$|^book$/i.test((face.subfamilyName || '').trim());
        if (!found.has(family) || isRegular) found.set(family, file);
      }
    } catch {
      /* Skip unreadable font files. */
    }
  }
  return [...found.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([name, file], id) => ({ id, name, file }));
}

const fonts = scanFonts();
const fontNames = fonts.map((f) => f.name);

function loadCustomTemplates() {
  if (!fs.existsSync(templateFile)) return [];
  try {
    const raw = JSON.parse(fs.readFileSync(templateFile, 'utf8'));
    if (!Array.isArray(raw)) return [];
    const builtInIds = new Set(builtInPresets.map((p) => p.id));
    return raw
      .filter((t) => t && t.id && !builtInIds.has(t.id) && t.style)
      .map((t) => ({
        id: String(t.id),
        name: String(t.name || 'My template').slice(0, 80),
        category: 'My templates',
        description: String(t.description || 'Your custom caption style').slice(0, 160),
        style: normalizeStyle(t.style, fontNames),
        custom: true,
      }));
  } catch {
    return [];
  }
}

let customTemplates = loadCustomTemplates();
function allPresets() {
  return [
    ...builtInPresets.map((p) => ({ ...p, style: normalizeStyle(p.style, fontNames) })),
    ...customTemplates,
  ];
}
async function saveCustomTemplates() {
  await fsp.mkdir(path.dirname(templateFile), { recursive: true });
  const tmp = `${templateFile}.tmp`;
  await fsp.writeFile(tmp, JSON.stringify(customTemplates, null, 2));
  await fsp.rename(tmp, templateFile);
}

function detectGpu() {
  let gpuName = null;
  try {
    const out = execFileSync('nvidia-smi', ['--query-gpu=name', '--format=csv,noheader'], {
      timeout: 3000,
      windowsHide: true,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    if (out) gpuName = out.split(/\r?\n/)[0].trim();
  } catch {
    gpuName = null;
  }
  const hasCudaDll =
    fs.existsSync(path.join(path.dirname(whisper), 'ggml-cuda.dll')) ||
    fs.existsSync(path.join(path.dirname(whisper), 'libggml-cuda.so'));
  return { gpuName, cudaBinaryReady: hasCudaDll, gpuReady: Boolean(gpuName && hasCudaDll) };
}

function detectNvenc(gpuName) {
  if (!gpuName || !fs.existsSync(ffmpeg)) return false;
  try {
    const out = execFileSync(ffmpeg, ['-hide_banner', '-encoders'], {
      timeout: 4000,
      windowsHide: true,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return out.includes('h264_nvenc');
  } catch {
    return false;
  }
}

const hw = detectGpu();
const nvencReady = detectNvenc(hw.gpuName);

function listModels() {
  if (!fs.existsSync(modelDir)) return [];
  const names = fs
    .readdirSync(modelDir)
    .filter((n) => /^ggml-[a-z0-9._-]+\.bin$/i.test(n) && !/^ggml-silero-/i.test(n))
    .filter((n) => {
      try {
        return fs.statSync(path.join(modelDir, n)).size >= 10_000_000;
      } catch {
        return false;
      }
    })
    .map((n) => n.slice(5, -4));

  return names.sort((a, b) => {
    const ia = MODEL_PRIORITY.indexOf(a);
    const ib = MODEL_PRIORITY.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b);
  });
}

function reply(res, status, body, headers = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers,
  });
  res.end(JSON.stringify(body));
}

function fail(res, status, message) {
  reply(res, status, { error: message });
}

function projectDir(id) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error('Invalid project ID');
  return path.join(dataDir, id);
}

function statePath(id) {
  return path.join(projectDir(id), 'state.json');
}

async function stateOf(id) {
  return JSON.parse(await fsp.readFile(statePath(id), 'utf8'));
}

async function saveState(state) {
  const file = statePath(state.id);
  const tmp = `${file}.tmp`;
  await fsp.writeFile(tmp, JSON.stringify(state, null, 2));
  await fsp.rename(tmp, file);
}

async function readJson(req, limit = 10_000_000) {
  const parts = [];
  let n = 0;
  for await (const chunk of req) {
    n += chunk.length;
    if (n > limit) throw new Error('Request too large');
    parts.push(chunk);
  }
  if (!parts.length) return {};
  return JSON.parse(Buffer.concat(parts).toString('utf8'));
}

function run(cmd, args, options = {}) {
  return new Promise((resolve, reject) => {
    const proc = spawn(cmd, args, { windowsHide: true, ...options });
    if (options.job) {
      options.job.processes ||= new Set();
      options.job.processes.add(proc);
      if (options.job.cancelled) proc.kill();
    }
    let out = '';
    let err = '';
    proc.stdout?.on('data', (b) => {
      const s = b.toString();
      out += s;
      options.onOutput?.(s);
    });
    proc.stderr?.on('data', (b) => {
      const s = b.toString();
      err += s;
      options.onOutput?.(s);
    });
    proc.on('error', reject);
    proc.on('close', (code) => {
      options.job?.processes?.delete(proc);
      if (options.job?.cancelled) {
        reject(new Error('Job cancelled'));
        return;
      }
      if (code === 0) resolve({ out, err });
      else reject(new Error((err || out).slice(-1800) || `${path.basename(cmd)} exited ${code}`));
    });
  });
}

async function probe(file) {
  const { out } = await run(ffprobe, [
    '-v', 'error',
    '-show_format',
    '-show_streams',
    '-of', 'json',
    file,
  ]);
  const p = JSON.parse(out);
  const video = (p.streams || []).find((s) => s.codec_type === 'video' && s.disposition?.attached_pic !== 1);
  return {
    duration: Number(p.format?.duration || video?.duration || 0),
    width: video?.width || 1920,
    height: video?.height || 1080,
    hasVideo: !!video,
    codec: video?.codec_name || null,
  };
}

function pickModel(name) {
  const models = listModels();
  const requested = /^[a-z0-9._-]+$/i.test(name || '') ? name : models[0] || 'large-v3-turbo-q5_0';
  const file = path.join(modelDir, `ggml-${requested}.bin`);
  if (!fs.existsSync(file) || fs.statSync(file).size < 10_000_000) {
    throw new Error(`Local model "${requested}" is missing. Run setup.ps1 or select an installed model.`);
  }
  return { name: requested, file };
}

// Fast FFmpeg silence detector (~80ms) to snap front/back word boundaries out of silent regions
async function detectSilences(wavFile, duration, job) {
  try {
    const { err } = await run(ffmpeg, [
      '-hide_banner',
      '-i', wavFile,
      '-af', 'silencedetect=noise=-34dB:d=0.18',
      '-f', 'null',
      '-',
    ], { job });
    const silences = [];
    let currentStart = null;
    for (const line of err.split(/\r?\n/)) {
      const ms = line.match(/silence_start:\s*([0-9.]+)/);
      if (ms) currentStart = Number(ms[1]);
      const me = line.match(/silence_end:\s*([0-9.]+)/);
      if (me && currentStart !== null) {
        silences.push({ start: currentStart, end: Number(me[1]) });
        currentStart = null;
      }
    }
    if (currentStart !== null && duration) {
      silences.push({ start: currentStart, end: duration });
    }
    return silences;
  } catch {
    return [];
  }
}

// Acoustic DTW + Silence-Snapped Word Aligner
function parseWhisper(json, silences = [], phraseMode = 'short', maxDuration = Infinity) {
  const segments = Array.isArray(json.transcription)
    ? json.transcription
    : json.transcription?.segments || json.segments || [];

  const rawWords = [];

  for (const segment of segments) {
    const rawSeg = String(segment.text || '').trim();
    if (!rawSeg || /^\[.*\]$/.test(rawSeg)) continue;
    const segStart = Math.max(0, Number(segment.offsets?.from || 0) / 1000);
    const segEnd = Math.max(segStart + 0.2, Number(segment.offsets?.to || 0) / 1000);

    const tokens = Array.isArray(segment.tokens) ? segment.tokens : [];
    const useful = tokens.filter((t) => {
      const txt = String(t.text || '');
      return txt.trim() && !/^\[_/.test(txt) && !/^\[(?:BLANK_AUDIO|SILENCE|MUSIC|NOISE)\]$/i.test(txt.trim());
    });

    if (!useful.length) {
      const parts = rawSeg.split(/\s+/).filter(Boolean);
      const step = (segEnd - segStart) / Math.max(1, parts.length);
      parts.forEach((p, idx) => {
        rawWords.push({
          text: p,
          offStart: segStart + idx * step,
          offEnd: segStart + (idx + 1) * step,
          dtwStart: null,
          dtwEnd: null,
        });
      });
      continue;
    }

    for (const token of useful) {
      const rawText = String(token.text || '');
      const startsWithSpace = /^\s/.test(rawText);
      const trimmed = rawText.trim();
      if (!trimmed) continue;

      const isPunctOnly = /^[.,!?;:'"”’)\]}।؟،—–…]+$/u.test(trimmed);
      const dtw = Number(token.t_dtw) > 0 ? Number(token.t_dtw) / 100 : null;
      const offStart = Number.isFinite(Number(token.offsets?.from)) ? Number(token.offsets.from) / 1000 : segStart;
      const offEnd = Number.isFinite(Number(token.offsets?.to)) ? Number(token.offsets.to) / 1000 : offStart;

      // Punctuation has no spoken sound: attach text to preceding word without stretching its end time!
      if (isPunctOnly) {
        if (rawWords.length) rawWords[rawWords.length - 1].text += trimmed;
        continue;
      }

      const isSubwordContinuation =
        rawWords.length > 0 &&
        !startsWithSpace &&
        /^[\p{L}\p{M}\p{N}'’\-]+$/u.test(trimmed);

      if (isSubwordContinuation) {
        const prev = rawWords[rawWords.length - 1];
        prev.text += trimmed;
        if (dtw !== null) {
          prev.dtwEnd = Math.max(prev.dtwEnd ?? dtw, dtw);
          if (prev.dtwStart === null) prev.dtwStart = dtw;
        }
        if (offEnd > prev.offEnd) prev.offEnd = offEnd;
      } else {
        rawWords.push({
          text: trimmed,
          offStart,
          offEnd: Math.max(offStart, offEnd),
          dtwStart: dtw,
          dtwEnd: dtw,
        });
      }
    }
  }

  if (!rawWords.length) return [];

  // Convert DTW acoustic anchors + offset fallbacks into tight [start, end] per word
  const words = rawWords.map((w) => {
    const cleanLen = w.text.replace(/[^\p{L}\p{N}]/gu, '').length || 1;
    const lead = Math.min(0.22, 0.055 + cleanLen * 0.026);
    if (w.dtwStart !== null) {
      return {
        text: w.text,
        start: Math.max(0, w.dtwStart - lead),
        end: w.dtwEnd + 0.06,
        anchor: w.dtwEnd,
      };
    }
    const dur = w.offEnd > w.offStart ? Math.min(0.65, w.offEnd - w.offStart) : 0.18;
    return {
      text: w.text,
      start: Math.max(0, w.offStart),
      end: Math.max(w.offStart + 0.08, w.offStart + dur),
      anchor: w.offStart + dur,
    };
  });

  // Ensure monotonic non-overlapping boundaries and smooth handoff in continuous speech
  for (let i = 0; i < words.length; i++) {
    const cur = words[i];
    const prev = i > 0 ? words[i - 1] : null;
    const next = i < words.length - 1 ? words[i + 1] : null;

    if (prev) {
      const gap = cur.start - prev.end;
      if (gap < 0) {
        // Overlap in rapid continuous speech: split cleanly at prev.anchor
        const splitPt = Math.max(prev.start + 0.05, Math.min(cur.end - 0.05, prev.anchor));
        prev.end = splitPt;
        cur.start = splitPt;
      } else if (gap < 0.14) {
        // Tiny micro-gap inside a phrase: bridge prev.end smoothly
        prev.end = cur.start;
      }
    }

    // Snap front (start) out of any preceding detected silence interval
    for (const s of silences) {
      if (cur.start >= s.start - 0.02 && cur.start < s.end && cur.end > s.end + 0.02) {
        cur.start = Math.max(prev ? prev.end : 0, s.end - 0.025);
      }
    }

    // Snap back (end) before any detected silence interval that starts right after the spoken syllable
    const maxHold = cur.anchor + 0.14;
    cur.end = Math.min(cur.end, maxHold, maxDuration);
    if (next && cur.end > next.start) cur.end = next.start;

    for (const s of silences) {
      if (s.start > cur.start + 0.05 && s.start < cur.end && s.end - s.start >= 0.2) {
        cur.end = Math.max(cur.start + 0.08, s.start + 0.045);
      }
    }

    if (cur.end <= cur.start + 0.05) {
      cur.end = Math.min(maxDuration, cur.start + 0.12);
    }
  }

  return groupWordsIntoCues(
    words.map(({ text, start, end }) => ({
      text,
      start: Number(start.toFixed(3)),
      end: Number(end.toFixed(3)),
    })),
    phraseMode
  );
}

async function serveFile(res, file, type, range) {
  const stat = await fsp.stat(file);
  const headers = {
    'Content-Type': type,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'no-store',
  };
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (match) {
      const start = match[1] ? Number(match[1]) : Math.max(0, stat.size - Number(match[2] || 0));
      const end = match[2] && match[1] ? Math.min(stat.size - 1, Number(match[2])) : stat.size - 1;
      if (start <= end && start < stat.size) {
        res.writeHead(206, {
          ...headers,
          'Content-Range': `bytes ${start}-${end}/${stat.size}`,
          'Content-Length': end - start + 1,
        });
        fs.createReadStream(file, { start, end }).pipe(res);
        return;
      }
    }
    res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
    res.end();
    return;
  }
  res.writeHead(200, { ...headers, 'Content-Length': stat.size });
  fs.createReadStream(file).pipe(res);
}

function newJob(kind, id) {
  const job = {
    id: crypto.randomUUID(),
    kind,
    projectId: id,
    status: 'running',
    progress: 0,
    message: 'Starting',
    output: null,
    error: null,
    started: Date.now(),
    processes: new Set(),
    cancelled: false,
  };
  jobs.set(job.id, job);
  return job;
}

async function transcribe(id, body, job) {
  try {
    const t0 = Date.now();
    const state = await stateOf(id);
    const dir = projectDir(id);
    const model = pickModel(body.model);
    if (!fs.existsSync(whisper)) throw new Error('Local whisper-cli is missing. Run setup.ps1 first.');

    const wav = path.join(dir, 'speech-16k.wav');
    job.progress = 5;
    job.message = 'Extracting 16 kHz audio locally';
    await run(ffmpeg, [
      '-y', '-i', path.join(dir, state.source),
      '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', wav,
    ], { job });
    if (job.cancelled) return;
    job.progress = 12;

    const silencesPromise = detectSilences(wav, state.media.duration, job);

    const prefix = path.join(dir, 'transcription');
    const rawLang = String(body.language || 'auto').trim().toLowerCase();
    const { hinglish: wantHinglish, whisperLanguage } = resolveTranscriptionMode(rawLang, body.hinglish);
    const translateEnglish = Boolean(body.translateEnglish) && !wantHinglish;
    // Hinglish uses Hindi grammatical structure. Pin Whisper to Hindi so
    // auto-detection cannot mistake code-switched speech for English and
    // translate the entire utterance instead of transcribing it.
    let lang = whisperLanguage;
    const speed = ['fast', 'balanced', 'accurate'].includes(body.speed) ? body.speed : 'fast';
    const decodeBeam = speed === 'fast' ? 1 : speed === 'balanced' ? 3 : 5;
    const phraseMode = PHRASE_PRESETS[body.phraseLength] ? body.phraseLength : 'short';
    const defaultThreads = Math.min(12, Math.max(4, Math.floor(os.cpus().length * 0.75)));
    const threads = String(Math.max(1, Math.min(os.cpus().length, Number(body.threads) || defaultThreads)));
    let useGpu = body.useGpu !== false && hw.gpuReady;
    const dtwPreset = dtwPresetFor(model.name);

    const buildArgs = (gpuFlag, chosenLang, enableDtw) => {
      // Note: we intentionally do NOT use whisper.cpp --vad because --vad strips silence
      // without remapping token offsets, causing mid-video cutoff and drifted word timing.
      // Instead we use full-timeline Whisper + DTW acoustic token alignment + FFmpeg silence snapping.
      const a = [
        '-m', model.file,
        '-f', wav,
        '-l', chosenLang,
        '-ojf',
        '-of', prefix,
        '-sow',
        '-pp',
        '-sns',
        '-t', threads,
        '-bs', String(decodeBeam),
        '-bo', String(decodeBeam),
        '-mc', '0',
        '-tp', '0',
        '-tpi', '0.2',
      ];
      if (!gpuFlag) a.push('-ng');
      if (enableDtw && dtwPreset) {
        a.push('-nfa', '-dtw', dtwPreset);
      }
      // Hinglish is naturally code-switched. Do not force Hindi decoding or seed
      // a Hindi-only prompt: Whisper auto mode preserves English phrases more
      // reliably, and the romanizer below converts only Indic-script runs.
      const prompt = wantHinglish
        ? null
        : chosenLang === 'hi'
          ? 'यह हिंदी भाषा का ऑडियो है। हिंदी शब्द देवनागरी लिपि में लिखें।'
          : chosenLang === 'ur'
            ? 'یہ اردو زبان کی آڈیو ہے۔ اردو الفاظ اردو رسم الخط میں لکھیں۔'
            : chosenLang === 'ar'
              ? 'هذا صوت باللغة العربية. اكتب الكلمات بالخط العربي.'
              : chosenLang === 'zh'
                ? '这是中文音频。请用简体中文书写。'
                : chosenLang === 'ja'
                  ? 'これは日本語の音声です。日本語で書き起こしてください。'
                  : chosenLang === 'ko'
                    ? '이것은 한국어 오디오입니다. 한국어로 받아쓰세요.'
                    : null;
      if (prompt && !translateEnglish) {
        a.push('--prompt', prompt, '--carry-initial-prompt');
      }
      if (translateEnglish) a.push('-tr');
      return a;
    };

    // Hinglish's transcription pass itself runs with Whisper auto detection.
    // Avoid a separate detection-only inference pass for this mixed-language mode.
    if (lang === 'auto' && !wantHinglish) {
      job.message = `Detecting spoken language (${useGpu ? 'GPU' : 'CPU'})`;
      try {
        const detectArgs = ['-m', model.file, '-f', wav, '-l', 'auto', '-dl', '-t', threads];
        if (!useGpu) detectArgs.push('-ng');
        const detected = await run(whisper, detectArgs, { cwd: dir });
        const match = (detected.out + '\n' + detected.err).match(
          /(?:auto-detected language|detected language)\s*:\s*([a-z]{2,3})\b/i
        );
        if (match) lang = match[1].toLowerCase();
      } catch {
        // Proceed with auto
      }
    }

    const onOutput = (chunk) => {
      const matches = [...chunk.matchAll(/progress\s*=\s*(\d+)%/gi)];
      if (matches.length) {
        const pct = Number(matches[matches.length - 1][1]);
        if (Number.isFinite(pct)) {
          job.progress = Math.min(96, Math.max(job.progress, 15 + Math.round(pct * 0.81)));
        }
      }
    };

    const runWhisperPass = async (gpuFlag, enableDtw) => {
      const label = gpuFlag ? 'GPU · CUDA' : 'CPU';
      const runDtw = enableDtw && speed !== 'fast' && dtwPreset;
      const alignTag = runDtw ? ' · DTW Sync' : speed === 'fast' ? ' · fast decode' : '';
      const transcriptionLang = lang;
      job.message = `Transcribing ${wantHinglish ? 'mixed Hindi/English speech' : lang === 'auto' ? 'speech' : lang.toUpperCase()} (${label}${alignTag}) · ${model.name}`;
      await run(whisper, buildArgs(gpuFlag, transcriptionLang, runDtw), { cwd: dir, onOutput, job });
    };

    try {
      await runWhisperPass(useGpu, speed !== 'fast');
    } catch (firstErr) {
      if (job.cancelled) throw firstErr;
      if (useGpu) {
        useGpu = false;
        job.message = 'GPU backend error — retrying on CPU';
        await runWhisperPass(false, speed !== 'fast');
      } else {
        throw firstErr;
      }
    }

    const [parsed, silences] = await Promise.all([
      fsp.readFile(`${prefix}.json`, 'utf8').then(JSON.parse),
      silencesPromise,
    ]);
    if (job.cancelled) return;

    let cues = parseWhisper(parsed, silences, phraseMode, state.media.duration || Infinity);
    if (!cues.length) {
      throw new Error('No speech was detected in this media file.');
    }
    if (wantHinglish) cues = toHinglishCues(cues);

    const detected = /^[a-z]{2,3}$/i.test(parsed.result?.language || '')
      ? parsed.result.language.toLowerCase()
      : lang;
    const isTurboTranslate = translateEnglish && /turbo/i.test(model.name);
    const track = {
      id: crypto.randomUUID(),
      language: translateEnglish ? 'en' : wantHinglish ? 'hinglish' : detected,
      label: translateEnglish
        ? 'English translation'
        : wantHinglish
          ? 'Hinglish (Roman script)'
        : detected === 'auto'
          ? 'Original language'
          : detected.toUpperCase(),
      cues,
    };

    const transcript = cues.map((c) => c.text).join(' ');
    const needsScriptReview =
      !translateEnglish &&
      ((lang === 'hi' && /[\u0600-\u06ff]/u.test(transcript)) ||
        (lang === 'ur' && /[\u0900-\u097f]/u.test(transcript)));

    track.scriptWarning = needsScriptReview
      ? 'Some words use a different script. Review these captions before publishing.'
      : isTurboTranslate
        ? 'Whisper Turbo models are optimized for transcription; for speech-to-English translation, medium-q5_0 or large-v3-q5_0 is recommended.'
        : null;

    if (job.cancelled) return;
    job.committing = true;
    state.tracks.push(track);
    state.activeTrackId = track.id;
    state.updated = Date.now();
    await saveState(state);

    const elapsedSec = Math.max(0.1, (Date.now() - t0) / 1000);
    const speedRatio = state.media.duration ? (state.media.duration / elapsedSec).toFixed(1) : null;
    const deviceLabel = useGpu ? 'GPU' : 'CPU';
    job.status = 'done';
    job.progress = 100;
    job.message = needsScriptReview
      ? `${cues.length} captions ready in ${elapsedSec.toFixed(1)}s (${deviceLabel}) · review mixed script`
      : `${cues.length} captions ready in ${elapsedSec.toFixed(1)}s (${deviceLabel}${speedRatio ? ` · ${speedRatio}x realtime` : ''})`;
    job.output = {
      trackId: track.id,
      cues: cues.length,
      elapsedSec: Number(elapsedSec.toFixed(2)),
      device: deviceLabel,
      model: model.name,
      scriptWarning: track.scriptWarning,
    };
  } catch (error) {
    if (job.cancelled) return;
    job.status = 'error';
    job.error = error.message;
    job.message = 'Transcription failed';
  }
}

function targetDims(origW, origH, res) {
  const presets = { original: null, hd: [1920, 1080], '2k': [2560, 1440], '4k': [3840, 2160] };
  if (!presets[res]) return { w: origW, h: origH };
  const [tw, th] = presets[res];
  const scale = Math.min(tw / Math.max(1, origW), th / Math.max(1, origH));
  return { w: Math.max(2, Math.round(origW * scale / 2) * 2), h: Math.max(2, Math.round(origH * scale / 2) * 2) };
}

function buildRenderArgs({ state, source, outputPath, quality, useNvenc, targetW, targetH }) {
  const isFast = quality === 'fast';
  const isBalanced = quality === 'balanced';
  const videoCodec = useNvenc
    ? [
        '-c:v', 'h264_nvenc',
        '-preset', isFast ? 'p2' : isBalanced ? 'p4' : 'p6',
        '-rc', 'vbr',
         '-cq', isFast ? '24' : isBalanced ? '21' : '17',
        '-b:v', '0',
      ]
    : [
        '-c:v', 'libx264',
        '-preset', isFast ? 'veryfast' : isBalanced ? 'fast' : 'medium',
         '-crf', isFast ? '23' : isBalanced ? '20' : '16',
      ];

  const w = targetW || state.media.width || 1920;
  const h = targetH || state.media.height || 1080;
  const scaleFilter = `scale=${w}:${h}`;
  const commonTail = [
    ...videoCodec,
    '-pix_fmt', 'yuv420p',
    '-c:a', 'aac',
    '-b:a', '192k',
    '-movflags', '+faststart',
    '-progress', 'pipe:2',
    '-nostats',
    outputPath,
  ];

  if (state.media.hasVideo) {
    return ['-y', '-i', source, '-vf', `${scaleFilter},ass=captions.ass`, ...commonTail];
  }
  return [
    '-y',
    '-f', 'lavfi',
    '-i', `color=c=#171823:s=${w}x${h}:r=30:d=${Math.max(1, state.media.duration || 1)}`,
    '-i', source,
    '-vf', `ass=captions.ass`,
    '-map', '0:v',
    '-map', '1:a',
    '-shortest',
    ...commonTail,
  ];
}

async function runFfmpegRender(args, dir, duration, job) {
  await new Promise((resolve, reject) => {
    const proc = spawn(ffmpeg, args, { cwd: dir, windowsHide: true });
    let stderr = '';
    proc.stderr.on('data', (b) => {
      const chunk = b.toString();
      stderr = (stderr + chunk).slice(-4000);
      const m = chunk.match(/out_time_ms=(\d+)/);
      if (m && duration) {
        job.progress = Math.min(99, Math.round((Number(m[1]) / 1e6 / duration) * 100));
      }
    });
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(stderr.slice(-1700) || `FFmpeg exited ${code}`));
    });
  });
}

async function render(id, body, job) {
  try {
    const t0 = Date.now();
    const state = await stateOf(id);
    const dir = projectDir(id);
    const track = state.tracks.find((t) => t.id === (body.trackId || state.activeTrackId));
    if (!track || !track.cues.length) throw new Error('Choose a subtitle track with captions first.');

    const style = normalizeStyle(body.style || state.style, fontNames);
    const dims = targetDims(state.media.width || 1920, state.media.height || 1080, body.resolution || 'original');
    // libass PlayRes must match the exact output frame, so caption size and position
    // remain consistent in Original, 1080p, 2K, and 4K exports.
    const ass = buildAss(track.cues, style, { width: dims.w, height: dims.h }, fontNames);
    await fsp.writeFile(path.join(dir, 'captions.ass'), ass, 'utf8');

    const output = `export-${Date.now()}.mp4`;
    const outputPath = path.join(dir, output);
    const source = path.join(dir, state.source);
    const quality = ['fast', 'balanced', 'high'].includes(body.quality) ? body.quality : 'high';
    let useNvenc = body.useGpu !== false && nvencReady;

    job.message = useNvenc ? 'Rendering video with NVIDIA NVENC' : 'Rendering video with local FFmpeg';
    try {
      await runFfmpegRender(
        buildRenderArgs({ state, source, outputPath, quality, useNvenc, targetW: dims.w, targetH: dims.h }),
        dir,
        state.media.duration,
        job
      );
    } catch (err) {
      if (!useNvenc) throw err;
      useNvenc = false;
      job.progress = 0;
      job.message = 'NVENC unavailable for this stream — rendering with libx264';
      await runFfmpegRender(
        buildRenderArgs({ state, source, outputPath, quality, useNvenc: false, targetW: dims.w, targetH: dims.h }),
        dir,
        state.media.duration,
        job
      );
    }

    // Optional: "text behind subject" compositing using a segmentation sidecar
    if (body.textBehind) {
      job.progress = 95;
      job.message = 'Segmenting subject for text-behind effect (Python + rembg)';
      const subjectWebm = path.join(dir, 'subject-cutout.webm');
      const python = process.env.PYTHON_BIN || 'python';
      let segOk = false;
      try {
        await run(python, [path.join(toolsDir, 'segment_subject.py'), source, subjectWebm], { cwd: dir });
        segOk = fs.existsSync(subjectWebm);
      } catch (e) {
        job.message = `Subject segmentation unavailable (${e.message.slice(0, 120)}) — keeping standard render`;
      }
      if (segOk) {
        const behindOutput = `export-${Date.now()}-behind.mp4`;
        const behindPath = path.join(dir, behindOutput);
        job.message = 'Compositing subject over captions (text behind)';
        await run(ffmpeg, [
          '-y',
          '-i', outputPath,
          '-i', subjectWebm,
          '-filter_complex', `[1:v]scale=${dims.w}:${dims.h},format=rgba[fg];[0:v][fg]overlay=0:0:shortest=1`,
          '-c:v', useNvenc ? 'h264_nvenc' : 'libx264',
          ...(useNvenc ? ['-preset', 'p4', '-rc', 'vbr', '-cq', '21', '-b:v', '0'] : ['-preset', 'fast', '-crf', '20']),
          '-pix_fmt', 'yuv420p',
          '-c:a', 'aac', '-b:a', '192k',
          '-movflags', '+faststart',
          behindPath,
        ], { cwd: dir });
        // Replace output with composited version
        await fsp.unlink(outputPath).catch(() => {});
        await fsp.rename(behindPath, outputPath);
        // keep output filename as original
      }
    }

    state.exports.unshift({
      file: output,
      created: Date.now(),
      trackId: track.id,
      quality,
      resolution: body.resolution || 'original',
      encoder: useNvenc ? 'h264_nvenc' : 'libx264',
      style,
    });
    state.updated = Date.now();
    await saveState(state);

    const elapsedSec = Math.max(0.1, (Date.now() - t0) / 1000);
    job.status = 'done';
    job.progress = 100;
    job.message = `Export ready in ${elapsedSec.toFixed(1)}s (${useNvenc ? 'NVENC GPU' : 'CPU'})`;
    job.output = {
      url: `/api/projects/${id}/files/${output}`,
      file: output,
      encoder: useNvenc ? 'h264_nvenc' : 'libx264',
      elapsedSec: Number(elapsedSec.toFixed(2)),
    };
  } catch (error) {
    job.status = 'error';
    job.error = error.message;
    job.message = 'Export failed';
  }
}

function safeDownloadName(name, suffix, ext) {
  const base =
    String(name || 'subtitles')
      .replace(/\.[^.]+$/, '')
      .replace(/[^a-z0-9._-]+/gi, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'subtitles';
  const tag = String(suffix || '').replace(/[^a-z0-9_-]+/gi, '').slice(0, 16);
  return `${base}${tag ? `-${tag}` : ''}.${ext}`;
}

async function handle(req, res) {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  const p = url.pathname;

  try {
    if (p === '/api/ai/layouts' && req.method === 'POST') {
      const body = await readJson(req, 8192);
      const generated = generateLayouts(body);
      const designs = generated.designs.map((design) => ({
        id: design.id,
        name: design.name,
        description: design.description,
        layout: design.layout,
        mood: design.mood,
        format: design.format,
        ...(body.includeStyles === true ? { style: normalizeStyle(design.style, fontNames) } : {}),
      }));
      reply(res, 200, { version: 1, mood: generated.mood, format: generated.format, designs });
      return;
    }

    if (p === '/api/ai/layouts/resolve' && req.method === 'POST') {
      const body = await readJson(req, 8192);
      const design = resolveLayout(body);
      if (!design) return fail(res, 404, 'Layout choice expired or does not match this brief. Generate a fresh set.');
      reply(res, 200, {
        version: 1,
        id: design.id,
        name: design.name,
        description: design.description,
        layout: design.layout,
        style: normalizeStyle(design.style, fontNames),
      });
      return;
    }

    if (p === '/api/templates' && req.method === 'POST') {
      const body = await readJson(req);
      const template = {
        id: crypto.randomUUID(),
        name: String(body.name || 'My template').trim().slice(0, 80) || 'My template',
        category: 'My templates',
        description: String(body.description || 'Your custom caption style').slice(0, 160),
        style: normalizeStyle(body.style, fontNames),
        custom: true,
      };
      customTemplates.push(template);
      await saveCustomTemplates();
      reply(res, 201, template);
      return;
    }

    const templateDelete = p.match(/^\/api\/templates\/([0-9a-f-]{36})$/i);
    if (templateDelete && req.method === 'DELETE') {
      const tid = templateDelete[1];
      const before = customTemplates.length;
      customTemplates = customTemplates.filter((t) => t.id !== tid);
      if (customTemplates.length === before) return fail(res, 404, 'Custom template not found');
      await saveCustomTemplates();
      reply(res, 200, { ok: true, id: tid });
      return;
    }

    if (p === '/api/config' && req.method === 'GET') {
      const models = listModels();
      let textBehindReady = false;
      try {
        const { out } = await run(process.env.PYTHON_BIN || 'python', ['-c', 'import rembg, cv2; print("ok")'], { timeout: 5000 });
        textBehindReady = out.includes('ok');
      } catch { textBehindReady = false; }
      reply(res, 200, {
        presets: allPresets(),
        fonts: fonts.map((f) => ({ id: f.id, name: f.name })),
        animations,
        wordModes,
        defaultStyle: normalizeStyle(defaultStyle, fontNames),
        models,
        defaultModel: models[0] || null,
        whisperReady: fs.existsSync(whisper),
        ffmpegReady: fs.existsSync(ffmpeg),
        gpuReady: hw.gpuReady,
        gpuName: hw.gpuName,
        dtwReady: true,
        nvencReady,
        textBehindReady,
        cpuThreads: os.cpus().length,
      });
      return;
    }

    if (p.startsWith('/api/fonts/') && req.method === 'GET') {
      const f = fonts.find((x) => x.id === Number(p.split('/').pop()));
      if (!f) return fail(res, 404, 'Font not found');
      await serveFile(
        res,
        f.file,
        mime[path.extname(f.file).toLowerCase()] || 'application/octet-stream',
        req.headers.range
      );
      return;
    }

    if (p === '/api/projects' && req.method === 'GET') {
      await fsp.mkdir(dataDir, { recursive: true });
      const list = [];
      for (const id of await fsp.readdir(dataDir)) {
        try {
          const s = await stateOf(id);
          list.push({
            id,
            name: s.name,
            created: s.created,
            updated: s.updated || s.created,
            duration: s.media.duration,
            width: s.media.width,
            height: s.media.height,
            hasVideo: s.media.hasVideo,
            tracks: s.tracks.length,
            exportsCount: Array.isArray(s.exports) ? s.exports.length : 0,
          });
        } catch {
          /* Ignore non-project directories. */
        }
      }
      reply(res, 200, list.sort((a, b) => (b.updated || b.created) - (a.updated || a.created)));
      return;
    }

    if (p === '/api/projects' && req.method === 'POST') {
      const filename = decodeURIComponent(req.headers['x-file-name'] || 'video.mp4');
      const ext = path.extname(filename).toLowerCase();
      if (!mediaTypes.has(ext)) return fail(res, 415, 'Choose a supported video or audio file.');
      if (Number(req.headers['content-length'] || 0) > MAX_UPLOAD) {
        return fail(res, 413, 'File exceeds 8 GB.');
      }
      const id = crypto.randomUUID();
      const dir = projectDir(id);
      const source = `source${ext}`;
      await fsp.mkdir(dir, { recursive: true });
      let bytes = 0;
      try {
        await new Promise((resolve, reject) => {
          const dest = fs.createWriteStream(path.join(dir, source));
          req.on('data', (b) => {
            bytes += b.length;
            if (bytes > MAX_UPLOAD) req.destroy(new Error('File exceeds 8 GB'));
          });
          req.on('error', reject);
          dest.on('error', reject);
          dest.on('finish', resolve);
          req.pipe(dest);
        });
        if (bytes < 100) throw new Error('File is empty or invalid.');
        const media = await probe(path.join(dir, source));
        const now = Date.now();
        const firstPreset = builtInPresets[0];
        const state = {
          id,
          name: path.basename(filename).slice(0, 150),
          source,
          media,
          created: now,
          updated: now,
          style: normalizeStyle(firstPreset ? firstPreset.style : defaultStyle, fontNames),
          presetId: firstPreset ? firstPreset.id : null,
          tracks: [],
          activeTrackId: null,
          exports: [],
        };
        await saveState(state);
        reply(res, 201, state);
      } catch (uploadErr) {
        await fsp.rm(dir, { recursive: true, force: true }).catch(() => {});
        throw uploadErr;
      }
      return;
    }

    const projectMatch = p.match(/^\/api\/projects\/([0-9a-f-]{36})(?:\/(.*))?$/i);
    if (projectMatch) {
      const [, id, tail = ''] = projectMatch;
      if (!tail && req.method === 'GET') {
        reply(res, 200, await stateOf(id));
        return;
      }
      if (!tail && req.method === 'DELETE') {
        const dir = projectDir(id);
        if (!fs.existsSync(dir)) return fail(res, 404, 'Project not found');
        await fsp.rm(dir, { recursive: true, force: true });
        reply(res, 200, { ok: true, id });
        return;
      }
      if (!tail && req.method === 'PUT') {
        const old = await stateOf(id);
        const incoming = await readJson(req);
        const tracks = Array.isArray(incoming.tracks)
          ? incoming.tracks.slice(0, 30).map((t) => ({
              id: String(t.id || crypto.randomUUID()).slice(0, 50),
              language: String(t.language || 'und').slice(0, 15),
              label: String(t.label || 'Subtitles').slice(0, 80),
              scriptWarning: t.scriptWarning || null,
              cues: normalizeCues(t.cues, old.media.duration || Infinity),
            }))
          : old.tracks;
        const presetId =
          'presetId' in incoming
            ? incoming.presetId
              ? String(incoming.presetId).slice(0, 80)
              : null
            : old.presetId;
        const activeTrackId =
          'activeTrackId' in incoming
            ? incoming.activeTrackId
              ? String(incoming.activeTrackId).slice(0, 50)
              : null
            : old.activeTrackId;
        const name =
          typeof incoming.name === 'string' && incoming.name.trim()
            ? incoming.name.trim().slice(0, 150)
            : old.name;
        const state = {
          ...old,
          name,
          updated: Date.now(),
          style: normalizeStyle(incoming.style || old.style, fontNames),
          presetId,
          tracks,
          activeTrackId,
        };
        await saveState(state);
        reply(res, 200, state);
        return;
      }
      if (tail === 'transcribe' && req.method === 'POST') {
        const body = await readJson(req);
        const job = newJob('transcribe', id);
        reply(res, 202, job);
        void transcribe(id, body, job);
        return;
      }
      if (tail === 'regroup' && req.method === 'POST') {
        const body = await readJson(req);
        const state = await stateOf(id);
        const track = state.tracks.find((t) => t.id === (body.trackId || state.activeTrackId));
        if (!track || !track.cues.length) throw new Error('No subtitle track to regroup.');
        const mode = PHRASE_PRESETS[body.phraseLength] ? body.phraseLength : 'short';
        const flatWords = track.cues.flatMap((cue) =>
          cue.words?.length ? cue.words : estimateWords(cue)
        );
        track.cues = normalizeCues(groupWordsIntoCues(flatWords, mode), state.media.duration || Infinity);
        state.updated = Date.now();
        await saveState(state);
        reply(res, 200, state);
        return;
      }
      if (tail === 'render' && req.method === 'POST') {
        const body = await readJson(req);
        const job = newJob('render', id);
        reply(res, 202, job);
        void render(id, body, job);
        return;
      }
      if (tail === 'import' && req.method === 'POST') {
        const body = await readJson(req);
        const state = await stateOf(id);
        const cues = normalizeCues(parseSrt(String(body.text || '')), state.media.duration || Infinity);
        if (!cues.length) throw new Error('No valid SRT or WebVTT cues found.');
        const track = {
          id: crypto.randomUUID(),
          language: String(body.language || 'und').slice(0, 15),
          label: String(body.label || 'Imported subtitles').slice(0, 80),
          cues,
        };
        state.tracks.push(track);
        state.activeTrackId = track.id;
        state.updated = Date.now();
        await saveState(state);
        reply(res, 201, state);
        return;
      }
      if (tail.startsWith('export/') && req.method === 'GET') {
        const format = tail.split('/')[1];
        const state = await stateOf(id);
        const track = state.tracks.find(
          (t) => t.id === (url.searchParams.get('track') || state.activeTrackId)
        );
        if (!track) return fail(res, 404, 'Subtitle track not found');
        const output =
          format === 'srt'
            ? buildSrt(track.cues)
            : format === 'vtt'
              ? buildVtt(track.cues)
              : format === 'ass'
                ? buildAss(track.cues, state.style, state.media, fontNames)
                : null;
        if (output === null) return fail(res, 400, 'Unknown subtitle format');
        const downloadName = safeDownloadName(state.name, track.language, format);
        res.writeHead(200, {
          'Content-Type': 'text/plain; charset=utf-8',
          'Content-Disposition': `attachment; filename="${downloadName}"`,
        });
        res.end(output);
        return;
      }
      if (tail === 'media' && req.method === 'GET') {
        const s = await stateOf(id);
        await serveFile(
          res,
          path.join(projectDir(id), s.source),
          mime[path.extname(s.source).toLowerCase()] || 'application/octet-stream',
          req.headers.range
        );
        return;
      }
      if (tail.startsWith('files/') && req.method === 'GET') {
        const file = path.basename(tail.slice(6));
        const s = await stateOf(id);
        if (!s.exports.some((x) => x.file === file)) return fail(res, 404, 'Export not found');
        await serveFile(res, path.join(projectDir(id), file), 'video/mp4', req.headers.range);
        return;
      }
    }

    const jobMatch = p.match(/^\/api\/jobs\/([0-9a-f-]{36})(\/cancel)?$/i);
    if (jobMatch && req.method === 'POST' && jobMatch[2] === '/cancel') {
      const job = jobs.get(jobMatch[1]);
      if (!job) return fail(res, 404, 'Job not found');
      if (job.kind !== 'transcribe') return fail(res, 409, 'Only auto-subtitle jobs can be cancelled here.');
      if (job.status !== 'running') return fail(res, 409, 'This job has already finished.');
      if (job.committing) return fail(res, 409, 'Subtitles are being saved and can no longer be cancelled.');
      job.cancelled = true;
      job.status = 'cancelled';
      job.message = 'Auto subtitles cancelled';
      for (const proc of job.processes || []) {
        try { proc.kill(); } catch {}
      }
      return reply(res, 200, { id: job.id, status: job.status, message: job.message });
    }
    if (jobMatch && req.method === 'GET' && !jobMatch[2]) {
      const job = jobs.get(jobMatch[1]);
      if (!job) return fail(res, 404, 'Job not found');
      const { processes, ...publicJob } = job;
      return reply(res, 200, publicJob);
    }

    if (req.method === 'GET') {
      const target = path.resolve(publicDir, '.' + (p === '/' ? '/index.html' : p));
      if (!target.startsWith(publicDir + path.sep) && target !== path.join(publicDir, 'index.html')) {
        return fail(res, 403, 'Forbidden');
      }
      await serveFile(res, target, mime[path.extname(target).toLowerCase()] || 'application/octet-stream');
      return;
    }

    fail(res, 404, 'Not found');
  } catch (error) {
    fail(res, error.code === 'ENOENT' ? 404 : 400, error.message || 'Unknown error');
  }
}

fs.mkdirSync(dataDir, { recursive: true });
const server = http.createServer(handle);
server.listen(PORT, '127.0.0.1', () => {
  const models = listModels();
  console.log(`Textcap: http://127.0.0.1:${PORT}`);
  console.log(
    `${allPresets().length} presets (${builtInPresets.length} studio templates + ${customTemplates.length} custom) · ${fonts.length} OS fonts`
  );
  console.log(
    `Whisper: ${fs.existsSync(whisper) ? 'ready' : 'missing'} · GPU: ${hw.gpuReady ? hw.gpuName : 'CPU mode'} · Sync: DTW + SilenceSnap · NVENC: ${nvencReady ? 'ready' : 'libx264'} · Models: ${models.join(', ') || 'none'}`
  );
});
