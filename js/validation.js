(function (root) {
  "use strict";

  var VALID_PLATFORMS = ["grab", "foodpanda"];
  var REQUIRED_FIELDS = [
    "id", "date", "platform", "startTime", "endTime", "grossIncome", "bonus",
    "tips", "expenses", "orders", "area", "notes", "durationHours",
    "totalIncome", "netIncome", "hourlyRate", "createdAt", "updatedAt"
  ];

  function isValidDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    var parts = value.split("-").map(Number);
    var date = new Date(parts[0], parts[1] - 1, parts[2]);
    return !Number.isNaN(date.getTime()) &&
      date.getFullYear() === parts[0] &&
      date.getMonth() === parts[1] - 1 &&
      date.getDate() === parts[2];
  }

  function isValidTime(value) {
    if (typeof value !== "string" || !/^\d{2}:\d{2}$/.test(value)) return false;
    var parts = value.split(":").map(Number);
    return parts[0] >= 0 && parts[0] <= 23 && parts[1] >= 0 && parts[1] <= 59;
  }

  function isNonNegativeNumber(value) {
    return typeof value === "number" && Number.isFinite(value) && value >= 0;
  }

  function validateInput(values) {
    var errors = [];
    var allowsDurationOnly = values && (values.source === "ocr" || values.trustedDuration === true);
    var hasTrustedDuration = allowsDurationOnly && Number.isFinite(Number(values.durationHours)) && Number(values.durationHours) > 0;
    if (!isValidDate(values.date)) errors.push("Date is required and must be valid.");
    if (VALID_PLATFORMS.indexOf(values.platform) === -1) errors.push("Platform must be Grab or Foodpanda.");
    if (!hasTrustedDuration) {
      if (!isValidTime(values.startTime)) errors.push("Start time is required and must be valid.");
      if (!isValidTime(values.endTime)) errors.push("End time is required and must be valid.");
    } else {
      if (values.startTime && !isValidTime(values.startTime)) errors.push("Start time must be valid when provided.");
      if (values.endTime && !isValidTime(values.endTime)) errors.push("End time must be valid when provided.");
    }
    ["grossIncome", "bonus", "tips", "expenses"].forEach(function (field) {
      if (!Number.isFinite(Number(values[field])) || Number(values[field]) < 0) {
        errors.push(field + " cannot be negative.");
      }
    });
    if (!Number.isInteger(Number(values.orders)) || Number(values.orders) < 0) {
      errors.push("Orders must be a non-negative integer.");
    }
    if (isValidTime(values.startTime) && isValidTime(values.endTime)) {
      try {
        root.DITCalculations.calculateDurationHours(values.startTime, values.endTime);
      } catch (error) {
        errors.push(error.message);
      }
    } else if (allowsDurationOnly && !hasTrustedDuration) {
      errors.push("Duration must be greater than zero.");
    }
    return { valid: errors.length === 0, errors: errors };
  }

  function validateRecord(record) {
    var errors = [];
    if (!record || typeof record !== "object" || Array.isArray(record)) {
      return { valid: false, errors: ["Record must be an object."] };
    }
    REQUIRED_FIELDS.forEach(function (field) {
      if (!(field in record)) errors.push("Missing field: " + field);
    });
    var inputResult = validateInput(record);
    errors = errors.concat(inputResult.errors);
    ["grossIncome", "bonus", "tips", "expenses", "durationHours", "totalIncome"].forEach(function (field) {
      if (!isNonNegativeNumber(record[field])) errors.push(field + " must be a non-negative number.");
    });
    ["netIncome", "hourlyRate"].forEach(function (field) {
      if (typeof record[field] !== "number" || !Number.isFinite(record[field])) errors.push(field + " must be a finite number.");
    });
    if (!Number.isInteger(record.orders) || record.orders < 0) errors.push("Orders must be a non-negative integer.");
    if (typeof record.id !== "string" || record.id.length < 8) errors.push("Record id is invalid.");
    if (typeof record.createdAt !== "string" || Number.isNaN(Date.parse(record.createdAt))) errors.push("createdAt is invalid.");
    if (typeof record.updatedAt !== "string" || Number.isNaN(Date.parse(record.updatedAt))) errors.push("updatedAt is invalid.");
    if (errors.length === 0) {
      var calculated = root.DITCalculations.calculateRecord(record);
      ["durationHours", "totalIncome", "netIncome", "hourlyRate"].forEach(function (field) {
        if (Math.abs(calculated[field] - record[field]) > 0.01) errors.push(field + " does not match calculated value.");
      });
    }
    return { valid: errors.length === 0, errors: errors };
  }

  function validateImportPayload(payload) {
    var records = Array.isArray(payload) ? payload : payload && payload.records;
    var errors = [];
    if (!Array.isArray(records)) {
      return { valid: false, errors: ["Import file must contain a records array."], records: [] };
    }
    records.forEach(function (record, index) {
      var result = validateRecord(record);
      if (!result.valid) errors.push("Record " + (index + 1) + ": " + result.errors.join(" "));
    });
    return { valid: errors.length === 0, errors: errors, records: records };
  }

  var api = {
    VALID_PLATFORMS: VALID_PLATFORMS,
    REQUIRED_FIELDS: REQUIRED_FIELDS,
    isValidDate: isValidDate,
    isValidTime: isValidTime,
    validateInput: validateInput,
    validateRecord: validateRecord,
    validateImportPayload: validateImportPayload
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.DITValidation = api;
})(typeof window !== "undefined" ? window : globalThis);
