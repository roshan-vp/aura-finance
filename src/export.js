import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import writeXlsxFile from "write-excel-file/browser";

const inrNumberFormatter = new Intl.NumberFormat("en-IN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

const dateFormatter = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  year: "numeric"
});

export function formatInrAscii(amount) {
  const numeric = Number(amount || 0);
  const absFormatted = inrNumberFormatter.format(Math.abs(numeric));
  return numeric < 0 ? `-INR ${absFormatted}` : `INR ${absFormatted}`;
}

function formatDateLabel(dateValue) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateValue || ""))) return String(dateValue || "");
  const [year, month, day] = dateValue.split("-").map(Number);
  return dateFormatter.format(new Date(year, month - 1, day));
}

function capitalizeType(type) {
  return type === "income" ? "Income" : "Expense";
}

export function buildExcelSheets(report, { accountEmail = "", generatedDate = new Date(), liquidCash = null } = {}) {
  const generatedLabel = dateFormatter.format(generatedDate);
  const headerStyle = {
    fontWeight: "bold",
    textColor: "#FFFFFF",
    backgroundColor: "#0F172A"
  };
  const tableHeadStyle = {
    fontWeight: "bold",
    textColor: "#F8FAFC",
    backgroundColor: "#257EC4",
    borderColor: "#3D9AE0",
    borderStyle: "thin"
  };
  const labelStyle = {
    fontWeight: "bold",
    textColor: "#0F172A"
  };
  const currencyFormat = "₹#,##0.00";

  const summaryData = [
    [
      { value: `Kanso — Monthly Spending Report (${report.monthLabel})`, fontSize: 13, ...headerStyle, columnSpan: 4 },
      null,
      null,
      null
    ],
    [
      { value: "Period", ...labelStyle },
      { value: report.monthLabel },
      { value: "Generated On", ...labelStyle },
      { value: generatedLabel }
    ],
    [
      { value: "Account", ...labelStyle },
      { value: accountEmail || "Personal" },
      { value: "Entries", ...labelStyle },
      { value: `${report.expenseCount} expenses, ${report.incomeCount} income` }
    ],
    [],
    [
      { value: "Monthly Overview", ...tableHeadStyle },
      { value: "Amount / Value", ...tableHeadStyle, align: "right" }
    ],
    [
      { value: "Total Spent" },
      { type: Number, value: report.totalSpent, format: currencyFormat, fontWeight: "bold", textColor: "#BE123C" }
    ],
    [
      { value: "Monthly Budget Target" },
      { type: Number, value: report.budgetTarget, format: currencyFormat }
    ],
    [
      { value: report.budgetRemaining >= 0 ? "Budget Remaining" : "Over Budget By" },
      {
        type: Number,
        value: Math.abs(report.budgetRemaining),
        format: currencyFormat,
        fontWeight: "bold",
        textColor: report.budgetRemaining >= 0 ? "#047857" : "#BE123C"
      }
    ],
    [
      { value: "Budget Used" },
      { type: Number, value: report.budgetUsedPercent / 100, format: "0.0%" }
    ],
    [
      { value: "Total Income" },
      { type: Number, value: report.totalIncome, format: currencyFormat, textColor: "#047857" }
    ],
    [
      { value: "Net Cash Flow" },
      {
        type: Number,
        value: report.netCashFlow,
        format: currencyFormat,
        fontWeight: "bold",
        textColor: report.netCashFlow >= 0 ? "#047857" : "#BE123C"
      }
    ],
    [
      { value: `Daily Average Spend (${report.daysInPeriod} days)` },
      { type: Number, value: report.dailyAverageSpend, format: currencyFormat }
    ],
    ...(liquidCash?.isSet ? [[
      { value: "Liquid Cash in Hand" },
      {
        type: Number,
        value: liquidCash.currentCash,
        format: currencyFormat,
        fontWeight: "bold",
        textColor: liquidCash.currentCash >= 0 ? "#047857" : "#BE123C"
      }
    ]] : []),
    [],
    [
      { value: "Spending by Category", ...tableHeadStyle },
      { value: "Transactions", ...tableHeadStyle, align: "right" },
      { value: "Amount (₹)", ...tableHeadStyle, align: "right" },
      { value: "Share", ...tableHeadStyle, align: "right" }
    ]
  ];

  if (report.categoryBreakdown.length) {
    report.categoryBreakdown.forEach((row) => {
      summaryData.push([
        { value: row.name },
        { type: Number, value: row.count, format: "#,##0", align: "right" },
        { type: Number, value: row.amount, format: currencyFormat, align: "right" },
        { type: Number, value: row.share / 100, format: "0.0%", align: "right" }
      ]);
    });
    summaryData.push([
      { value: "Total Expenses", fontWeight: "bold", backgroundColor: "#F1F5F9" },
      { type: Number, value: report.expenseCount, format: "#,##0", fontWeight: "bold", backgroundColor: "#F1F5F9", align: "right" },
      { type: Number, value: report.totalSpent, format: currencyFormat, fontWeight: "bold", backgroundColor: "#F1F5F9", align: "right" },
      { type: Number, value: 1, format: "0.0%", fontWeight: "bold", backgroundColor: "#F1F5F9", align: "right" }
    ]);
  } else {
    summaryData.push([{ value: "No expenses recorded for this month.", textColor: "#64748B", fontStyle: "italic" }]);
  }

  summaryData.push(
    [],
    [
      { value: "Spending by Payment Mode", ...tableHeadStyle },
      { value: "Transactions", ...tableHeadStyle, align: "right" },
      { value: "Amount (₹)", ...tableHeadStyle, align: "right" },
      { value: "Share", ...tableHeadStyle, align: "right" }
    ]
  );

  if (report.paymentBreakdown.length) {
    report.paymentBreakdown.forEach((row) => {
      summaryData.push([
        { value: row.name },
        { type: Number, value: row.count, format: "#,##0", align: "right" },
        { type: Number, value: row.amount, format: currencyFormat, align: "right" },
        { type: Number, value: row.share / 100, format: "0.0%", align: "right" }
      ]);
    });
  } else {
    summaryData.push([{ value: "No payment activity recorded for this month.", textColor: "#64748B", fontStyle: "italic" }]);
  }

  const transactionsData = [
    [
      { value: "Date", ...tableHeadStyle },
      { value: "Description", ...tableHeadStyle },
      { value: "Type", ...tableHeadStyle },
      { value: "Category", ...tableHeadStyle },
      { value: "Payment Mode", ...tableHeadStyle },
      { value: "Amount (₹)", ...tableHeadStyle, align: "right" }
    ]
  ];

  if (report.transactions.length) {
    report.transactions.forEach((item) => {
      const isIncome = item.type === "income";
      transactionsData.push([
        { value: item.date },
        { value: item.description },
        { value: capitalizeType(item.type), textColor: isIncome ? "#047857" : "#BE123C" },
        { value: item.category },
        { value: item.payment },
        {
          type: Number,
          value: Number(item.amount || 0),
          format: currencyFormat,
          align: "right",
          textColor: isIncome ? "#047857" : "#BE123C"
        }
      ]);
    });
    transactionsData.push(
      [],
      [
        { value: "Total Expenses", fontWeight: "bold", backgroundColor: "#F8FAFC" },
        null,
        null,
        null,
        null,
        { type: Number, value: report.totalSpent, format: currencyFormat, fontWeight: "bold", textColor: "#BE123C", backgroundColor: "#F8FAFC", align: "right" }
      ],
      [
        { value: "Total Income", fontWeight: "bold", backgroundColor: "#F8FAFC" },
        null,
        null,
        null,
        null,
        { type: Number, value: report.totalIncome, format: currencyFormat, fontWeight: "bold", textColor: "#047857", backgroundColor: "#F8FAFC", align: "right" }
      ],
      [
        { value: "Net Cash Flow", fontWeight: "bold", backgroundColor: "#F1F5F9" },
        null,
        null,
        null,
        null,
        {
          type: Number,
          value: report.netCashFlow,
          format: currencyFormat,
          fontWeight: "bold",
          textColor: report.netCashFlow >= 0 ? "#047857" : "#BE123C",
          backgroundColor: "#F1F5F9",
          align: "right"
        }
      ]
    );
  } else {
    transactionsData.push([{ value: `No transactions recorded for ${report.monthLabel}.`, textColor: "#64748B", fontStyle: "italic" }]);
  }

  return [
    {
      sheet: "Monthly Spending",
      data: summaryData,
      columns: [{ width: 32 }, { width: 18 }, { width: 20 }, { width: 24 }]
    },
    {
      sheet: "Transactions",
      data: transactionsData,
      stickyRowsCount: 1,
      columns: [{ width: 14 }, { width: 34 }, { width: 12 }, { width: 22 }, { width: 16 }, { width: 18 }]
    }
  ];
}

