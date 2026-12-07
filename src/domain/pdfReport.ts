import { Commitment, PaycheckCycle, Transaction } from '../db/schema';
import { CycleMetrics } from './budgetEngine';
import { formatInrPaise } from '../utils/currency';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildCycleSummaryHtml(params: {
  cycle: PaycheckCycle;
  metrics: CycleMetrics;
  commitments: Commitment[];
  transactions: Transaction[];
}): string {
  const { cycle, metrics, commitments, transactions } = params;

  const commitmentRows = commitments
    .map(
      (c) => `
      <tr>
        <td>${escapeHtml(c.title)}</td>
        <td>${escapeHtml(c.type)}</td>
        <td>${escapeHtml(c.dueDate)}</td>
        <td>${escapeHtml(c.status)}</td>
        <td style="text-align:right;font-variant-numeric:tabular-nums;">${formatInrPaise(c.amountPaise)}</td>
      </tr>`
    )
    .join('');

  const txRows = transactions
    .slice(0, 60)
    .map(
      (t) => `
      <tr>
        <td>${escapeHtml(t.transactionDate.slice(0, 10))}</td>
        <td>${escapeHtml(t.merchantName)}</td>
        <td>${escapeHtml(t.category)}</td>
        <td>${t.isDiscretionary === 1 ? 'Discretionary' : 'Ring-Fenced'}</td>
        <td style="text-align:right;font-variant-numeric:tabular-nums;">${formatInrPaise(t.amountPaise)}</td>
      </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, sans-serif; color: #0F172A; padding: 28px; }
    h1 { margin: 0 0 4px 0; font-size: 22px; }
    .sub { color: #475569; font-size: 13px; margin-bottom: 20px; }
    .grid { display: flex; gap: 12px; margin-bottom: 20px; }
    .card { flex: 1; border: 1px solid #CBD5E1; border-radius: 10px; padding: 12px; }
    .label { font-size: 11px; color: #64748B; text-transform: uppercase; }
    .val { font-size: 18px; font-weight: 700; margin-top: 4px; font-variant-numeric: tabular-nums; }
    h2 { font-size: 15px; margin-top: 22px; margin-bottom: 8px; border-bottom: 1px solid #E2E8F0; padding-bottom: 4px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { padding: 7px 6px; border-bottom: 1px solid #E2E8F0; text-align: left; }
    th { color: #475569; font-weight: 700; }
  </style>
</head>
<body>
  <h1>PayCycle Financial Summary — ${escapeHtml(cycle.title)}</h1>
  <div class="sub">${escapeHtml(cycle.startDate)} to ${escapeHtml(cycle.endDate)} (${metrics.totalCycleDays} days)</div>

  <div class="grid">
    <div class="card">
      <div class="label">Total Income</div>
      <div class="val">${formatInrPaise(metrics.totalIncomePaise)}</div>
    </div>
    <div class="card">
      <div class="label">Pre-Committed</div>
      <div class="val">${formatInrPaise(metrics.totalCommitmentsPaise)}</div>
    </div>
    <div class="card">
      <div class="label">Discretionary Spent</div>
      <div class="val">${formatInrPaise(metrics.discretionarySpentTotalPaise)}</div>
    </div>
    <div class="card">
      <div class="label">Remaining Surplus</div>
      <div class="val">${formatInrPaise(metrics.remainingSpendablePoolPaise)}</div>
    </div>
  </div>

  <h2>Pre-Committed Obligations (${commitments.length})</h2>
  <table>
    <thead>
      <tr><th>Title</th><th>Type</th><th>Due</th><th>Status</th><th style="text-align:right;">Amount</th></tr>
    </thead>
    <tbody>${commitmentRows || '<tr><td colspan="5">None</td></tr>'}</tbody>
  </table>

  <h2>Cycle Transactions (${transactions.length})</h2>
  <table>
    <thead>
      <tr><th>Date</th><th>Merchant</th><th>Category</th><th>Class</th><th style="text-align:right;">Amount</th></tr>
    </thead>
    <tbody>${txRows || '<tr><td colspan="5">No transactions logged</td></tr>'}</tbody>
  </table>
</body>
</html>`;
}
