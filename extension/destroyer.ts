// Prevents X's default SPA from hijacking /i/tweetdeck while keeping CPU impact near zero.
// Uses a 50ms interval (fixing the 0ms tight loop from OldTweetDeck PR #577).

(function () {
  const win = window as unknown as Record<string, unknown>;

  const freezeScriptsFlag = () => {
    try {
      win.__SCRIPTS_LOADED__ = Object.freeze({
        main: true,
        vendor: true,
        runtime: false,
      });
    } catch {
      // ignore if already frozen
    }
  };

  freezeScriptsFlag();

  const destroyerInterval = setInterval(() => {
    try {
      delete win.webpackChunk_twitter_responsive_web;
    } catch {
      // ignore
    }
    freezeScriptsFlag();
    const failEl = document.getElementById('ScriptLoadFailure');
    if (failEl) failEl.remove();
  }, 50);

  const originalPush = Array.prototype.push;
  Array.prototype.push = function (...args: unknown[]) {
    try {
      const first = args[0] as unknown[] | undefined;
      const chunkNames = Array.isArray(first) ? first[0] : undefined;
      const chunkId = Array.isArray(chunkNames) ? chunkNames[0] : undefined;
      if (chunkId === 'vendor' || chunkId === 'main') {
        Array.prototype.push = originalPush;
        return this.length;
      }
    } catch {
      Array.prototype.push = originalPush;
    }
    return originalPush.apply(this, args);
  };

  setTimeout(() => {
    clearInterval(destroyerInterval);
    Array.prototype.push = originalPush;
  }, 5000);
})();
