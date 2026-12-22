export function setupSimulation(weather, robots, quality) {
  const panel = document.querySelector('#simulation');
  const graphics = panel.querySelector('#quality');
  const fleet = panel.querySelector('#fleet-status');
  graphics.onchange = () => quality.set(graphics.value);
  const clock = panel.querySelector('time');
  const range = panel.querySelector('input');
  const play = panel.querySelector('#clock-toggle');
  const status = panel.querySelector('summary span');
  const modes = panel.querySelectorAll('[data-weather]');
  const line = panel.querySelector('#line-state');
  const counts = panel.querySelector('#line-counts');
  const radio = panel.querySelector('#line-radio');
  const fault = panel.querySelector('#line-fault');
  fault.onclick = robots.operations.triggerFault;
  function refresh() {
    if (panel.open) {
      const { rides, freight, air } = robots.traffic.stats;
      const info = rides + ' rides · ' + freight + ' truck · ' + air + ' air · ' + quality.level;
      if (fleet.textContent !== info) fleet.textContent = info;
      const r = robots.operations.report();
      line.textContent = r.fault ? 'Line stopped · ' + Math.floor(100 * r.repairTime / r.repairDuration) + '% repaired'
        : r.stock >= 3 ? 'Line paused · buffer full' : r.shortage || 'Assembly · ' + Math.floor(100 * r.progress) + '%';
      counts.textContent = r.stock + ' ready · ' + r.delivered + ' delivered · ' + r.fixes + ' repairs';
      radio.textContent = r.fault ? 'Repair crew · ' + (r.responders.join(' + ') || 'Calling for help') : r.radio;
      fault.disabled = r.fault;
      panel.querySelector('#watch-crew').disabled = !robots.operations.worker();
    }
    const minute = Math.floor(weather.hour * 60);
    const time = [Math.floor(minute / 60), minute % 60].map(n => String(n).padStart(2, '0')).join(':');
    if (clock.textContent !== time) {
      clock.textContent = time;
      range.value = minute;
      range.setAttribute('aria-valuetext', time);
    }
  }
  function sync() {
    play.textContent = weather.running ? 'Pause' : 'Play';
    status.textContent = weather.mode;
    for (const button of modes) button.setAttribute('aria-pressed', button.dataset.weather === weather.mode);
    refresh();
  }
  for (const button of modes) button.onclick = () => {
    weather.setMode(button.dataset.weather);
    sync();
  };
  range.oninput = () => {
    weather.setHour(range.valueAsNumber / 60);
    sync();
  };
  play.onclick = () => {
    weather.toggle();
    sync();
  };
  panel.querySelector('#drop-ball').onclick = robots.dropBall;
  panel.querySelector('#clear-balls').onclick = robots.clearBalls;
  sync();
  return hidden => {
    if (panel.hidden !== hidden) panel.hidden = hidden;
    if (!hidden) refresh();
  };
}
