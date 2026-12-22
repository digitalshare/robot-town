import RAPIER from '@dimforge/rapier3d-compat';

// The first town rebuild creates Rapier bodies, so initialize WASM first.
RAPIER.init().then(() => import('./main.js')).catch(error => {
  console.error(error);
  document.querySelector('#app').textContent = 'Robot Town could not start. Reload the page to retry.';
});
