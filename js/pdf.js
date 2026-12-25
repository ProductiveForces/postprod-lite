'use strict';

// =========================================================================
// 19. PDF builder
// =========================================================================
function buildInvoicePDF(inv, client, project, lines, payments, totals, studio) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const M = 40;
  const sym = studio.currency || '$';
  const fmtC = n => fmtSym(sym, n);
  let y = M;

  if (studio.logo) {
    try {
      const props = doc.getImageProperties(studio.logo);
      const maxW = 90, maxH = 45;
      const ratio = props.width / props.height;
      let w = Math.min(maxW, maxH * ratio);
      let h = w / ratio;
      if (h > maxH) { h = maxH; w = h * ratio; }
      doc.addImage(studio.logo, props.fileType || 'PNG', M, y, w, h);
      y += h + 8;
    } catch (_) {}
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(30);
  doc.text(studio.name || 'Studio', M, y + 14);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(80);
  let yl = y + 28;
  if (studio.address) { for (const line of studio.address.split('\n')) { doc.text(line, M, yl); yl += 11; } }
  if (studio.email)  { doc.text(studio.email, M, yl); yl += 11; }
  if (studio.phone)  { doc.text(studio.phone, M, yl); yl += 11; }
  if (studio.tax_id) { doc.text('Tax ID: ' + studio.tax_id, M, yl); yl += 11; }

  const rx = pageW - M;
  let ry = M + 16;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(30);
  doc.text('INVOICE', rx, ry, { align: 'right' }); ry += 16;
  doc.setFontSize(11);
  doc.text(inv.invoice_number || '', rx, ry, { align: 'right' }); ry += 14;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(80);
  doc.text('Issued: ' + (inv.issue_date || '—'), rx, ry, { align: 'right' }); ry += 11;
  doc.text('Due:    ' + (inv.due_date   || '—'), rx, ry, { align: 'right' }); ry += 11;
  if (inv.status === 'paid') {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(22, 101, 52);
    doc.text('PAID IN FULL', rx, ry, { align: 'right' });
  }
  y = Math.max(yl, ry) + 12;

  doc.setDrawColor(220);
  doc.line(M, y, pageW - M, y);
  y += 14;
  const effectiveClient = inv.client_snapshot || client || {};
  doc.setFontSize(8);
  doc.setTextColor(120);
  doc.text('BILL TO', M, y); y += 13;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(30);
  doc.text(effectiveClient.name || '—', M, y); y += 13;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(80);
  if (effectiveClient.billing_email) { doc.text(effectiveClient.billing_email, M, y); y += 11; }
  if (effectiveClient.phone)         { doc.text(effectiveClient.phone, M, y); y += 11; }
  if (effectiveClient.billing_address) {
    const addr = typeof effectiveClient.billing_address === 'string'
      ? effectiveClient.billing_address
      : (effectiveClient.billing_address.street || '');
    for (const l of addr.split('\n')) { doc.text(l, M, y); y += 11; }
  }
  if (project) {
    doc.text('Project: ' + project.job_number + ' — ' + project.name, M, y);
    y += 11;
  }
  y += 8;

  const cols = [
    { label: 'Description', x: M,      w: 230 },
    { label: 'Qty',         x: M+230,  w: 40, align: 'right' },
    { label: 'Rate',        x: M+270,  w: 65, align: 'right' },
    { label: 'Discount',    x: M+335,  w: 65, align: 'right' },
    { label: 'Tax',         x: M+400,  w: 45, align: 'right' },
    { label: 'Total',       x: pageW - M, w: 0, align: 'right' }
  ];
  const TABLE_HEADER_H = 18;

  function drawTableHeader() {
    doc.setFillColor(245);
    doc.rect(M, y, pageW - 2*M, TABLE_HEADER_H, 'F');
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(80);
    for (const c of cols) {
      if (c.align === 'right') doc.text(c.label, c.x, y + 12, { align: 'right' });
      else doc.text(c.label, c.x + 4, y + 12);
    }
    y += TABLE_HEADER_H;
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(30);
  }

  function ensureSpace(need) {
    if (y + need > pageH - M - 50) { doc.addPage(); y = M; drawTableHeader(); }
  }

  drawTableHeader();
  if (!lines.length) {
    doc.setFontSize(9);
    doc.setTextColor(120);
    doc.text('No line items.', M + 4, y + 14);
    y += 24;
  }

  for (let i = 0; i < lines.length; i++) {
    const l = lines[i], p = totals.lines[i];
    const descLines = doc.splitTextToSize(l.description || '', cols[0].w - 6);
    const rowH = Math.max(18, descLines.length * 11 + 6);
    ensureSpace(rowH);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(30);
    doc.text(descLines, cols[0].x + 4, y + 12);
    doc.text(String(l.quantity), cols[1].x, y + 12, { align: 'right' });
    doc.text(fmtC(l.unit_rate), cols[2].x, y + 12, { align: 'right' });
    let discText = '—';
    if (l.discount_type === 'percentage') discText = `−${l.discount_value}%`;
    else if (l.discount_type === 'fixed') discText = `−${fmtC(l.discount_value)}`;
    doc.text(discText, cols[3].x, y + 12, { align: 'right' });
    doc.text(fmtPct(l.tax_rate), cols[4].x, y + 12, { align: 'right' });
    doc.text(fmtC(p.total), cols[5].x, y + 12, { align: 'right' });
    doc.setDrawColor(235);
    doc.line(M, y + rowH, pageW - M, y + rowH);
    y += rowH;
  }

  y += 14;
  ensureSpace(120);
  const totalW = 220;
  const tLabelX = pageW - M - totalW;
  const tValX = pageW - M;
  doc.setFontSize(9);

  function totalRow(label, val, bold) {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setTextColor(30);
    doc.text(label, tLabelX, y);
    doc.text(val, tValX, y, { align: 'right' });
    y += 14;
  }
  totalRow('Subtotal', fmtC(totals.subtotal));
  if (totals.line_discount_total > 0) totalRow('Line discounts', '−' + fmtC(totals.line_discount_total));
  if (totals.invoice_discount > 0)    totalRow('Invoice discount', '−' + fmtC(totals.invoice_discount));
  totalRow('Tax', fmtC(totals.tax_total));
  doc.setDrawColor(200); doc.line(tLabelX, y - 2, tValX, y - 2); y += 4;
  totalRow('Total', fmtC(totals.total), true);
  if (inv.amount_paid > 0) {
    totalRow('Paid', '−' + fmtC(inv.amount_paid));
    doc.setDrawColor(30); doc.line(tLabelX, y - 2, tValX, y - 2); y += 4;
    totalRow('Balance due', fmtC(inv.balance_due), true);
  }
  y += 8;

  if (payments && payments.length) {
    ensureSpace(40 + payments.length * 12);
    doc.setFontSize(8);
    doc.setTextColor(120);
    doc.text('PAYMENTS', M, y); y += 12;
    doc.setFontSize(9);
    doc.setTextColor(30);
    for (const p of payments) {
      const parts = [p.paid_at || '—', (p.method || '').replace('_',' '), p.reference || '', fmtC(p.amount)].filter(Boolean);
      doc.text(parts.join('   '), M, y);
      y += 12;
    }
    y += 6;
  }

  if (inv.notes) {
    ensureSpace(30);
    doc.setFontSize(8);
    doc.setTextColor(120);
    doc.text('NOTES', M, y); y += 12;
    doc.setFontSize(9);
    doc.setTextColor(30);
    const noteLines = doc.splitTextToSize(inv.notes, pageW - 2*M);
    doc.text(noteLines, M, y);
    y += noteLines.length * 11 + 6;
  }

  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFontSize(8);
    doc.setTextColor(150);
    if (studio.footer_note) doc.text(studio.footer_note, pageW / 2, pageH - 20, { align: 'center' });
    doc.text(`${p} / ${totalPages}`, pageW - M, pageH - 20, { align: 'right' });
  }
  return doc;
}
