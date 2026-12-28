// Keep a failed module startup from leaving a dead Play button.
const button = document.querySelector('#btn-start');
const status = document.querySelector('#start-status');
document.querySelector('#boot-reload').hidden = true;

// Module execution follows blocking stylesheets. Do not start an unstyled
// game with every normally hidden overlay exposed.
(getComputedStyle(document.documentElement).getPropertyValue('--park-bg').trim()
  ? import('./core/storage.js')
  : Promise.reject(new Error('Stylesheet unavailable')))
  .then(({ withSaveLock, recoverDeparture }) => withSaveLock(recoverDeparture))
  .then(() => import('./main.js')).then(() => {
  button.textContent = '▶ Play';
  button.disabled = false;
}).catch((error) => {
  console.error('Pitchlings startup failed:', error);
  status.textContent = 'Pitchlings could not finish loading. Check your connection and try again. Your saved progress has not been changed.';
  status.setAttribute('role', 'alert');
  button.textContent = 'Reload game';
  button.disabled = false;
  button.onclick = () => location.reload();
});
