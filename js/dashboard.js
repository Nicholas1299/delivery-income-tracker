(function (root) {
  "use strict";

  function money(value) {
    return "SGD " + Number(value || 0).toFixed(2);
  }

  function hours(value) {
    return Number(value || 0).toFixed(2) + " h";
  }

  function hourly(value) {
    return money(value) + "/h";
  }

  function updateDashboard(records, settings) {
    var totals = root.DITCalculations.summarize(records);
    var goal = Number(settings.monthlyGoal || 0);
    var progress = goal > 0 ? Math.min(100, Math.max(0, totals.monthNet / goal * 100)) : 0;
    document.getElementById("today-net").textContent = money(totals.todayNet);
    document.getElementById("today-hours").textContent = hours(totals.todayHours);
    document.getElementById("today-orders").textContent = String(totals.todayOrders);
    document.getElementById("today-hourly").textContent = hourly(totals.todayHourly);
    document.getElementById("week-net").textContent = money(totals.weekNet);
    document.getElementById("month-net").textContent = money(totals.monthNet);
    document.getElementById("goal-value").textContent = money(goal);
    document.getElementById("goal-progress").style.width = progress.toFixed(0) + "%";
    document.getElementById("goal-progress-text").textContent = progress.toFixed(0) + "% complete";
    document.getElementById("stat-today").textContent = money(totals.todayNet);
    document.getElementById("stat-week").textContent = money(totals.weekNet);
    document.getElementById("stat-month").textContent = money(totals.monthNet);
    document.getElementById("stat-grab").textContent = money(totals.grabNet);
    document.getElementById("stat-foodpanda").textContent = money(totals.foodpandaNet);
    document.getElementById("stat-total-net").textContent = money(totals.totalNet);
    document.getElementById("stat-hours").textContent = hours(totals.totalHours);
    document.getElementById("stat-orders").textContent = String(totals.totalOrders);
    document.getElementById("stat-hourly").textContent = hourly(totals.averageHourly);
    document.getElementById("stat-highest-date").textContent = totals.highestDate ? totals.highestDate + " (" + money(totals.highestDateNet) + ")" : "None";
  }

  var api = { money: money, hours: hours, hourly: hourly, updateDashboard: updateDashboard };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.DITDashboard = api;
})(typeof window !== "undefined" ? window : globalThis);
