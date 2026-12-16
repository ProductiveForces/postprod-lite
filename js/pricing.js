'use strict';

// =========================================================================
// Pricing engine
// =========================================================================
function discountAmount(base, d) {
  if (!d || !d.value || d.value <= 0) return 0;
  const raw = d.type === 'percentage' ? base * (d.value / 100) : d.value;
  return money(Math.min(base, raw));
}
function calculateLine(line) {
  const subtotal = money((line.quantity || 0) * (line.unit_rate || 0));
  const discount = discountAmount(subtotal, line.discount || null);
  const net      = money(subtotal - discount);
  const tax      = money(net * ((line.tax_rate || 0) / 100));
  return { subtotal, discount, net, tax, total: money(net + tax) };
}
function calculateInvoice(lines, invoiceDiscount) {
  const priced = lines.map(calculateLine);
  const subtotal        = money(priced.reduce((s, l) => s + l.subtotal, 0));
  const lineDiscountTot = money(priced.reduce((s, l) => s + l.discount, 0));
  const netBeforeInvDis = money(subtotal - lineDiscountTot);
  const invDis          = discountAmount(netBeforeInvDis, invoiceDiscount || null);
  let rem = invDis, taxTotal = 0;
  const finalLines = priced.map((l, i) => {
    const alloc = netBeforeInvDis === 0 ? 0
      : i === priced.length - 1 ? rem
      : money(invDis * (l.net / netBeforeInvDis));
    rem = money(rem - alloc);
    const taxable = money(l.net - alloc);
    const tax     = money(taxable * ((lines[i].tax_rate || 0) / 100));
    taxTotal = money(taxTotal + tax);
    return { ...l, invoice_discount_alloc: alloc, tax, total: money(taxable + tax) };
  });
  return {
    subtotal,
    line_discount_total: lineDiscountTot,
    invoice_discount:    invDis,
    discount_total:      money(lineDiscountTot + invDis),
    tax_total:           taxTotal,
    total:               money(netBeforeInvDis - invDis + taxTotal),
    lines: finalLines
  };
}

// =========================================================================
// Booking estimate helper
// =========================================================================
function bookingEstimatedTotal(b) {
  const rates = Array.isArray(b.rates) ? b.rates : [];
  const lines = rates.map(l => ({
    quantity: l.quantity,
    unit_rate: l.unit_rate,
    tax_rate: l.tax_rate || 0,
    discount: l.discount_type ? { type: l.discount_type, value: l.discount_value } : null
  }));
  if (b.service_fee > 0) {
    lines.push({ quantity: 1, unit_rate: b.service_fee, tax_rate: 0, discount: null });
  }
  return calculateInvoice(
    lines,
    b.discount_type ? { type: b.discount_type, value: b.discount_value } : null
  ).total;
}