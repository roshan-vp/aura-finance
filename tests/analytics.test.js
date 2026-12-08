import test from "node:test";
import assert from "node:assert/strict";
import { buildMonthlyReport, calculateLiquidCash, categoryTotals } from "../src/analytics.js";

test("category totals ignore income and normalize displayed shares to 100 percent", () => {
  const { total, rows } = categoryTotals([
    { type: "expense", category: "Food & Dining", amount: 1 },
    { type: "expense", category: "Shopping", amount: 1 },
    { type: "income", category: "Salary", amount: 500 },
  ]);

  assert.equal(total, 2);
  assert.equal(rows.reduce((sum, row) => sum + row.displayPercent, 0), 100);
});

test("unrecognized expense categories are included in General", () => {
  const { total, rows } = categoryTotals([
    { type: "expense", category: "Unknown", amount: 250 },
  ]);

  assert.equal(total, 250);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].name, "General");
  assert.equal(rows[0].amount, 250);
});

test("empty expense periods return no distribution rows", () => {
  assert.deepEqual(categoryTotals([{ type: "income", amount: 100 }]), { total: 0, rows: [] });
});

test("buildMonthlyReport filters target month and computes totals, budget, and breakdowns", () => {
  const transactions = [
    { id: "1", date: "2026-11-30", created_at: "2026-11-30T10:00:00Z", type: "expense", category: "Food & Dining", payment: "UPI/GPay", description: "Previous month", amount: 900 },
    { id: "2", date: "2026-12-05", created_at: "2026-12-05T12:00:00Z", type: "expense", category: "Groceries", payment: "UPI/GPay", description: "Vegetables", amount: 1200 },
    { id: "3", date: "2026-12-02", created_at: "2026-12-02T09:00:00Z", type: "income", category: "Salary", payment: "Net Banking", description: "Monthly salary", amount: 10000 },
    { id: "4", date: "2026-12-05", created_at: "2026-12-05T08:00:00Z", type: "expense", category: "Food & Dining", payment: "Credit Card", description: "Dinner", amount: 800 },
    { id: "5", date: "2026-12-08", created_at: "2026-12-08T18:00:00Z", type: "expense", category: "Unknown", payment: "UPI/GPay", description: "Misc", amount: 500 },
  ];

  const report = buildMonthlyReport(transactions, "2026-12-01", 2000, new Date(2026, 11, 10));

  assert.equal(report.ym, "2026-12");
  assert.equal(report.totalSpent, 2500);
  assert.equal(report.totalIncome, 10000);
  assert.equal(report.netCashFlow, 7500);
  assert.equal(report.budgetTarget, 2000);
  assert.equal(report.budgetRemaining, -500);
  assert.equal(report.budgetUsedPercent, 125);
  assert.equal(report.daysInPeriod, 10);
  assert.equal(report.dailyAverageSpend, 250);
  assert.equal(report.expenseCount, 3);
  assert.equal(report.incomeCount, 1);
  assert.deepEqual(report.transactions.map((item) => item.id), ["3", "4", "2", "5"]);
  assert.deepEqual(
    report.categoryBreakdown.map((row) => ({ name: row.name, count: row.count, amount: row.amount })),
    [
      { name: "Groceries", count: 1, amount: 1200 },
      { name: "Food & Dining", count: 1, amount: 800 },
      { name: "General", count: 1, amount: 500 },
    ]
  );
  assert.deepEqual(
    report.paymentBreakdown.map((row) => ({ name: row.name, count: row.count, amount: row.amount })),
    [
      { name: "UPI/GPay", count: 2, amount: 1700 },
      { name: "Credit Card", count: 1, amount: 800 },
    ]
  );
});

test("buildMonthlyReport uses full days for completed past months and handles empty months", () => {
  const report = buildMonthlyReport([], "2026-02", 50000, new Date(2026, 11, 9));

  assert.equal(report.ym, "2026-02");
  assert.equal(report.daysInPeriod, 28);
  assert.equal(report.totalSpent, 0);
  assert.equal(report.totalIncome, 0);
  assert.equal(report.dailyAverageSpend, 0);
  assert.deepEqual(report.categoryBreakdown, []);
  assert.deepEqual(report.paymentBreakdown, []);
  assert.deepEqual(report.transactions, []);
});

test("calculateLiquidCash tracks Cash transactions created after the baseline update", () => {
  const baseline = { amount: 5000, updated_at: "2026-12-09T02:00:00.000Z" };
  const allTransactions = [
    // Created before baseline: ignored
    { id: "1", date: "2026-12-09", created_at: "2026-12-09T01:00:00.000Z", type: "expense", payment: "Cash", amount: 500 },
    // Backdated prior to baseline date: ignored
    { id: "2", date: "2026-12-08", created_at: "2026-12-09T03:00:00.000Z", type: "expense", payment: "Cash", amount: 300 },
    // Non-cash payment after baseline: ignored for cash balance
    { id: "3", date: "2026-12-09", created_at: "2026-12-09T03:30:00.000Z", type: "expense", payment: "UPI/GPay", amount: 900 },
    // Cash expense after baseline: subtracts
    { id: "4", date: "2026-12-09", created_at: "2026-12-09T04:00:00.000Z", type: "expense", payment: "Cash", amount: 450 },
    // Cash income after baseline: adds
    { id: "5", date: "2026-12-10", created_at: "2026-12-10T10:00:00.000Z", type: "income", payment: "Cash", amount: 1200 },
  ];

  const result = calculateLiquidCash(baseline, allTransactions, allTransactions);
  assert.equal(result.isSet, true);
  assert.equal(result.baselineAmount, 5000);
  assert.equal(result.deltaSinceUpdate, 750);
  assert.equal(result.trackedCashCount, 2);
  assert.equal(result.currentCash, 5750);
  assert.equal(result.periodCashIn, 1200);
  assert.equal(result.periodCashOut, 1250);
  assert.equal(result.periodCashCount, 4);
});

test("calculateLiquidCash handles unset cash balance safely", () => {
  const result = calculateLiquidCash(null, [
    { id: "1", date: "2026-12-09", created_at: "2026-12-09T04:00:00.000Z", type: "expense", payment: "Cash", amount: 200 }
  ], [
    { id: "1", date: "2026-12-09", created_at: "2026-12-09T04:00:00.000Z", type: "expense", payment: "Cash", amount: 200 }
  ]);

  assert.equal(result.isSet, false);
  assert.equal(result.currentCash, 0);
  assert.equal(result.deltaSinceUpdate, 0);
  assert.equal(result.periodCashOut, 200);
  assert.equal(result.periodCashCount, 1);
});
