const assert = require("assert");
const fs = require("fs");
const path = require("path");

globalThis.DITCalculations = require("../js/calculations.js");
const calculations = globalThis.DITCalculations;
const validation = require("../js/validation.js");
const recordsModule = require("../js/records.js");
const exportModule = require("../js/export.js");

const root = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const exists = (file) => fs.existsSync(path.join(root, file));

const index = read("index.html");
const css = read("css/styles.css");
const app = read("js/app.js");
const sw = read("sw.js");
const allText = [
  "index.html",
  "css/styles.css",
  "js/app.js",
  "js/calculations.js",
  "js/dashboard.js",
  "js/export.js",
  "js/image-processing.js",
  "js/ocr.js",
  "js/ocr-review.js",
  "js/records.js",
  "js/screenshot-parser.js",
  "js/grab-parser.js",
  "js/order-parser.js",
  "js/image-classifier.js",
  "js/session-manager.js",
  "js/grab-import.js",
  "js/import-review.js",
  "js/storage.js",
  "js/validation.js",
  "sw.js"
].map(read).join("\n");

[
  "css/styles.css",
  "manifest.json",
  "sw.js",
  "js/calculations.js",
  "js/validation.js",
  "js/storage.js",
  "js/dashboard.js",
  "js/records.js",
  "js/export.js",
  "js/image-processing.js",
  "js/screenshot-parser.js",
  "js/grab-parser.js",
  "js/order-parser.js",
  "js/image-classifier.js",
  "js/session-manager.js",
  "js/grab-import.js",
  "js/import-review.js",
  "js/ocr.js",
  "js/ocr-review.js",
  "js/app.js"
].forEach((file) => assert.ok(exists(file), `${file} exists`));

assert.ok(index.includes('href="./css/styles.css"'), "CSS path is relative to project root");
assert.ok(index.includes("Delivery Income Tracker V1"), "V1 branding is present");
assert.ok(index.includes('href="./manifest.json"'), "manifest path is relative to project root");
[
  "./js/calculations.js",
  "./js/validation.js",
  "./js/storage.js",
  "./js/dashboard.js",
  "./js/records.js",
  "./js/export.js",
  "./js/image-processing.js",
  "./js/screenshot-parser.js",
  "./js/grab-parser.js",
  "./js/order-parser.js",
  "./js/image-classifier.js",
  "./js/session-manager.js",
  "./js/grab-import.js",
  "./js/ocr.js",
  "./js/ocr-review.js",
  "./js/import-review.js",
  "./js/app.js"
].forEach((src) => assert.ok(index.includes(`src="${src}"`), `${src} is loaded`));
assert.ok(index.includes("tesseract.js@5"), "Tesseract.js browser OCR script is loaded");
assert.ok(index.includes("Scan Screenshot"), "OCR scan button is present");
assert.ok(index.includes("Import Grab Screenshots"), "multi-image Grab import button is present");
assert.ok(index.includes("multiple"), "multi-image input is present");
assert.ok(index.includes("OCR processing happens locally on this device"), "OCR privacy message is present");
assert.ok(index.includes("save-screenshots-toggle"), "screenshot storage setting is present");
assert.ok(app.includes('navigator.serviceWorker.register("./sw.js")'), "service worker registration exists");
assert.ok(sw.includes("./css/styles.css") && sw.includes("./js/app.js") && sw.includes("./js/ocr.js") && sw.includes("./js/grab-import.js"), "service worker caches app shell");

assert.ok(css.includes("overflow-x: hidden"), "horizontal overflow is disabled");
assert.ok(css.includes("min-height: 44px"), "touch targets have 44px minimum height");
assert.ok(css.includes("safe-area-inset-top"), "top safe area is supported");
assert.ok(css.includes("safe-area-inset-bottom"), "bottom safe area is supported");
assert.ok(css.includes("safe-area-inset-left") && css.includes("safe-area-inset-right"), "side safe areas are supported");
assert.ok(css.includes("@media (max-width: 520px)"), "mobile breakpoint exists");
assert.ok(css.includes("@media (min-width: 760px)"), "tablet/desktop breakpoint exists");
assert.ok(css.includes("grid-template-columns: repeat(5"), "bottom navigation has five stable slots");
const blockedPattern = new RegExp([
  "TO" + "DO",
  "FIX" + "ME",
  "place" + "holder",
  "fa" + "ke",
  String.fromCharCode(194),
  String.fromCharCode(226)
].join("|"));
assert.ok(!blockedPattern.test(allText), "no forbidden markers or mojibake");

