function setupEditorExtras() {
  let previousProject = null;

  const page = document.createElement('main');
  page.id = 'templatePage';
  page.innerHTML =
    '<header class="template-top">' +
    '<button class="button quiet" id="templateBack">← Back to editor</button>' +
    '<strong>Template Studio</strong>' +
    '<button class="button quiet" id="templateHome">Home</button>' +
    '</header>' +
    '<div class="template-workspace">' +
    '<section class="template-preview">' +
    '<span class="home-kicker">AI STYLE WORKBENCH · NO BUNDLED PRESETS</span>' +
    '<h1>Your AI creates the look. Textcap makes it render correctly.</h1>' +
    '<p>Copy the renderer contract into any AI, ask it for an original caption style, paste its JSON, and preview the real Textcap output. Your saved styles stay yours.</p>' +
    '<section class="ai-style-studio" aria-labelledby="aiStyleHeading">' +
    '<div class="ai-style-copy"><strong id="aiStyleHeading">Design brief for your AI</strong><span>Be specific about the video, audience, vibe, and composition—not just colors.</span></div>' +
    '<textarea id="aiStyleBrief" maxlength="1200" placeholder="Example: Hinglish fashion reel for sarees. Keep the speaker’s face clear; distinctive editorial lower-third, readable on a phone, warm ivory + deep plum, restrained word emphasis." aria-label="Creative style brief"></textarea>' +
    '<div class="ai-style-actions"><button class="button primary" id="copyAiStylePrompt">Copy AI style prompt + renderer contract</button><span>Paste the AI’s JSON response below.</span></div>' +
    '<textarea id="aiStyleJson" spellcheck="false" placeholder=\'{"name":"Your style","description":"...","style":{"composition":"lower-third","font":"...","fontSize":54,"color":"#FFFFFF","accent":"#FFD66B","animation":"slide-up"}}\' aria-label="Paste AI-generated caption style JSON"></textarea>' +
    '<div class="ai-style-actions"><button class="button" id="importAiStyle">Validate &amp; preview style</button><small id="aiStyleStatus" aria-live="polite">Unsupported fields are removed; out-of-range values are normalized safely.</small></div>' +
    '</section>' +
    '<div id="templateCanvas"><div id="templatePreviewText" class="caption-text">Just like this</div></div>' +
    '<div class="template-controls-row">' +
    '<label>Sample caption text<input id="templateSample" value="Just like this" maxlength="120"></label>' +
    '<div class="bg-switcher" role="group" aria-label="Preview background">' +
    '<button class="active" data-bg="">Dark</button>' +
    '<button data-bg="bg-light">Light</button>' +
    '<button data-bg="bg-vivid">Vivid</button>' +
    '<button data-bg="bg-checker">Checker</button>' +
    '</div>' +
    '<button class="button" id="replayTemplate">↻ Replay</button>' +
    '</div>' +
    '</section>' +
    '<aside id="templateInspector"></aside>' +
    '</div>';
  document.body.append(page);

  window.renderTemplatePreview = () => {
    if (!app.templateMode) return;
    const s = app.project.style;
    const canvas = $('templateCanvas');
    const el = $('templatePreviewText');
    const h = canvas.clientHeight || 450;
    const scale = h / 1080;
    applyCaptionStyle(el, s, scale);
    const sample = $('templateSample').value || 'Just like this';
    const mode = s.wordMode || 'none';
    if (mode !== 'none') {
      const tokens = sample.trim().split(/\s+/).filter(Boolean).map((text) => ({ text }));
      const activeIdx = Math.max(0, tokens.length - 1);
      el.innerHTML = renderStyledWordsHtml(tokens, activeIdx, { ...s, wordMode: mode });
    } else {
      const raw = s.uppercase ? sample.toLocaleUpperCase() : sample;
      el.textContent = wrapCaption(raw, s.maxChars);
    }
    el.className = `caption-text animating motion-${s.animation}`;
  };

  const enter = async () => {
    if (!app.templateMode) {
      await flushSave();
      previousProject = app.project;
      app.project = { style: { ...app.config.defaultStyle, ...(previousProject?.style || {}) } };
      app.templateMode = true;
    }
    document.body.classList.remove('home-view');
    document.body.classList.add('template-view');
    const inspector = $('inspectorPanel');
    $('templateInspector').append(inspector);
    inspector.classList.remove('hidden');
    updateStyleControls();
    requestAnimationFrame(window.renderTemplatePreview);
  };

  window.leaveTemplateStudio = () => {
    if (!app.templateMode) return;
    app.templateMode = false;
    app.project = previousProject;
    previousProject = null;
    $('contextBody').append($('inspectorPanel'));
    setPanel(app.activePanel);
    document.body.classList.remove('template-view');
    updateStyleControls();
    drawCaption(true);
  };

  window.openTemplateStudio = () => {
    if (location.hash !== '#templates') location.hash = 'templates';
    void enter();
  };

  const applyRoute = () => {
    if (location.hash === '#templates') void enter();
    else window.leaveTemplateStudio();
  };
  window.addEventListener('hashchange', applyRoute);

  $('templateBack').onclick = () => {
    window.leaveTemplateStudio();
    if (app.project) window.showStudioEditor();
    else window.openHome();
  };
  $('templateHome').onclick = () => window.openHome();
  $('templateSample').oninput = window.renderTemplatePreview;
  $('copyAiStylePrompt').onclick = async () => {
    const button = $('copyAiStylePrompt');
    button.disabled = true;
    try {
      const contract = await api('/api/ai/style-contract');
      const media = app.project?.media;
      const brief = $('aiStyleBrief').value.trim() || 'Create a distinctive, readable caption style that suits the footage.';
      const prompt = [
        'You are an expert motion-graphics and subtitle-style designer creating a Textcap caption style.',
        'Create ONE original, production-ready subtitle style. Do not make a video, image, HTML, CSS, or code.',
        `CREATIVE BRIEF: ${brief}`,
        `VIDEO: ${media ? `${media.width}x${media.height}, ${media.duration || 'unknown'} seconds` : 'format not supplied; use flexible safe composition'}.`,
        `SAMPLE CAPTION: ${$('templateSample').value || 'A short spoken subtitle line'}.`,
        'Design typography, composition, line width, precise horizontal/vertical position, colors, word emphasis, card/outline/glow, and animation as one coherent look.',
        'Prioritize phone readability, strong contrast over varied footage, face-safe placement, and restrained timing. Choose fonts only from the installed-font list when possible.',
        'Use only renderer-supported fields and enum values from this contract. Do not invent keys or animation names. Return JSON only, with no markdown fences or commentary, in exactly this shape: {"name":"...","description":"...","style":{...}}.',
        'TEXTCAP STYLE CONTRACT:',
        JSON.stringify(contract, null, 2),
      ].join('\n\n');
      await navigator.clipboard.writeText(prompt);
      notify('AI prompt and full renderer contract copied.');
    } catch (error) {
      notify(error.message, true);
    } finally {
      button.disabled = false;
    }
  };
  $('importAiStyle').onclick = async () => {
    const button = $('importAiStyle');
    button.disabled = true;
    $('aiStyleStatus').textContent = 'Checking the AI style against Textcap’s renderer…';
    try {
      let text = $('aiStyleJson').value.trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/, '');
      const first = text.indexOf('{');
      const last = text.lastIndexOf('}');
      if (first >= 0 && last > first) text = text.slice(first, last + 1);
      const candidate = JSON.parse(text);
      const result = await api('/api/ai/style/validate', { method: 'POST', ...json(candidate) });
      if (!app.project) throw new Error('Open Template Studio before importing a style.');
      app.project.style = { ...app.config.defaultStyle, ...result.style };
      app.project.presetId = null;
      $('templateName').value = result.name;
      updateStyleControls();
      renderPresets();
      window.renderTemplatePreview();
      $('aiStyleStatus').textContent = result.warnings.length
        ? `Preview ready. ${result.warnings.join(' ')}`
        : 'Style validated. Preview it below, fine-tune it, then save it in Customize.';
      notify(`${result.name} validated and previewed.`);
    } catch (error) {
      $('aiStyleStatus').textContent = error.message || 'Could not read that style JSON.';
      notify(error.message, true);
    } finally {
      button.disabled = false;
    }
  };
  $('replayTemplate').onclick = () => {
    const el = $('templatePreviewText');
    el.className = 'caption-text';
    void el.offsetWidth;
    window.renderTemplatePreview();
  };

  for (const btn of page.querySelectorAll('.bg-switcher button')) {
    btn.onclick = () => {
      page.querySelectorAll('.bg-switcher button').forEach((b) => b.classList.toggle('active', b === btn));
      $('templateCanvas').className = btn.dataset.bg;
    };
  }

  $('openTemplateStudioBtn').onclick = window.openTemplateStudio;
  $('modeTemplates').onclick = window.openTemplateStudio;
  $('homeTemplatesBtn').onclick = window.openTemplateStudio;

  const resizer = document.createElement('div');
  resizer.className = 'timeline-resizer';
  resizer.innerHTML = '<button id="toggleTimeline" title="Expand or collapse timeline">↕ Timeline</button><span>Drag to resize</span>';
  const host = $('visualTimeline');
  host.prepend(resizer);

  let expanded = false;
  $('toggleTimeline').onclick = () => {
    expanded = !expanded;
    $('editor').style.setProperty('--timeline-height', expanded ? '320px' : '196px');
    requestAnimationFrame(fitVideo);
  };

  resizer.onpointerdown = (e) => {
    if (e.target.closest('button')) return;
    e.preventDefault();
    resizer.setPointerCapture(e.pointerId);
    const startY = e.clientY;
    const startH = host.getBoundingClientRect().height;
    const move = (ev) => {
      const next = Math.max(120, Math.min(innerHeight * 0.62, startH + startY - ev.clientY));
      $('editor').style.setProperty('--timeline-height', `${next}px`);
      fitVideo();
    };
    const stop = (event) => {
      if (event?.type === 'pointercancel') captionWasDragged = false;
      resizer.removeEventListener('pointermove', move);
      resizer.removeEventListener('pointerup', stop);
      resizer.removeEventListener('pointercancel', stop);
    };
    resizer.addEventListener('pointermove', move);
    resizer.addEventListener('pointerup', stop);
    resizer.addEventListener('pointercancel', stop);
  };

  const menu = document.createElement('div');
  menu.id = 'editorContextMenu';
  menu.setAttribute('role', 'menu');
  menu.hidden = true;
  document.body.append(menu);
  const closeMenu = () => {
    menu.hidden = true;
  };
  document.addEventListener('click', closeMenu);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeMenu();
  });

  const openMenu = (e, items) => {
    e.preventDefault();
    menu.replaceChildren();
    items.forEach(([label, fn]) => {
      const b = document.createElement('button');
      b.textContent = label;
      b.setAttribute('role', 'menuitem');
      b.onclick = () => {
        closeMenu();
        fn();
      };
      menu.append(b);
    });
    menu.hidden = false;
    menu.style.left = `${Math.min(e.clientX, innerWidth - 224)}px`;
    menu.style.top = `${Math.min(e.clientY, innerHeight - menu.offsetHeight - 10)}px`;
  };

  $('videoShell').onclick = (e) => {
    if (e.target.closest('#captionQuickEdit')) return;
    if (e.target.id === 'captionText') {
      e.stopPropagation();
      if (captionWasDragged) {
        captionWasDragged = false;
        return;
      }
      openCaptionQuickEdit();
      return;
    }
    if (e.button === 0) $('playButton').click();
  };
  let captionWasDragged = false;
  $('captionText').onpointerdown = (e) => {
    if (!app.project || app.templateMode || e.button !== 0 || !e.isPrimary) return;
    e.preventDefault();
    e.stopPropagation();
    const caption = e.currentTarget;
    const shell = $('videoShell');
    const rect = shell.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const startX = Number(app.project.style.horizontalPosition ?? 50);
    const startY = Number(app.project.style.position ?? 80);
    const startPointerX = e.clientX;
    const startPointerY = e.clientY;
    let moved = false;
    const move = (event) => {
      const dx = event.clientX - startPointerX;
      const dy = event.clientY - startPointerY;
      if (!moved && Math.hypot(dx, dy) < 2) return;
      moved = true;
      captionWasDragged = true;
      const width = caption.offsetWidth;
      const height = caption.offsetHeight;
      const align = app.project.style.align || 'center';
      const minX = align === 'left' ? 2 : align === 'right' ? (width / rect.width) * 100 : (width / (2 * rect.width)) * 100;
      const maxX = align === 'right' ? 98 : align === 'left' ? 98 - (width / rect.width) * 100 : 98 - (width / (2 * rect.width)) * 100;
      const halfHeight = (height / (2 * rect.height)) * 100;
      app.project.style.horizontalPosition = Math.max(minX, Math.min(maxX, startX + (dx / rect.width) * 100));
      app.project.style.position = Math.max(halfHeight, Math.min(100 - halfHeight, startY + (dy / rect.height) * 100));
      updateStyleControls();
      drawCaption();
      scheduleSave();
    };
    const stop = () => {
      try {
        if (captured && caption.hasPointerCapture(e.pointerId)) caption.releasePointerCapture(e.pointerId);
      } catch {}
      dragTarget.removeEventListener('pointermove', move);
      dragTarget.removeEventListener('pointerup', stop);
      dragTarget.removeEventListener('pointercancel', stop);
    };
    let captured = false;
    try {
      caption.setPointerCapture(e.pointerId);
      captured = caption.hasPointerCapture(e.pointerId);
    } catch {}
    const dragTarget = captured ? caption : window;
    dragTarget.addEventListener('pointermove', move);
    dragTarget.addEventListener('pointerup', stop);
    dragTarget.addEventListener('pointercancel', stop);
  };
  $('closeQuickEdit').onclick = () => { $('captionQuickEdit').hidden = true; };
  $('quickCaptionText').oninput = (e) => {
    const cue = getQuickEditCue();
    if (!cue) return;
    syncWordsAfterTextEdit(cue, e.target.value);
    drawCaption(true);
    renderCues();
    scheduleSave();
  };
  $('quickCaptionSize').oninput = (e) => changeStyle('fontSize', Number(e.target.value));
  $('quickCaptionColor').oninput = (e) => changeStyle('color', e.target.value);
  $('openDeepCustomize').onclick = () => {
    $('captionQuickEdit').hidden = true;
    $('railCustomize').click();
  };
  $('copySubtitlePrompt').onclick = copySubtitleDesignPrompt;
  $('videoShell').oncontextmenu = (e) =>
    openMenu(e, [
      [$('video').paused ? 'Play' : 'Pause', () => $('playButton').click()],
      [$('video').muted ? 'Unmute' : 'Mute', () => $('muteButton').click()],
      ['Fullscreen', () => $('fullscreenButton').click()],
      ['Open Template Studio', window.openTemplateStudio],
    ]);

  host.oncontextmenu = (e) => {
    const clip = e.target.closest('.timeline-clip');
    if (clip) {
      app.activeCue = clip.dataset.cueId;
      renderCues();
    }
    openMenu(e, [
      ['Split at playhead', () => timelineEditor?.split()],
      ['Undo timeline edit', () => timelineEditor?.restore(false)],
      ['Redo timeline edit', () => timelineEditor?.restore(true)],
      ['Fit timeline', () => timelineEditor?.setZoom(1)],
      ['Add caption here', () => $('addCueButton').click()],
    ]);
  };

  new ResizeObserver(() => {
    if (app.templateMode) window.renderTemplatePreview();
  }).observe($('templateCanvas'));

  applyRoute();
}

