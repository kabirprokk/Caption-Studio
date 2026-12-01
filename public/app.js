const $ = (id) => document.getElementById(id);

const app = {
  config: null,
  project: null,
  category: 'All',
  activePanel: 'edit',
  templateMode: false,
  saveTimer: null,
  savePromise: null,
  revision: 0,
  savedRevision: 0,
  activeCue: null,
  lastCue: null,
  jobTimer: null,
  jobId: null,
  jobKind: null,
  loadedFonts: new Set(),
};
let presetHoverTimer = null;

const ICONS = {
  play: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>',
  pause: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>',
  volume: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"/><path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.364 18.364a9 9 0 0 0 0-12.728"/></svg>',
  muted: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"/><line x1="22" x2="16" y1="9" y2="15"/><line x1="16" x2="22" y1="9" y2="15"/></svg>',
};

const MODEL_LABELS = {
  'large-v3-turbo-q5_0': 'Flagship · Large-v3-Turbo Q5 (10x faster, best multilingual)',
  'large-v3-turbo-q8_0': 'Ultra · Large-v3-Turbo Q8 (near lossless)',
  'large-v3-turbo': 'Full · Large-v3-Turbo F16',
  'large-v3-q5_0': 'Max Accuracy + Translate · Large-v3 Q5',
  'large-v3': 'Max Accuracy + Translate · Large-v3 F16',
  'medium-q5_0': 'Balanced + Translate · Medium Q5',
  'medium': 'Medium F16',
  'small-q5_1': 'Fast · Small Q5',
  'small': 'Small F16',
  'base-q5_1': 'Light · Base Q5',
  'base': 'Light · Base',
  'tiny-q5_1': 'Instant · Tiny Q5',
  'tiny': 'Instant · Tiny',
};

const languageCodes = [
  'auto','af','am','ar','as','az','ba','be','bg','bn','bo','br','bs','ca','cs','cy','da','de','el','en',
  'es','et','eu','fa','fi','fo','fr','gl','gu','ha','haw','he','hi','hr','ht','hu','hy','id','is','it',
  'ja','jw','ka','kk','km','kn','ko','la','lb','ln','lo','lt','lv','mg','mi','mk','ml','mn','mr','ms',
  'mt','my','ne','nl','nn','no','oc','pa','pl','ps','pt','ro','ru','sa','sd','si','sk','sl','sn','so',
  'sq','sr','su','sv','sw','ta','te','tg','th','tk','tl','tr','tt','uk','ur','uz','vi','yi','yo','yue','zh',
];
const displayNames = new Intl.DisplayNames([navigator.language || 'en'], { type: 'language' });

function notify(message, error = false) {
  const t = $('toast');
  t.textContent = message;
  t.classList.toggle('error', error);
  t.classList.add('visible');
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.remove('visible'), 4500);
}

async function api(url, options = {}) {
  let r;
  try {
    r = await fetch(url, options);
  } catch (error) {
    if (error instanceof TypeError || /failed to fetch|networkerror/i.test(error.message || '')) {
      throw new Error("Textcap's local service isn't running. Double-click start.bat, then refresh this page.");
    }
    throw error;
  }
  const text = await r.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  if (!r.ok) throw new Error(data?.error || `Request failed (${r.status})`);
  return data;
}

