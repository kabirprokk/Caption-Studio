function setupEditorExtras() {
  let previousProject = null;
  let aiDesigns = [];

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
    '<span class="home-kicker">LIVE TEMPLATE STUDIO</span>' +
    '<h1>Design your signature caption look.</h1>' +
    '<p>Fine-tune every detail, preview on different backgrounds, and save your look. Captions stay crisp when exported at 2K or 4K.</p>' +
    '<section class="ai-layout-studio" aria-labelledby="aiLayoutHeading">' +
    '<div class="ai-layout-copy"><strong id="aiLayoutHeading">AI Layout Engine</strong><span>Describe the vibe in a few words. Get four distinct, editable directions instantly.</span></div>' +
    '<div class="ai-layout-controls">' +
    '<input id="aiLayoutBrief" maxlength="240" placeholder="e.g. luxury skincare, dreamy but readable" aria-label="Describe your caption direction">' +
    '<select id="aiLayoutMood" aria-label="Creative direction"><option value="auto">Auto direction</option><option value="clean">Clean</option><option value="editorial">Editorial</option><option value="cinematic">Cinematic</option><option value="energetic">Energetic</option><option value="neon">Neon</option><option value="playful">Playful</option><option value="retro">Retro</option><option value="educational">Educational</option></select>' +
    '<select id="aiLayoutFormat" aria-label="Video shape"><option value="portrait">Vertical</option><option value="landscape">Landscape</option><option value="square">Square</option></select>' +
    '<button class="button primary" id="generateAiLayouts">Create 4 directions</button>' +
    '</div><div class="ai-layout-results" id="aiLayoutResults" aria-live="polite"></div>' +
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
  $('generateAiLayouts').onclick = async () => {
    const button = $('generateAiLayouts');
    const brief = $('aiLayoutBrief').value.trim();
    button.disabled = true;
    button.textContent = 'Designing…';
    try {
      const result = await api('/api/ai/layouts', {
        method: 'POST',
        ...json({
          brief,
          mood: $('aiLayoutMood').value,
          format: $('aiLayoutFormat').value,
          count: 4,
          includeStyles: true,
        }),
      });
      aiDesigns = result.designs || [];
      $('aiLayoutResults').innerHTML = aiDesigns.map((design, index) =>
        `<button class="ai-design-option" type="button" data-ai-design="${index}"><span class="ai-design-index">0${index + 1}</span><span class="ai-design-text"><strong>${esc(design.name)}</strong><small>${esc(design.description)}</small></span><span class="ai-design-arrow" aria-hidden="true">↗</span></button>`
      ).join('');
      for (const option of $('aiLayoutResults').querySelectorAll('[data-ai-design]')) {
        option.onclick = () => {
          const design = aiDesigns[Number(option.dataset.aiDesign)];
          if (!design || !app.project) return;
          app.project.style = { ...app.config.defaultStyle, ...design.style };
          app.project.presetId = null;
          updateStyleControls();
          renderPresets();
          window.renderTemplatePreview();
          notify(`${design.name} applied — fine-tune or save it from the inspector.`);
        };
      }
      notify(`${aiDesigns.length} distinct design directions ready.`);
    } catch (error) {
      notify(error.message, true);
    } finally {
      button.disabled = false;
      button.textContent = 'Create 4 directions';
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
    const stop = () => {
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
      openCaptionQuickEdit();
      return;
    }
    if (e.button === 0) $('playButton').click();
  };
  $('captionText').onpointerdown = (e) => {
    if (!app.project || app.templateMode || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const shell = $('videoShell');
    const rect = shell.getBoundingClientRect();
    const start = Number(app.project.style.position) || 80;
    const move = (event) => {
      app.project.style.position = Math.max(5, Math.min(95, start + ((event.clientY - e.clientY) / rect.height) * 100));
      updateStyleControls();
      drawCaption();
      scheduleSave();
    };
    const stop = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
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
