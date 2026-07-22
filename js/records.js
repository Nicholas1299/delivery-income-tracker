(function (root) {
  "use strict";

  function platformName(platform) {
    return platform === "grab" ? "Grab" : "Foodpanda";
  }

  function filterRecords(records, date, platform) {
    return records.filter(function (record) {
      return (!date || record.date === date) && (!platform || record.platform === platform);
    });
  }

  function renderRecords(records, handlers) {
    var list = document.getElementById("records-list");
    list.innerHTML = "";
    if (records.length === 0) {
      var empty = document.createElement("div");
      empty.className = "empty-state panel";
      empty.textContent = "No records yet. Add your first delivery shift to see income statistics.";
      list.appendChild(empty);
      return;
    }
    records.forEach(function (record) {
      var item = document.createElement("article");
      item.className = "record-card";
      var timeLabel = record.startTime && record.endTime ? record.startTime + " - " + record.endTime : "Duration only";
      item.innerHTML = [
        '<div class="record-main">',
        '<div><strong>' + record.date + " - " + platformName(record.platform) + '</strong><span>' + timeLabel + (record.area ? " - " + escapeHtml(record.area) : "") + '</span></div>',
        '<strong>' + root.DITDashboard.money(record.netIncome) + '</strong>',
        '</div>',
        '<dl class="record-stats"><div><dt>Hours</dt><dd>' + root.DITDashboard.hours(record.durationHours) + '</dd></div><div><dt>Orders</dt><dd>' + record.orders + '</dd></div><div><dt>Hourly</dt><dd>' + root.DITDashboard.hourly(record.hourlyRate) + '</dd></div></dl>',
        record.notes ? '<p class="record-notes">' + escapeHtml(record.notes) + '</p>' : '',
        '<div class="record-actions"><button type="button" data-action="view">View</button><button type="button" data-action="edit">Edit</button>' + (record.screenshotId ? '<button type="button" data-action="screenshot">Screenshot</button>' : '') + '<button class="danger" type="button" data-action="delete">Delete</button></div>'
      ].join("");
      item.querySelector('[data-action="view"]').addEventListener("click", function () { handlers.view(record); });
      item.querySelector('[data-action="edit"]').addEventListener("click", function () { handlers.edit(record); });
      if (record.screenshotId && handlers.screenshot) item.querySelector('[data-action="screenshot"]').addEventListener("click", function () { handlers.screenshot(record); });
      item.querySelector('[data-action="delete"]').addEventListener("click", function () { handlers.delete(record); });
      list.appendChild(item);
    });
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (char) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[char];
    });
  }

  var api = { filterRecords: filterRecords, renderRecords: renderRecords, platformName: platformName };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.DITRecords = api;
})(typeof window !== "undefined" ? window : globalThis);
