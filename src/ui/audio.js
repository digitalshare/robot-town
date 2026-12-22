import { createSoundscape } from '../core/soundscape.js';

export function setupAudio(robots, weather, interior) {
  const toggle = document.querySelector('#sound-toggle');
  const status = document.querySelector('#sound-status');
  const storageKey = 'robot-town.mix.v1';
  const settings = { master: 55, town: 75, sky: 55, music: 42 };
  let ctx, audio, timer, enabled = false;
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    for (const key of Object.keys(settings)) {
      if (Number.isInteger(saved?.[key]) && saved[key] >= 0 && saved[key] <= 100) settings[key] = saved[key];
    }
  } catch { /* Local storage is optional. */ }

  for (const input of document.querySelectorAll('[data-volume]')) {
    const key = input.dataset.volume;
    const output = input.nextElementSibling;
    input.value = settings[key];
    output.textContent = input.value + '%';
    input.oninput = () => {
      output.textContent = input.value + '%';
      settings[key] = input.valueAsNumber;
      audio?.mix(settings, enabled);
      try { localStorage.setItem(storageKey, JSON.stringify(settings)); } catch { /* Session only. */ }
    };
  }

  function sync() {
    clearInterval(timer);
    const active = enabled && !document.hidden;
    toggle.setAttribute('aria-pressed', String(enabled));
    toggle.textContent = enabled ? 'Mute sound' : 'Enable sound';
    status.textContent = enabled ? 'On · M' : 'Off · M';
    if (!ctx) return;
    audio.mix(settings, active);
    if (!active) {
      ctx.suspend().catch(() => {});
      return;
    }
    ctx.resume().then(() => {
      if (!enabled || document.hidden) return;
      audio.schedule();
      clearInterval(timer);
      timer = setInterval(audio.schedule, 85);
    }).catch(() => {
      enabled = false;
      sync();
      status.textContent = 'Playback blocked';
    });
  }
  toggle.onclick = () => {
    if (!ctx) {
      try {
        ctx = new AudioContext();
        audio = createSoundscape(ctx);
      } catch {
        ctx?.close();
        ctx = null;
        status.textContent = 'Audio unavailable';
        toggle.disabled = true;
        return;
      }
    }
    enabled = !enabled;
    sync();
  };
  window.addEventListener('keydown', e => {
    if (e.code !== 'KeyM' || e.repeat || e.altKey || e.metaKey || e.ctrlKey ||
      e.target?.isContentEditable || e.target?.matches?.('input:not([type=range]), textarea, select')) return;
    toggle.click();
  });
  document.addEventListener('visibilitychange', sync);
  return (camera, target) => {
    if (!enabled || ctx.state !== 'running') return;
    const room = interior.isActive() ? interior.current().id : null;
    audio.update(camera, target, robots, weather, room, room ? interior.robotRoot().children : null);
  };
}
