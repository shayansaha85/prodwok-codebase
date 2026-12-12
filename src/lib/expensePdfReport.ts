import { jsPDF } from 'jspdf';
import type { ExpenseItem } from '@/types/models';

export interface MonthlyExpenseSummaryData {
  totalSpent: number;
  totalIncome: number;
  netBalance: number;
  remainingBudget: number;
  usedPercent: number;
  categories: Array<{ category: string; amount: number; sharePercent: number }>;
  incomeCategories: Array<{ category: string; amount: number; sharePercent: number }>;
  dailyCashflow: Array<{ dayNum: number; date: string; income: number; expense: number }>;
}

export interface ExpensePdfReportInput {
  monthLabel: string;
  monthPrefix: string;
  monthlyBudget: number;
  currencySymbol: string;
  summary: MonthlyExpenseSummaryData;
  transactions: ExpenseItem[];
}

function toPdfCurrencyPrefix(symbol: string): string {
  switch (symbol) {
    case '₹':
      return 'Rs. ';
    case '€':
      return 'EUR ';
    case '£':
      return 'GBP ';
    case '¥':
      return 'JPY ';
    default:
      return symbol;
  }
}

function pdfMoney(amount: number, symbol: string): string {
  const prefix = toPdfCurrencyPrefix(symbol);
  const abs = Math.abs(amount);
  const formatted = Number.isInteger(abs)
    ? abs.toLocaleString('en-US')
    : abs.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${amount < 0 ? '-' : ''}${prefix}${formatted}`;
}

async function loadImageDataUrl(
  src: string,
): Promise<{ dataUrl: string; width: number; height: number } | null> {
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Image load failed'));
      img.src = src;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || img.width;
    canvas.height = img.naturalHeight || img.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0);
    return {
      dataUrl: canvas.toDataURL('image/png'),
      width: canvas.width,
      height: canvas.height,
    };
  } catch {
    return null;
  }
}

function truncateText(doc: jsPDF, text: string, maxWidth: number): string {
  if (doc.getTextWidth(text) <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && doc.getTextWidth(`${out}…`) > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

/**
 * Generates and directly downloads a styled PDF financial statement with
 * the prodwok wordmark header, cashflow charts, category shares, and full ledger.
 */
export async function downloadExpensesPdfReport(input: ExpensePdfReportInput): Promise<void> {
  const { monthLabel, monthPrefix, monthlyBudget, currencySymbol, summary, transactions } = input;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;

  const wordmark = await loadImageDataUrl('/wordmark.png');

  let y = 14;

  // --- Beautified Wordmark Header Card ---
  const headerH = 34;
  doc.setFillColor(246, 248, 253);
  doc.setDrawColor(219, 226, 240);
  doc.roundedRect(margin, y, contentWidth, headerH, 3.5, 3.5, 'FD');

  // Top cobalt-indigo accent stripe
  doc.setFillColor(41, 66, 224);
  doc.roundedRect(margin, y, contentWidth, 2, 1, 1, 'F');

  if (wordmark && wordmark.width > 0 && wordmark.height > 0) {
    const logoH = 7;
    const logoW = (wordmark.width / wordmark.height) * logoH;
    doc.addImage(wordmark.dataUrl, 'PNG', margin + 5, y + 5.5, logoW, logoH);
  } else {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(17, 24, 39);
    doc.text('prodwok', margin + 5, y + 11);
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(41, 66, 224);
  doc.text('MONTHLY FINANCIAL STATEMENT', margin + 5, y + 18);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`Expenses & Income Report · ${monthLabel}`, margin + 5, y + 25.5);

  // Header right metadata
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `${transactions.length} transaction${transactions.length === 1 ? '' : 's'}`,
    pageWidth - margin - 5,
    y + 10,
    { align: 'right' },
  );
  doc.text(
    `Monthly Budget: ${pdfMoney(monthlyBudget, currencySymbol)}`,
    pageWidth - margin - 5,
    y + 16,
    { align: 'right' },
  );
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Generated ${new Date().toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    })}`,
    pageWidth - margin - 5,
    y + 22,
    { align: 'right' },
  );

  y += headerH + 5;

  // --- 4 KPI Summary Cards ---
  const cardGap = 3.5;
  const kpiW = (contentWidth - cardGap * 3) / 4;
  const kpiH = 21;

  const kpis = [
    {
      label: 'BUDGET REMAINING',
      value:
        summary.remainingBudget >= 0
          ? pdfMoney(summary.remainingBudget, currencySymbol)
          : `${pdfMoney(Math.abs(summary.remainingBudget), currencySymbol)} over`,
      sub: `${summary.usedPercent}% used`,
      color:
        summary.remainingBudget < 0
          ? ([225, 29, 72] as const)
          : summary.usedPercent >= 80
            ? ([217, 119, 6] as const)
            : ([15, 23, 42] as const),
    },
    {
      label: 'TOTAL INCOMING',
      value: `+${pdfMoney(summary.totalIncome, currencySymbol)}`,
      sub: `${summary.incomeCategories.length} source${summary.incomeCategories.length === 1 ? '' : 's'}`,
      color: [5, 150, 105] as const,
    },
    {
      label: 'TOTAL OUTGOING',
      value: `-${pdfMoney(summary.totalSpent, currencySymbol)}`,
      sub: `${summary.categories.length} categor${summary.categories.length === 1 ? 'y' : 'ies'}`,
      color: [225, 29, 72] as const,
    },
    {
      label: 'NET CASHFLOW',
      value: `${summary.netBalance >= 0 ? '+' : ''}${pdfMoney(summary.netBalance, currencySymbol)}`,
      sub:
        summary.totalIncome > 0
          ? `${Math.max(0, Math.round(((summary.totalIncome - summary.totalSpent) / summary.totalIncome) * 100))}% retained`
          : monthLabel,
      color: summary.netBalance >= 0 ? ([5, 150, 105] as const) : ([225, 29, 72] as const),
    },
  ];

  kpis.forEach((kpi, idx) => {
    const x = margin + idx * (kpiW + cardGap);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, y, kpiW, kpiH, 2.5, 2.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text(kpi.label, x + 3.5, y + 5.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(kpi.color[0], kpi.color[1], kpi.color[2]);
    doc.text(truncateText(doc, kpi.value, kpiW - 7), x + 3.5, y + 12.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(kpi.sub, x + 3.5, y + 17.5);
  });

  y += kpiH + 5;

  // --- Cashflow Comparison & Daily Bar Chart ---
  const vizH = 44;
  const leftVizW = 68;
  const rightVizW = contentWidth - leftVizW - 4;

  // Left: Incoming vs Outgoing ratio
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, leftVizW, vizH, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text('Incoming vs. Outgoing', margin + 4, y + 6.5);

  const totalVol = Math.max(1, summary.totalIncome + summary.totalSpent);
  const inPct = Math.round((summary.totalIncome / totalVol) * 100);
  const outPct = Math.round((summary.totalSpent / totalVol) * 100);
  const ratioBarW = leftVizW - 8;

  // Incoming bar
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(5, 150, 105);
  doc.text(`Incoming (${inPct}%)`, margin + 4, y + 13);
  doc.setTextColor(15, 23, 42);
  doc.text(pdfMoney(summary.totalIncome, currencySymbol), margin + leftVizW - 4, y + 13, {
    align: 'right',
  });
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(margin + 4, y + 14.5, ratioBarW, 3, 1, 1, 'F');
  if (summary.totalIncome > 0) {
    doc.setFillColor(16, 185, 129);
    doc.roundedRect(margin + 4, y + 14.5, Math.max(2.5, (ratioBarW * inPct) / 100), 3, 1, 1, 'F');
  }

  // Outgoing bar
  doc.setTextColor(225, 29, 72);
  doc.text(`Outgoing (${outPct}%)`, margin + 4, y + 23.5);
  doc.setTextColor(15, 23, 42);
  doc.text(pdfMoney(summary.totalSpent, currencySymbol), margin + leftVizW - 4, y + 23.5, {
    align: 'right',
  });
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(margin + 4, y + 25, ratioBarW, 3, 1, 1, 'F');
  if (summary.totalSpent > 0) {
    doc.setFillColor(244, 63, 94);
    doc.roundedRect(margin + 4, y + 25, Math.max(2.5, (ratioBarW * outPct) / 100), 3, 1, 1, 'F');
  }

  // Combined split strip
  if (summary.totalIncome + summary.totalSpent > 0) {
    const splitY = y + 33.5;
    doc.setFillColor(241, 245, 249);
    doc.roundedRect(margin + 4, splitY, ratioBarW, 2.5, 1, 1, 'F');
    const inSplitW = (ratioBarW * inPct) / 100;
    if (inSplitW > 0) {
      doc.setFillColor(16, 185, 129);
      doc.rect(margin + 4, splitY, inSplitW, 2.5, 'F');
    }
    if (ratioBarW - inSplitW > 0) {
      doc.setFillColor(244, 63, 94);
      doc.rect(margin + 4 + inSplitW, splitY, ratioBarW - inSplitW, 2.5, 'F');
    }
    doc.setFontSize(6.8);
    doc.setTextColor(100, 116, 139);
    doc.text('Budget vs. Spend Share', margin + 4, y + 40.5);
  }

  // Right: Daily Cashflow Bar Chart
  const rx = margin + leftVizW + 4;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(rx, y, rightVizW, vizH, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text(`Daily Cashflow · ${monthLabel}`, rx + 4, y + 6.5);

  // Legend
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setFillColor(16, 185, 129);
  doc.rect(rx + rightVizW - 36, y + 4.3, 2.2, 2.2, 'F');
  doc.setTextColor(71, 85, 105);
  doc.text('Incoming', rx + rightVizW - 32.5, y + 6.2);
  doc.setFillColor(244, 63, 94);
  doc.rect(rx + rightVizW - 18, y + 4.3, 2.2, 2.2, 'F');
  doc.text('Outgoing', rx + rightVizW - 14.5, y + 6.2);

  const chartX = rx + 4;
  const chartW = rightVizW - 8;
  const chartBottomY = y + 36;
  const chartMaxH = 24;
  const maxDaily = Math.max(
    1,
    ...summary.dailyCashflow.map((d) => Math.max(d.income, d.expense)),
  );

  doc.setDrawColor(226, 232, 240);
  doc.line(chartX, chartBottomY, chartX + chartW, chartBottomY);

  const colSlotW = chartW / Math.max(1, summary.dailyCashflow.length);
  summary.dailyCashflow.forEach((day, idx) => {
    const cx = chartX + idx * colSlotW;
    const barW = Math.max(0.8, colSlotW * 0.34);

    if (day.income > 0) {
      const h = Math.max(1.5, (day.income / maxDaily) * chartMaxH);
      doc.setFillColor(16, 185, 129);
      doc.rect(cx + colSlotW * 0.12, chartBottomY - h, barW, h, 'F');
    }
    if (day.expense > 0) {
      const h = Math.max(1.5, (day.expense / maxDaily) * chartMaxH);
      doc.setFillColor(244, 63, 94);
      doc.rect(cx + colSlotW * 0.52, chartBottomY - h, barW, h, 'F');
    }

    if (day.dayNum === 1 || day.dayNum % 5 === 0) {
      doc.setFontSize(6);
      doc.setTextColor(100, 116, 139);
      doc.text(String(day.dayNum), cx + colSlotW / 2, y + 40.5, { align: 'center' });
    }
  });

  y += vizH + 5;

  // --- Category Breakdown Row (Outgoing + Incoming) ---
  const outCats = summary.categories.slice(0, 6);
  const inCats = summary.incomeCategories.slice(0, 6);
  const maxRows = Math.max(outCats.length, inCats.length, 1);
  const catBoxH = 12 + maxRows * 9;
  const halfW = (contentWidth - 4) / 2;

  const drawCategoryBox = (
    bx: number,
    title: string,
    items: Array<{ category: string; amount: number; sharePercent: number }>,
    rgb: readonly [number, number, number],
    emptyMsg: string,
  ) => {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(bx, y, halfW, catBoxH, 2.5, 2.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text(title, bx + 4, y + 6.5);

    if (items.length === 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(148, 163, 184);
      doc.text(emptyMsg, bx + 4, y + 14);
      return;
    }

    items.forEach((cat, idx) => {
      const cy = y + 12.5 + idx * 9;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(30, 41, 59);
      doc.text(truncateText(doc, cat.category, halfW * 0.5), bx + 4, cy);

      doc.setTextColor(100, 116, 139);
      doc.text(
        `${pdfMoney(cat.amount, currencySymbol)} (${cat.sharePercent}%)`,
        bx + halfW - 4,
        cy,
        { align: 'right' },
      );

      const barFullW = halfW - 8;
      doc.setFillColor(241, 245, 249);
      doc.roundedRect(bx + 4, cy + 1.5, barFullW, 2, 0.8, 0.8, 'F');
      doc.setFillColor(rgb[0], rgb[1], rgb[2]);
      doc.roundedRect(
        bx + 4,
        cy + 1.5,
        Math.max(2, (barFullW * cat.sharePercent) / 100),
        2,
        0.8,
        0.8,
        'F',
      );
    });
  };

  drawCategoryBox(
    margin,
    'Outgoing by Category',
    outCats,
    [244, 63, 94],
    'No outgoing expenses this month.',
  );
  drawCategoryBox(
    margin + halfW + 4,
    'Incoming by Source',
    inCats,
    [16, 185, 129],
    'No incoming entries this month.',
  );

  y += catBoxH + 6;

  // --- Full Monthly Transactions Table ---
  const drawTableHeader = (topY: number) => {
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(226, 232, 240);
    doc.rect(margin, topY, contentWidth, 7.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text('DATE', margin + 3, topY + 5);
    doc.text('TYPE', margin + 27, topY + 5);
    doc.text('DESCRIPTION', margin + 43, topY + 5);
    doc.text('CATEGORY', margin + 115, topY + 5);
    doc.text('AMOUNT', pageWidth - margin - 3, topY + 5, { align: 'right' });
    return topY + 7.5;
  };

  if (y + 20 > pageHeight - 16) {
    doc.addPage();
    y = 16;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(`Complete Monthly Ledger (${monthLabel})`, margin, y);
  y += 3;
  y = drawTableHeader(y);

  if (transactions.length === 0) {
    doc.setDrawColor(226, 232, 240);
    doc.rect(margin, y, contentWidth, 12, 'D');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(`No transactions recorded for ${monthLabel}.`, margin + 4, y + 7.5);
  } else {
    transactions.forEach((tx, idx) => {
      const rowH = 7.5;
      if (y + rowH > pageHeight - 16) {
        doc.addPage();
        y = 16;
        y = drawTableHeader(y);
      }

      if (idx % 2 === 1) {
        doc.setFillColor(250, 251, 253);
      } else {
        doc.setFillColor(255, 255, 255);
      }
      doc.setDrawColor(235, 240, 245);
      doc.rect(margin, y, contentWidth, rowH, 'FD');

      const isIncome = tx.type === 'income';
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(71, 85, 105);
      doc.text(tx.date, margin + 3, y + 5);

      doc.setFont('helvetica', 'bold');
      if (isIncome) doc.setTextColor(5, 150, 105);
      else doc.setTextColor(225, 29, 72);
      doc.text(isIncome ? 'IN' : 'OUT', margin + 27, y + 5);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(15, 23, 42);
      const desc = tx.notes ? `${tx.title} — ${tx.notes}` : tx.title;
      doc.text(truncateText(doc, desc, 69), margin + 43, y + 5);

      doc.setTextColor(71, 85, 105);
      doc.text(truncateText(doc, tx.category, 32), margin + 115, y + 5);

      doc.setFont('helvetica', 'bold');
      if (isIncome) doc.setTextColor(5, 150, 105);
      else doc.setTextColor(15, 23, 42);
      doc.text(
        `${isIncome ? '+' : '-'}${pdfMoney(tx.amount, currencySymbol)}`,
        pageWidth - margin - 3,
        y + 5,
        { align: 'right' },
      );

      y += rowH;
    });
  }

  // Page numbers footer
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `prodwok · Expenses & Income Statement (${monthLabel})`,
      margin,
      pageHeight - 8,
    );
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - margin, pageHeight - 8, {
      align: 'right',
    });
  }

  doc.save(`prodwok-expenses-${monthPrefix}.pdf`);
}
