const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');
const ffmpeg = require('ffmpeg-static');
const ffprobe = require('ffprobe-static').path;

const { presets } = require('./presets');
const subtitles = require('./subtitles');
const { getStyleContract, validateAiStyle } = require('./ai-style-engine');
const { toHinglishCues } = require('./hinglish');
const { resolveTranscriptionMode } = require('./transcription-mode');
const { bounds, split, layoutLanes } = require('./public/timeline');

function runCmd(cmd, args, options = {}) {
  return new Promise((resolve, reject) => {
    const proc = spawn(cmd, args, { windowsHide: true, ...options });
    let out = '';
    let err = '';
    proc.stdout?.on('data', (b) => (out += b.toString()));
    proc.stderr?.on('data', (b) => (err += b.toString()));
    proc.on('error', reject);
    proc.on('close', (code) => (code === 0 ? resolve({ out, err }) : reject(new Error(err || out || `Exit ${code}`))));
  });
}

async function runUnitTests() {
  assert.deepEqual(resolveTranscriptionMode('hinglish'), { hinglish: true, whisperLanguage: 'hi' }, 'Hinglish must not use auto mode that can translate the utterance into English');
  assert.deepEqual(resolveTranscriptionMode('en'), { hinglish: false, whisperLanguage: 'en' });
  assert.deepEqual(resolveTranscriptionMode('auto'), { hinglish: false, whisperLanguage: 'auto' });
  const romanized = toHinglishCues([{ start: 0, end: 1, text: 'नमस्ते दोस्तों' }]);
  assert.match(romanized[0].text, /Namaste/i, 'Hinglish captions should be romanized');
  const sentenceCues = toHinglishCues([{
    start: 0,
    end: 2,
    text: 'नमस्ते दोस्तों, आज हम इस वीडियो में बात करेंगे।',
    words: [
      { text: 'नमस्ते', start: 0, end: 0.4 },
      { text: 'दोस्तों,', start: 0.4, end: 0.8 },
      { text: 'आज', start: 0.8, end: 1.1 },
      { text: 'हम', start: 1.1, end: 1.3 },
      { text: 'वीडियो', start: 1.3, end: 1.7 },
    ],
  }]);
  assert.equal(sentenceCues[0].text, 'Namaste doston, aaj hum is video mein baat karenge.');
  assert.doesNotMatch(sentenceCues[0].text, /[\u0900-\u097f\u0600-\u06ff]/u, 'No Indic-script words should leak into a Hinglish cue');
  assert.equal(sentenceCues[0].words.length, 5, 'Word timing should survive cue-level script conversion');
  const mixedCue = toHinglishCues([{
    text: 'नमस्ते John, आज meeting बहुत important है।',
    words: [{ text: 'नमस्ते' }, { text: 'John,' }, { text: 'आज' }, { text: 'meeting' }, { text: 'important' }, { text: 'है।' }],
  }])[0];
  assert.equal(mixedCue.text, 'Namaste John, aaj meeting bahut important hai.');
  assert.doesNotMatch(mixedCue.text, /[\u0900-\u097f\u0600-\u06ff]/u);
  assert.equal(
    toHinglishCues([{ text: 'टेंशन मत लो, मैं आ रहा हूँ।' }])[0].text,
    'Tension mat lo, main aa raha hoon.',
    'Hindi grammar should be romanized, not translated',
  );
  assert.equal(
    toHinglishCues([{ text: 'मीटिंग के बाद लंच करते हैं।' }])[0].text,
    'Meeting ke baad lunch karte hain.',
    'Common English loanwords in Devanagari should use their English spelling',
  );
  const spokenEnglish = 'Meeting ke baad lunch karte hain. Please send the update.';
  assert.equal(toHinglishCues([{ text: spokenEnglish }])[0].text, spokenEnglish, 'Spoken English wording should be preserved exactly');
  // The built-in style gallery is intentionally empty; users only see looks
  // they create or import from another AI.
  assert.equal(presets.length, 0, 'No bundled caption styles should ship');
  const contract = getStyleContract();
  for (const field of ['composition', 'font', 'fontSize', 'color', 'gradient', 'animation', 'animationDuration', 'wordMode', 'horizontalPosition', 'position', 'boxPadding']) {
    assert.ok(contract.fields[field], `AI style contract is missing advanced field ${field}`);
  }
  assert.ok(contract.enums.animations.length >= 20, 'AI should have a broad supported animation vocabulary');
  assert.ok(contract.enums.compositions.length >= 6, 'AI should be able to express distinct composition families');
  const aiStyle = validateAiStyle({
    name: 'AI Editorial',
    description: 'Test generated look',
    style: {
      composition: 'lower-third',
      animation: 'glitch',
      animationDuration: 800,
      horizontalPosition: 8,
      fontSize: 200,
      boxPadding: 24,
      gradient: ['#000000', '#222222', '#444444', '#666666', '#888888', '#AAAAAA'],
      madeUpRendererTag: 'unsafe',
    },
  });
  assert.equal(aiStyle.style.composition, 'lower-third');
  assert.equal(aiStyle.style.align, 'left');
  assert.equal(aiStyle.style.position, 84);
  assert.equal(aiStyle.style.fontSize, 130);
  assert.equal(aiStyle.style.animation, 'glitch');
  assert.equal(aiStyle.style.animationDuration, 800);
  assert.equal(aiStyle.style.gradient.length, 5);
  assert.ok(aiStyle.warnings.length >= 2, 'Validator should explain normalized or ignored AI output');
  assert.equal(aiStyle.style.horizontalPosition, 8);
  const styleContract = getStyleContract();
  assert.ok(!styleContract.fields.boxRadius, 'AI contract should not promise preview-only rounded-card rendering');
  assert.deepEqual(
    (({ align, position, horizontalPosition, maxChars }) => ({ align, position, horizontalPosition, maxChars }))(subtitles.normalizeStyle({ composition: 'top-title' })),
    { align: 'center', position: 18, horizontalPosition: 50, maxChars: 32 },
    'Semantic compositions should provide functional position and line-width defaults',
  );
  const placedStyle = subtitles.normalizeStyle({ horizontalPosition: 2, position: 4 });
  assert.deepEqual(subtitles.posTag(placedStyle, 1920, 1080), { x: 38, y: 43, pos: '{\\pos(38,43)}' }, 'Horizontal and vertical placement should both reach exported subtitle positioning');
  const clampedPlacement = subtitles.normalizeStyle({ horizontalPosition: -100, position: 200 });
  assert.equal(clampedPlacement.horizontalPosition, 2);
  assert.equal(clampedPlacement.position, 96);
  for (const animation of ['glitch', 'blur-in', 'shine', 'smooth-cross', 'slide', 'flicker']) {
    const ass = subtitles.buildAss(
      [{ id: animation, start: 0, end: 1.2, text: 'A motion sample', words: [] }],
      { ...subtitles.defaultStyle, animation, wordMode: 'none', accent: '#47D8FF' },
      { width: 1920, height: 1080 }
    );
    assert.match(ass, /Dialogue: 1,/, `Expected subtitle event for ${animation}`);
  }

  // 2. Subtitles: SRT + WebVTT parsing
  const vtt = '\uFEFFWEBVTT\n\nNOTE ignore this\n\n00:01.500 --> 00:04.250 align:middle\n<i>Hello</i> world\n\n00:05.000 --> 00:07.100\nSecond line';
  const parsed = subtitles.parseSrt(vtt);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].start, 1.5);
  assert.equal(parsed[0].end, 4.25);
  assert.equal(parsed[0].text, 'Hello world');

  // 3. Subtitles: Active word modes (color, pill) + Neon Glow layer + uppercase + wrapping
  const ass = subtitles.buildAss(
    [{ id: '1', start: 0.5, end: 2.5, text: 'just like this right now', words: [] }],
    { wordMode: 'pill', glowStrength: 6, glowColor: '#FF49B8', uppercase: true, maxChars: 14, align: 'center', accent: '#6D4AFF' },
    { width: 1080, height: 1920 }
  );
  assert.match(ass, /Style: Glow,/, 'Expected Glow style definition');
  assert.match(ass, /Dialogue: 0,.*,Glow,/, 'Expected Layer 0 Glow event');
  assert.match(ass, /Dialogue: 1,.*,Main,.*\\3c&HFF4A6D&.*JUST/, 'Expected Layer 1 active-word pill event');
  assert.match(ass, /\\N/, 'Expected short-line wrapping');
  const ass2k = subtitles.buildAss(
    [{ id: '2k', start: 0, end: 1, text: 'Sharp at two thousand pixels', words: [] }],
    subtitles.defaultStyle,
    { width: 2560, height: 1440 }
  );
  assert.match(ass2k, /PlayResX: 2560\r?\nPlayResY: 1440/, 'Expected 2K captions to use the 2K subtitle canvas');

  // 4. Short phrase grouping
  const grouped = subtitles.groupWordsIntoCues(
    [
      { text: 'One', start: 0.1, end: 0.3 },
      { text: 'two', start: 0.3, end: 0.5 },
      { text: 'three', start: 0.5, end: 0.7 },
      { text: 'four', start: 0.7, end: 0.9 },
      { text: 'five', start: 0.9, end: 1.1 },
    ],
    'short'
  );
  assert.equal(grouped.length, 2, 'Expected 5 words to split into 2 short cues (3 + 2)');

  // 5. Timeline math & 150-caption collision sweep
  assert.deepEqual(bounds({ start: 2, end: 4 }, -9, null, 8), { start: 0, end: 2 });
  assert.deepEqual(bounds({ start: 2, end: 4 }, 20, null, 8), { start: 6, end: 8 });
  const parts = split({ id: 'a', start: 0, end: 6, text: 'one two three four five six', words: [] }, 3);
  assert.equal(parts[0].text, 'one two three');
  assert.equal(parts[1].text, 'four five six');

  let seed = 37;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const width of [250, 900, 9000]) {
    const many = Array.from({ length: 150 }, (_, i) => {
      const start = rand() * 59;
      return { id: String(i), start, end: Math.min(60, start + 0.05 + rand() * 5) };
    });
    const layout = layoutLanes(many, 60, width);
    for (const a of layout.items) {
      for (const b of layout.items) {
        if (a.id !== b.id && a.row === b.row) {
          assert.ok(a.left + a.width + 5.999 <= b.left || b.left + b.width + 5.999 <= a.left);
        }
      }
    }
  }
  console.log('PASS [unit]: Hinglish romanization, empty preset gallery, AI style contract/import, motion renderer, timeline');
}

