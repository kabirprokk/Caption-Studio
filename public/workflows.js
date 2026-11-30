function setupStudioWorkflows() {
  const home = document.createElement('main');
  home.id = 'homePage';
  const hwLabel = app.config?.gpuReady
    ? `${app.config.gpuName} · ${app.config.defaultModel || 'Whisper'}`
    : `Local CPU · ${app.config?.defaultModel || 'Whisper'}`;

  home.innerHTML =
    '<header class="home-top">' +
    '<div class="home-top-brand"><strong>Caption Studio</strong><span class="home-hw-badge">' + esc(hwLabel) + '</span></div>' +
    '<div class="home-top-actions"><button class="button quiet" id="homeTemplatesBtn">✦ Template Studio</button></div>' +
    '</header>' +
    '<section class="home-content">' +
    '<div class="home-intro">' +
    '<div><span class="home-kicker">YOUR PRIVATE WORKSPACE</span><h1>Every story starts here.</h1><p>Transcribe with GPU-accelerated Whisper Large-v3-Turbo, edit word-level timing, and render offline.</p></div>' +
    '<button class="button primary" id="homeNew">＋ New project</button>' +
    '</div>' +
    '<button id="homeContinue" class="continue-card" hidden><span class="continue-icon">▷</span><span><small>CONTINUE EDITING</small><strong id="continueName">Your last project</strong><span>Open in the editor →</span></span></button>' +
    '<div class="history-heading"><h2>Your projects <span id="historyCount"></span></h2><input id="homeSearch" type="search" placeholder="Search projects" aria-label="Search projects"></div>' +
    '<div id="homeHistory"></div>' +
    '<p id="homeNotice" role="status"></p>' +
    '</section>';
  document.body.append(home);

  let projects = [];

  const updateTopMode = (active) => {
    $('modeHome')?.classList.toggle('active', active === 'home');
    $('modeEditor')?.classList.toggle('active', active === 'editor');
    $('modeTemplates')?.classList.toggle('active', active === 'templates');
  };

  window.showStudioEditor = () => {
    document.body.classList.remove('home-view', 'template-view');
    updateTopMode('editor');
    if (location.hash !== '#editor') location.hash = 'editor';
    requestAnimationFrame(() => {
      fitVideo();
      drawCaption(true);
    });
  };

  const openProject = async (id) => {
    try {
      await loadProject(id);
      window.showStudioEditor();
    } catch (e) {
      $('homeNotice').textContent = e.message;
    }
  };

  const renderHistory = () => {
    const q = $('homeSearch').value.trim().toLowerCase();
    const list = projects.filter((p) => p.name.toLowerCase().includes(q));
    $('homeHistory').replaceChildren();
    $('historyCount').textContent = projects.length;

    for (const p of list) {
      const wrap = document.createElement('div');
      wrap.className = 'project-card-wrap';

      const card = document.createElement('button');
      card.className = 'project-card';
      card.innerHTML =
        `<div class="project-cover"><span>${p.hasVideo ? 'CC' : '♫'}</span><span class="project-duration">${clock(p.duration)}</span></div>` +
        `<div class="project-details"><strong>${esc(p.name)}</strong><span>${new Date(p.updated || p.created).toLocaleDateString()} · ${p.tracks} track${p.tracks === 1 ? '' : 's'}${p.exportsCount ? ` · ${p.exportsCount} export${p.exportsCount === 1 ? '' : 's'}` : ''}</span></div>`;
      card.onclick = () => openProject(p.id);

      const del = document.createElement('button');
      del.className = 'project-delete-btn';
      del.textContent = '×';
      del.title = `Delete ${p.name}`;
      del.setAttribute('aria-label', `Delete ${p.name}`);
      del.onclick = async (e) => {
        e.stopPropagation();
        if (!confirm(`Permanently delete project "${p.name}" and its local files?`)) return;
        try {
          await api(`/api/projects/${p.id}`, { method: 'DELETE' });
          if (app.project?.id === p.id) {
            app.project = null;
            localStorage.removeItem('captionStudioProject');
            renderProject();
          }
          projects = projects.filter((x) => x.id !== p.id);
          renderHistory();
          const last = projects.find((x) => x.id === localStorage.getItem('captionStudioProject')) || projects[0];
          $('homeContinue').hidden = !last;
          if (last) {
            $('continueName').textContent = last.name;
            $('homeContinue').onclick = () => openProject(last.id);
          }
          notify('Project deleted');
        } catch (err) {
          notify(err.message, true);
        }
      };

      wrap.append(card, del);
      $('homeHistory').append(wrap);
    }

    $('homeNotice').textContent = list.length
      ? ''
      : q
        ? 'No matching projects.'
        : 'Your projects will appear here. Click "+ New project" to import a video or audio file.';
  };

  window.openHome = async () => {
    window.leaveTemplateStudio?.();
    document.body.classList.add('home-view');
    updateTopMode('home');
    if (location.hash !== '#home') location.hash = 'home';
    $('video').pause();
    try {
      await flushSave();
      projects = await api('/api/projects');
      renderHistory();
      const last = projects.find((p) => p.id === localStorage.getItem('captionStudioProject')) || projects[0];
      $('homeContinue').hidden = !last;
      if (last) {
        $('continueName').textContent = last.name;
        $('homeContinue').onclick = () => openProject(last.id);
      }
    } catch (e) {
      $('homeNotice').textContent = e.message;
    }
  };

  $('homeSearch').oninput = renderHistory;
  $('railHome').onclick = window.openHome;
  $('brandHomeButton').onclick = window.openHome;
  $('modeHome').onclick = window.openHome;
  $('modeEditor').onclick = () => window.showStudioEditor();
  $('homeNew').onclick = () => $('fileInput').click();

  window.addEventListener('hashchange', () => {
    if (location.hash === '#editor') {
      window.leaveTemplateStudio?.();
      document.body.classList.remove('home-view');
      updateTopMode('editor');
    } else if (location.hash !== '#templates') {
      window.openHome();
    }
  });

  if (location.hash === '#editor' && app.project) {
    window.showStudioEditor();
  } else if (location.hash !== '#templates') {
    window.openHome();
  }

  $('translateEnglish').checked = false;
  $('languageSelect').value = 'auto';

  $('saveTemplate').onclick = async () => {
    const style = app.project?.style || app.config.defaultStyle;
    const name = $('templateName').value.trim() || 'My caption style';
    try {
      const t = await api('/api/templates', {
        method: 'POST',
        ...json({ name, style }),
      });
      app.config.presets.push(t);
      app.category = 'My templates';
      renderCategories();
      renderPresets();
      $('templateName').value = '';
      $('templateSaveStatus').textContent = `Saved "${t.name}" to My templates.`;
      notify(`Template "${t.name}" saved`);
    } catch (e) {
      notify(e.message, true);
    }
  };
}
