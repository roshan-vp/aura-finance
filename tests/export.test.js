import test from "node:test";
import assert from "node:assert/strict";
import writeXlsxFile from "write-excel-file/node";
import { buildMonthlyReport } from "../src/analytics.js";
import { buildExcelSheets, buildPdfDocument, formatInrAscii } from "../src/export.js";

const sampleTransactions = [
  { id: "1", date: "2026-12-01", created_at: "2026-12-01T10:00:00Z", type: "income", category: "Salary", payment: "Net Banking", description: "Salary credit", amount: 85000 },
  { id: "2", date: "2026-12-03", created_at: "2026-12-03T11:30:00Z", type: "expense", category: "Groceries", payment: "UPI/GPay", description: "Weekly groceries", amount: 2450.5 },
  { id: "3", date: "2026-12-06", created_at: "2026-12-06T20:15:00Z", type: "expense", category: "Food & Dining", payment: "Credit Card", description: "Dinner with friends", amount: 1850 }
];

test("formatInrAscii formats positive and negative INR amounts without non-ASCII symbols", () => {
  assert.equal(formatInrAscii(12450.5), "INR 12,450.50");
  assert.equal(formatInrAscii(-500), "-INR 500.00");
});

test("buildExcelSheets generates a valid multi-sheet XLSX workbook buffer", async () => {
  const report = buildMonthlyReport(sampleTransactions, "2026-12", 50000, new Date(2026, 11, 9));
  const sheets = buildExcelSheets(report, {
    accountEmail: "user@example.com",
    generatedDate: new Date(2026, 11, 9),
    liquidCash: { isSet: true, currentCash: 4500 }
  });

  assert.equal(sheets.length, 2);
  assert.equal(sheets[0].sheet, "Monthly Spending");
  assert.equal(sheets[1].sheet, "Transactions");
  assert.ok(sheets[0].data.some((row) => row?.[0]?.value === "Liquid Cash in Hand" && row?.[1]?.value === 4500));

  const buffer = await writeXlsxFile(sheets, { fontFamily: "Calibri", fontSize: 11 }).toBuffer();
  assert.ok(Buffer.isBuffer(buffer));
  assert.ok(buffer.length > 1000);
  // XLSX files are ZIP archives starting with "PK"
  assert.equal(buffer.subarray(0, 2).toString("ascii"), "PK");
});

test("buildExcelSheets handles empty months cleanly", async () => {
  const report = buildMonthlyReport([], "2026-11", 50000, new Date(2026, 11, 9));
  const sheets = buildExcelSheets(report, { generatedDate: new Date(2026, 11, 9) });
  const buffer = await writeXlsxFile(sheets).toBuffer();

  assert.equal(buffer.subarray(0, 2).toString("ascii"), "PK");
});

test("buildPdfDocument generates a valid PDF document including multi-page support", () => {
  const manyTransactions = Array.from({ length: 45 }, (_, index) => ({
    id: String(index + 1),
    date: `2026-12-${String((index % 28) + 1).padStart(2, "0")}`,
    created_at: `2026-12-01T00:00:${String(index).padStart(2, "0")}Z`,
    type: index % 5 === 0 ? "income" : "expense",
    category: index % 5 === 0 ? "Freelance" : "Food & Dining",
    payment: "UPI/GPay",
    description: `Entry ${index + 1}`,
    amount: 250 + index * 10
  }));

  const report = buildMonthlyReport(manyTransactions, "2026-12", 50000, new Date(2026, 11, 9));
  const doc = buildPdfDocument(report, {
    accountEmail: "user@example.com",
    generatedDate: new Date(2026, 11, 9),
    liquidCash: { isSet: true, currentCash: 4500 }
  });

  assert.ok(doc.getNumberOfPages() >= 2);
  const bytes = new Uint8Array(doc.output("arraybuffer"));
  const header = String.fromCharCode(...bytes.subarray(0, 5));
  assert.equal(header, "%PDF-");
});

test("buildPdfDocument handles empty months without throwing", () => {
  const report = buildMonthlyReport([], "2026-11", 50000, new Date(2026, 11, 9));
  const doc = buildPdfDocument(report, { generatedDate: new Date(2026, 11, 9) });

  assert.equal(doc.getNumberOfPages(), 1);
  const bytes = new Uint8Array(doc.output("arraybuffer"));
  const header = String.fromCharCode(...bytes.subarray(0, 5));
  assert.equal(header, "%PDF-");
});