async function generateSpeechSampleVideo(tmpDir) {
  const wav = path.join(tmpDir, 'speech.wav');
  const mp4 = path.join(tmpDir, 'sample-speech.mp4');
  const psScript = `
    Add-Type -AssemblyName System.Speech;
    $synth = New-Object System.Speech.Synthesis.SpeechSynthesizer;
    $synth.SetOutputToWaveFile('${wav.replace(/'/g, "''")}');
    $synth.Speak('Welcome to Textcap. Short captions with frame accurate timing.');
    $synth.Dispose();
  `;
  await runCmd('powershell.exe', ['-NoProfile', '-Command', psScript]);
  await runCmd(ffmpeg, [
    '-y',
    '-f', 'lavfi', '-i', 'testsrc=size=1280x720:rate=30',
    '-i', wav,
    '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '128k',
    '-shortest',
    mp4,
  ]);
  return mp4;
}

async function waitForJob(base, jobId) {
  for (let i = 0; i < 240; i++) {
    const r = await fetch(`${base}/api/jobs/${jobId}`);
    const j = await r.json();
    if (j.status === 'done') return j;
    if (j.status === 'error') throw new Error(`Job ${j.kind} failed: ${j.error}`);
    await new Promise((res) => setTimeout(res, 350));
  }
  throw new Error('Timed out waiting for job');
}

