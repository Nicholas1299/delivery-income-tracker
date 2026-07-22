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

  function updateDashboard(records, settings, sessions, orders) {
    sessions = sessions || [];
    orders = orders || [];
    var totals = root.DITCalculations.summarize(records);
    var workdayTotals = summarizeWorkdays(sessions, orders);
    var goal = Number(settings.monthlyGoal || 0);
    var todayNet = totals.todayNet + workdayTotals.todayNet;
    var todayHours = totals.todayHours + workdayTotals.todayHours;
    var todayOrders = totals.todayOrders + workdayTotals.todayOrders;
    var weekNet = totals.weekNet + workdayTotals.weekNet;
    var monthNet = totals.monthNet + workdayTotals.monthNet;
    var totalNet = totals.totalNet + workdayTotals.totalNet;
    var totalHours = totals.totalHours + workdayTotals.totalHours;
    var totalOrders = totals.totalOrders + workdayTotals.totalOrders;
    var progress = goal > 0 ? Math.min(100, Math.max(0, monthNet / goal * 100)) : 0;
    document.getElementById("today-net").textContent = money(todayNet);
    document.getElementById("today-hours").textContent = hours(todayHours);
    document.getElementById("today-orders").textContent = String(todayOrders);
    document.getElementById("today-hourly").textContent = hourly(todayHours ? totalRound(todayNet / todayHours) : 0);
    document.getElementById("week-net").textContent = money(weekNet);
    document.getElementById("month-net").textContent = money(monthNet);
    document.getElementById("goal-value").textContent = money(goal);
    document.getElementById("goal-progress").style.width = progress.toFixed(0) + "%";
    document.getElementById("goal-progress-text").textContent = progress.toFixed(0) + "% complete";
    document.getElementById("stat-today").textContent = money(todayNet);
    document.getElementById("stat-week").textContent = money(weekNet);
    document.getElementById("stat-month").textContent = money(monthNet);
    document.getElementById("stat-grab").textContent = money(totals.grabNet + workdayTotals.grabNet);
    document.getElementById("stat-foodpanda").textContent = money(totals.foodpandaNet);
    document.getElementById("stat-total-net").textContent = money(totalNet);
    document.getElementById("stat-hours").textContent = hours(totalHours);
    document.getElementById("stat-orders").textContent = String(totalOrders);
    document.getElementById("stat-hourly").textContent = hourly(totalHours ? totalRound(totalNet / totalHours) : 0);
    document.getElementById("stat-highest-date").textContent = totals.highestDate ? totals.highestDate + " (" + money(totals.highestDateNet) + ")" : "None";
    setOptional("stat-order-earning", money(workdayTotals.averagePerOrder));
    setOptional("stat-km-earning", money(workdayTotals.earningsPerKm) + "/km");
    setOptional("stat-top-merchant", workdayTotals.topMerchant || "None");
    setOptional("stat-top-area", workdayTotals.topArea || "None");
    setOptional("stat-cancelled-orders", String(workdayTotals.cancelledOrders));
    setOptional("stat-peak-time", workdayTotals.peakEarningTime || "None");
  }

  function summarizeWorkdays(sessions, orders) {
    var base = { todayNet: 0, todayHours: 0, todayOrders: 0, weekNet: 0, monthNet: 0, totalNet: 0, totalHours: 0, totalOrders: 0, grabNet: 0 };
    var byDate = root.DITCalculations ? root.DITCalculations.summarize([]) : null;
    var today = root.DITCalculations ? root.DITCalculations.todayLocalDate() : new Date().toISOString().slice(0, 10);
    sessions.forEach(function (session) {
      var net = Number(session.totalIncome || 0);
      var hoursValue = Number(session.durationHours || 0);
      var ordersValue = Number(session.totalOrders || 0);
      base.totalNet += net;
      base.totalHours += hoursValue;
      base.totalOrders += ordersValue;
      base.grabNet += net;
      if (session.date === today) {
        base.todayNet += net;
        base.todayHours += hoursValue;
        base.todayOrders += ordersValue;
      }
      if (byDate && sameWeek(session.date, today)) base.weekNet += net;
      if (session.date.slice(0, 7) === today.slice(0, 7)) base.monthNet += net;
    });
    var metrics = root.DITSessionManager ? root.DITSessionManager.calculateMetrics({ totalIncome: base.totalNet, durationHours: base.totalHours }, orders) : {};
    return Object.assign(base, metrics);
  }

  function sameWeek(a, b) {
    var dateA = new Date(a + "T00:00:00");
    var dateB = new Date(b + "T00:00:00");
    if (Number.isNaN(dateA.getTime()) || Number.isNaN(dateB.getTime())) return false;
    var start = new Date(dateB);
    start.setDate(dateB.getDate() - dateB.getDay() + 1);
    start.setHours(0, 0, 0, 0);
    var end = new Date(start);
    end.setDate(start.getDate() + 7);
    return dateA >= start && dateA < end;
  }

  function totalRound(value) {
    return Math.round(Number(value || 0) * 100) / 100;
  }

  function setOptional(id, value) {
    var node = document.getElementById(id);
    if (node) node.textContent = value;
  }

  var api = { money: money, hours: hours, hourly: hourly, updateDashboard: updateDashboard, summarizeWorkdays: summarizeWorkdays };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.DITDashboard = api;
})(typeof window !== "undefined" ? window : globalThis);
