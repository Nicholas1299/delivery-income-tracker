(function (root) {
  "use strict";

  function roundMoney(value) {
    return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
  }

  function timeToMinutes(time) {
    if (typeof time !== "string" || !/^\d{2}:\d{2}$/.test(time)) {
      throw new Error("Invalid time");
    }
    var parts = time.split(":").map(Number);
    var hours = parts[0];
    var minutes = parts[1];
    if (hours > 23 || minutes > 59) {
      throw new Error("Invalid time");
    }
    return hours * 60 + minutes;
  }

  function calculateDurationHours(startTime, endTime) {
    var start = timeToMinutes(startTime);
    var end = timeToMinutes(endTime);
    var minutes = end - start;
    if (minutes < 0) minutes += 24 * 60;
    if (minutes === 0) {
      throw new Error("Duration cannot be zero");
    }
    return Math.round((minutes / 60) * 100) / 100;
  }

  function calculateRecord(values) {
    var grossIncome = Number(values.grossIncome || 0);
    var bonus = Number(values.bonus || 0);
    var tips = Number(values.tips || 0);
    var expenses = Number(values.expenses || 0);
    var durationHours;
    if (values.startTime && values.endTime) {
      durationHours = calculateDurationHours(values.startTime, values.endTime);
    } else if (values.trustedDuration === true && Number(values.durationHours) > 0) {
      durationHours = Math.round(Number(values.durationHours) * 100) / 100;
    } else {
      durationHours = calculateDurationHours(values.startTime, values.endTime);
    }
    var totalIncome = roundMoney(grossIncome + bonus + tips);
    var netIncome = roundMoney(totalIncome - expenses);
    var hourlyRate = durationHours > 0 ? roundMoney(netIncome / durationHours) : 0;
    return {
      durationHours: durationHours,
      totalIncome: totalIncome,
      netIncome: netIncome,
      hourlyRate: hourlyRate
    };
  }

  function sameDate(date, target) {
    return date === target;
  }

  function formatLocalDate(date) {
    var year = date.getFullYear();
    var month = String(date.getMonth() + 1).padStart(2, "0");
    var day = String(date.getDate()).padStart(2, "0");
    return year + "-" + month + "-" + day;
  }

  function todayLocalDate() {
    return formatLocalDate(new Date());
  }

  function parseLocalDate(dateString) {
    if (typeof dateString !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
      throw new Error("Invalid date");
    }
    var parts = dateString.split("-").map(Number);
    var date = new Date(parts[0], parts[1] - 1, parts[2]);
    if (Number.isNaN(date.getTime()) ||
      date.getFullYear() !== parts[0] ||
      date.getMonth() !== parts[1] - 1 ||
      date.getDate() !== parts[2]) {
      throw new Error("Invalid date");
    }
    return date;
  }

  function getWeekStart(dateString) {
    var date = parseLocalDate(dateString);
    var day = date.getDay();
    var diff = day === 0 ? -6 : 1 - day;
    date.setDate(date.getDate() + diff);
    return formatLocalDate(date);
  }

  function isSameWeek(recordDate, targetDate) {
    return getWeekStart(recordDate) === getWeekStart(targetDate);
  }

  function isSameMonth(recordDate, targetDate) {
    return recordDate.slice(0, 7) === targetDate.slice(0, 7);
  }

  function summarize(records, targetDate) {
    var today = targetDate || todayLocalDate();
    var totals = {
      todayNet: 0,
      todayHours: 0,
      todayOrders: 0,
      weekNet: 0,
      monthNet: 0,
      grabNet: 0,
      foodpandaNet: 0,
      totalNet: 0,
      totalHours: 0,
      totalOrders: 0,
      highestDate: null,
      highestDateNet: 0
    };
    var byDate = {};
    records.forEach(function (record) {
      var net = Number(record.netIncome || 0);
      var hours = Number(record.durationHours || 0);
      var orders = Number(record.orders || 0);
      totals.totalNet += net;
      totals.totalHours += hours;
      totals.totalOrders += orders;
      if (record.platform === "grab") totals.grabNet += net;
      if (record.platform === "foodpanda") totals.foodpandaNet += net;
      if (sameDate(record.date, today)) {
        totals.todayNet += net;
        totals.todayHours += hours;
        totals.todayOrders += orders;
      }
      if (isSameWeek(record.date, today)) totals.weekNet += net;
      if (isSameMonth(record.date, today)) totals.monthNet += net;
      byDate[record.date] = (byDate[record.date] || 0) + net;
    });
    Object.keys(byDate).forEach(function (date) {
      if (totals.highestDate === null || byDate[date] > totals.highestDateNet) {
        totals.highestDate = date;
        totals.highestDateNet = byDate[date];
      }
    });
    totals.todayHourly = totals.todayHours > 0 ? totals.todayNet / totals.todayHours : 0;
    totals.averageHourly = totals.totalHours > 0 ? totals.totalNet / totals.totalHours : 0;
    Object.keys(totals).forEach(function (key) {
      if (typeof totals[key] === "number") totals[key] = roundMoney(totals[key]);
    });
    return totals;
  }

  var api = {
    roundMoney: roundMoney,
    timeToMinutes: timeToMinutes,
    calculateDurationHours: calculateDurationHours,
    calculateRecord: calculateRecord,
    formatLocalDate: formatLocalDate,
    todayLocalDate: todayLocalDate,
    parseLocalDate: parseLocalDate,
    getWeekStart: getWeekStart,
    isSameWeek: isSameWeek,
    isSameMonth: isSameMonth,
    summarize: summarize
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.DITCalculations = api;
})(typeof window !== "undefined" ? window : globalThis);
