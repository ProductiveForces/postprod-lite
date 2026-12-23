'use strict';

// =========================================================================
// Invoice rows — derived status / balance for list views
// =========================================================================
function computeInvoiceRows(invoices, payments) {
  const byInv = new Map();
  for (const p of payments) {
    if (!byInv.has(p.invoice_id)) byInv.set(p.invoice_id, []);
    byInv.get(p.invoice_id).push(p);
  }
  return invoices.map(inv => {
    const ps = byInv.get(inv.id) || [];
    const paid = money(ps.reduce((s, p) => s + p.amount, 0));
    const balance = money((inv.total || 0) - paid);
    let status = inv.status;
    if (['issued','partially_paid','paid'].includes(inv.status)) {
      status = balance <= 0.005 ? 'paid'
             : paid > 0          ? 'partially_paid'
             :                     'issued';
    }
    return { ...inv, amount_paid: paid, balance_due: balance, status };
  });
}

async function getInvoiceRows() {
  const [invoices, payments] = await Promise.all([
    getAll('invoices'), getAll('invoice_payments')
  ]);
  return computeInvoiceRows(invoices, payments);
}