function getQuickEditCue() {
  const track = activeTrack();
  return track?.cues.find((cue) => cue.id === app.activeCue) ||
    track?.cues.find((cue) => $('video').currentTime >= cue.start && $('video').currentTime < cue.end) ||
    null;
}

function openCaptionQuickEdit() {
  const cue = getQuickEditCue();
  if (!cue) return notify('Pause on a caption to edit it.');
  app.activeCue = cue.id;
  $('quickCaptionText').value = cue.text;
  $('quickCaptionSize').value = app.project.style.fontSize;
  $('quickCaptionColor').value = app.project.style.color || '#ffffff';
  $('captionQuickEdit').hidden = false;
  $('quickCaptionText').focus();
}

async function copySubtitleDesignPrompt() {
  const cue = getQuickEditCue();
  const style = app.project?.style || app.config.defaultStyle || {};
  const project = app.project || {};
  const sample = cue?.text || activeTrack()?.cues.slice(0, 3).map((item) => item.text).join(' / ') || 'Add a representative subtitle line';
  const dimensions = project.media ? `${project.media.width}×${project.media.height}` : 'adapt to the source video';
  const prompt = [
    'Act as a world-class motion designer and subtitle readability specialist.',
    'Create a distinctive, production-ready subtitle visual direction for my video—not a generic social-caption clone.',
    `Video context: ${dimensions}; sample dialogue: “${sample.slice(0, 240)}”.`,
    `Current style starting point: ${style.font || 'sans serif'} ${style.fontSize || 58}px, ${style.color || 'white'} text, ${style.align || 'center'} aligned, at ${style.position || 80}% vertical position.`,
    'First infer the emotional tone and viewing context from the dialogue. Then propose 3 genuinely different compositions (different placement, line architecture, and background treatment—not just recolors).',
    'For each, specify: typography and available fallback, max characters per line, safe-area placement, text/accent/background colors with contrast rationale, word emphasis, and restrained entrance/exit motion.',
    'Keep every line readable over busy footage, avoid covering faces, respect mobile safe areas, preserve punctuation and exact wording, and avoid excessive bouncing/glow.',
    'Recommend one direction and give a concise implementation spec with concrete values. Do not invent or rewrite dialogue.',
  ].join('\n');
  try {
    await navigator.clipboard.writeText(prompt);
    notify('Subtitle design prompt copied. Paste it into your preferred AI.');
  } catch {
    const area = document.createElement('textarea');
    area.value = prompt;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    document.execCommand('copy');
    area.remove();
    notify('Subtitle design prompt copied. Paste it into your preferred AI.');
  }
}
