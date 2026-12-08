import { categories } from "./categories.js";

export function categoryTotals(items) {
  const totals = new Map(categories.expense.map((category) => [category.name, 0]));
  items.filter((item) => item.type === "expense").forEach((item) => {
    const name = totals.has(item.category) ? item.category : "General";
    totals.set(name, (totals.get(name) || 0) + Number(item.amount));
  });
  const total = [...totals.values()].reduce((sum, amount) => sum + amount, 0);
  if (!total) return { total: 0, rows: [] };

  const rows = categories.expense
    .map((category) => ({ ...category, amount: totals.get(category.name) || 0 }))
    .filter((category) => category.amount > 0);
  let assigned = 0;
  rows.forEach((row) => {
    row.share = row.amount / total * 100;
    row.displayPercent = Math.floor(row.share);
    row.remainder = row.share - row.displayPercent;
    assigned += row.displayPercent;
  });
  [...rows].sort((a, b) => b.remainder - a.remainder)
    .slice(0, 100 - assigned)
    .forEach((row) => { row.displayPercent += 1; });
  return { total, rows };
}

function normalizeMonth(monthKey, referenceDate) {
  const match = /^(\d{4})-(\d{2})(?:-\d{2})?$/.exec(String(monthKey || "").trim());
  const year = match ? Number(match[1]) : referenceDate.getFullYear();
  const month = match ? Number(match[2]) : referenceDate.getMonth() + 1;
  const ym = `${year}-${String(month).padStart(2, "0")}`;
  const monthDate = new Date(year, month - 1, 1);
  return {
    year,
    month,
    ym,
    monthLabel: new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric" }).format(monthDate),
    shortLabel: new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric" }).format(monthDate)
  };
}

export function buildMonthlyReport(transactions, monthKey, budget = 50000, referenceDate = new Date()) {
  const { year, month, ym, monthLabel, shortLabel } = normalizeMonth(monthKey, referenceDate);
  const monthTransactions = (Array.isArray(transactions) ? transactions : [])
    .filter((item) => typeof item?.date === "string" && item.date.startsWith(`${ym}-`))
    .sort((a, b) => a.date.localeCompare(b.date) || String(a.created_at || "").localeCompare(String(b.created_at || "")));

  const expenses = monthTransactions.filter((item) => item.type === "expense");
  const incomes = monthTransactions.filter((item) => item.type === "income");
  const totalSpent = expenses.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const totalIncome = incomes.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const netCashFlow = totalIncome - totalSpent;

  const budgetTarget = Number(budget) > 0 ? Number(budget) : 0;
  const budgetRemaining = budgetTarget - totalSpent;
  const budgetUsedPercent = budgetTarget > 0 ? (totalSpent / budgetTarget) * 100 : 0;

  const isCurrentMonth = year === referenceDate.getFullYear() && month === referenceDate.getMonth() + 1;
  const daysInPeriod = isCurrentMonth ? referenceDate.getDate() : new Date(year, month, 0).getDate();
  const dailyAverageSpend = daysInPeriod > 0 ? totalSpent / daysInPeriod : 0;

  const knownCategories = new Set(categories.expense.map((category) => category.name));
  const categoryCounts = new Map();
  const paymentMap = new Map();

  expenses.forEach((item) => {
    const catName = knownCategories.has(item.category) ? item.category : "General";
    categoryCounts.set(catName, (categoryCounts.get(catName) || 0) + 1);

    const paymentName = item.payment || "Other";
    const entry = paymentMap.get(paymentName) || { name: paymentName, count: 0, amount: 0 };
    entry.count += 1;
    entry.amount += Number(item.amount || 0);
    paymentMap.set(paymentName, entry);
  });

  const { rows } = categoryTotals(monthTransactions);
  const categoryBreakdown = [...rows]
    .sort((a, b) => b.amount - a.amount)
    .map((row) => ({
      ...row,
      count: categoryCounts.get(row.name) || 0
    }));

  const paymentBreakdown = [...paymentMap.values()]
    .sort((a, b) => b.amount - a.amount)
    .map((entry) => ({
      ...entry,
      share: totalSpent > 0 ? (entry.amount / totalSpent) * 100 : 0
    }));

  return {
    ym,
    monthLabel,
    shortLabel,
    totalSpent,
    totalIncome,
    netCashFlow,
    budgetTarget,
    budgetRemaining,
    budgetUsedPercent,
    daysInPeriod,
    dailyAverageSpend,
    expenseCount: expenses.length,
    incomeCount: incomes.length,
    categoryBreakdown,
    paymentBreakdown,
    transactions: monthTransactions
  };
}

function toLocalDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function calculateLiquidCash(liquidCashRecord, allTransactions = [], periodItems = []) {
  const isSet = Boolean(liquidCashRecord && Number.isFinite(Number(liquidCashRecord.amount)));
  const baselineAmount = isSet ? Number(liquidCashRecord.amount) : 0;
  const updatedAtMs = isSet && liquidCashRecord.updated_at ? Date.parse(liquidCashRecord.updated_at) : NaN;
  const updatedDateKey = Number.isFinite(updatedAtMs) ? toLocalDateKey(new Date(updatedAtMs)) : "";

  let deltaSinceUpdate = 0;
  let trackedCashCount = 0;

  if (isSet && Number.isFinite(updatedAtMs)) {
    (Array.isArray(allTransactions) ? allTransactions : []).forEach((item) => {
      if (item?.payment !== "Cash") return;
      const createdAtMs = Date.parse(item.created_at || "");
      if (!Number.isFinite(createdAtMs) || createdAtMs <= updatedAtMs) return;
      if (typeof item.date !== "string" || item.date < updatedDateKey) return;
      const amount = Number(item.amount || 0);
      deltaSinceUpdate += item.type === "income" ? amount : -amount;
      trackedCashCount += 1;
    });
  }

  let periodCashIn = 0;
  let periodCashOut = 0;
  let periodCashCount = 0;
  (Array.isArray(periodItems) ? periodItems : []).forEach((item) => {
    if (item?.payment !== "Cash") return;
    const amount = Number(item.amount || 0);
    if (item.type === "income") periodCashIn += amount;
    else periodCashOut += amount;
    periodCashCount += 1;
  });

  return {
    isSet,
    baselineAmount,
    deltaSinceUpdate,
    trackedCashCount,
    currentCash: baselineAmount + deltaSinceUpdate,
    periodCashIn,
    periodCashOut,
    periodCashCount,
    updatedAt: liquidCashRecord?.updated_at || null
  };
}