async function runIntegrationTests() {
  const port = 4199;
  const base = `http://127.0.0.1:${port}`;
  const server = spawn(process.execPath, [path.join(__dirname, 'server.js')], {
    env: { ...process.env, PORT: String(port) },
    windowsHide: true,
  });

  const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'textcap-test-'));
  let createdProjectId = null;

  try {
    for (let i = 0; i < 40; i++) {
      try {
        const res = await fetch(`${base}/api/config`);
        if (res.ok) break;
      } catch {}
      await new Promise((r) => setTimeout(r, 200));
    }

    const cfg = await (await fetch(`${base}/api/config`)).json();
    assert.ok(cfg.presets.every((preset) => preset.custom), 'No bundled templates should appear in the style gallery');
    assert.equal(cfg.dtwReady, true);
    console.log(`PASS [config]: ${cfg.presets.length} user templates · DTW Sync ready · GPU=${cfg.gpuName}`);
    const contractResponse = await fetch(`${base}/api/ai/style-contract`);
    assert.equal(contractResponse.status, 200);
    const remoteContract = await contractResponse.json();
    assert.ok(remoteContract.fields.composition && remoteContract.fields.animation && remoteContract.fields.font);
    const validatedResponse = await fetch(`${base}/api/ai/style/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'AI import test',
        style: { composition: 'lower-third', animation: 'slide-left', horizontalPosition: 7, fontSize: 250, unknownTag: 'drop' },
      }),
    });
    assert.equal(validatedResponse.status, 200);
    const validatedStyle = await validatedResponse.json();
    assert.equal(validatedStyle.style.fontSize, 130);
    assert.equal(validatedStyle.style.align, 'left');
    assert.ok(validatedStyle.warnings.length);
    console.log('PASS [ai-style-contract]: advanced schema + safe AI style validation');

    const mp4Path = await generateSpeechSampleVideo(tmpDir);
    const proj = await (
      await fetch(`${base}/api/projects`, {
        method: 'POST',
        headers: { 'X-File-Name': 'dtw-sync-test.mp4', 'Content-Type': 'application/octet-stream' },
        body: await fsp.readFile(mp4Path),
      })
    ).json();
    createdProjectId = proj.id;

    const trStart = await (
      await fetch(`${base}/api/projects/${proj.id}/transcribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'large-v3-turbo-q5_0', language: 'en', phraseLength: 'short', useGpu: true }),
      })
    ).json();
    const trDone = await waitForJob(base, trStart.id);
    const updated = await (await fetch(`${base}/api/projects/${proj.id}`)).json();
    const cues = updated.tracks[0].cues;
    assert.ok(cues.length >= 3, `Expected short 2-3 word cues, got ${cues.length}`);
    for (const c of cues) {
      assert.ok(c.text.split(/\s+/).length <= 4, `Cue too long: "${c.text}"`);
    }
    console.log(`PASS [dtw-short-cues]: ${trDone.message} -> ${cues.map((c) => `[${c.start.toFixed(2)}-${c.end.toFixed(2)} "${c.text}"]`).join(' ')}`);

    // Test 1-click Regroup endpoint (single-word mode)
    const regrouped = await (
      await fetch(`${base}/api/projects/${proj.id}/regroup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trackId: updated.tracks[0].id, phraseLength: 'single' }),
      })
    ).json();
    assert.ok(regrouped.tracks[0].cues.length >= 8, 'Expected single-word cues after regroup');
    console.log(`PASS [regroup]: 1-click resized into ${regrouped.tracks[0].cues.length} single-word cues`);

    // Render a word pill + glow style independently of the smaller unique-layout gallery
    const badgeStyle = { ...subtitles.defaultStyle, wordMode: 'pill', glowStrength: 4 };
    const renderStart = await (
      await fetch(`${base}/api/projects/${proj.id}/render`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trackId: updated.tracks[0].id, quality: 'fast', useGpu: true, style: badgeStyle }),
      })
    ).json();
    const renderDone = await waitForJob(base, renderStart.id);
    const renderedMp4 = await fetch(`${base}${renderDone.output.url}`);
    assert.equal(renderedMp4.status, 200);
    console.log(`PASS [render]: ${renderDone.message}`);
  } finally {
    if (createdProjectId) {
      await fetch(`${base}/api/projects/${createdProjectId}`, { method: 'DELETE' }).catch(() => {});
    }
    server.kill();
    await fsp.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}

(async () => {
  await runUnitTests();
  if (!process.argv.includes('--unit-only')) await runIntegrationTests();
  console.log('\nALL TESTS PASSED!');
})().catch((err) => {
  console.error('\nTEST FAILED:', err);
  process.exit(1);
});