const json = (body) => ({
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

const esc = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const clock = (seconds) => {
  const n = Math.max(0, Math.floor(Number(seconds) || 0));
  const h = Math.floor(n / 3600);
  const m = Math.floor(n / 60) % 60;
  const s = n % 60;
  return h > 0
    ? `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

const editTime = (seconds) =>
  `${Math.floor(Math.max(0, seconds) / 60).toString().padStart(2, '0')}:${(Math.max(0, seconds) % 60).toFixed(2).padStart(5, '0')}`;

function parseTime(value) {
  const p = String(value).trim().split(':');
  const n = p.reduce((a, v) => a * 60 + Number(v), 0);
  return Number.isFinite(n) ? Math.max(0, n) : 0;
}

function activeTrack() {
  return app.project?.tracks.find((t) => t.id === app.project.activeTrackId) || null;
}

function syncPlayMuteIcons() {
  const v = $('video');
  $('playButton').innerHTML = v.paused ? ICONS.play : ICONS.pause;
  $('muteButton').innerHTML = v.muted ? ICONS.muted : ICONS.volume;
}

async function ensureFontLoaded(name) {
  if (!name || app.loadedFonts.has(name) || !app.config?.fonts) return;
  const f = app.config.fonts.find((x) => x.name === name);
  if (!f) return;
  app.loadedFonts.add(name);
  try {
    const face = new FontFace(name, `url("/api/fonts/${f.id}")`);
    await face.load();
    document.fonts.add(face);
  } catch {
    /* Fallback to OS font resolution */
  }
}

function fitVideo() {
  const area = $('previewArea');
  const shell = $('videoShell');
  const media = app.project?.media;
  if (!media || !area || !shell) return;
  const css = getComputedStyle(area);
  const w = Math.max(1, area.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight));
  const h = Math.max(1, area.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom));
  const ratio = media.hasVideo ? (media.width || 1920) / (media.height || 1080) : 16 / 9;
  const width = Math.max(1, Math.min(w, h * ratio));
  shell.style.width = `${width}px`;
  shell.style.height = `${width / ratio}px`;
}

let timelineEditor;
function renderTimeline() {
  const host = $('visualTimeline');
  if (!host) return;
  if (!timelineEditor) timelineEditor = new TimelineEditor(host);
  const track = activeTrack();
  timelineEditor.update({
    key: `${app.project?.id}:${track?.id}`,
    duration: app.project?.media.duration || 1,
    cues: track?.cues || [],
    activeId: app.activeCue,
    time: $('video').currentTime || 0,
    onPause: () => $('video').pause(),
    onSeek: (time) => {
      $('video').currentTime = time;
      $('currentTime').textContent = clock(time);
      drawCaption();
    },
    onSelect: (id) => {
      app.activeCue = id;
      setPanel('edit');
      renderCues();
      const row = $('cueList').querySelector(`[data-cue="${CSS.escape(id)}"]`);
      row?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    },
    onChange: (cues) => {
      if (!track) return;
      track.cues = cues;
      renderCues();
      drawCaption(true);
      scheduleSave();
    },
    onNotice: (message) => notify(message),
  });
}

function scheduleSave() {
  if (app.templateMode || !app.project) return;
  app.revision++;
  $('saveStatus').textContent = 'Saving…';
  clearTimeout(app.saveTimer);
  app.saveTimer = setTimeout(save, 400);
}

async function save() {
  if (!app.project || app.templateMode) return;
  if (app.savePromise) {
    await app.savePromise;
    if (app.savedRevision < app.revision) return save();
    return;
  }
  const snapshot = structuredClone(app.project);
  const version = app.revision;
  app.savePromise = api(`/api/projects/${snapshot.id}`, { method: 'PUT', ...json(snapshot) });
  try {
    await app.savePromise;
    app.savedRevision = version;
    $('saveStatus').textContent = version === app.revision ? 'Saved locally' : 'Saving…';
  } catch (e) {
    $('saveStatus').textContent = 'Save failed';
    notify(e.message, true);
    return;
  } finally {
    app.savePromise = null;
  }
  if (app.savedRevision < app.revision) await save();
}

async function flushSave() {
  clearTimeout(app.saveTimer);
  app.saveTimer = null;
  if (!app.templateMode && (app.savedRevision < app.revision || app.savePromise)) await save();
}

function setPanel(name) {
  app.activePanel = name;
  $('editPanel').hidden = name !== 'edit';
  $('presetPanel').classList.toggle('hidden', name !== 'styles');
  $('inspectorPanel').classList.toggle('hidden', name !== 'customize');
  document.querySelectorAll('[data-panel]').forEach((b) => b.classList.toggle('active', b.dataset.panel === name));
  $('railSubtitles').classList.toggle('active', name === 'edit');
  $('railStyle').classList.toggle('active', name === 'styles');
  $('railCustomize').classList.toggle('active', name === 'customize');
  $('contextTitle').textContent = name === 'edit' ? 'Subtitles' : name === 'styles' ? 'Templates' : 'Customize';
}

// Build rich inline CSS & HTML preview for each template card ("Just like this")
function buildPresetCardPreview(p) {
  const s = p.style;
  const isUpper = !!s.uppercase;
  const prefix = isUpper ? 'JUST LIKE' : 'Just like';
  const last = isUpper ? 'THIS' : 'this';
  const sep = p.stackPreview ? '<br>' : ' ';

  const fontSize = Math.round(Math.min(24, Math.max(11, s.fontSize * 0.3)));
  const stroke = s.boxOpacity > 0 ? 0 : Math.round(s.outlineWidth * 0.72 * 10) / 10;
  const sh = s.boxOpacity > 0 ? 0 : Math.round(s.shadowDepth * 0.75 * 10) / 10;
  const glow = Number(s.glowStrength || 0);

  const shadows = [];
  if (glow > 0) {
    const gc = s.glowColor || s.accent;
    shadows.push(`0 0 ${Math.round(glow * 1.4)}px ${gc}`, `0 0 ${Math.round(glow * 3)}px ${gc}`);
  }
  if (sh > 0) {
    shadows.push(`${sh}px ${sh}px ${Math.max(1, Math.round(sh * 1.8))}px rgba(0,0,0,0.65)`);
  }

  const bg =
    s.boxOpacity > 0
      ? `color-mix(in srgb, ${s.boxColor} ${s.boxOpacity}%, transparent)`
      : 'transparent';
  const previewWidth = s.maxChars < 16 ? '64%' : s.maxChars >= 32 ? '92%' : '78%';
  const anchor =
    s.align === 'left'
      ? 'left:6%;right:auto;transform:translateY(-50%);text-align:left'
      : s.align === 'right'
        ? 'left:auto;right:6%;transform:translateY(-50%);text-align:right'
        : 'left:50%;right:auto;transform:translate(-50%,-50%);text-align:center';

  const gradientCss = Array.isArray(s.gradient) && s.gradient.length
    ? `background:linear-gradient(90deg, ${s.gradient.join(',')});-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;color:transparent;`
    : '';

  const lineStyle = [
    `font-family:'${esc(s.font)}',sans-serif`,
    `font-size:${fontSize}px`,
    `font-weight:${s.bold ? '800' : '500'}`,
    `font-style:${s.italic ? 'italic' : 'normal'}`,
    `letter-spacing:${(s.spacing * 0.35).toFixed(2)}px`,
    `position:absolute`,
    `top:${s.position}%`,
    anchor,
    `width:${previewWidth}`,
    gradientCss ? '' : `color:${s.color}`,
    `background:${bg}`,
    `border-radius:${Math.max(2, Math.min(9, Math.round((s.boxRadius || 4) * 0.7)))}px`,
    `padding:3px 5px`,
    stroke > 0 ? `-webkit-text-stroke:${stroke * 2}px ${s.outlineColor}` : '',
    shadows.length ? `text-shadow:${shadows.join(',')}` : '',
    s.rtl ? 'direction:rtl' : '',
  ]
    .filter(Boolean)
    .join(';');

  let inner;
  if (s.wordMode === 'pill') {
    inner = `${esc(prefix)}${sep}<span class="preset-word-pill" style="background:${s.accent};color:#fff;-webkit-text-stroke:0 transparent;text-shadow:none">${esc(last)}</span>`;
  } else if (s.wordMode === 'color' || s.wordMode === 'karaoke-dim') {
    inner = `${esc(prefix)}${sep}<span style="color:${s.accent}">${esc(last)}</span>`;
  } else {
    inner = `${esc(prefix)}${sep}${esc(last)}`;
  }
  const wrap = gradientCss ? `<span style="${gradientCss}">${inner}</span>` : inner;

  return `<span class="preset-preview-line" style="${lineStyle}">${wrap}</span>`;
}

function renderPresets() {
  if (presetHoverTimer) { clearInterval(presetHoverTimer); presetHoverTimer = null; }
  const query = $('presetSearch').value.trim().toLowerCase();
  const rows = app.config.presets.filter(
    (p) =>
      (app.category === 'All' || p.category === app.category) &&
      `${p.name} ${p.category} ${p.description} ${p.style.animation} ${p.style.font}`.toLowerCase().includes(query)
  );
  $('presetCount').textContent = rows.length;
  $('presetGrid').innerHTML =
    rows
      .map(
        (p) =>
          `<div class="preset-card ${app.project?.presetId === p.id ? 'selected' : ''}" role="button" tabindex="0" data-preset="${esc(p.id)}" title="${esc(p.description)}">` +
          (p.custom ? `<button class="preset-delete" data-delete-template="${esc(p.id)}" title="Delete custom template" aria-label="Delete custom template">×</button>` : '') +
          `<div class="preset-stage">${buildPresetCardPreview(p)}</div>` +
          `<div class="preset-meta"><span class="preset-name">${esc(p.name)}</span><span class="preset-tag">${esc(p.category === 'My templates' ? 'Custom' : p.category)}</span></div>` +
          `</div>`
      )
      .join('') || `<p class="empty-list">${app.config.presets.length ? 'No saved templates match that search.' : 'No bundled styles. Open Template Studio to create a look with another AI, or use Customize and save your own.'}</p>`;

  for (const p of rows) void ensureFontLoaded(p.style.font);

  for (const delBtn of $('presetGrid').querySelectorAll('[data-delete-template]')) {
    delBtn.onclick = async (e) => {
      e.stopPropagation();
      const tid = delBtn.dataset.deleteTemplate;
      try {
        await api(`/api/templates/${tid}`, { method: 'DELETE' });
        app.config.presets = app.config.presets.filter((p) => p.id !== tid);
        renderCategories();
        renderPresets();
        notify('Custom template deleted');
      } catch (err) {
        notify(err.message, true);
      }
    };
  }

  const applyPreset = (id) => {
    const preset = app.config.presets.find((p) => p.id === id);
    if (!preset) return;
    if (!app.project) return notify('Import a video first to apply this template.');
    app.project.presetId = preset.id;
    app.project.style = {
      ...app.config.defaultStyle,
      ...preset.style,
      font: app.config.fonts.some((f) => f.name === preset.style.font) ? preset.style.font : app.config.defaultStyle.font,
    };
    void ensureFontLoaded(app.project.style.font).then(() => drawCaption(true));
    updateStyleControls();
    renderPresets();
    drawCaption(true);
    scheduleSave();
    notify(`${preset.name} applied`);
  };

  for (const card of $('presetGrid').querySelectorAll('[data-preset]')) {
    card.onclick = () => applyPreset(card.dataset.preset);
    card.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        applyPreset(card.dataset.preset);
      }
    };

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    card.onmouseenter = () => {
      if (reducedMotion) return;
      const preset = app.config.presets.find((x) => x.id === card.dataset.preset);
      if (!preset) return;
      const s = preset.style;
      const line = card.querySelector('.preset-preview-line');
      if (!line) return;
      if (presetHoverTimer) { clearInterval(presetHoverTimer); presetHoverTimer = null; }
      line.classList.remove('animating');
      void line.offsetWidth;
      line.classList.add('animating', `motion-${s.animation}`);

      const mode = s.wordMode || 'none';
      if (mode !== 'none') {
        const sample = 'Just like this';
        const tokens = sample.trim().split(/\s+/).filter(Boolean).map((t) => ({ text: t }));
        const words = s.uppercase ? tokens.map((t) => ({ text: t.text.toLocaleUpperCase() })) : tokens;
        let idx = 0;
        const tick = () => {
          line.innerHTML = renderStyledWordsHtml(words, idx, { ...s, wordMode: mode });
          idx = (idx + 1) % words.length;
        };
        tick();
        presetHoverTimer = setInterval(tick, 420);
      }
    };
    card.onmouseleave = () => {
      if (presetHoverTimer) { clearInterval(presetHoverTimer); presetHoverTimer = null; }
      const preset = app.config.presets.find((x) => x.id === card.dataset.preset);
      const line = card.querySelector('.preset-preview-line');
      if (!line || !preset) return;
      line.classList.remove('animating');
      const s = preset.style;
      const isUpper = !!s.uppercase;
      const prefix = isUpper ? 'JUST LIKE' : 'Just like';
      const last = isUpper ? 'THIS' : 'this';
      const sep = preset.stackPreview ? '<br>' : ' ';
      if (s.wordMode === 'pill') {
        line.innerHTML = `${esc(prefix)}${sep}<span class="preset-word-pill" style="background:${s.accent};color:#fff;-webkit-text-stroke:0 transparent;text-shadow:none">${esc(last)}</span>`;
      } else if (s.wordMode === 'color' || s.wordMode === 'karaoke-dim') {
        line.innerHTML = `${esc(prefix)}${sep}<span style="color:${s.accent}">${esc(last)}</span>`;
      } else {
        line.innerHTML = `${esc(prefix)}${sep}${esc(last)}`;
      }
    };
    card.onfocus = card.onmouseenter;
    card.onblur = card.onmouseleave;
  }
}

function renderCategories() {
  const cats = ['All', ...new Set(app.config.presets.map((p) => p.category))];
  if (!cats.includes(app.category)) app.category = 'All';
  $('categories').innerHTML = cats
    .map((c) => `<button class="category ${app.category === c ? 'active' : ''}" data-category="${esc(c)}">${esc(c)}</button>`)
    .join('');
  for (const b of $('categories').querySelectorAll('button')) {
    b.onclick = () => {
      app.category = b.dataset.category;
      renderCategories();
      renderPresets();
    };
  }
}

function previewFont(name, el = $('captionText')) {
  void ensureFontLoaded(name);
  el.style.fontFamily = `"${String(name || 'Segoe UI').replace(/["\\]/g, '')}", sans-serif`;
}

