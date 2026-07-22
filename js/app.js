(function () {
  "use strict";

  var records = [];
  var dailySessions = [];
  var deliveryOrders = [];
  var submitting = false;

  function $(id) {
    return document.getElementById(id);
  }

  function toast(message, tone) {
    var node = $("toast");
    node.textContent = message;
    node.className = "toast show " + (tone || "success");
    window.clearTimeout(toast.timer);
    toast.timer = window.setTimeout(function () { node.className = "toast"; }, 3600);
  }

  function navigate(viewId) {
    document.querySelectorAll(".view").forEach(function (view) { view.classList.toggle("active", view.id === viewId); });
    document.querySelectorAll(".nav-button").forEach(function (button) { button.classList.toggle("active", button.dataset.view === viewId); });
    $("page-title").textContent = $(viewId).dataset.title;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function readForm() {
    return {
      id: $("record-id").value,
      date: $("date").value,
      platform: $("platform").value,
      startTime: $("startTime").value,
      endTime: $("endTime").value,
      grossIncome: Number($("grossIncome").value || 0),
      bonus: Number($("bonus").value || 0),
      tips: Number($("tips").value || 0),
      expenses: Number($("expenses").value || 0),
      orders: Number($("orders").value || 0),
      area: $("area").value.trim(),
      notes: $("notes").value.trim()
    };
  }

  function buildRecord(values) {
    var now = new Date().toISOString();
    var calculated = DITCalculations.calculateRecord(values);
    return Object.assign({}, values, calculated, {
      id: values.id || (crypto.randomUUID ? crypto.randomUUID() : "rec-" + now + "-" + Math.random().toString(36).slice(2)),
      orders: Number(values.orders),
      createdAt: values.createdAt || now,
      updatedAt: now
    });
  }

  function resetForm() {
    $("record-form").reset();
    $("record-id").value = "";
    $("date").value = DITCalculations.todayLocalDate();
    ["grossIncome", "bonus", "tips", "expenses", "orders"].forEach(function (id) { $(id).value = "0"; });
    $("save-button").textContent = "Save record";
    updatePreview();
  }

  function fillForm(record) {
    Object.keys(record).forEach(function (key) {
      if ($(key)) $(key).value = record[key];
    });
    $("save-button").textContent = "Update record";
    updatePreview();
    navigate("form-view");
  }

  function updatePreview() {
    var values = readForm();
    try {
      var result = DITCalculations.calculateRecord(values);
      $("preview-duration").textContent = DITDashboard.hours(result.durationHours);
      $("preview-total").textContent = DITDashboard.money(result.totalIncome);
      $("preview-net").textContent = DITDashboard.money(result.netIncome);
      $("preview-hourly").textContent = DITDashboard.hourly(result.hourlyRate);
    } catch (error) {
      $("preview-duration").textContent = "Invalid";
      $("preview-total").textContent = "SGD 0.00";
      $("preview-net").textContent = "SGD 0.00";
      $("preview-hourly").textContent = "SGD 0.00/h";
    }
  }

  function refresh() {
    return Promise.all([
      DITStorage.getAllRecords(),
      DITStorage.getAllDailySessions ? DITStorage.getAllDailySessions() : Promise.resolve([]),
      DITStorage.getAllDeliveryOrders ? DITStorage.getAllDeliveryOrders() : Promise.resolve([])
    ]).then(function (loaded) {
      records = loaded[0];
      dailySessions = loaded[1];
      deliveryOrders = loaded[2];
      var settings = DITStorage.getSettings();
      applyTheme(settings.theme);
      $("monthly-goal").value = settings.monthlyGoal;
      $("theme-toggle").checked = settings.theme === "dark";
      $("save-screenshots-toggle").checked = settings.saveScreenshots === true;
      DITDashboard.updateDashboard(records, settings, dailySessions, deliveryOrders);
      renderList();
    }).catch(function (error) {
      toast(error.message, "error");
    });
  }

  function renderList() {
    var filtered = DITRecords.filterRecords(records, $("filter-date").value, $("filter-platform").value);
    DITRecords.renderRecords(filtered, {
      view: function (record) {
        alert([
          record.date + " " + DITRecords.platformName(record.platform),
          record.startTime && record.endTime ? "Time: " + record.startTime + " - " + record.endTime : "Time: Duration only",
          "Total: " + DITDashboard.money(record.totalIncome),
          "Net: " + DITDashboard.money(record.netIncome),
          "Hours: " + DITDashboard.hours(record.durationHours),
          "Orders: " + record.orders,
          "Hourly: " + DITDashboard.hourly(record.hourlyRate),
          record.area ? "Area: " + record.area : "",
          record.notes ? "Notes: " + record.notes : ""
        ].filter(Boolean).join("\n"));
      },
      screenshot: function (record) {
        if (!record.screenshotId) return;
        DITStorage.getScreenshot(record.screenshotId).then(function (item) {
          if (!item || !item.blob) {
            toast("Screenshot was not found.", "error");
            return;
          }
          var url = URL.createObjectURL(item.blob);
          var viewer = window.open(url, "_blank", "noopener");
          if (!viewer) toast("Allow popups to view the saved screenshot.", "error");
          window.setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
        }).catch(function (error) { toast(error.message, "error"); });
      },
      edit: fillForm,
      delete: function (record) {
        if (!confirm("Delete this record? This cannot be undone.")) return;
        DITStorage.deleteRecord(record.id).then(function () {
          toast("Record deleted.");
          refresh();
        }).catch(function (error) { toast(error.message, "error"); });
      }
    });
    renderSessionCards();
  }

  function renderSessionCards() {
    var date = $("filter-date").value;
    var platform = $("filter-platform").value;
    if (platform && platform !== "grab") return;
    var list = $("records-list");
    var sessions = dailySessions.filter(function (session) {
      return !date || session.date === date;
    });
    if (sessions.length && list.querySelector(".empty-state")) list.innerHTML = "";
    sessions.forEach(function (session) {
      var item = document.createElement("article");
      item.className = "record-card";
      item.innerHTML = [
        '<div class="record-main"><div><strong>' + session.date + ' - Grab workday</strong><span>' + (session.startTime || "--:--") + " - " + (session.endTime || "--:--") + '</span></div><strong>' + DITDashboard.money(session.totalIncome) + '</strong></div>',
        '<dl class="record-stats"><div><dt>Hours</dt><dd>' + DITDashboard.hours(session.durationHours) + '</dd></div><div><dt>Orders</dt><dd>' + session.totalOrders + '</dd></div><div><dt>Per order</dt><dd>' + DITDashboard.money(session.averagePerOrder) + '</dd></div></dl>',
        '<div class="record-actions"><button type="button" data-action="details">Details</button><button class="danger" type="button" data-action="delete-session">Delete</button></div>'
      ].join("");
      item.querySelector('[data-action="details"]').addEventListener("click", function () { showWorkdayDetails(session.id); });
      item.querySelector('[data-action="delete-session"]').addEventListener("click", function () {
        if (!confirm("Delete this workday and its linked orders? This cannot be undone.")) return;
        DITStorage.deleteDailySession(session.id).then(function () {
          toast("Workday deleted.");
          refresh();
        }).catch(function (error) { toast(error.message, "error"); });
      });
      list.appendChild(item);
    });
  }

  function saveRecord(event) {
    event.preventDefault();
    if (submitting) return;
    var values = readForm();
    var validation = DITValidation.validateInput(values);
    if (!validation.valid) {
      toast(validation.errors[0], "error");
      return;
    }
    submitting = true;
    $("save-button").disabled = true;
    try {
      var existing = records.find(function (record) { return record.id === values.id; });
      var record = buildRecord(Object.assign({}, existing || {}, values));
      var action = existing ? DITStorage.updateRecord(record) : DITStorage.addRecord(record);
      action.then(function () {
        toast(existing ? "Record updated." : "Record saved.");
        resetForm();
        return refresh();
      }).catch(function (error) {
        toast(error.message, "error");
      }).finally(function () {
        submitting = false;
        $("save-button").disabled = false;
      });
    } catch (error) {
      submitting = false;
      $("save-button").disabled = false;
      toast(error.message, "error");
    }
  }

  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme === "dark" ? "dark" : "light";
  }

  function saveSettingsPatch(patch) {
    var settings = DITStorage.saveSettings(patch);
    applyTheme(settings.theme);
    DITDashboard.updateDashboard(records, settings, dailySessions, deliveryOrders);
    toast("Settings saved.");
  }

  function showWorkdayDetails(sessionId) {
    var session = dailySessions.find(function (item) { return item.id === sessionId; });
    if (!session) return;
    var orders = deliveryOrders.filter(function (order) { return order.sessionId === sessionId; });
    var details = $("workday-details");
    var metrics = DITSessionManager.calculateMetrics(session, orders);
    details.innerHTML = [
      '<article class="record-card"><div class="record-main"><div><strong>' + session.date + ' - Grab workday</strong><span>' + (session.startTime || "--:--") + " - " + (session.endTime || "--:--") + '</span></div><strong>' + DITDashboard.money(session.totalIncome) + '</strong></div>',
      '<dl class="record-stats"><div><dt>Orders</dt><dd>' + session.totalOrders + '</dd></div><div><dt>Hours</dt><dd>' + DITDashboard.hours(session.durationHours) + '</dd></div><div><dt>Hourly</dt><dd>' + DITDashboard.hourly(metrics.earningsPerHour) + '</dd></div></dl>',
      '<dl class="record-stats"><div><dt>Per order</dt><dd>' + DITDashboard.money(metrics.averagePerOrder) + '</dd></div><div><dt>Distance</dt><dd>' + Number(metrics.totalDistanceKm || 0).toFixed(2) + ' km</dd></div><div><dt>Per km</dt><dd>' + DITDashboard.money(metrics.earningsPerKm) + '</dd></div></dl></article>',
      '<article class="record-card"><strong>Timeline</strong>' + orders.map(function (order) { return '<p class="record-notes">' + (order.time || "--:--") + " - " + escapeHtml(order.merchant || "Unknown merchant") + " - " + DITDashboard.money(order.amount) + " - " + escapeHtml(order.dropoffAddress || "No dropoff") + '</p>'; }).join("") + '</article>',
      '<article class="record-card"><strong>Merchants and areas</strong><p class="record-notes">Top merchant: ' + escapeHtml(metrics.topMerchant || "None") + '</p><p class="record-notes">Top area: ' + escapeHtml(metrics.topArea || "None") + '</p><p class="record-notes">Highest-value order: ' + DITDashboard.money((metrics.highestValueOrder && metrics.highestValueOrder.amount) || 0) + '</p><p class="record-notes">Cancelled orders: ' + metrics.cancelledOrders + '</p><p class="record-notes">Peak earning time: ' + escapeHtml(metrics.peakEarningTime || "None") + '</p></article>'
    ].join("");
    navigate("workday-view");
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (char) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[char];
    });
  }

  function importJson(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onerror = function () { toast("Could not read import file.", "error"); };
    reader.onload = function () {
      try {
        var payload = JSON.parse(reader.result);
        var result = DITValidation.validateImportPayload(payload);
        if (!result.valid) {
          toast(result.errors[0], "error");
          return;
        }
        DITStorage.importRecords(result.records).then(function (summary) {
          toast("Imported " + summary.imported + " record(s), skipped " + summary.skipped + " duplicate(s).");
          refresh();
        }).catch(function (error) { toast(error.message, "error"); });
      } catch (error) {
        toast("Invalid JSON import file.", "error");
      }
    };
    reader.readAsText(file);
  }

  function bindEvents() {
    document.querySelectorAll(".nav-button").forEach(function (button) {
      button.addEventListener("click", function () { navigate(button.dataset.view); });
    });
    $("record-form").addEventListener("input", updatePreview);
    $("record-form").addEventListener("submit", saveRecord);
    $("reset-form-button").addEventListener("click", resetForm);
    $("filter-date").addEventListener("input", renderList);
    $("filter-platform").addEventListener("input", renderList);
    $("clear-filters-button").addEventListener("click", function () {
      $("filter-date").value = "";
      $("filter-platform").value = "";
      renderList();
    });
    $("monthly-goal").addEventListener("input", function () {
      var value = Math.max(0, Number($("monthly-goal").value || 0));
      saveSettingsPatch({ monthlyGoal: value });
    });
    $("theme-toggle").addEventListener("change", function () {
      saveSettingsPatch({ theme: $("theme-toggle").checked ? "dark" : "light" });
    });
    $("save-screenshots-toggle").addEventListener("change", function () {
      saveSettingsPatch({ saveScreenshots: $("save-screenshots-toggle").checked });
    });
    $("quick-theme-toggle").addEventListener("click", function () {
      var dark = document.documentElement.dataset.theme !== "dark";
      $("theme-toggle").checked = dark;
      saveSettingsPatch({ theme: dark ? "dark" : "light" });
    });
    $("export-csv-button").addEventListener("click", function () {
      DITExport.download("delivery-income-records.csv", DITExport.toCsv(records), "text/csv;charset=utf-8");
      toast("CSV exported.");
    });
    $("export-json-button").addEventListener("click", function () {
      DITExport.download("delivery-income-records.json", DITExport.toJson(records), "application/json;charset=utf-8");
      toast("JSON exported.");
    });
    $("import-json-input").addEventListener("change", function (event) {
      importJson(event.target.files[0]);
      event.target.value = "";
    });
    $("clear-data-button").addEventListener("click", function () {
      if (!confirm("Clear all data?")) return;
      if (!confirm("This permanently deletes every record on this device. Continue?")) return;
      DITStorage.clearRecords().then(function () {
        toast("All data cleared.");
        refresh();
      }).catch(function (error) { toast(error.message, "error"); });
    });
    $("workday-back-button").addEventListener("click", function () { navigate("records-view"); });
  }

  document.addEventListener("DOMContentLoaded", function () {
    bindEvents();
    resetForm();
    refresh();
    registerServiceWorker();
  });

  window.DITApp = {
    refresh: refresh,
    navigate: navigate,
    toast: toast,
    showWorkdayDetails: showWorkdayDetails
  };

  function registerServiceWorker() {
    if (!("serviceWorker" in navigator) || location.protocol === "file:") return;
    navigator.serviceWorker.register("./sw.js").catch(function (error) {
      toast("Service worker registration failed: " + error.message, "error");
    });
  }
})();