export async function exportMonthlyExcel(report, options = {}) {
  const sheets = buildExcelSheets(report, options);
  const fileName = `Kanso-Monthly-Spending-${report.ym}.xlsx`;
  await writeXlsxFile(sheets, {
    fontFamily: "Calibri",
    fontSize: 11
  }).toFile(fileName);
  return fileName;
}

function drawSummaryCard(doc, x, y, width, height, { label, value, foot, accentColor, valueColor = [15, 23, 42] }) {
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(x, y, width, height, 2.5, 2.5, "FD");

  doc.setFillColor(...accentColor);
  doc.rect(x, y + 2.5, 1.4, height - 5, "F");

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(label, x + 4.5, y + 6.5);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(...valueColor);
  doc.text(value, x + 4.5, y + 14);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  doc.setTextColor(100, 116, 139);
  doc.text(foot, x + 4.5, y + 19.5);
}

export function buildPdfDocument(report, { accountEmail = "", generatedDate = new Date(), liquidCash = null } = {}) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  const generatedLabel = dateFormatter.format(generatedDate);

  // Header band
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 30, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(129, 198, 245);
  doc.text("Kanso", margin, 12.5);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.setTextColor(245, 244, 250);
  doc.text("Monthly Spending Report", margin + 23, 12.5);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(148, 163, 184);
  doc.text(`Period: ${report.monthLabel}`, margin, 21);

  const rightMeta = accountEmail ? `${accountEmail}  |  Generated ${generatedLabel}` : `Generated ${generatedLabel}`;
  doc.setFontSize(8.5);
  doc.text(rightMeta, pageWidth - margin, 21, { align: "right" });
  if (liquidCash?.isSet) {
    doc.setFontSize(8.5);
    doc.setTextColor(52, 211, 153);
    doc.text(`Liquid Cash in Hand: ${formatInrAscii(liquidCash.currentCash)}`, pageWidth - margin, 26.5, { align: "right" });
  }

  // 2x2 Summary cards
  const cardGap = 4;
  const cardWidth = (contentWidth - cardGap) / 2;
  const cardHeight = 23;
  const cardsY = 36;

  const budgetFoot = report.budgetRemaining >= 0
    ? `${report.budgetUsedPercent.toFixed(0)}% used  |  ${formatInrAscii(report.budgetRemaining)} left`
    : `${report.budgetUsedPercent.toFixed(0)}% used  |  Over by ${formatInrAscii(Math.abs(report.budgetRemaining))}`;

  drawSummaryCard(doc, margin, cardsY, cardWidth, cardHeight, {
    label: "Total Spent",
    value: formatInrAscii(report.totalSpent),
    foot: `${report.expenseCount} expense ${report.expenseCount === 1 ? "entry" : "entries"}`,
    accentColor: [251, 113, 133],
    valueColor: [190, 18, 60]
  });

  drawSummaryCard(doc, margin + cardWidth + cardGap, cardsY, cardWidth, cardHeight, {
    label: "Monthly Budget Target",
    value: formatInrAscii(report.budgetTarget),
    foot: budgetFoot,
    accentColor: report.budgetUsedPercent >= 90 ? [251, 113, 133] : [56, 189, 248]
  });

  drawSummaryCard(doc, margin, cardsY + cardHeight + cardGap, cardWidth, cardHeight, {
    label: "Total Income",
    value: formatInrAscii(report.totalIncome),
    foot: `${report.incomeCount} income ${report.incomeCount === 1 ? "entry" : "entries"}`,
    accentColor: [52, 211, 153],
    valueColor: [4, 120, 87]
  });

  drawSummaryCard(doc, margin + cardWidth + cardGap, cardsY + cardHeight + cardGap, cardWidth, cardHeight, {
    label: "Net Cash Flow",
    value: formatInrAscii(report.netCashFlow),
    foot: `Daily avg spend: ${formatInrAscii(report.dailyAverageSpend)} (${report.daysInPeriod}d)`,
    accentColor: [129, 140, 248],
    valueColor: report.netCashFlow >= 0 ? [4, 120, 87] : [190, 18, 60]
  });

  let cursorY = cardsY + cardHeight * 2 + cardGap + 9;

  // Category breakdown section
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text("Spending by Category", margin, cursorY);
  cursorY += 3;

  if (report.categoryBreakdown.length) {
    autoTable(doc, {
      startY: cursorY,
      margin: { left: margin, right: margin },
      theme: "grid",
      headStyles: { fillColor: [37, 126, 196], textColor: [248, 250, 252], fontSize: 8.5, fontStyle: "bold" },
      bodyStyles: { fontSize: 8.5, textColor: [30, 41, 59] },
      footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: "bold", fontSize: 8.5 },
      columnStyles: {
        1: { halign: "right", cellWidth: 26 },
        2: { halign: "right", cellWidth: 38 },
        3: { halign: "right", cellWidth: 22 }
      },
      head: [["Category", "Entries", "Amount", "Share"]],
      body: report.categoryBreakdown.map((row) => [
        row.name,
        String(row.count),
        formatInrAscii(row.amount),
        `${row.share.toFixed(1)}%`
      ]),
      foot: [["Total Expenses", String(report.expenseCount), formatInrAscii(report.totalSpent), "100.0%"]]
    });
    cursorY = doc.lastAutoTable.finalY + 9;
  } else {
    cursorY += 5;
    doc.setFont("helvetica", "italic");
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text(`No expenses recorded for ${report.monthLabel}.`, margin, cursorY);
    cursorY += 8;
  }

  // Payment mode breakdown section
  if (report.paymentBreakdown.length) {
    if (cursorY > 245) {
      doc.addPage();
      cursorY = 18;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text("Spending by Payment Mode", margin, cursorY);
    cursorY += 3;

    autoTable(doc, {
      startY: cursorY,
      margin: { left: margin, right: margin },
      theme: "grid",
      headStyles: { fillColor: [61, 154, 224], textColor: [248, 250, 252], fontSize: 8.5, fontStyle: "bold" },
      bodyStyles: { fontSize: 8.5, textColor: [30, 41, 59] },
      columnStyles: {
        1: { halign: "right", cellWidth: 26 },
        2: { halign: "right", cellWidth: 38 },
        3: { halign: "right", cellWidth: 22 }
      },
      head: [["Payment Mode", "Entries", "Amount", "Share"]],
      body: report.paymentBreakdown.map((row) => [
        row.name,
        String(row.count),
        formatInrAscii(row.amount),
        `${row.share.toFixed(1)}%`
      ])
    });
    cursorY = doc.lastAutoTable.finalY + 9;
  }

  // Transactions table
  if (cursorY > 240) {
    doc.addPage();
    cursorY = 18;
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(`Transactions (${report.transactions.length})`, margin, cursorY);
  cursorY += 3;

  if (report.transactions.length) {
    autoTable(doc, {
      startY: cursorY,
      margin: { left: margin, right: margin, bottom: 18 },
      theme: "striped",
      headStyles: { fillColor: [15, 23, 42], textColor: [248, 250, 252], fontSize: 8, fontStyle: "bold" },
      bodyStyles: { fontSize: 8, textColor: [30, 41, 59] },
      columnStyles: {
        0: { cellWidth: 24 },
        2: { cellWidth: 32 },
        3: { cellWidth: 24 },
        4: { cellWidth: 16 },
        5: { halign: "right", cellWidth: 30 }
      },
      head: [["Date", "Description", "Category", "Payment", "Type", "Amount"]],
      body: report.transactions.map((item) => [
        formatDateLabel(item.date),
        item.description,
        item.category,
        item.payment,
        capitalizeType(item.type),
        `${item.type === "income" ? "+" : "-"}${formatInrAscii(item.amount)}`
      ]),
      didParseCell(hookData) {
        if (hookData.section === "body" && (hookData.column.index === 4 || hookData.column.index === 5)) {
          const item = report.transactions[hookData.row.index];
          hookData.cell.styles.textColor = item?.type === "income" ? [4, 120, 87] : [190, 18, 60];
          if (hookData.column.index === 5) hookData.cell.styles.fontStyle = "bold";
        }
      }
    });
  } else {
    cursorY += 5;
    doc.setFont("helvetica", "italic");
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text(`No transactions recorded for ${report.monthLabel}.`, margin, cursorY);
  }

  // Page numbers on all pages
  const totalPages = doc.getNumberOfPages();
  for (let page = 1; page <= totalPages; page++) {
    doc.setPage(page);
    const pageHeight = doc.internal.pageSize.getHeight();
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(`Kanso Personal Finance  |  ${report.monthLabel}`, margin, pageHeight - 8);
    doc.text(`Page ${page} of ${totalPages}`, pageWidth - margin, pageHeight - 8, { align: "right" });
  }

  return doc;
}

export function exportMonthlyPdf(report, options = {}) {
  const doc = buildPdfDocument(report, options);
  const fileName = `Kanso-Monthly-Spending-${report.ym}.pdf`;
  doc.save(fileName);
  return fileName;
}