function updateStyleControls() {
  const s = { ...app.config.defaultStyle, ...(app.project?.style || {}) };
  for (const key of ['fontSize', 'spacing', 'outlineWidth', 'shadowDepth', 'boxOpacity', 'glowStrength', 'position', 'horizontalPosition', 'maxChars']) {
    $(key).value = s[key] ?? 0;
    paintRange($(key));
    $(`${key}Value`).textContent =
      key === 'position' || key === 'horizontalPosition' || key === 'boxOpacity'
        ? `${s[key]}%`
        : key === 'fontSize'
          ? `${s[key]} px`
          : String(s[key]);
  }
  for (const key of ['color', 'accent', 'outlineColor', 'boxColor', 'glowColor']) {
    if ($(key) && s[key]) $(key).value = s[key];
  }
  $('fontSelect').value = s.font;
  $('animationSelect').value = s.animation;
  $('wordModeSelect').value = s.wordMode || 'none';
  $('boldButton').classList.toggle('on', !!s.bold);
  $('italicButton').classList.toggle('on', !!s.italic);
  $('uppercaseButton').classList.toggle('on', !!s.uppercase);
  for (const a of ['left', 'center', 'right']) {
    $(`align${a[0].toUpperCase()}${a.slice(1)}Button`).classList.toggle('on', s.align === a);
  }
  previewFont(s.font);
}

function bindStyleControls() {
  for (const key of ['fontSize', 'spacing', 'outlineWidth', 'shadowDepth', 'boxOpacity', 'glowStrength', 'position', 'horizontalPosition', 'maxChars']) {
    $(key).oninput = (e) => {
      paintRange(e.target);
      changeStyle(key, Number(e.target.value));
    };
  }
  for (const [id, key] of [
    ['color', 'color'],
    ['accent', 'accent'],
    ['outlineColor', 'outlineColor'],
    ['boxColor', 'boxColor'],
    ['glowColor', 'glowColor'],
    ['fontSelect', 'font'],
    ['animationSelect', 'animation'],
    ['wordModeSelect', 'wordMode'],
  ]) {
    $(id).oninput = (e) => changeStyle(key, e.target.value);
  }
  for (const [id, key] of [
    ['boldButton', 'bold'],
    ['italicButton', 'italic'],
    ['uppercaseButton', 'uppercase'],
  ]) {
    $(id).onclick = () => changeStyle(key, !(app.project?.style || app.config.defaultStyle)[key]);
  }
  for (const a of ['left', 'center', 'right']) {
    $(`align${a[0].toUpperCase()}${a.slice(1)}Button`).onclick = () => changeStyle('align', a);
  }
}

function changeStyle(key, value) {
  if (!app.project) return notify('Open a video or Template Studio to customize captions.');
  app.project.style[key] = value;
  app.project.presetId = null;
  if (key === 'font') void ensureFontLoaded(value).then(() => drawCaption(true));
  updateStyleControls();
  renderPresets();
  drawCaption(true);
  scheduleSave();
}

function paintRange(input) {
  if (!input) return;
  const min = Number(input.min || 0);
  const max = Number(input.max || 100);
  const value = Number(input.value || 0);
  const progress = max > min ? Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100)) : 0;
  input.style.setProperty('--range-progress', `${progress}%`);
}

