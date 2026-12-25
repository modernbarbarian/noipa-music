'use strict';

/* Source registry (feature 030).
   UMD: attaches NoipaRecSourceRegistry to globalThis in the browser,
   exports via module.exports in Node.
   Sources register themselves by calling registerSource(module).
   loadSources() returns them in registration (priority) order. */

(function (root, factory) {
  const mod = factory();
  if (typeof module === 'object' && module && module.exports) {
    module.exports = mod;
  }
  if (root && typeof root === 'object') {
    root.NoipaRecSourceRegistry = mod;
    root.NoipaRecSources = []; // kept for inspection; sources live on the registry
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function createRegistry() {
  const sources = [];

  /**
   * Register a source module.
   * @param {{id: string, fetchRecommendations: Function}} sourceModule
   */
  function registerSource(sourceModule) {
    if (!sourceModule || typeof sourceModule !== 'object') return;
    if (typeof sourceModule.fetchRecommendations !== 'function') return;
    if (!sourceModule.id || typeof sourceModule.id !== 'string') return;
    // Replace an existing source with the same id; keep priority = position.
    const existingIndex = sources.findIndex((s) => s.id === sourceModule.id);
    if (existingIndex !== -1) {
      sources.splice(existingIndex, 1);
    }
    sources.push(sourceModule);
  }

  /**
   * @returns {Array<object>} registered source modules in priority order
   */
  function loadSources() {
    return sources.slice();
  }

  return Object.freeze({ registerSource, loadSources });
}));
