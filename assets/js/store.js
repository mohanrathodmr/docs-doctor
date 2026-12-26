/* DocsDoctor store — localStorage persistence for settings, history and draft.
 * Nothing here talks to a network; data never leaves the browser. */
(function (global) {
  "use strict";

  var KEY = "docs-doctor-v1";
  var MAX_HISTORY = 100;

  var DEFAULTS = {
    settings: { maxLineLength: 120, passScore: 70, autosaveHistory: true },
    history: [],
    draft: { name: "README.md", text: "" }
  };

  function clone(obj) { return JSON.parse(JSON.stringify(obj)); }

  function load() {
    try {
      var raw = global.localStorage.getItem(KEY);
      if (!raw) return clone(DEFAULTS);
      var parsed = JSON.parse(raw);
      var state = clone(DEFAULTS);
      if (parsed.settings) {
        state.settings.maxLineLength = Number(parsed.settings.maxLineLength) || 120;
        state.settings.passScore = Number(parsed.settings.passScore);
        if (isNaN(state.settings.passScore)) state.settings.passScore = 70;
        state.settings.autosaveHistory = parsed.settings.autosaveHistory !== false;
      }
      if (Array.isArray(parsed.history)) state.history = parsed.history.slice(0, MAX_HISTORY);
      if (parsed.draft) {
        state.draft.name = String(parsed.draft.name || "README.md");
        state.draft.text = String(parsed.draft.text || "");
      }
      return state;
    } catch (e) {
      return clone(DEFAULTS);
    }
  }

  function save(state) {
    try {
      global.localStorage.setItem(KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      return false; /* storage full / private mode — app keeps working in memory */
    }
  }

  function addHistory(state, entry) {
    state.history.unshift(entry);
    if (state.history.length > MAX_HISTORY) state.history.length = MAX_HISTORY;
    return state;
  }

  global.DDStore = {
    KEY: KEY,
    MAX_HISTORY: MAX_HISTORY,
    DEFAULTS: DEFAULTS,
    load: load,
    save: save,
    addHistory: addHistory
  };
})(window);