function wrapCaption(text, max) {
  const paragraphs = String(text || '').replace(/\r/g, '').split('\n');
  const lines = [];
  for (const para of paragraphs) {
    const chunks = para.split(/\s+/).filter(Boolean);
    if (!chunks.length) continue;
    let line = '';
    for (const word of chunks) {
      if (line && `${line} ${word}`.length > max && lines.length < 3) {
        lines.push(line);
        line = word;
      } else {
        line = line ? `${line} ${word}` : word;
      }
    }
    if (line) lines.push(line);
  }
  return lines.join('\n');
}

function estimateCueWords(cue) {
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

function applyCaptionStyle(el, s, scale) {
  el.style.fontSize = `${Math.max(12, s.fontSize * scale)}px`;
  el.style.fontWeight = s.bold ? '800' : '400';
  el.style.fontStyle = s.italic ? 'italic' : 'normal';
  el.style.color = s.color;
  el.style.letterSpacing = `${s.spacing * scale}px`;
  el.style.textAlign = s.align;
  el.style.direction = s.rtl ? 'rtl' : 'ltr';
  el.style.top = `${s.position}%`;
  el.style.left = `${s.horizontalPosition ?? 50}%`;
  el.style.right = 'auto';
  el.style.transform = s.align === 'center' ? 'translate(-50%,-50%)' : s.align === 'right' ? 'translate(-100%,-50%)' : 'translateY(-50%)';
  el.style.lineHeight = String(s.lineHeight || 1.1);
  el.style.padding = `${Math.max(0, Math.round((s.boxPadding || 12) * scale))}px`;
  el.style.animationDuration = `${s.animationDuration || 260}ms`;
  el.style.background = s.boxOpacity ? `color-mix(in srgb, ${s.boxColor} ${s.boxOpacity}%, transparent)` : 'none';
  if (s.boxOpacity) el.style.borderRadius = `${Math.round((s.boxRadius || 6) * scale)}px`;
  else el.style.borderRadius = '0';
  if (Array.isArray(s.gradient) && s.gradient.length) {
    el.style.background = `linear-gradient(90deg, ${s.gradient.join(',')})`;
    el.style.webkitBackgroundClip = 'text';
    el.style.backgroundClip = 'text';
    el.style.webkitTextFillColor = 'transparent';
    el.style.color = 'transparent';
  } else {
    el.style.webkitBackgroundClip = '';
    el.style.backgroundClip = '';
    el.style.webkitTextFillColor = '';
  }

  const o = s.boxOpacity > 0 ? 0 : Math.max(0, s.outlineWidth * scale);
  const sh = s.boxOpacity > 0 ? 0 : Math.max(0, s.shadowDepth * scale);
  const glow = Number(s.glowStrength || 0) * scale;

  el.style.webkitTextStroke = o > 0 ? `${(o * 2).toFixed(2)}px ${s.outlineColor}` : '0 transparent';

  const shadows = [];
  if (glow > 0) {
    const gc = s.glowColor || s.accent;
    shadows.push(`0 0 ${(glow * 1.6).toFixed(1)}px ${gc}`, `0 0 ${(glow * 3.6).toFixed(1)}px ${gc}`, `0 0 ${(glow * 6).toFixed(1)}px ${gc}`);
  }
  if (sh > 0) {
    shadows.push(`${sh.toFixed(1)}px ${sh.toFixed(1)}px ${Math.max(2, sh * 2).toFixed(1)}px rgba(0,0,0,0.72)`);
  }
  el.style.textShadow = shadows.length ? shadows.join(',') : 'none';
  previewFont(s.font, el);
}

function renderStyledWordsHtml(words, activeIdx, s) {
  let html = '';
  let lineLen = 0;
  let lineCount = 0;
  for (let i = 0; i < words.length; i++) {
    const raw = s.uppercase ? words[i].text.toLocaleUpperCase() : words[i].text;
    if (!raw) continue;
    if (lineLen > 0 && lineLen + 1 + raw.length > s.maxChars && lineCount < 3) {
      html += '<br>';
      lineLen = 0;
      lineCount++;
    } else if (lineLen > 0) {
      html += ' ';
      lineLen++;
    }
    const isCurrent = i === activeIdx;
    const isSpoken = i <= activeIdx;
    if (s.wordMode === 'pill') {
      html += isCurrent
        ? `<span class="caption-word-pill" style="background:${s.accent}">${esc(raw)}</span>`
        : esc(raw);
    } else if (s.wordMode === 'karaoke-dim') {
      html += `<span style="color:${isSpoken ? s.accent : s.color}">${esc(raw)}</span>`;
    } else {
      html += isCurrent
        ? `<span class="caption-word-active" style="color:${s.accent}">${esc(raw)}</span>`
        : esc(raw);
    }
    lineLen += raw.length;
  }
  return html;
}

function drawCaption(force = false) {
  if (app.templateMode) {
    window.renderTemplatePreview?.();
    return;
  }
  const video = $('video');
  const track = activeTrack();
  const s = app.project?.style;
  if (!track || !s) {
    $('captionLayer').classList.remove('show');
    return;
  }
  const t = video.currentTime;
  const cue = track.cues.find((c) => t >= c.start && t < c.end);
  if (!cue) {
    $('captionLayer').classList.remove('show');
    app.lastCue = null;
    return;
  }
  const layer = $('captionLayer');
  const el = $('captionText');
  layer.classList.add('show');

  const h = $('videoShell').clientHeight || 450;
  const scale = h / 1080;
  applyCaptionStyle(el, s, scale);

  const mode = s.wordMode || (s.animation === 'karaoke' ? 'color' : 'none');
  if (mode !== 'none') {
    const words = cue.words?.length ? cue.words : estimateCueWords(cue);
    let activeIdx = 0;
    for (let i = 0; i < words.length; i++) {
      if (t >= words[i].start - 0.01) activeIdx = i;
    }
    el.innerHTML = renderStyledWordsHtml(words, activeIdx, { ...s, wordMode: mode });
  } else {
    const text = s.uppercase ? cue.text.toLocaleUpperCase() : cue.text;
    el.textContent = wrapCaption(text, s.maxChars);
  }

  if (app.lastCue !== cue.id || force) {
    el.className = `caption-text motion-${s.animation}`;
    void el.offsetWidth;
    el.classList.add('animating');
    app.lastCue = cue.id;
  }
}

function renderTracks() {
  const p = app.project;
  if (!p) return;
  $('trackSelect').innerHTML =
    p.tracks.map((t) => `<option value="${esc(t.id)}">${esc(t.label)} · ${esc(t.language)} (${t.cues.length})</option>`).join('') ||
    '<option value="">No subtitle tracks yet</option>';
  $('trackSelect').value = p.activeTrackId || '';

  const track = activeTrack();
  const hasCues = !!track?.cues.length;
  $('deleteTrackButton').disabled = !track;
  for (const id of ['downloadSrt', 'downloadVtt', 'downloadAss', 'modalDownloadSrt', 'modalDownloadVtt', 'modalDownloadAss']) {
    if ($(id)) $(id).disabled = !hasCues;
  }

  const warn = $('scriptWarning');
  if (track?.scriptWarning) {
    warn.textContent = track.scriptWarning;
    warn.hidden = false;
  } else {
    warn.hidden = true;
  }

  renderCues();
}

function syncWordsAfterTextEdit(cue, newText) {
  const newTokens = newText.trim().split(/\s+/).filter(Boolean);
  if (!newTokens.length) {
    cue.words = [];
    return;
  }
  if (cue.words?.length === newTokens.length) {
    cue.words = cue.words.map((w, idx) => ({ ...w, text: newTokens[idx] }));
  } else {
    cue.words = estimateCueWords({ ...cue, text: newText });
  }
}

function renderCues() {
  renderTimeline();
  const track = activeTrack();
  const list = $('cueList');
  $('editPanel').classList.toggle('has-captions', !!track?.cues.length);
  if (!track?.cues.length) {
    list.innerHTML = '';
    return;
  }

  list.innerHTML = track.cues
    .map(
      (c, i) =>
        `<div class="cue ${app.activeCue === c.id ? 'active' : ''}" data-cue="${esc(c.id)}">` +
        `<button class="cue-index" data-seek="${i}" title="Jump to ${editTime(c.start)}">${String(i + 1).padStart(2, '0')}</button>` +
        `<div class="cue-main">` +
        `<div class="cue-times"><input aria-label="Start time" data-time="start" data-i="${i}" value="${editTime(c.start)}"><span>→</span><input aria-label="End time" data-time="end" data-i="${i}" value="${editTime(c.end)}"></div>` +
        `<textarea aria-label="Caption text" data-text="${i}" rows="1">${esc(c.text)}</textarea>` +
        `</div>` +
        `<button class="cue-delete" data-delete="${i}" title="Delete caption" aria-label="Delete caption">×</button>` +
        `</div>`
    )
    .join('');

  for (const b of list.querySelectorAll('[data-seek]')) {
    b.onclick = () => {
      const c = track.cues[Number(b.dataset.seek)];
      $('video').currentTime = c.start + 0.01;
      app.activeCue = c.id;
      renderCues();
      drawCaption(true);
    };
  }

  for (const field of list.querySelectorAll('[data-text]')) {
    field.onfocus = () => {
      const c = track.cues[Number(field.dataset.text)];
      app.activeCue = c.id;
      $('video').currentTime = c.start + 0.01;
      list.querySelectorAll('.cue').forEach((row) => row.classList.toggle('active', row.dataset.cue === c.id));
      renderTimeline();
      drawCaption(true);
    };
    field.oninput = () => {
      const cue = track.cues[Number(field.dataset.text)];
      cue.text = field.value;
      syncWordsAfterTextEdit(cue, field.value);
      renderTimeline();
      drawCaption(true);
      scheduleSave();
    };
  }

  for (const input of list.querySelectorAll('[data-time]')) {
    input.onchange = () => {
      const c = track.cues[Number(input.dataset.i)];
      const value = parseTime(input.value);
      const next = Math.min(app.project.media.duration || Infinity, value);
      if ((input.dataset.time === 'start' && next >= c.end) || (input.dataset.time === 'end' && next <= c.start)) {
        notify('End time must be after start time.', true);
        renderCues();
        return;
      }
      c[input.dataset.time] = next;
      c.words = estimateCueWords(c);
      track.cues.sort((a, b) => a.start - b.start);
      renderCues();
      drawCaption(true);
      scheduleSave();
    };
  }

  for (const b of list.querySelectorAll('[data-delete]')) {
    b.onclick = () => {
      track.cues.splice(Number(b.dataset.delete), 1);
      renderTracks();
      drawCaption(true);
      scheduleSave();
    };
  }
}

function renderProject() {
  const p = app.project;
  const open = !!p;
  $('emptyState').classList.toggle('hidden', open);
  $('editor').classList.toggle('hidden', !open);
  $('exportButton').disabled = !open;
  $('projectName').textContent = p?.name || 'Untitled project';
  if (!p) return;

  p.style = { ...app.config.defaultStyle, ...(p.style || {}) };
  $('video').src = `/api/projects/${p.id}/media`;
  $('video').classList.toggle('hidden', !p.media.hasVideo);
  $('audioPlaceholder').classList.toggle('hidden', p.media.hasVideo);
  $('mediaInfo').textContent = p.media.hasVideo
    ? `${p.media.width} × ${p.media.height} · ${clock(p.media.duration)}`
    : `Audio · ${clock(p.media.duration)}`;
  $('duration').textContent = clock(p.media.duration);
  $('currentTime').textContent = '00:00';
  $('seekBar').value = 0;
  syncPlayMuteIcons();
  renderTracks();
  updateStyleControls();
  renderPresets();
  void ensureFontLoaded(p.style.font).then(() => drawCaption(true));
  requestAnimationFrame(fitVideo);
}

async function loadProject(id) {
  await flushSave();
  app.project = await api(`/api/projects/${id}`);
  app.revision = app.savedRevision = 0;
  app.lastCue = null;
  app.activeCue = null;
  localStorage.setItem('textcapProject', id);
  renderProject();
}

async function upload(file) {
  if (!file) return;
  try {
    if (file.size > 8 * 1024 ** 3) throw new Error('File exceeds 8 GB.');
    notify('Importing and analyzing media…');
    const p = await api('/api/projects', {
      method: 'POST',
      headers: {
        'X-File-Name': encodeURIComponent(file.name),
        'Content-Type': 'application/octet-stream',
      },
      body: file,
    });
    app.project = p;
    app.revision = app.savedRevision = 0;
    app.lastCue = null;
    app.activeCue = null;
    localStorage.setItem('textcapProject', p.id);
    renderProject();
    window.showStudioEditor?.();
    notify('Media imported! Click Auto subtitles to transcribe.');
  } catch (e) {
    notify(e.message, true);
  }
}

function showJob(state, title, message, progress = null) {
  const panel = $('jobProgress');
  panel.hidden = false;
  panel.dataset.state = state;
  $('jobTitle').textContent = title;
  $('jobMessage').textContent = message;
  const hasPct = typeof progress === 'number' && progress > 0;
  $('jobMeter').style.width = hasPct ? `${Math.min(100, Math.max(0, progress))}%` : '35%';
  $('jobPercent').textContent = hasPct ? `${Math.round(progress)}%` : '';
  panel.classList.toggle('indeterminate', state === 'running' && !hasPct);
  $('cancelJob').hidden = !(state === 'running' && app.jobKind === 'transcribe');
  for (const id of ['startTranscribe', 'transcribeButton', 'panelGenerate', 'startExportVideo']) {
    if ($(id)) $(id).disabled = state === 'running';
  }
}

function updateHardwareBadge() {
  const c = app.config;
  if (!c) return;
  if (c.whisperReady && c.models.length) {
    const gpuTag = c.gpuReady ? `GPU · ${c.defaultModel}` : `CPU · ${c.defaultModel}`;
    $('modelBadge').textContent = gpuTag;
    $('modelBadge').title = c.gpuReady
      ? `${c.gpuName} · CUDA + DTW Frame Sync · ${c.models.length} model(s)`
      : `CPU mode (${c.cpuThreads} threads) · DTW Frame Sync`;
  } else {
    $('modelBadge').textContent = 'Run setup.ps1 for Whisper';
  }
}

async function pollJob(id, onDone, kind = 'transcribe') {
  clearTimeout(app.jobTimer);
  app.jobId = id;
  app.jobKind = kind;
  const started = Date.now();
  localStorage.setItem('textcapJob', JSON.stringify({ id, projectId: app.project.id }));

  const tick = async () => {
    try {
      const j = await api(`/api/jobs/${id}`);
      if (app.jobId !== id) return;
      const title =
        j.kind === 'render'
          ? j.status === 'running'
            ? 'Exporting MP4 video'
            : j.status === 'done'
              ? 'Export ready'
              : 'Export failed'
          : j.status === 'running'
            ? 'Transcribing & aligning'
            : j.status === 'cancelled'
              ? 'Auto subtitles cancelled'
            : j.status === 'done'
              ? 'Subtitles ready'
              : 'Transcription failed';
      $('modelBadge').textContent = `${j.message}${j.progress ? ` · ${j.progress}%` : ''}`;
      showJob(j.status, title, j.error || j.message, j.progress || null);
      $('jobElapsed').textContent = `${Math.floor((Date.now() - (j.started || started)) / 1000)}s elapsed`;

      if (j.status === 'running') {
        app.jobTimer = setTimeout(tick, 550);
        return;
      }

      localStorage.removeItem('textcapJob');
      updateHardwareBadge();
      if (j.status === 'error') {
        notify(j.error || 'Job failed', true);
      } else if (j.status === 'done') {
        await onDone(j);
        notify(j.message);
      } else if (j.status === 'cancelled') {
        notify('Auto subtitle generation cancelled.');
      }
      app.jobId = null;
      app.jobKind = null;
    } catch (e) {
      showJob('error', 'Job status error', e.message);
      localStorage.removeItem('textcapJob');
      updateHardwareBadge();
      notify(e.message, true);
    }
  };
  await tick();
}

async function cancelAutoSubtitles() {
  const id = app.jobId;
  if (!id || app.jobKind !== 'transcribe') return;
  $('cancelJob').disabled = true;
  $('cancelJob').textContent = 'Cancelling…';
  try {
    await api(`/api/jobs/${id}/cancel`, { method: 'POST' });
    clearTimeout(app.jobTimer);
    app.jobId = null;
    app.jobKind = null;
    localStorage.removeItem('textcapJob');
    updateHardwareBadge();
    showJob('cancelled', 'Auto subtitles cancelled', 'The transcription process was stopped.');
    notify('Auto subtitle generation cancelled.');
  } catch (error) {
    notify(error.message, true);
  } finally {
    $('cancelJob').disabled = false;
    $('cancelJob').textContent = 'Cancel';
  }
}

function setupLanguages() {
  const select = $('languageSelect');
  const nativeCodes = languageCodes.filter((code) => code !== 'auto');
  select.innerHTML =
    '<option value="auto">✨ Detect automatically</option>' +
    '<option value="hinglish">🇮🇳 Hinglish · Roman script</option>' +
    '<optgroup label="Indian languages">' +
    nativeCodes.filter((code) => ['as','bn','gu','hi','kn','ml','mr','ne','pa','sa','sd','ta','te','ur'].includes(code))
      .map((code) => `<option value="${code}">${esc(displayNames.of(code) || code)} (${code})</option>`).join('') +
    '</optgroup><optgroup label="Other languages">' +
    nativeCodes.filter((code) => !['as','bn','gu','hi','kn','ml','mr','ne','pa','sa','sd','ta','te','ur'].includes(code))
      .map((code) => `<option value="${code}">${esc(displayNames.of(code) || code)} (${code})</option>`).join('') +
    '</optgroup>';
}

function updateTranscribeHint() {
  const c = app.config;
  const model = $('modelSelect').value;
  const isHinglish = $('languageSelect').value === 'hinglish';
  const speed = $('transcribeSpeed').value;
  $('translateEnglish').disabled = isHinglish;
  if (isHinglish) $('translateEnglish').checked = false;
  const translate = $('translateEnglish').checked;
  if (!c.models.length) {
    $('transcribeHint').textContent = 'No Whisper model installed. Run ./setup.ps1 to install Whisper Large-v3-Turbo Q5.';
    return;
  }
  if (translate && /turbo/i.test(model)) {
    $('transcribeHint').textContent =
      'Tip: Whisper Turbo excels at same-language transcription. For speech-to-English translation, install medium-q5_0 or large-v3-q5_0 via ./setup.ps1 -Model large-v3-q5_0.';
    return;
  }
  const accel = c.gpuReady
    ? `${c.gpuName} (CUDA + DTW Acoustic Word Alignment).`
    : `CPU (${c.cpuThreads} threads + DTW Acoustic Word Alignment).`;
  const accuracyTip = /large-v3/.test(model)
    ? 'Review names and technical words; even the largest local model can mishear unclear audio.'
    : 'For best wording accuracy, choose a Large-v3 model; Turbo prioritizes speed. Review names and technical words.';
  const speedTip = speed === 'fast'
    ? 'Fastest uses beam 1 and skips DTW. It will select an installed small/base model when available.'
    : speed === 'balanced'
      ? 'Balanced uses a smaller beam with DTW word alignment.'
      : 'Best accuracy uses the full beam search and DTW word alignment; it takes longer.';
  $('transcribeHint').textContent = isHinglish
    ? `${accel} Hinglish pins recognition to Hindi (not English translation), then romanizes Hindi words and preserves English words. ${speedTip} ${accuracyTip}`
    : `${accel} Choose Hinglish for Roman-script Hindi, or Hindi/Urdu for native-script captions. ${speedTip} ${accuracyTip}`;
  if (speed === 'fast' && !c.models.some((name) => ['small-q5_1', 'small', 'base-q5_1', 'base', 'tiny-q5_1', 'tiny'].includes(name))) {
    $('transcribeHint').textContent += ' Only a large model is installed; for a major CPU speed-up install the multilingual small model with .\\setup.ps1 -Model small-q5_1.';
  }
}

function setupModels() {
  const c = app.config;
  $('modelSelect').innerHTML =
    c.models.map((m) => `<option value="${esc(m)}">${esc(MODEL_LABELS[m] || m)}</option>`).join('') ||
    '<option value="">No local model installed</option>';
  const fastModel = ['small-q5_1', 'small', 'base-q5_1', 'base', 'tiny-q5_1', 'tiny']
    .find((name) => c.models.includes(name));
  const preferredModel = $('transcribeSpeed')?.value === 'fast' && fastModel ? fastModel : c.defaultModel;
  if (preferredModel) $('modelSelect').value = preferredModel;

  $('useGpuToggle').checked = !!c.gpuReady;
  $('useGpuToggle').disabled = !c.gpuReady;
  $('useGpuLabel').textContent = c.gpuReady
    ? `GPU acceleration (${c.gpuName} · CUDA + DTW)`
    : 'GPU acceleration (CUDA GPU not detected)';

  $('exportGpuToggle').checked = !!c.nvencReady;
  $('exportGpuToggle').disabled = !c.nvencReady;
  $('exportGpuLabel').textContent = c.nvencReady
    ? `Hardware encode with NVIDIA NVENC (${c.gpuName})`
    : 'Hardware encode (using libx264 CPU encoder)';

  const tb = $('exportTextBehind');
  if (tb) {
    tb.disabled = !c.textBehindReady;
    tb.checked = false;
    const lbl = tb.parentElement?.querySelector('span');
    if (lbl) lbl.textContent = c.textBehindReady
      ? 'Text behind subject (object-aware segmentation)'
      : 'Text behind subject (requires Python + rembg: pip install rembg opencv-python)';
  }

  updateHardwareBadge();
  updateTranscribeHint();
}

function setupFonts() {
  $('fontSelect').innerHTML = app.config.fonts.map((f) => `<option value="${esc(f.name)}">${esc(f.name)}</option>`).join('');
  $('fontCountBadge').textContent = `${app.config.fonts.length} installed`;
}

function setupAnimations() {
  $('animationSelect').innerHTML = app.config.animations
    .map((name) => `<option value="${esc(name)}">${esc(name.replaceAll('-', ' '))}</option>`)
    .join('');
}

function downloadSubtitle(ext) {
  if (!app.project || !activeTrack()) return;
  location.href = `/api/projects/${app.project.id}/export/${ext}?track=${encodeURIComponent(activeTrack().id)}`;
}

function openExportDialog() {
  if (!app.project) return;
  const track = activeTrack();
  const hasCues = !!track?.cues.length;
  $('startExportVideo').disabled = !hasCues;
  for (const id of ['modalDownloadSrt', 'modalDownloadVtt', 'modalDownloadAss']) $(id).disabled = !hasCues;

  const prev = app.project.exports || [];
  $('previousExportsSection').hidden = !prev.length;
  $('previousExportsList').innerHTML = prev
    .slice(0, 5)
    .map(
      (ex) =>
        `<div class="export-item"><span>${esc(ex.file)} · ${new Date(ex.created).toLocaleString()}</span><a href="/api/projects/${app.project.id}/files/${encodeURIComponent(ex.file)}" download="${esc(ex.file)}">Download</a></div>`
    )
    .join('');
  $('exportDialog').showModal();
}

function bind() {
  $('presetSearch').oninput = renderPresets;
  $('uploadButton').onclick = () => $('fileInput').click();
  $('newProjectButton').onclick = () => $('fileInput').click();
  $('fileInput').onchange = (e) => {
    upload(e.target.files[0]);
    e.target.value = '';
  };

  document.addEventListener('dragover', (e) => {
    if (e.dataTransfer?.types.includes('Files')) e.preventDefault();
  });
  document.addEventListener('drop', (e) => {
    if (e.dataTransfer?.files?.length) {
      e.preventDefault();
      upload(e.dataTransfer.files[0]);
    }
  });

  $('projectNameButton').onclick = () => {
    if (!app.project) return;
    const next = prompt('Rename project', app.project.name);
    if (next && next.trim()) {
      app.project.name = next.trim().slice(0, 150);
      $('projectName').textContent = app.project.name;
      scheduleSave();
    }
  };

  const v = $('video');
  v.ontimeupdate = () => {
    $('currentTime').textContent = clock(v.currentTime);
    $('seekBar').value = v.duration ? Math.round((v.currentTime / v.duration) * 1000) : 0;
    paintRange($('seekBar'));
    timelineEditor?.setTime(v.currentTime);
    drawCaption();
  };
  v.onplay = syncPlayMuteIcons;
  v.onpause = syncPlayMuteIcons;
  $('playButton').onclick = () => (v.paused ? v.play() : v.pause());
  $('skipBackButton').onclick = () => {
    v.currentTime = Math.max(0, v.currentTime - 5);
  };
  $('skipForwardButton').onclick = () => {
    v.currentTime = Math.min(v.duration || 0, v.currentTime + 5);
  };
  $('seekBar').oninput = (e) => {
    paintRange(e.target);
    if (v.duration) v.currentTime = (Number(e.target.value) / 1000) * v.duration;
  };
  $('muteButton').onclick = () => {
    v.muted = !v.muted;
    syncPlayMuteIcons();
  };
  $('fullscreenButton').onclick = () => $('previewArea').requestFullscreen?.();

  // High-frequency requestAnimationFrame loop while playing so active-word highlights feel 60fps snappy
  const rafLoop = () => {
    if (!v.paused && !v.ended && app.project && !app.templateMode) drawCaption();
    requestAnimationFrame(rafLoop);
  };
  requestAnimationFrame(rafLoop);

  document.addEventListener('keydown', (e) => {
    if (app.templateMode || document.body.classList.contains('home-view') || !app.project) return;
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;
    if (e.code === 'Space') {
      e.preventDefault();
      v.paused ? v.play() : v.pause();
    }
  });

  $('trackSelect').onchange = (e) => {
    app.project.activeTrackId = e.target.value;
    app.lastCue = null;
    app.activeCue = null;
    renderTracks();
    drawCaption(true);
    scheduleSave();
  };

  // 1-click Sentence Length Regrouping
  for (const btn of document.querySelectorAll('[data-regroup]')) {
    btn.onclick = async () => {
      const track = activeTrack();
      if (!app.project || !track?.cues.length) return;
      const mode = btn.dataset.regroup;
      document.querySelectorAll('[data-regroup]').forEach((b) => b.classList.toggle('active', b === btn));
      try {
        await flushSave();
        app.project = await api(`/api/projects/${app.project.id}/regroup`, {
          method: 'POST',
          ...json({ trackId: track.id, phraseLength: mode }),
        });
        app.activeCue = null;
        app.lastCue = null;
        renderTracks();
        drawCaption(true);
        notify(`Regrouped into ${activeTrack().cues.length} captions`);
      } catch (err) {
        notify(err.message, true);
      }
    };
  }

  $('addTrackButton').onclick = () => {
    if (!app.project) return;
    const label = prompt('New track name or language (e.g. Spanish, Hindi)', 'New language');
    if (!label || !label.trim()) return;
    const clean = label.trim();
    const t = { id: crypto.randomUUID(), language: clean.slice(0, 15).toLowerCase(), label: clean.slice(0, 80), cues: [] };
    app.project.tracks.push(t);
    app.project.activeTrackId = t.id;
    renderTracks();
    scheduleSave();
  };

  $('deleteTrackButton').onclick = () => {
    const track = activeTrack();
    if (!app.project || !track) return;
    if (!confirm(`Delete subtitle track "${track.label}"?`)) return;
    app.project.tracks = app.project.tracks.filter((t) => t.id !== track.id);
    app.project.activeTrackId = app.project.tracks[0]?.id || null;
    app.activeCue = null;
    app.lastCue = null;
    renderTracks();
    drawCaption(true);
    scheduleSave();
  };

  $('addCueButton').onclick = () => {
    if (!app.project) return;
    let t = activeTrack();
    if (!t) {
      t = { id: crypto.randomUUID(), language: 'und', label: 'Manual subtitles', cues: [] };
      app.project.tracks.push(t);
      app.project.activeTrackId = t.id;
    }
    const start = v.currentTime || 0;
    const end = Math.min(app.project.media.duration || start + 1.8, start + 1.8);
    const cue = { id: crypto.randomUUID(), start, end: Math.max(start + 0.2, end), text: 'Just like this', words: [] };
    cue.words = estimateCueWords(cue);
    t.cues.push(cue);
    t.cues.sort((a, b) => a.start - b.start);
    app.activeCue = cue.id;
    setPanel('edit');
    renderTracks();
    drawCaption(true);
    scheduleSave();
  };

  $('importButton').onclick = () => $('srtInput').click();
  $('srtInput').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file || !app.project) return;
    try {
      await flushSave();
      app.project = await api(`/api/projects/${app.project.id}/import`, {
        method: 'POST',
        ...json({ text: await file.text(), label: file.name.replace(/\.(srt|vtt)$/i, ''), language: 'und' }),
      }, 'transcribe');
      renderTracks();
      drawCaption(true);
      notify('Subtitles imported');
    } catch (err) {
      notify(err.message, true);
    }
    e.target.value = '';
  };

  for (const ext of ['srt', 'vtt', 'ass']) {
    const cap = ext[0].toUpperCase() + ext.slice(1);
    $(`download${cap}`).onclick = () => downloadSubtitle(ext);
    $(`modalDownload${cap}`).onclick = () => downloadSubtitle(ext);
  }

  $('transcribeButton').onclick = () => {
    if (!app.project) return;
    setupModels();
    $('transcribeDialog').showModal();
  };
  $('modelSelect').onchange = updateTranscribeHint;
  $('transcribeSpeed').onchange = () => {
    if ($('transcribeSpeed').value === 'fast') {
      const fastModel = ['small-q5_1', 'small', 'base-q5_1', 'base', 'tiny-q5_1', 'tiny']
        .find((name) => app.config.models.includes(name));
      if (fastModel) $('modelSelect').value = fastModel;
    } else if (app.config.defaultModel) {
      $('modelSelect').value = app.config.defaultModel;
    }
    updateTranscribeHint();
  };
  $('translateEnglish').onchange = updateTranscribeHint;
  $('languageSelect').onchange = () => {
    if ($('languageSelect').value === 'hinglish') $('translateEnglish').checked = false;
    updateTranscribeHint();
  };
  $('cancelTranscribe').onclick = () => $('transcribeDialog').close();
  $('startTranscribe').onclick = async () => {
    if (!app.config.models.length) return notify('Install a local Whisper model via setup.ps1 first.', true);
    $('transcribeDialog').close();
    app.jobKind = 'transcribe';
    const chosenLength = $('phraseLengthSelect').value;
    document.querySelectorAll('[data-regroup]').forEach((b) => b.classList.toggle('active', b.dataset.regroup === chosenLength));
    showJob('running', 'Transcribing & aligning', 'Preparing audio on this computer…', 2);
    try {
      await flushSave();
      const projectId = app.project.id;
      const j = await api(`/api/projects/${projectId}/transcribe`, {
        method: 'POST',
        ...json({
          model: $('modelSelect').value,
          language: $('languageSelect').value,
          phraseLength: chosenLength,
          speed: $('transcribeSpeed').value,
          translateEnglish: $('translateEnglish').checked,
          useGpu: $('useGpuToggle').checked,
        }),
      });
      pollJob(j.id, async () => {
        await loadProject(projectId);
        setPanel('edit');
      }, 'transcribe');
    } catch (e) {
      showJob('error', 'Transcription failed', e.message);
      notify(e.message, true);
    }
  };

  $('exportButton').onclick = openExportDialog;
  $('startExportVideo').onclick = async () => {
    if (!activeTrack()?.cues.length) return notify('Add subtitles before exporting.', true);
    $('exportDialog').close();
    app.jobKind = 'render';
    showJob('running', 'Exporting MP4 video', 'Preparing FFmpeg render…', 2);
    try {
      await flushSave();
      const projectId = app.project.id;
      const j = await api(`/api/projects/${projectId}/render`, {
        method: 'POST',
        ...json({
          trackId: activeTrack().id,
          style: app.project.style,
          quality: $('exportQuality').value,
          resolution: $('exportResolution').value,
          useGpu: $('exportGpuToggle').checked,
          textBehind: $('exportTextBehind')?.checked || false,
        }),
      });
      pollJob(j.id, async (done) => {
        await loadProject(projectId);
        const a = document.createElement('a');
        a.href = done.output.url;
        a.download = done.output.file;
        a.click();
      }, 'render');
    } catch (e) {
      showJob('error', 'Export failed', e.message);
      notify(e.message, true);
    }
  };

  $('dismissJob').onclick = () => {
    $('jobProgress').hidden = true;
  };
  $('cancelJob').onclick = cancelAutoSubtitles;

  document.querySelectorAll('[data-panel]').forEach((b) => {
    b.onclick = () => setPanel(b.dataset.panel);
  });
  $('railSubtitles').onclick = () => setPanel('edit');
  $('railStyle').onclick = () => setPanel('styles');
  $('railCustomize').onclick = () => setPanel('customize');

  $('panelGenerate').onclick = () => (app.project ? $('transcribeButton').click() : $('fileInput').click());
  $('panelImport').onclick = () => (app.project ? $('srtInput').click() : $('fileInput').click());
  $('panelManual').onclick = () => (app.project ? $('addCueButton').click() : $('fileInput').click());

  bindStyleControls();
  new ResizeObserver(() => {
    fitVideo();
    drawCaption(true);
  }).observe($('previewArea'));
}

async function boot() {
  try {
    syncPlayMuteIcons();
    setPanel('edit');
    app.config = await api('/api/config');
    setupFonts();
    setupAnimations();
    setupModels();
    setupLanguages();
    renderCategories();
    renderPresets();
    updateStyleControls();
    bind();

    const last = localStorage.getItem('textcapProject');
    if (last) {
      try {
        await loadProject(last);
      } catch {
        localStorage.removeItem('textcapProject');
      }
    }

    setupStudioWorkflows();
    setupEditorExtras();

    try {
      const pending = JSON.parse(localStorage.getItem('textcapJob'));
      if (pending && pending.projectId === app.project?.id) {
        pollJob(pending.id, async () => loadProject(pending.projectId));
      }
    } catch {
      localStorage.removeItem('textcapJob');
    }
  } catch (e) {
    notify(`Startup failed: ${e.message}`, true);
  }
}

boot();
