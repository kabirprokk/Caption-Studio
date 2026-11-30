(function (root) {
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const uid = () =>
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

  function layoutLanes(cues, duration, width, minWidth = 28, gap = 6) {
    const ends = [];
    const items = [];
    const safeDur = Math.max(0.01, duration || 1);
    const safeW = Math.max(1, width || 1);
    const sorted = [...cues].sort(
      (a, b) => a.start - b.start || a.end - b.end || String(a.id).localeCompare(String(b.id))
    );
    for (const cue of sorted) {
      const left = clamp((cue.start / safeDur) * safeW, 0, safeW);
      const actualWidth = Math.max(1, ((cue.end - cue.start) / safeDur) * safeW);
      const size = Math.min(Math.max(minWidth, actualWidth), Math.max(1, safeW - left));
      let row = ends.findIndex((end) => end + gap <= left);
      if (row < 0) row = ends.length;
      ends[row] = left + size;
      items.push({ id: cue.id, row, left, width: size, actualWidth });
    }
    return { items, rows: Math.max(1, ends.length) };
  }

  function bounds(cue, delta, edge, duration) {
    const length = cue.end - cue.start;
    if (edge === 'start') return { start: clamp(cue.start + delta, 0, cue.end - 0.1), end: cue.end };
    if (edge === 'end') return { start: cue.start, end: clamp(cue.end + delta, cue.start + 0.1, duration) };
    const start = clamp(cue.start + delta, 0, Math.max(0, duration - length));
    return { start, end: start + length };
  }

  function split(cue, time) {
    if (!cue || time <= cue.start + 0.05 || time >= cue.end - 0.05) return null;
    let left;
    let right;
    let leftWords = [];
    let rightWords = [];
    if (cue.words?.length > 1) {
      leftWords = cue.words.filter((w) => w.start < time).map((w) => ({ ...w, end: Math.min(w.end, time) }));
      rightWords = cue.words.filter((w) => w.start >= time).map((w) => ({ ...w }));
      left = leftWords.map((w) => w.text).join(' ');
      right = rightWords.map((w) => w.text).join(' ');
    }
    if (!left || !right) {
      const words = cue.text.trim().split(/\s+/).filter(Boolean);
      if (words.length < 2) return null;
      const at = clamp(Math.round((words.length * (time - cue.start)) / (cue.end - cue.start)), 1, words.length - 1);
      left = words.slice(0, at).join(' ');
      right = words.slice(at).join(' ');
      leftWords = [];
      rightWords = [];
    }
    return [
      { ...cue, end: time, text: left, words: leftWords },
      { ...cue, start: time, text: right, words: rightWords },
    ];
  }

  const format = (n) => `${Math.floor(n / 60).toString().padStart(2, '0')}:${(n % 60).toFixed(1).padStart(4, '0')}`;

  class TimelineEditor {
    constructor(host) {
      this.host = host;
      this.zoom = 1;
      this.undoStack = [];
      this.redoStack = [];
      this.time = 0;

      const wrapper = document.createElement('div');
      wrapper.style.display = 'contents';
      wrapper.innerHTML =
        '<div class="timeline-controls">' +
        '<button id="splitCaption" aria-label="Split caption" title="Split caption at playhead (S)">✂</button>' +
        '<button id="timelineUndo" aria-label="Undo timeline edit" title="Undo (Ctrl+Z)">↶</button>' +
        '<button id="timelineRedo" aria-label="Redo timeline edit" title="Redo (Ctrl+Shift+Z)">↷</button>' +
        '<span class="timeline-selection"></span>' +
        '<div class="timeline-zoom">' +
        '<button id="zoomOut" aria-label="Zoom out">−</button>' +
        '<input id="timelineZoom" aria-label="Timeline zoom" type="range" min="1" max="12" step="0.25" value="1">' +
        '<button id="zoomIn" aria-label="Zoom in">+</button>' +
        '<button id="fitTimeline">Fit</button>' +
        '</div></div>' +
        '<div class="timeline-scroll" tabindex="0" aria-label="Subtitle timeline">' +
        '<div class="timeline-content">' +
        '<div class="time-ruler" aria-label="Seek video"></div>' +
        '<div class="timeline-lane" aria-label="Subtitles"></div>' +
        '<div id="timelinePlayhead" role="slider" tabindex="0" aria-label="Playhead"><span></span></div>' +
        '</div></div>';
      host.append(wrapper);

      this.scroller = host.querySelector('.timeline-scroll');
      this.content = host.querySelector('.timeline-content');
      this.lane = host.querySelector('.timeline-lane');
      this.ruler = host.querySelector('.time-ruler');
      this.head = host.querySelector('#timelinePlayhead');

      host.querySelector('#zoomIn').onclick = () => this.setZoom(this.zoom + 1);
      host.querySelector('#zoomOut').onclick = () => this.setZoom(this.zoom - 1);
      host.querySelector('#fitTimeline').onclick = () => this.setZoom(1);
      host.querySelector('#timelineZoom').oninput = (e) => this.setZoom(Number(e.target.value));
      host.querySelector('#splitCaption').onclick = () => this.split();
      host.querySelector('#timelineUndo').onclick = () => this.restore(false);
      host.querySelector('#timelineRedo').onclick = () => this.restore(true);

      this.ruler.onpointerdown = (e) => this.scrub(e);
      this.head.onpointerdown = (e) => this.scrub(e);
      this.lane.onpointerdown = (e) => {
        if (e.target === this.lane) this.scrub(e);
      };

      this.scroller.onkeydown = (e) => {
        if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
          e.preventDefault();
          this.restore(e.shiftKey);
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault();
          this.seek(this.time + (e.key === 'ArrowLeft' ? -0.1 : 0.1));
        } else if (e.key.toLowerCase() === 's' && !e.ctrlKey && !e.metaKey) {
          e.preventDefault();
          this.split();
        }
      };

      this.resize = new ResizeObserver(() => {
        this.drawRuler();
        this.arrange();
      });
      this.resize.observe(this.scroller);
    }

    update(options) {
      if (this.key !== options.key) {
        this.key = options.key;
        this.undoStack = [];
        this.redoStack = [];
        this.zoom = 1;
        this.scroller.scrollLeft = 0;
      }
      this.options = options;
      this.duration = Math.max(0.1, options.duration || 1);
      this.cues = options.cues || [];
      this.activeId = options.activeId;
      if (this.dragging) return;

      this.content.style.width = `${this.zoom * 100}%`;
      this.host.querySelector('#timelineZoom').value = this.zoom;
      this.lane.replaceChildren();

      this.cues.forEach((c) => {
        const b = document.createElement('button');
        b.className = 'timeline-clip';
        b.dataset.cueId = c.id;
        b.title = `${format(c.start)} – ${format(c.end)} · ${c.text}`;
        b.setAttribute('aria-label', c.text);
        b.classList.toggle('selected', c.id === this.activeId);

        const label = document.createElement('span');
        label.className = 'clip-label';
        label.textContent = c.text;
        b.append(label);

        const time = document.createElement('span');
        time.className = 'clip-time';
        time.textContent = `${format(c.start)} → ${format(c.end)}`;
        b.append(time);

        for (const edge of ['start', 'end']) {
          const h = document.createElement('span');
          h.className = `trim-handle trim-${edge}`;
          h.dataset.edge = edge;
          h.title = `Drag to trim ${edge}`;
          b.append(h);
        }

        this.place(b, c);
        b.onpointerdown = (e) => this.drag(e, c, b);
        b.onkeydown = (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            this.seek(c.start);
            this.options.onSelect(c.id);
          }
        };
        this.lane.append(b);
      });

      this.drawRuler();
      this.arrange();
      this.setTime(options.time || 0);
      this.buttons();
    }

    place(b, c) {
      b.style.left = `${(c.start / this.duration) * 100}%`;
      b.style.width = `${(Math.max(0, c.end - c.start) / this.duration) * 100}%`;
    }

    arrange() {
      if (!this.cues || !this.duration) return;
      const layout = layoutLanes(this.cues, this.duration, this.content.clientWidth);
      const elements = new Map([...this.lane.querySelectorAll('.timeline-clip')].map((b) => [b.dataset.cueId, b]));
      for (const item of layout.items) {
        const b = elements.get(item.id);
        if (!b) continue;
        b.style.left = `${item.left}px`;
        b.style.width = `${item.width}px`;
        b.style.top = `${item.row * 52}px`;
        b.dataset.row = item.row;
        b.classList.toggle('compact', item.width < 70);
        b.style.setProperty('--duration-width', `${Math.min(100, (item.actualWidth / item.width) * 100)}%`);
      }
      this.lane.style.height = `${layout.rows * 52}px`;
      this.content.style.height = `${layout.rows * 52 + 48}px`;
      this.host.querySelector('.timeline-selection').textContent =
        `${this.cues.length} caption${this.cues.length === 1 ? '' : 's'} · ${layout.rows} ${layout.rows === 1 ? 'row' : 'rows'}`;
    }

    setZoom(value) {
      const width = this.content.clientWidth || 1;
      const viewport = this.scroller.clientWidth;
      const anchor = (this.scroller.scrollLeft + viewport / 2) / width;
      this.zoom = clamp(value, 1, 12);
      this.content.style.width = `${this.zoom * 100}%`;
      this.host.querySelector('#timelineZoom').value = this.zoom;
      this.scroller.scrollLeft =
        this.zoom === 1 ? 0 : Math.max(0, anchor * this.content.clientWidth - viewport / 2);
      this.drawRuler();
      this.arrange();
    }

    drawRuler() {
      if (!this.duration) return;
      const width = this.content.clientWidth || 1;
      const target = this.duration / Math.max(1, width / 90);
      const base = 10 ** Math.floor(Math.log10(Math.max(0.01, target)));
      const step = [1, 2, 5, 10].map((n) => n * base).find((n) => n >= target) || base * 10;
      this.ruler.replaceChildren();
      for (let t = 0; t <= this.duration + 0.0001; t += step) {
        const s = document.createElement('span');
        s.textContent = format(Math.min(t, this.duration));
        s.style.left = `${(Math.min(t, this.duration) / this.duration) * 100}%`;
        this.ruler.append(s);
      }
    }

    setTime(t) {
      this.time = clamp(t, 0, this.duration || 1);
      this.head.style.left = `${(this.time / this.duration) * 100}%`;
      this.head.setAttribute('aria-valuenow', this.time.toFixed(2));
      this.head.setAttribute('aria-valuemin', '0');
      this.head.setAttribute('aria-valuemax', String(this.duration));
    }

    seek(t) {
      this.setTime(t);
      this.options?.onSeek(this.time);
    }

    at(e) {
      const r = this.content.getBoundingClientRect();
      return clamp(((e.clientX - r.left) / Math.max(1, r.width)) * this.duration, 0, this.duration);
    }

    scrub(e) {
      if (e.button !== 0) return;
      e.preventDefault();
      const target = e.currentTarget;
      target.setPointerCapture(e.pointerId);
      this.seek(this.at(e));
      const move = (ev) => this.seek(this.at(ev));
      const stop = () => {
        target.removeEventListener('pointermove', move);
        target.removeEventListener('pointerup', stop);
        target.removeEventListener('pointercancel', stop);
      };
      target.addEventListener('pointermove', move);
      target.addEventListener('pointerup', stop);
      target.addEventListener('pointercancel', stop);
    }

    snapshot() {
      return structuredClone(this.cues);
    }

    remember(before) {
      this.undoStack.push(before);
      if (this.undoStack.length > 50) this.undoStack.shift();
      this.redoStack = [];
      this.buttons();
    }

    buttons() {
      this.host.querySelector('#timelineUndo').disabled = !this.undoStack.length;
      this.host.querySelector('#timelineRedo').disabled = !this.redoStack.length;
      this.host.querySelector('#splitCaption').disabled = !this.cues.length;
    }

    commit(cues) {
      this.options.onChange(cues);
    }

    restore(redo) {
      const from = redo ? this.redoStack : this.undoStack;
      const to = redo ? this.undoStack : this.redoStack;
      if (!from.length) return;
      to.push(this.snapshot());
      this.commit(from.pop());
      this.buttons();
    }

    drag(e, cue, button) {
      if (e.button !== 0) return;
      e.preventDefault();
      this.options.onPause();
      this.dragging = true;
      button.setPointerCapture(e.pointerId);

      const original = { ...cue };
      const before = this.snapshot();
      const x = e.clientX;
      const width = this.content.clientWidth || 1;
      const edge = e.target.dataset.edge;
      const initialScroll = this.scroller.scrollLeft;
      let changed = false;

      this.activeId = cue.id;
      this.lane.querySelectorAll('button').forEach((b) => b.classList.toggle('selected', b === button));
      button.classList.add('dragging');

      const move = (ev) => {
        const viewport = this.scroller.getBoundingClientRect();
        if (ev.clientX > viewport.right - 24) this.scroller.scrollLeft += 12;
        else if (ev.clientX < viewport.left + 24) this.scroller.scrollLeft -= 12;

        const dx = ev.clientX - x + this.scroller.scrollLeft - initialScroll;
        if (!changed && Math.abs(dx) < 4) return;
        changed = true;
        const next = bounds(original, (dx / width) * this.duration, edge, this.duration);
        Object.assign(cue, next);
        this.arrange();
        button.title = `${format(cue.start)} – ${format(cue.end)} · ${cue.text}`;
        button.querySelector('.clip-time').textContent = `${format(cue.start)} → ${format(cue.end)}`;
        this.setTime(edge === 'end' ? cue.end : cue.start);
        this.options.onSeek(this.time);
      };

      const finish = (ev) => {
        button.removeEventListener('pointermove', move);
        button.removeEventListener('pointerup', finish);
        button.removeEventListener('pointercancel', cancel);
        button.classList.remove('dragging');
        this.dragging = false;
        if (changed) {
          const delta = cue.start - original.start;
          cue.words = edge
            ? []
            : (original.words || []).map((w) => ({ ...w, start: w.start + delta, end: w.end + delta }));
          this.remember(before);
          this.options.onSelect(cue.id);
          this.commit(this.cues.slice().sort((a, b) => a.start - b.start));
        } else {
          this.seek(this.at(ev));
          this.options.onSelect(cue.id);
        }
      };

      const cancel = () => {
        Object.assign(cue, original);
        this.dragging = false;
        button.classList.remove('dragging');
        this.arrange();
        button.removeEventListener('pointermove', move);
        button.removeEventListener('pointerup', finish);
        button.removeEventListener('pointercancel', cancel);
      };

      button.addEventListener('pointermove', move);
      button.addEventListener('pointerup', finish);
      button.addEventListener('pointercancel', cancel);
    }

    split() {
      const cue =
        this.cues.find((c) => this.time > c.start + 0.05 && this.time < c.end - 0.05 && c.id === this.activeId) ||
        this.cues.find((c) => this.time > c.start + 0.05 && this.time < c.end - 0.05);
      const parts = split(cue, this.time);
      if (!parts) {
        this.options.onNotice('Place the playhead inside a caption containing at least two words.');
        return;
      }
      this.remember(this.snapshot());
      parts[1].id = uid();
      this.commit(this.cues.flatMap((c) => (c === cue ? parts : [c])));
    }
  }

  if (typeof module !== 'undefined') module.exports = { bounds, split, layoutLanes };
  if (root) root.TimelineEditor = TimelineEditor;
})(typeof window !== 'undefined' ? window : null);
