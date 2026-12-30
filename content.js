(() => {
  'use strict';

  const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3];
  const MIN_WIDTH = 200;
  const MIN_HEIGHT = 120;
  const IDLE_MS = 2500;

  const TEXT = Object.fromEntries(
    ['playPause', 'seek', 'muteUnmute', 'volume', 'playbackSpeed', 'keepVisible', 'taggedPeople', 'support']
      .map((key) => [key, chrome.i18n.getMessage(key)]));

  const prefs = { volume: null, muted: null, speed: null, pinned: false };

  const store = globalThis.chrome?.storage?.local;
  store?.get(prefs, (saved) => {
    Object.assign(prefs, saved);
    document.querySelectorAll('video').forEach(applyPrefs);
  });
  globalThis.chrome?.storage?.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    for (const [key, { newValue }] of Object.entries(changes)) {
      if (key in prefs) prefs[key] = newValue;
    }
    document.querySelectorAll('video').forEach(applyPrefs);
  });

  function savePrefs(patch) {
    Object.assign(prefs, patch);
    store?.set(patch);
  }

  const enforceLog = new WeakMap();

  function mayEnforce(video) {
    const now = performance.now();
    const recent = (enforceLog.get(video) || []).filter((t) => now - t < 1000);
    if (recent.length >= 8) return false;
    recent.push(now);
    enforceLog.set(video, recent);
    return true;
  }

  function applyVolume(video) {
    if (prefs.volume !== null && Math.abs(video.volume - prefs.volume) > 0.001 && mayEnforce(video)) {
      video.volume = prefs.volume;
    }
  }

  function setMuted(video, muted) {
    if (video.muted !== muted && mayEnforce(video)) video.muted = muted;
  }

  function visibleArea(rect) {
    return Math.max(0, Math.min(rect.right, window.innerWidth) - Math.max(rect.left, 0)) *
      Math.max(0, Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0));
  }

  function frontVideo() {
    const all = [...document.querySelectorAll('video')];
    const inDialog = all.filter((video) => video.closest('[role="dialog"]'));
    let front = null;
    let largest = 0;
    for (const video of inDialog.length ? inDialog : all) {
      if (video.paused) continue;
      const rect = video.getBoundingClientRect();
      const area = visibleArea(rect);
      if (area <= largest) continue;
      const x = (Math.max(rect.left, 0) + Math.min(rect.right, window.innerWidth)) / 2;
      const y = (Math.max(rect.top, 0) + Math.min(rect.bottom, window.innerHeight)) / 2;
      if (!inDialog.length && isCovered(video, rect, x, y)) continue;
      front = video;
      largest = area;
    }
    return front;
  }

  function syncAudio() {
    if (prefs.muted === null) return;
    if (!prefs.muted && navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    const front = frontVideo();
    if (!front) return;
    setMuted(front, prefs.muted);
    for (const video of document.querySelectorAll('video')) {
      if (video !== front && !video.paused) setMuted(video, true);
    }
  }

  function applySpeed(video) {
    if (prefs.speed !== null && video.playbackRate !== prefs.speed && mayEnforce(video)) {
      video.defaultPlaybackRate = prefs.speed;
      video.playbackRate = prefs.speed;
    }
  }

  function applyPrefs(video) {
    applyVolume(video);
    applySpeed(video);
  }

  for (const type of ['loadedmetadata', 'play', 'playing', 'volumechange', 'ratechange']) {
    document.addEventListener(type, (event) => {
      const video = event.target;
      if (!(video instanceof HTMLVideoElement)) return;
      applyPrefs(video);
      syncAudio();
    }, true);
  }

  const CSS = `
    :host { all: initial; }
    .bar {
      position: fixed; display: flex; flex-direction: column; gap: 8px; color: #fff;
      font: 600 12px/1 -apple-system, "Segoe UI", Roboto, sans-serif; pointer-events: none;
      user-select: none; visibility: hidden; transition: visibility .15s;
    }
    .bar.on { visibility: visible; }
    .row { display: flex; align-items: center; gap: 6px; }
    button { all: unset; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; }
    .chip, .menu {
      box-sizing: border-box; border-radius: 16px; background: rgba(38, 38, 38, .55);
      backdrop-filter: blur(3px); pointer-events: auto;
    }
    .chip {
      display: flex; align-items: center; height: 28px; min-width: 28px; flex: none;
      opacity: 0; transition: opacity .15s;
    }
    .bar.on .chip { opacity: 1; }
    .chip[hidden] { display: none; }
    button.chip { justify-content: center; }
    button.chip:hover { background: rgba(80, 80, 80, .6); }
    button.chip.active { background: rgba(255, 255, 255, .35); }
    .track { flex: 1; min-width: 0; gap: 8px; padding: 0 12px; }
    .time { font-variant-numeric: tabular-nums; }
    .speed, .support { padding: 0 6px; }
    .level { padding: 0 10px; }
    .narrow .level { display: none; }
    .spacer { flex: 1; }
    input[type=range] {
      appearance: none; background: transparent; margin: 0; height: 16px; cursor: pointer; min-width: 0;
    }
    input[type=range]:disabled { opacity: .5; }
    input[type=range]::-webkit-slider-runnable-track {
      height: 4px; border-radius: 2px;
      background: linear-gradient(to right, #fff var(--fill, 0%), rgba(255, 255, 255, .35) var(--fill, 0%));
    }
    input[type=range]::-webkit-slider-thumb {
      appearance: none; width: 12px; height: 12px; margin-top: -4px; border-radius: 50%; background: #fff;
    }
    .seek { flex: 1; }
    .volume { width: 70px; }
    svg { width: 12px; height: 12px; fill: currentColor; }
    .menu {
      position: absolute; left: 0; bottom: 100%; margin-bottom: 8px; display: none;
      grid-template-columns: repeat(5, 1fr); gap: 2px; padding: 4px;
    }
    .menu.open { display: grid; }
    .menu button { min-width: 36px; height: 28px; border-radius: 12px; }
    .menu button:hover { background: rgba(255, 255, 255, .18); }
    .menu button.active { background: rgba(255, 255, 255, .35); }
  `;

  const IG_MUTED = 'M1.5 13.3c-.8 0-1.5.7-1.5 1.5v18.4c0 .8.7 1.5 1.5 1.5h8.7l12.9 12.9c.9.9 2.5.3 2.5-1v-9.8c0-.4-.2-.8-.4-1.1l-22-22c-.3-.3-.7-.4-1.1-.4h-.6zm46.8 31.4-5.5-5.5C44.9 36.6 48 31.4 48 24c0-11.4-7.2-17.4-7.2-17.4-.6-.6-1.6-.6-2.2 0L37.2 8c-.6.6-.6 1.6 0 2.2 0 0 5.7 5 5.7 13.8 0 5.4-2.1 9.3-3.8 11.6L35.5 32c1.1-1.7 2.3-4.4 2.3-8 0-6.8-4.1-10.3-4.1-10.3-.6-.6-1.6-.6-2.2 0l-1.4 1.4c-.6.6-.6 1.6 0 2.2 0 0 2.6 2 2.6 6.7 0 1.8-.4 3.2-.9 4.3L25.5 22V1.4c0-1.3-1.6-1.9-2.5-1L13.5 10 3.3-.3c-.6-.6-1.5-.6-2.1 0L-.2 1.1c-.6.6-.6 1.5 0 2.1L4 7.6l26.8 26.8 13.9 13.9c.6.6 1.5.6 2.1 0l1.4-1.4c.7-.6.7-1.6.1-2.2z';
  const IG_SOUND = 'M16.636 7.028a1.5 1.5 0 10-2.395 1.807 5.365 5.365 0 011.103 3.17 5.378 5.378 0 01-1.105 3.176 1.5 1.5 0 102.395 1.806 8.396 8.396 0 001.71-4.981 8.39 8.39 0 00-1.708-4.978zm3.73-2.332A1.5 1.5 0 1018.04 6.59 8.823 8.823 0 0120 12.007a8.798 8.798 0 01-1.96 5.415 1.5 1.5 0 002.326 1.894 11.672 11.672 0 002.635-7.31 11.682 11.682 0 00-2.635-7.31zm-8.963-3.613a1.001 1.001 0 00-1.082.187L5.265 6H2a1 1 0 00-1 1v10.003a1 1 0 001 1h3.265l5.01 4.682.02.021a1 1 0 001.704-.814L12.005 2a1 1 0 00-.602-.917z';

  const ICONS = {
    play: ['0 0 24 24', 'M7 4v16l13-8z'],
    pause: ['0 0 24 24', 'M6 4h4v16H6zM14 4h4v16h-4z'],
    sound: ['0 0 24 24', IG_SOUND],
    muted: ['0 0 48 48', IG_MUTED],
    pin: ['0 0 24 24', 'M15 3l6 6-1.4 1.4-.7-.3-3.9 3.9.3 4.3-1.4 1.4-4-4L4.5 21 3 19.5 8.3 14.1l-4-4 1.4-1.4 4.3.3 3.9-3.9-.3-.7z'],
  };

  const CONTROL = 'button, [role="button"]';
  const MUTE_LABELS = '[aria-label="Toggle audio"], [aria-label^="Audio is"]';
  const MUTE_SHAPES = `path[d^="${IG_MUTED.slice(0, 40)}"], path[d^="${IG_SOUND.slice(0, 40)}"]`;
  const TAG_LABELS = /^(tags|marca[çc][õo]es|marcados|etiquetas)$/i;

  function isTagsIcon(svg, box, x, y, rect) {
    if (TAG_LABELS.test(svg.getAttribute('aria-label') || '')) return true;
    return box.width <= 32 && svg.getBoundingClientRect().width <= 16 &&
      x - rect.left <= 56 && rect.bottom - y <= 56;
  }

  function hideNativeControls() {
    for (const svg of document.querySelectorAll('button svg, [role="button"] svg')) {
      const control = svg.closest(CONTROL);
      const box = control.getBoundingClientRect();
      if (!box.width || box.width > 48 || box.height > 48) continue;
      const x = box.left + box.width / 2;
      const y = box.top + box.height / 2;
      const video = [...videos].find((v) => contains(v.getBoundingClientRect(), x, y));
      if (!video) continue;
      let kind;
      if (svg.matches(MUTE_LABELS) || svg.querySelector(MUTE_SHAPES)) kind = 'mute';
      else if (isTagsIcon(svg, box, x, y, video.getBoundingClientRect())) kind = 'tags';
      else continue;
      let node = control;
      while (node.parentElement && node.parentElement !== document.body) {
        const outer = node.parentElement.getBoundingClientRect();
        if (outer.width > box.width + 2 || outer.height > box.height + 2) break;
        node = node.parentElement;
      }
      node.dataset.igvc = kind;
      node.style.setProperty('display', 'none', 'important');
    }
  }

  function nativeTags(video) {
    const frame = frameOf(video, video.getBoundingClientRect());
    let node = video;
    while (node !== frame) {
      node = node.parentElement;
      const found = node.querySelector('[data-igvc="tags"]');
      if (found) return found.matches(CONTROL) ? found : found.querySelector(CONTROL);
    }
    return null;
  }

  const host = document.createElement('div');
  host.id = 'ig-video-controls';
  host.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;z-index:2147483647;';
  const root = host.attachShadow({ mode: 'open' });
  root.append(el('style', { textContent: CSS }));

  for (const type of ['click', 'dblclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup',
    'touchstart', 'touchend', 'keydown', 'keyup']) {
    host.addEventListener(type, (event) => event.stopPropagation());
  }

  function el(tag, props = {}, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  }

  function icon(name) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    const [viewBox, shape] = ICONS[name];
    svg.setAttribute('viewBox', viewBox);
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', shape);
    path.setAttribute('fill-rule', 'evenodd');
    svg.append(path);
    return svg;
  }

  function setIcon(button, name) {
    if (button.dataset.icon === name) return;
    button.dataset.icon = name;
    button.replaceChildren(icon(name));
  }

  function button(title, onClick, className = '') {
    const node = el('button', { type: 'button', title, className });
    node.addEventListener('mousedown', (event) => event.preventDefault());
    node.addEventListener('click', (event) => {
      event.preventDefault();
      onClick();
    });
    return node;
  }

  function createBar(video) {
    const ui = { dragging: false };

    const play = button(TEXT.playPause, () => {
      if (video.paused) video.play().catch(() => {});
      else video.pause();
    }, 'chip');

    const current = el('span', { className: 'time' });
    const total = el('span', { className: 'time' });
    const seek = el('input', { type: 'range', className: 'seek', min: 0, max: 1000, step: 'any', title: TEXT.seek });
    seek.addEventListener('pointerdown', () => { ui.dragging = true; });
    seek.addEventListener('input', () => {
      if (Number.isFinite(video.duration)) video.currentTime = (seek.value / 1000) * video.duration;
    });

    const mute = button(TEXT.muteUnmute, () => {
      const muted = !(video.muted || video.volume === 0);
      const patch = { muted };
      if (!muted && video.volume === 0) patch.volume = 0.5;
      savePrefs(patch);
      if (patch.volume !== undefined) video.volume = patch.volume;
      video.muted = muted;
    }, 'chip');

    const volume = el('input', { type: 'range', className: 'volume', min: 0, max: 1, step: 0.01, title: TEXT.volume });
    volume.addEventListener('input', () => {
      const value = Number(volume.value);
      savePrefs({ volume: value, muted: value === 0 });
      video.volume = value;
      video.muted = value === 0;
      document.querySelectorAll('video').forEach(applyVolume);
    });
    for (const range of [seek, volume]) {
      range.addEventListener('pointerup', () => { ui.dragging = false; range.blur(); });
      range.addEventListener('pointercancel', () => { ui.dragging = false; range.blur(); });
    }

    const menu = el('div', { className: 'menu' });
    const speed = button(TEXT.playbackSpeed, () => menu.classList.toggle('open'), 'chip speed');
    const options = SPEEDS.map((rate) => {
      const option = button(`${rate}x`, () => {
        savePrefs({ speed: rate });
        video.defaultPlaybackRate = rate;
        video.playbackRate = rate;
        document.querySelectorAll('video').forEach(applySpeed);
        menu.classList.remove('open');
      });
      option.textContent = `${rate}x`;
      return option;
    });
    menu.append(...options);

    const pin = button(TEXT.keepVisible, () => savePrefs({ pinned: !prefs.pinned }), 'chip');
    pin.append(icon('pin'));

    const support = button(TEXT.support, () => chrome.runtime.sendMessage('open-popup'), 'chip support');
    support.textContent = '$/?';

    const tags = button(TEXT.taggedPeople, () => nativeTags(video)?.click(), 'chip');
    tags.hidden = true;

    const bar = el('div', { className: 'bar' },
      el('div', { className: 'row' }, el('div', { className: 'chip track' }, current, seek, total)),
      el('div', { className: 'row' }, tags, play, speed, pin, support, el('span', { className: 'spacer' }),
        el('div', { className: 'chip level' }, volume), mute),
      menu);
    root.append(bar);

    return Object.assign(ui, { bar, play, current, total, seek, mute, volume, menu, speed, options, pin, tags });
  }

  function formatTime(seconds) {
    if (!Number.isFinite(seconds)) return '--:--';
    const s = Math.floor(seconds);
    const pad = (n) => String(n).padStart(2, '0');
    const h = Math.floor(s / 3600);
    const m = Math.floor(s / 60) % 60;
    return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
  }

  function setText(node, text) {
    if (node.textContent !== text) node.textContent = text;
  }

  function refresh(ui, video) {
    const duration = video.duration;
    const seekable = Number.isFinite(duration) && duration > 0;
    ui.seek.disabled = !seekable;
    if (!ui.dragging) ui.seek.value = seekable ? (video.currentTime / duration) * 1000 : 0;
    setText(ui.current, formatTime(video.currentTime));
    setText(ui.total, formatTime(duration));
    setIcon(ui.play, video.paused ? 'play' : 'pause');
    const silent = video.muted || video.volume === 0;
    setIcon(ui.mute, silent ? 'muted' : 'sound');
    ui.volume.value = silent ? 0 : video.volume;
    ui.seek.style.setProperty('--fill', `${ui.seek.value / 10}%`);
    ui.volume.style.setProperty('--fill', `${ui.volume.value * 100}%`);
    setText(ui.speed, `${video.playbackRate}x`);
    ui.options.forEach((option, i) => option.classList.toggle('active', SPEEDS[i] === video.playbackRate));
    ui.pin.classList.toggle('active', prefs.pinned);
    const native = nativeTags(video);
    ui.tags.hidden = !native;
    const shape = native?.querySelector('svg');
    if (shape && !ui.tags.firstChild) {
      const copy = shape.cloneNode(true);
      copy.querySelector('title')?.remove();
      ui.tags.append(copy);
    }
  }

  const mouse = { x: -1, y: -1, movedAt: 0 };
  window.addEventListener('mousemove', (event) => {
    Object.assign(mouse, { x: event.clientX, y: event.clientY, movedAt: performance.now() });
  }, true);
  document.documentElement.addEventListener('mouseleave', () => { mouse.x = mouse.y = -1; });

  function contains(rect, x, y) {
    return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
  }

  function frameOf(video, rect) {
    const limit = rect.width * rect.height * 1.6;
    let node = video;
    while (node.parentElement && node.parentElement !== document.body) {
      const box = node.parentElement.getBoundingClientRect();
      if (box.width * box.height > limit) break;
      node = node.parentElement;
    }
    return node;
  }

  function isCovered(video, rect, x, y) {
    const top = document.elementsFromPoint(x, y).find((node) => node !== host);
    return Boolean(top) && !frameOf(video, rect).contains(top);
  }

  function place(ui, video) {
    const rect = video.getBoundingClientRect();
    const left = Math.max(rect.left, 0);
    const right = Math.min(rect.right, window.innerWidth);
    const top = Math.max(rect.top, 0);
    const bottom = Math.min(rect.bottom, window.innerHeight);
    const width = right - left;

    let visible = width >= MIN_WIDTH && bottom - top >= MIN_HEIGHT &&
      video.checkVisibility({ visibilityProperty: true });

    if (visible) {
      ui.bar.style.width = `${width - 32}px`;
      ui.bar.style.left = `${left + 16}px`;
      ui.bar.classList.toggle('narrow', width < (ui.tags.hidden ? 330 : 360));
      const height = ui.bar.offsetHeight;
      const y = bottom - height - 16;
      ui.bar.style.top = `${y}px`;
      visible = !isCovered(video, rect, left + width / 2, y + height / 2);
    }

    const overBar = ui.bar.matches(':hover');
    const overVideo = contains(rect, mouse.x, mouse.y) && performance.now() - mouse.movedAt < IDLE_MS;
    const show = visible && (prefs.pinned || ui.dragging || overBar || overVideo);
    ui.bar.classList.toggle('on', show);
    if (!show) ui.menu.classList.remove('open');
    return show;
  }

  const bars = new Map();
  const videos = document.getElementsByTagName('video');

  let lastSweep = 0;

  function tick(now) {
    if (videos.length && !host.isConnected) document.documentElement.append(host);
    if (videos.length && now - lastSweep > 200) {
      lastSweep = now;
      hideNativeControls();
      syncAudio();
    }
    for (const [video, ui] of bars) {
      if (!video.isConnected) {
        ui.bar.remove();
        bars.delete(video);
      }
    }
    for (const video of videos) {
      let ui = bars.get(video);
      if (!ui) {
        ui = createBar(video);
        bars.set(video, ui);
        applyPrefs(video);
      }
      if (place(ui, video)) refresh(ui, video);
    }
    requestAnimationFrame(tick);
  }

  requestAnimationFrame(tick);
})();
