// MAIN-world injector: cleans X's page on /i/tweetdeck, protects against RTL & CSS conflicts,
// and mounts the bundled OpenDeck React SPA instantaneously from local extension assets.

(function () {
  const CHANNEL = 'opendeck-bridge';
  let mounted = false;

  interface BridgeInitMessage {
    channel: string;
    type: string;
    extensionId?: string;
    baseUrl?: string;
    version?: string;
  }

  function enforceLtrAndCleanStyles() {
    // Fix issue #554: X sets <html dir="rtl"> for Arabic/Hebrew/Persian accounts
    const html = document.documentElement;
    if (html.getAttribute('dir') !== 'ltr') {
      html.setAttribute('dir', 'ltr');
    }

    // Remove stray X stylesheets that cause dark-mode / dropdown conflicts (issues #581, #582)
    const purgeForeignStyles = () => {
      document.querySelectorAll('style:not([data-opendeck]), link[rel="stylesheet"]:not([data-opendeck])').forEach((el) => {
        el.remove();
      });
    };
    purgeForeignStyles();

    const observer = new MutationObserver(() => {
      if (html.getAttribute('dir') !== 'ltr') {
        html.setAttribute('dir', 'ltr');
      }
      purgeForeignStyles();
    });
    observer.observe(html, { attributes: true, attributeFilter: ['dir'], childList: true, subtree: true });
    setTimeout(() => observer.disconnect(), 12000);
  }

  function mountApp(baseUrl: string, extensionId: string, version: string) {
    if (mounted) return;
    mounted = true;

    const win = window as unknown as Record<string, unknown>;
    win.__OPENDECK_EXTENSION__ = {
      extensionId,
      baseUrl,
      version,
      solverUrl: `${baseUrl}solver.html`,
    };

    const prepareDom = () => {
      const html = document.documentElement;
      html.setAttribute('dir', 'ltr');
      html.removeAttribute('style');

      // Replace document content cleanly with an isolated OpenDeck shell
      const head = document.head || document.createElement('head');
      const body = document.body || document.createElement('body');

      head.innerHTML = '';
      body.innerHTML = '';
      body.removeAttribute('style');
      body.id = 'opendeck-body';

      const charset = document.createElement('meta');
      charset.setAttribute('charset', 'utf-8');
      head.appendChild(charset);

      const viewport = document.createElement('meta');
      viewport.name = 'viewport';
      viewport.content = 'width=device-width, initial-scale=1';
      head.appendChild(viewport);

      const title = document.createElement('title');
      title.textContent = 'OpenDeck';
      head.appendChild(title);

      const favicon = document.createElement('link');
      favicon.rel = 'icon';
      favicon.type = 'image/svg+xml';
      favicon.href = `${baseUrl}icons/opendeck.svg`;
      head.appendChild(favicon);

      const cssLink = document.createElement('link');
      cssLink.rel = 'stylesheet';
      cssLink.href = `${baseUrl}assets/opendeck.css`;
      cssLink.setAttribute('data-opendeck', 'true');
      head.appendChild(cssLink);

      const root = document.createElement('div');
      root.id = 'opendeck-root';
      body.appendChild(root);

      if (!head.parentNode) html.appendChild(head);
      if (!body.parentNode) html.appendChild(body);

      enforceLtrAndCleanStyles();

      const script = document.createElement('script');
      script.type = 'module';
      script.src = `${baseUrl}assets/opendeck.js`;
      script.setAttribute('data-opendeck', 'true');
      body.appendChild(script);
    };

    if (document.documentElement) {
      prepareDom();
    } else {
      document.addEventListener('DOMContentLoaded', prepareDom, { once: true });
    }
  }

  window.addEventListener('message', (event) => {
    const data = event.data as BridgeInitMessage | null;
    if (!data || data.channel !== CHANNEL) return;
    if (data.type === 'init' && data.baseUrl && data.extensionId) {
      mountApp(data.baseUrl, data.extensionId, data.version || '1.0.0');
    }
  });

  window.postMessage({ channel: CHANNEL, type: 'ping' }, '*');
})();
