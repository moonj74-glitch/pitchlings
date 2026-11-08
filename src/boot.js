// Keep a failed module/WebGL startup from leaving a dead Play button.
const button = document.querySelector('#btn-start');
const status = document.querySelector('#start-status');

import('./main.js').then(() => {
  button.textContent = '▶ Play';
  button.disabled = false;
}).catch((error) => {
  console.error('Pitchlings startup failed:', error);
  status.textContent = /webgl|context|graphics/i.test(error?.message ?? '')
    ? '3D graphics could not start in this browser. Open the game directly in Safari or Chrome and try again. Your saved progress has not been changed.'
    : 'Pitchlings could not finish loading. Check your connection and try again. Your saved progress has not been changed.';
  status.setAttribute('role', 'alert');
  button.textContent = 'Reload game';
  button.disabled = false;
  button.onclick = () => location.reload();
});
