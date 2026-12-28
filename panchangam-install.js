
/* Sri Telugu Panchangam – PWA Install Button */
(() => {
  const button = document.createElement('button');
  button.id = 'panchangamInstallButton';
  button.type = 'button';
  button.className = 'gold-btn';
  button.style.cssText = 'display:block;width:100%;margin:14px auto 0;max-width:300px;';
  
  const help = document.createElement('p');
  help.hidden = true;
  help.style.cssText = 'color:#E4EBF6;line-height:1.8;font-size:12px;margin:12px auto;max-width:330px;';

  function updateLanguage() {
    const en = document.documentElement.lang === 'en';
    button.textContent = en ? '⬇ Install Panchangam' : '⬇ యాప్‌ను ఇన్‌స్టాల్ చేయండి';
    help.textContent = en
      ? 'Open Chrome menu ⋮ and choose Install app or Add to Home screen.'
      : 'Chrome మెనూ ⋮ తెరిచి Install app లేదా Add to Home screen ఎంచుకోండి.';
  }

  const splash = document.querySelector('#splash .splash-inner');
  const start = document.getElementById('startButton');
  if (!splash || !start) return;

  start.insertAdjacentElement('afterend', button);
  button.insertAdjacentElement('afterend', help);

  let promptEvent = null;

  const installed = () =>
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;

  if (installed()) button.hidden = true;

  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    promptEvent = event;
    button.hidden = false;
  });

  window.addEventListener('appinstalled', () => {
    button.hidden = true;
    help.hidden = true;
    promptEvent = null;
  });

  button.addEventListener('click', async () => {
    if (promptEvent) {
      promptEvent.prompt();
      const result = await promptEvent.userChoice;
      if (result.outcome === 'accepted') button.hidden = true;
      promptEvent = null;
    } else {
      help.hidden = false;
    }
  });

  const toggle = document.getElementById('languageToggle');
  if (toggle) toggle.addEventListener('click', updateLanguage);
  updateLanguage();
})();
