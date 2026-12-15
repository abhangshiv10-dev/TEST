import { formatINR } from './marathiCurrency';

// html2canvas & jsPDF are heavy — loaded only when the user actually downloads a PDF
const loadHtml2Canvas = async () => (await import('html2canvas')).default;
const loadJsPDF = async () => (await import('jspdf')).jsPDF;

/**
 * rows:   [{ label, value, extra }]            (extra = e.g. "31.9%" or an entry count; optional)
 * meta:   { title, projectName, projectLabel, dateText, total, totalLabel,
 *           extraSummary?: { label, value },     (e.g. the average line of the trend chart)
 *           headers: { sr, category, amount, extra } }
 */

/** Plain text version (good for WhatsApp / notes) */
export function buildCategoryText(rows, meta) {
  const lines = [];
  lines.push(meta.title);
  if (meta.projectName) lines.push(`${meta.projectLabel}: ${meta.projectName}`);
  lines.push(meta.dateText);
  lines.push('');
  rows.forEach((r, i) => {
    lines.push(`${i + 1}. ${r.label} — ${formatINR(r.value)}${r.extra ? ` (${r.extra})` : ''}`);
  });
  lines.push('');
  lines.push(`${meta.totalLabel}: ${formatINR(meta.total)}`);
  if (meta.extraSummary) lines.push(`${meta.extraSummary.label}: ${formatINR(meta.extraSummary.value)}`);
  return lines.join('\n');
}

export async function copyCategoryText(rows, meta) {
  const text = buildCategoryText(rows, meta);

  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }

  // Fallback for non-HTTPS / older browsers
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.top = '-1000px';
  document.body.appendChild(ta);
  ta.select();
  const ok = document.execCommand('copy');
  document.body.removeChild(ta);
  if (!ok) throw new Error('copy failed');
}

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function buildPdfElement(rows, meta) {
  const h = meta.headers;
  const root = document.createElement('div');
  root.style.cssText =
    'position:fixed;left:-10000px;top:0;width:794px;background:#fff;color:#0f172a;padding:40px 44px;box-sizing:border-box;';

  const bodyRows = rows
    .map(
      (r, i) => `
      <tr>
        <td style="padding:9px 10px;border-bottom:1px solid #e2e8f0;color:#64748b;width:48px;">${i + 1}</td>
        <td style="padding:9px 10px;border-bottom:1px solid #e2e8f0;font-weight:600;">${esc(r.label)}</td>
        <td style="padding:9px 10px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:700;">${esc(formatINR(r.value))}</td>
        <td style="padding:9px 10px;border-bottom:1px solid #e2e8f0;text-align:right;color:#475569;width:90px;">${esc(r.extra)}</td>
      </tr>`
    )
    .join('');

  root.innerHTML = `
    <div data-block style="border-bottom:3px solid #0f172a;padding-bottom:14px;margin-bottom:18px;">
      <div style="font-size:22px;font-weight:800;">${esc(meta.title)}</div>
      ${meta.projectName ? `<div style="font-size:13px;color:#475569;margin-top:6px;">${esc(meta.projectLabel)}: ${esc(meta.projectName)}</div>` : ''}
      <div style="font-size:12px;color:#64748b;margin-top:3px;">${esc(meta.dateText)}</div>
    </div>
    <table style="width:100%;border-collapse:collapse;font-size:14px;">
      <thead>
        <tr style="background:#0f172a;color:#fff;">
          <th style="padding:10px;text-align:left;font-weight:700;">${esc(h.sr)}</th>
          <th style="padding:10px;text-align:left;font-weight:700;">${esc(h.category)}</th>
          <th style="padding:10px;text-align:right;font-weight:700;">${esc(h.amount)}</th>
          <th style="padding:10px;text-align:right;font-weight:700;">${esc(h.extra ?? h.share)}</th>
        </tr>
      </thead>
      <tbody>${bodyRows}</tbody>
    </table>
    <div data-block style="display:flex;justify-content:space-between;align-items:center;margin-top:16px;padding:14px 10px;background:#f1f5f9;border-radius:2px;font-size:16px;font-weight:800;">
      <span>${esc(meta.totalLabel)}</span>
      <span>${esc(formatINR(meta.total))}</span>
    </div>
    ${
      meta.extraSummary
        ? `<div data-block style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;padding:10px;font-size:14px;font-weight:600;color:#475569;">
      <span>${esc(meta.extraSummary.label)}</span>
      <span>${esc(formatINR(meta.extraSummary.value))}</span>
    </div>`
        : ''
    }`;
  return root;
}

export async function downloadCategoryPdf(rows, meta, fileName) {
  const [html2canvas, JsPDF] = await Promise.all([loadHtml2Canvas(), loadJsPDF()]);

  const el = buildPdfElement(rows, meta);
  document.body.appendChild(el);

  try {
    // Make sure the Marathi (Devanagari) font is ready before capturing
    if (document.fonts?.ready) await document.fonts.ready;

    const scale = 2;
    const canvas = await html2canvas(el, { scale, backgroundColor: '#ffffff', useCORS: true });

    // Safe places to cut a page (between rows / blocks), in canvas px
    const top = el.getBoundingClientRect().top;
    const breaks = new Set([0, canvas.height]);
    el.querySelectorAll('tbody tr, [data-block]').forEach((n) => {
      const r = n.getBoundingClientRect();
      breaks.add(Math.round((r.top - top) * scale));
      breaks.add(Math.round((r.bottom - top) * scale));
    });
    const sorted = Array.from(breaks).sort((a, b) => a - b);

    const pdf = new JsPDF({ unit: 'pt', format: 'a4' });
    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();
    const pxPerPt = canvas.width / pageW;
    const pagePx = Math.floor(pageH * pxPerPt);

    let start = 0;
    let first = true;
    while (start < canvas.height - 1) {
      let end = Math.min(start + pagePx, canvas.height);
      if (end < canvas.height) {
        const cut = [...sorted].reverse().find((b) => b > start + 40 && b <= end);
        if (cut) end = cut;
      }
      const sliceH = end - start;

      const slice = document.createElement('canvas');
      slice.width = canvas.width;
      slice.height = sliceH;
      slice.getContext('2d').drawImage(canvas, 0, start, canvas.width, sliceH, 0, 0, canvas.width, sliceH);

      if (!first) pdf.addPage();
      pdf.addImage(slice.toDataURL('image/jpeg', 0.95), 'JPEG', 0, 0, pageW, sliceH / pxPerPt);

      first = false;
      start = end;
    }

    pdf.save(fileName);
  } finally {
    document.body.removeChild(el);
  }
}
