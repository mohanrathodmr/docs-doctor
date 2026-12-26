/* DocsDoctor charts — tiny dependency-free bar chart renderer. */
(function (global) {
  "use strict";

  var esc = global.DDUtils.escapeHtml;

  /* items: [{ label, value, max }] — renders labelled bars into container. */
  function renderBars(container, items) {
    if (!container) return;
    if (!items.length) {
      container.innerHTML = '<p class="empty-note" style="margin:auto">No data yet.</p>';
      return;
    }
    container.innerHTML = items.map(function (item) {
      var pct = item.max ? Math.max(2, Math.round((item.value / item.max) * 100)) : 2;
      var cls = item.value >= 75 ? "" : item.value >= 50 ? " chart-bar--low" : " chart-bar--bad";
      return '<div class="chart-day">' +
        '<span class="chart-value">' + esc(item.value) + "</span>" +
        '<div class="chart-bars"><div class="chart-bar' + cls + '" style="height:' + pct + '%" title="' +
          esc(item.label) + ": " + esc(item.value) + '"></div></div>' +
        '<span class="chart-day-label">' + esc(item.label) + "</span></div>";
    }).join("");
  }

  global.DDCharts = { renderBars: renderBars };
})(window);
