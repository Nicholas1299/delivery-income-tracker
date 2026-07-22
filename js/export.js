(function (root) {
  "use strict";

  var CSV_HEADERS = ["id", "date", "platform", "startTime", "endTime", "grossIncome", "bonus", "tips", "expenses", "orders", "area", "notes", "durationHours", "totalIncome", "netIncome", "hourlyRate", "createdAt", "updatedAt"];

  function csvEscape(value) {
    var text = String(value == null ? "" : value);
    return /[",\n\r]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
  }

  function toCsv(records) {
    var rows = ["\uFEFF" + CSV_HEADERS.join(",")];
    records.forEach(function (record) {
      rows.push(CSV_HEADERS.map(function (field) { return csvEscape(record[field]); }).join(","));
    });
    return rows.join("\r\n");
  }

  function toJson(records) {
    return JSON.stringify({ exportedAt: new Date().toISOString(), records: records }, null, 2);
  }

  function download(filename, content, type) {
    var blob = new Blob([content], { type: type });
    var url = URL.createObjectURL(blob);
    var link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  var api = { CSV_HEADERS: CSV_HEADERS, toCsv: toCsv, toJson: toJson, download: download };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.DITExport = api;
})(typeof window !== "undefined" ? window : globalThis);