const calcA = calculations.calculateRecord({
  startTime: "09:00",
  endTime: "18:00",
  grossIncome: 90,
  bonus: 10,
  tips: 5,
  expenses: 15
});
assert.deepStrictEqual(calcA, { durationHours: 9, totalIncome: 105, netIncome: 90, hourlyRate: 10 }, "09:00-18:00 calculations");

const calcB = calculations.calculateRecord({
  startTime: "22:00",
  endTime: "01:00",
  grossIncome: 60,
  bonus: 0,
  tips: 0,
  expenses: 15
});
assert.deepStrictEqual(calcB, { durationHours: 3, totalIncome: 60, netIncome: 45, hourlyRate: 15 }, "22:00-01:00 calculations");

const zeroIncome = calculations.calculateRecord({
  startTime: "12:00",
  endTime: "13:00",
  grossIncome: 0,
  bonus: 0,
  tips: 0,
  expenses: 0
});
assert.strictEqual(zeroIncome.hourlyRate, 0, "zero income has zero hourly rate");

const validBase = {
  date: "2026-07-21",
  platform: "grab",
  startTime: "09:00",
  endTime: "18:00",
  grossIncome: 90,
  bonus: 10,
  tips: 5,
  expenses: 15,
  orders: 0
};
assert.ok(validation.validateInput(validBase).valid, "zero orders are valid");
assert.ok(!validation.validateInput({ ...validBase, grossIncome: -1 }).valid, "negative income rejected");
assert.ok(!validation.validateInput({ ...validBase, expenses: -1 }).valid, "negative expenses rejected");
assert.ok(!validation.validateInput({ ...validBase, startTime: "24:00" }).valid, "invalid time rejected");
assert.ok(!validation.validateInput({ ...validBase, date: "2026-02-31" }).valid, "invalid date rejected");
assert.ok(!validation.validateInput({ ...validBase, startTime: "09:00", endTime: "09:00" }).valid, "zero-hour shift rejected");
assert.ok(!validation.validateInput({ ...validBase, platform: "other" }).valid, "invalid platform rejected");

const sampleRecords = [
  { id: "r1", date: "2026-07-21", platform: "grab", startTime: "09:00", endTime: "18:00", orders: 3, durationHours: 9, netIncome: 90 },
  { id: "r2", date: "2026-07-21", platform: "foodpanda", startTime: "22:00", endTime: "01:00", orders: 2, durationHours: 3, netIncome: 45 },
  { id: "r3", date: "2026-07-01", platform: "grab", startTime: "10:00", endTime: "11:00", orders: 0, durationHours: 1, netIncome: 0 }
];
assert.strictEqual(recordsModule.filterRecords(sampleRecords, "2026-07-21", "").length, 2, "date filter works");
assert.strictEqual(recordsModule.filterRecords(sampleRecords, "", "grab").length, 2, "platform filter works");
assert.strictEqual(recordsModule.filterRecords(sampleRecords, "2026-07-21", "foodpanda").length, 1, "combined filters work");

const totals = calculations.summarize(sampleRecords, "2026-07-21");
assert.strictEqual(totals.todayNet, 135, "dashboard today total works");
assert.strictEqual(totals.weekNet, 135, "weekly total works");
assert.strictEqual(totals.monthNet, 135, "monthly total works");
assert.strictEqual(totals.totalOrders, 5, "total orders work");
assert.strictEqual(totals.averageHourly, 10.38, "average hourly works");

const csv = exportModule.toCsv(sampleRecords);
assert.ok(csv.charCodeAt(0) === 0xFEFF, "CSV includes UTF-8 BOM for Excel");
assert.ok(csv.includes("\r\n"), "CSV uses CRLF rows for Excel");
assert.ok(csv.includes("id,date,platform"), "CSV header is present");

const jsonPayload = JSON.parse(exportModule.toJson([{
  id: "record-json-1",
  date: "2026-07-21",
  platform: "grab",
  startTime: "09:00",
  endTime: "18:00",
  grossIncome: 90,
  bonus: 10,
  tips: 5,
  expenses: 15,
  orders: 0,
  area: "",
  notes: "",
  durationHours: 9,
  totalIncome: 105,
  netIncome: 90,
  hourlyRate: 10,
  createdAt: "2026-07-21T00:00:00.000Z",
  updatedAt: "2026-07-21T00:00:00.000Z"
}]));
assert.ok(validation.validateImportPayload(jsonPayload).valid, "JSON export can be imported");

assert.ok(app.includes("if (submitting) return;"), "duplicate submission guard exists");
assert.ok(app.includes("$(" + '"save-button"' + ").disabled = true"), "save button disables during submit");
assert.ok(app.includes("$(" + '"save-button"' + ").disabled = false"), "save button re-enables after submit");

console.log("qa.test.js passed");
