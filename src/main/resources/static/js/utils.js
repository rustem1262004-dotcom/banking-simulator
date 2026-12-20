// Общие утилиты форматирования, оригинальные логотипы акций и официальная PDF-печать ORDA Bank

/**
 * Единая функция форматирования сумм: «1 234,50 ₸»
 * Принимает строку или число с двумя знаками от Spring Boot BigDecimal.
 */
export function formatMoney(amount, currencySymbol = '₸', showSign = false) {
  if (amount === null || amount === undefined || amount === '') {
    return `0,00 ${currencySymbol}`;
  }
  const num = Number(amount);
  if (!Number.isFinite(num)) {
    return `0,00 ${currencySymbol}`;
  }

  const abs = Math.abs(num);
  const formatted = abs.toLocaleString('ru-RU', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  const sign = num < 0 ? '− ' : showSign && num > 0 ? '+ ' : '';
  const symbol = currencySymbol === 'Б' && localStorage.getItem('orda_lang') === 'en' ? 'B' : currencySymbol;
  return `${sign}${formatted} ${symbol}`;
}

export function formatDateTime(isoString) {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  const lang = localStorage.getItem('orda_lang') || 'ru';
  const locale = lang === 'kk' ? 'kk-KZ' : lang === 'en' ? 'en-US' : 'ru-RU';
  return date.toLocaleString(locale, {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Оригинальные векторные логотипы компаний для раздела «Биржа и акции» и Главной
 */
export function getStockLogoSvg(symbol, size = 40) {
  const sym = String(symbol || '').toUpperCase();
  const s = Number(size) || 40;
  const radius = Math.round(s * 0.275);

  const brandAssets = {
    AAPL: {
      src: '/assets/logos/apple.svg',
      label: 'Apple',
      bg: '#111827',
      border: 'none',
      pad: Math.max(4, Math.round(s * 0.19)),
    },
    TSLA: {
      src: '/assets/logos/tesla.svg',
      label: 'Tesla',
      bg: '#E31937',
      border: 'none',
      pad: Math.max(4, Math.round(s * 0.19)),
    },
    NVDA: {
      src: '/assets/logos/nvidia.svg',
      label: 'NVIDIA',
      bg: '#FFFFFF',
      border: '1px solid #E2E8F0',
      pad: Math.max(3, Math.round(s * 0.12)),
    },
    KSPI: {
      src: '/assets/logos/kaspi.png',
      label: 'Kaspi.kz',
      bg: '#FFFFFF',
      border: '1px solid #E2E8F0',
      pad: Math.max(2, Math.round(s * 0.08)),
    },
    MSFT: {
      src: '/assets/logos/microsoft.png',
      label: 'Microsoft',
      bg: '#FFFFFF',
      border: '1px solid #E2E8F0',
      pad: Math.max(4, Math.round(s * 0.18)),
    },
    GOOGL: {
      src: '/assets/logos/google.png',
      label: 'Google',
      bg: '#FFFFFF',
      border: '1px solid #E2E8F0',
      pad: Math.max(3, Math.round(s * 0.13)),
    },
  };

  const asset = brandAssets[sym];
  if (asset) {
    return `
      <span
        aria-label="${escapeHtml(asset.label)} logo"
        style="width:${s}px;height:${s}px;border-radius:${radius}px;background:${asset.bg};border:${asset.border};padding:${asset.pad}px;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;box-sizing:border-box;overflow:hidden;"
      >
        <img
          src="${asset.src}"
          alt="${escapeHtml(asset.label)}"
          style="width:100%;height:100%;object-fit:contain;display:block;"
          draggable="false"
        />
      </span>
    `;
  }

  return `
    <svg width="${s}" height="${s}" viewBox="0 0 40 40" fill="none" aria-label="${escapeHtml(sym)}" style="flex-shrink:0;">
      <rect width="40" height="40" rx="${radius}" fill="#EBF2FF"/>
      <text x="20" y="24" text-anchor="middle" fill="#2347D6" font-weight="700" font-size="13">${escapeHtml(sym.slice(0, 3))}</text>
    </svg>
  `;
}

export function printerIconSvg(size = 15) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex-shrink:0;"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>`;
}

export function pdfIconSvg(size = 15) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex-shrink:0;"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="M12 18v-6M9 15l3 3 3-3"/></svg>`;
}

function wrapCanvasText(ctx, text, maxWidth) {
  const str = String(text ?? '');
  if (!str) return [''];
  const words = str.split(/\s+/);
  const lines = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      if (ctx.measureText(word).width > maxWidth) {
        let chunk = '';
        for (const ch of word) {
          if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
            lines.push(chunk);
            chunk = ch;
          } else {
            chunk += ch;
          }
        }
        current = chunk;
      } else {
        current = word;
      }
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [''];
}

function buildPdfFromJpegPages(pages) {
  const encoder = new TextEncoder();
  const chunks = [];
  const offsets = [0];
  let cursor = 0;

  const pushBytes = (bytes) => {
    chunks.push(bytes);
    cursor += bytes.length;
  };
  const pushStr = (s) => pushBytes(encoder.encode(s));

  pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

  const pageObjNums = [];
  const objCount = 2 + pages.length * 3;
  // Obj 1: Catalog, Obj 2: Pages
  // For each page i: imageObj = 3 + i*3, contentObj = 4 + i*3, pageObj = 5 + i*3
  const startObj = (num) => {
    offsets[num] = cursor;
    pushStr(`${num} 0 obj\n`);
  };

  for (let i = 0; i < pages.length; i++) {
    pageObjNums.push(5 + i * 3);
  }

  startObj(1);
  pushStr('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  startObj(2);
  pushStr(`<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pages.length} >>\nendobj\n`);

  const ptW = 595.28; // A4 width in pt
  const ptH = 841.89; // A4 height in pt

  pages.forEach((p, idx) => {
    const imgObj = 3 + idx * 3;
    const cntObj = 4 + idx * 3;
    const pgObj = 5 + idx * 3;

    startObj(imgObj);
    pushStr(
      `<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpegBytes.length} >>\nstream\n`
    );
    pushBytes(p.jpegBytes);
    pushStr('\nendstream\nendobj\n');

    const drawCmd = `q\n${ptW.toFixed(2)} 0 0 ${ptH.toFixed(2)} 0 0 cm\n/Im${idx} Do\nQ\n`;
    const drawBytes = encoder.encode(drawCmd);
    startObj(cntObj);
    pushStr(`<< /Length ${drawBytes.length} >>\nstream\n`);
    pushBytes(drawBytes);
    pushStr('endstream\nendobj\n');

    startObj(pgObj);
    pushStr(
      `<< /Type /Page /Parent 2 0 R /Resources << /XObject << /Im${idx} ${imgObj} 0 R >> >> /MediaBox [0 0 ${ptW.toFixed(2)} ${ptH.toFixed(2)}] /Contents ${cntObj} 0 R >>\nendobj\n`
    );
  });

  const xrefOffset = cursor;
  pushStr(`xref\n0 ${objCount + 1}\n`);
  pushStr('0000000000 65535 f \n');
  for (let i = 1; i <= objCount; i++) {
    const off = String(offsets[i] || 0).padStart(10, '0');
    pushStr(`${off} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${objCount + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);

  return new Blob(chunks, { type: 'application/pdf' });
}

function dataUrlToBytes(dataUrl) {
  const b64 = dataUrl.split(',')[1] || '';
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

/**
 * Прямое скачивание настоящего .pdf файла (без вызова диалога печати).
 * Использует чистый canvas-to-PDF-1.4 генератор с полной поддержкой кириллицы и қазақ тілі.
 */
export function downloadOrdaPdf({
  title = 'Официальный документ ORDA Bank',
  subtitle = '',
  docCode = '',
  fileName = '',
  metaPairs = [],
  columns = [],
  rows = [],
  summaryPairs = [],
  footerNote = 'Документ сформирован в системе ORDA Digital (БИК ORDKAZ22, г. Актау, 32-й микрорайон, дом 1) и подтверждён электронной подписью ORDA Shield.',
}) {
  const W = 1240; // ~150 DPI A4
  const H = 1754;
  const M = 76;
  const contentW = W - M * 2;
  const fontStack = "'Plus Jakarta Sans', 'Segoe UI', system-ui, -apple-system, sans-serif";

  const nowStr = new Date().toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const pages = [];
  let canvas;
  let ctx;
  let y = 0;

  const drawHeader = (isFirst) => {
    // Logo mark (ORDA open book geometric mark)
    ctx.save();
    ctx.translate(M, 64);
    ctx.scale(1.15, 1.15);
    ctx.fillStyle = '#B97B1C';
    ctx.beginPath();
    ctx.moveTo(3.5, 11.2); ctx.lineTo(7.6, 13.4); ctx.lineTo(7.6, 24.4);
    ctx.bezierCurveTo(12.4, 26.2, 17.2, 28.8, 21.8, 32.4);
    ctx.lineTo(21.8, 35.6);
    ctx.bezierCurveTo(15.8, 31.4, 9.6, 28.6, 3.5, 27.6);
    ctx.closePath(); ctx.fill();

    ctx.fillStyle = '#E8B04A';
    ctx.beginPath();
    ctx.moveTo(9.6, 3.2); ctx.bezierCurveTo(15.2, 5.2, 19.4, 9.4, 22, 15.2);
    ctx.lineTo(22, 30.2); ctx.bezierCurveTo(18.2, 26.6, 13.8, 24.2, 9.6, 22.8);
    ctx.closePath(); ctx.fill();

    ctx.fillStyle = '#CE8C24';
    ctx.beginPath();
    ctx.moveTo(27.8, 9.2); ctx.bezierCurveTo(32.6, 6.8, 37.6, 5.6, 42.4, 5.8);
    ctx.lineTo(42.4, 25.4); ctx.bezierCurveTo(38.8, 26, 36.2, 26.8, 34.4, 27.8);
    ctx.lineTo(34.4, 11.2); ctx.bezierCurveTo(32.2, 11.4, 30, 12.2, 27.8, 13.4);
    ctx.closePath(); ctx.fill();

    ctx.fillStyle = '#0F286E';
    ctx.beginPath();
    ctx.moveTo(22.8, 15.2); ctx.bezierCurveTo(26.4, 11.6, 31, 10.2, 35.6, 10.8);
    ctx.lineTo(35.6, 28.2); ctx.bezierCurveTo(31, 28.2, 26.6, 29.6, 22.8, 31.8);
    ctx.closePath(); ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#0A183D';
    ctx.font = `800 30px ${fontStack}`;
    ctx.fillText('ORDA Bank · Digital', M + 68, 86);
    ctx.fillStyle = '#5B647A';
    ctx.font = `500 18px ${fontStack}`;
    ctx.fillText('АО «ORDA Bank Kazakhstan» · БИК ORDKAZ22', M + 68, 112);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#475569';
    ctx.font = `600 18px ${fontStack}`;
    if (docCode) ctx.fillText(`№ ${docCode}`, W - M, 84);
    ctx.font = `400 17px ${fontStack}`;
    ctx.fillText(`Сформировано: ${nowStr}`, W - M, 110);
    ctx.textAlign = 'left';

    ctx.strokeStyle = '#0E2A78';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(M, 138);
    ctx.lineTo(W - M, 138);
    ctx.stroke();

    y = 178;
    if (!isFirst) {
      ctx.fillStyle = '#64748B';
      ctx.font = `600 18px ${fontStack}`;
      ctx.fillText(`${title} (продолжение)`, M, y);
      y += 38;
    }
  };

  const newPage = (isFirst = false) => {
    canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    ctx = canvas.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, W, H);
    drawHeader(isFirst);
  };

  const commitPage = (withFooter = false) => {
    if (withFooter) {
      const fy = Math.max(y + 42, H - 196);
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(M, fy);
      ctx.lineTo(W - M, fy);
      ctx.stroke();

      ctx.fillStyle = '#0F1B3D';
      ctx.font = `700 18px ${fontStack}`;
      ctx.fillText('Верифицировано ORDA Shield Digital', M, fy + 34);

      ctx.fillStyle = '#475569';
      ctx.font = `400 16px ${fontStack}`;
      const fLines = wrapCanvasText(ctx, footerNote, contentW - 180);
      fLines.slice(0, 3).forEach((ln, i) => ctx.fillText(ln, M, fy + 60 + i * 22));

      // Verification stamp
      const sx = W - M - 70;
      const sy = fy + 68;
      ctx.save();
      ctx.strokeStyle = '#1E40AF';
      ctx.lineWidth = 3;
      ctx.setLineDash([7, 4]);
      ctx.beginPath();
      ctx.arc(sx, sy, 52, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(sx, sy, 42, 0, Math.PI * 2);
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#1E40AF';
      ctx.font = `800 12px ${fontStack}`;
      ctx.fillText('ORDA BANK', sx, sy - 10);
      ctx.fillStyle = '#16A34A';
      ctx.font = `800 12px ${fontStack}`;
      ctx.fillText('VERIFIED', sx, sy + 7);
      ctx.fillStyle = '#1E40AF';
      ctx.font = `600 10px ${fontStack}`;
      ctx.fillText('ORDKAZ22', sx, sy + 23);
      ctx.restore();
    }

    // Page number
    ctx.textAlign = 'center';
    ctx.fillStyle = '#94A3B8';
    ctx.font = `500 15px ${fontStack}`;
    ctx.fillText(`ORDA Digital · Стр. ${pages.length + 1}`, W / 2, H - 36);
    ctx.textAlign = 'left';

    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    pages.push({ width: W, height: H, jpegBytes: dataUrlToBytes(dataUrl) });
  };

  newPage(true);

  // Title & Subtitle
  ctx.fillStyle = '#0A183D';
  ctx.font = `800 34px ${fontStack}`;
  for (const ln of wrapCanvasText(ctx, title, contentW)) {
    ctx.fillText(ln, M, y + 8);
    y += 42;
  }
  if (subtitle) {
    ctx.fillStyle = '#475569';
    ctx.font = `400 20px ${fontStack}`;
    for (const ln of wrapCanvasText(ctx, subtitle, contentW)) {
      ctx.fillText(ln, M, y + 4);
      y += 28;
    }
  }
  y += 20;

  // Meta grid
  if (metaPairs.length) {
    const colW = (contentW - 48) / 2;
    const rowCount = Math.ceil(metaPairs.length / 2);
    const cellHeights = [];
    ctx.font = `700 20px ${fontStack}`;
    for (let r = 0; r < rowCount; r++) {
      const a = metaPairs[r * 2];
      const b = metaPairs[r * 2 + 1];
      const la = a ? wrapCanvasText(ctx, String(a[1] ?? ''), colW - 12).length : 1;
      const lb = b ? wrapCanvasText(ctx, String(b[1] ?? ''), colW - 12).length : 1;
      cellHeights.push(Math.max(la, lb) * 26 + 34);
    }
    const boxH = cellHeights.reduce((s, h) => s + h, 0) + 32;
    ctx.fillStyle = '#F8FAFC';
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(M, y, contentW, boxH, 16);
    ctx.fill();
    ctx.stroke();

    let my = y + 26;
    for (let r = 0; r < rowCount; r++) {
      for (let c = 0; c < 2; c++) {
        const pair = metaPairs[r * 2 + c];
        if (!pair) continue;
        const mx = M + 24 + c * (colW + 24);
        ctx.fillStyle = '#64748B';
        ctx.font = `600 15px ${fontStack}`;
        ctx.fillText(String(pair[0] || '').toUpperCase(), mx, my + 8);
        ctx.fillStyle = '#0F1B3D';
        ctx.font = `700 20px ${fontStack}`;
        const vLines = wrapCanvasText(ctx, String(pair[1] ?? ''), colW - 12);
        vLines.forEach((ln, li) => ctx.fillText(ln, mx, my + 34 + li * 26));
      }
      my += cellHeights[r];
    }
    y += boxH + 28;
  }

  // Table
  if (columns.length && rows.length) {
    const weights = columns.map((col, idx) => {
      if (col.align === 'right') return 1.1;
      if (idx === 1) return 2.1;
      return 1.35;
    });
    const wSum = weights.reduce((a, b) => a + b, 0);
    const colWidths = weights.map((w) => (w / wSum) * contentW);

    const drawTableHeader = () => {
      ctx.fillStyle = '#F1F5F9';
      ctx.fillRect(M, y, contentW, 44);
      ctx.fillStyle = '#334155';
      ctx.font = `700 17px ${fontStack}`;
      let tx = M;
      columns.forEach((col, i) => {
        if (col.align === 'right') {
          ctx.textAlign = 'right';
          ctx.fillText(String(col.label || ''), tx + colWidths[i] - 12, y + 28);
          ctx.textAlign = 'left';
        } else {
          ctx.fillText(String(col.label || ''), tx + 12, y + 28);
        }
        tx += colWidths[i];
      });
      y += 44;
    };

    drawTableHeader();

    rows.forEach((row) => {
      ctx.font = `400 16px ${fontStack}`;
      const wrappedCols = row.map((cell, i) => wrapCanvasText(ctx, String(cell ?? ''), colWidths[i] - 24));
      const maxLines = Math.max(...wrappedCols.map((arr) => arr.length));
      const rowH = maxLines * 22 + 20;

      if (y + rowH > H - 230) {
        commitPage(false);
        newPage(false);
        drawTableHeader();
      }

      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(M, y + rowH);
      ctx.lineTo(W - M, y + rowH);
      ctx.stroke();

      let tx = M;
      wrappedCols.forEach((lines, i) => {
        ctx.fillStyle = '#0F1B3D';
        ctx.font = columns[i]?.align === 'right' ? `700 16px ${fontStack}` : `400 16px ${fontStack}`;
        lines.forEach((ln, li) => {
          if (columns[i]?.align === 'right') {
            ctx.textAlign = 'right';
            ctx.fillText(ln, tx + colWidths[i] - 12, y + 26 + li * 22);
            ctx.textAlign = 'left';
          } else {
            ctx.fillText(ln, tx + 12, y + 26 + li * 22);
          }
        });
        tx += colWidths[i];
      });

      y += rowH;
    });

    y += 22;
  }

  // Summary
  if (summaryPairs.length) {
    if (y + summaryPairs.length * 38 + 240 > H) {
      commitPage(false);
      newPage(false);
    }
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(M, y);
    ctx.lineTo(W - M, y);
    ctx.stroke();
    y += 22;

    summaryPairs.forEach(([k, v, bold]) => {
      if (bold) {
        ctx.save();
        ctx.strokeStyle = '#CBD5E1';
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(M, y - 6);
        ctx.lineTo(W - M, y - 6);
        ctx.stroke();
        ctx.restore();
        y += 12;
      }
      ctx.fillStyle = bold ? '#0A183D' : '#334155';
      ctx.font = bold ? `800 24px ${fontStack}` : `500 20px ${fontStack}`;
      ctx.fillText(String(k || ''), M, y + 18);
      ctx.textAlign = 'right';
      ctx.font = bold ? `800 24px ${fontStack}` : `700 20px ${fontStack}`;
      ctx.fillText(String(v ?? ''), W - M, y + 18);
      ctx.textAlign = 'left';
      y += bold ? 42 : 34;
    });
  }

  commitPage(true);

  const pdfBlob = buildPdfFromJpegPages(pages);
  const safeName = (fileName || `ORDA_${docCode || 'Document'}`)
    .replace(/[^a-zA-Z0-9а-яА-ЯёЁқҚғҒңҢүҮұҰһҺіІәӘөӨ_-]/g, '_')
    .replace(/_+/g, '_');
  const url = URL.createObjectURL(pdfBlob);
  const link = document.createElement('a');
  link.href = url;
  link.download = safeName.endsWith('.pdf') ? safeName : `${safeName}.pdf`;
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    link.remove();
    URL.revokeObjectURL(url);
  }, 500);
}

function buildPrintableDocumentHtml({
  title,
  subtitle,
  docCode,
  metaPairs = [],
  columns = [],
  rows = [],
  summaryPairs = [],
  footerNote,
}) {
  const nowStr = new Date().toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const metaHtml = metaPairs.length
    ? `
      <div class="orda-print-meta-grid">
        ${metaPairs
          .map(
            ([k, v]) => `
          <div class="orda-print-meta-item">
            <span class="orda-print-meta-k">${escapeHtml(k)}</span>
            <strong class="orda-print-meta-v">${escapeHtml(v)}</strong>
          </div>
        `
          )
          .join('')}
      </div>
    `
    : '';

  const tableHtml =
    columns.length && rows.length
      ? `
      <table class="orda-print-table">
        <thead>
          <tr>
            ${columns.map((c) => `<th${c.align === 'right' ? ' style="text-align:right;"' : ''}>${escapeHtml(c.label)}</th>`).join('')}
          </tr>
        </thead>
        <tbody>
          ${rows
            .map(
              (r) => `
            <tr>
              ${r
                .map((cell, idx) => `<td${columns[idx]?.align === 'right' ? ' style="text-align:right;font-variant-numeric:tabular-nums;"' : ''}>${escapeHtml(cell)}</td>`)
                .join('')}
            </tr>
          `
            )
            .join('')}
        </tbody>
      </table>
    `
      : '';

  const summaryHtml = summaryPairs.length
    ? `
      <div class="orda-print-summary">
        ${summaryPairs
          .map(
            ([k, v, bold]) => `
          <div class="orda-print-summary-row ${bold ? 'is-bold' : ''}">
            <span>${escapeHtml(k)}</span>
            <strong>${escapeHtml(v)}</strong>
          </div>
        `
          )
          .join('')}
      </div>
    `
    : '';

  return `
    <div class="orda-print-doc">
      <header class="orda-print-header">
        <div class="orda-print-brand">
          <svg width="40" height="34" viewBox="0 0 46 38" fill="none" aria-hidden="true">
            <path d="M3.5 11.2 L7.6 13.4 L7.6 24.4 C12.4 26.2 17.2 28.8 21.8 32.4 L21.8 35.6 C15.8 31.4 9.6 28.6 3.5 27.6 Z" fill="#B97B1C"/>
            <path d="M9.6 3.2 C15.2 5.2 19.4 9.4 22.0 15.2 L22.0 30.2 C18.2 26.6 13.8 24.2 9.6 22.8 Z" fill="#E8B04A"/>
            <path d="M27.8 9.2 C32.6 6.8 37.6 5.6 42.4 5.8 L42.4 25.4 C38.8 26.0 36.2 26.8 34.4 27.8 L34.4 11.2 C32.2 11.4 30.0 12.2 27.8 13.4 Z" fill="#CE8C24"/>
            <path d="M22.8 15.2 C26.4 11.6 31.0 10.2 35.6 10.8 L35.6 28.2 C31.0 28.2 26.6 29.6 22.8 31.8 Z" fill="#0F286E"/>
          </svg>
          <div>
            <div style="font-size:17px;font-weight:800;letter-spacing:-0.02em;color:#0A183D;">ORDA Bank · Digital</div>
            <div style="font-size:11px;color:#5B647A;">АО «ORDA Bank Kazakhstan» · БИК ORDKAZ22</div>
          </div>
        </div>
        <div style="text-align:right;font-size:11.5px;color:#475569;">
          <div>${docCode ? `№ ${escapeHtml(docCode)}` : ''}</div>
          <div>Сформировано: ${escapeHtml(nowStr)}</div>
        </div>
      </header>

      <div class="orda-print-title-block">
        <h1>${escapeHtml(title)}</h1>
        ${subtitle ? `<p>${escapeHtml(subtitle)}</p>` : ''}
      </div>

      ${metaHtml}
      ${tableHtml}
      ${summaryHtml}

      <footer class="orda-print-footer">
        <div style="max-width:74%;">
          <div style="font-weight:700;color:#0F1B3D;margin-bottom:3px;">Верифицировано ORDA Shield Digital</div>
          <div>${escapeHtml(footerNote)}</div>
        </div>
        <div class="orda-print-stamp">
          <svg width="78" height="78" viewBox="0 0 80 80" fill="none" aria-hidden="true">
            <circle cx="40" cy="40" r="35" stroke="#1E40AF" stroke-width="2" stroke-dasharray="4 2"/>
            <circle cx="40" cy="40" r="28" stroke="#1E40AF" stroke-width="1"/>
            <text x="40" y="34" text-anchor="middle" fill="#1E40AF" font-size="8.5" font-weight="800">ORDA BANK</text>
            <text x="40" y="45" text-anchor="middle" fill="#16A34A" font-size="8" font-weight="800">VERIFIED</text>
            <text x="40" y="55" text-anchor="middle" fill="#1E40AF" font-size="6.5" font-weight="600">ORDKAZ22</text>
          </svg>
        </div>
      </footer>
    </div>
  `;
}

function openPrintPreviewModal(docHtml, options) {
  const existing = document.getElementById('orda-print-preview-overlay');
  if (existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.id = 'orda-print-preview-overlay';
  overlay.className = 'orda-print-preview-overlay orda-no-print';
  overlay.innerHTML = `
    <div class="orda-print-preview-dialog">
      <div class="orda-print-preview-toolbar">
        <span class="orda-print-preview-title">Предпросмотр печати — ${escapeHtml(options.title)}</span>
        <div class="orda-print-preview-actions">
          <button type="button" id="orda-pp-print-btn" style="height:34px;padding:0 14px;border-radius:9px;border:none;background:#2563EB;color:#fff;font-weight:600;font-size:12.5px;cursor:pointer;">Печать</button>
          <button type="button" id="orda-pp-pdf-btn" style="height:34px;padding:0 14px;border-radius:9px;border:1px solid rgba(255,255,255,0.28);background:rgba(255,255,255,0.08);color:#fff;font-weight:600;font-size:12.5px;cursor:pointer;">Скачать PDF</button>
          <button type="button" id="orda-pp-close-btn" style="height:34px;width:34px;border-radius:9px;border:1px solid rgba(255,255,255,0.22);background:transparent;color:#fff;font-size:18px;line-height:1;cursor:pointer;" aria-label="Закрыть">&times;</button>
        </div>
      </div>
      <div class="orda-print-preview-body">
        <div class="orda-print-preview-paper">${docHtml}</div>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  const closePreview = () => {
    document.removeEventListener('keydown', onEsc);
    overlay.remove();
  };
  const onEsc = (e) => {
    if (e.key === 'Escape') closePreview();
  };

  document.getElementById('orda-pp-close-btn')?.addEventListener('click', closePreview);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closePreview();
  });
  document.addEventListener('keydown', onEsc);

  document.getElementById('orda-pp-pdf-btn')?.addEventListener('click', () => {
    downloadOrdaPdf(options);
  });

  document.getElementById('orda-pp-print-btn')?.addEventListener('click', () => {
    triggerHiddenIframePrint(docHtml, options.title);
  });
}

function triggerHiddenIframePrint(docHtml, docTitle = 'ORDA Bank Document') {
  let frame = document.getElementById('orda-print-iframe');
  if (frame) frame.remove();

  frame = document.createElement('iframe');
  frame.id = 'orda-print-iframe';
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;';
  document.body.appendChild(frame);

  const standaloneHtml = `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="UTF-8" />
<title>${escapeHtml(docTitle)}</title>
<style>
  @page { size: A4; margin: 14mm; }
  body { margin: 0; padding: 0; background: #fff; color: #0F1B3D; font-family: 'Segoe UI', system-ui, -apple-system, sans-serif; }
  .orda-print-doc { max-width: 780px; margin: 0 auto; padding: 10px 14px; }
  .orda-print-header { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding-bottom: 14px; border-bottom: 2px solid #0E2A78; }
  .orda-print-brand { display: flex; align-items: center; gap: 11px; }
  .orda-print-title-block { margin: 18px 0 14px; }
  .orda-print-title-block h1 { margin: 0 0 4px; font-size: 20px; font-weight: 800; color: #0A183D; }
  .orda-print-title-block p { margin: 0; font-size: 12.5px; color: #475569; }
  .orda-print-meta-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 16px; padding: 12px 14px; border: 1px solid #CBD5E1; border-radius: 10px; background: #F8FAFC; margin-bottom: 16px; }
  .orda-print-meta-item { display: flex; flex-direction: column; gap: 2px; }
  .orda-print-meta-k { font-size: 10.5px; color: #64748B; text-transform: uppercase; letter-spacing: 0.04em; }
  .orda-print-meta-v { font-size: 12.5px; color: #0F1B3D; }
  .orda-print-table { width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 11.5px; }
  .orda-print-table th, .orda-print-table td { padding: 7px 8px; border-bottom: 1px solid #E2E8F0; text-align: left; }
  .orda-print-table th { font-weight: 700; color: #334155; background: #F1F5F9; }
  .orda-print-summary { margin-top: 10px; border-top: 1px solid #CBD5E1; padding-top: 10px; display: flex; flex-direction: column; gap: 6px; }
  .orda-print-summary-row { display: flex; justify-content: space-between; font-size: 12.5px; color: #334155; }
  .orda-print-summary-row.is-bold { font-size: 14.5px; color: #0A183D; padding-top: 6px; border-top: 1px dashed #CBD5E1; }
  .orda-print-footer { margin-top: 24px; padding-top: 12px; border-top: 1px solid #CBD5E1; display: flex; align-items: center; justify-content: space-between; gap: 16px; font-size: 11px; color: #475569; line-height: 1.45; }
</style>
</head>
<body>${docHtml}</body>
</html>`;

  try {
    const win = frame.contentWindow;
    if (win) {
      win.document.open();
      win.document.write(standaloneHtml);
      win.document.close();
      win.focus();
      win.print();
    }
  } catch {
    try {
      window.print();
    } catch {
      // ignore if blocked by iframe sandbox
    }
  }
}

/**
 * Прямая печать официального документа через системный принтер компьютера.
 * Вызывает печать СИНХРОННО внутри клика (не теряя user gesture).
 * Если среда просмотра (sandbox iframe) блокирует нативный диалог печати,
 * автоматически открывает окно предпросмотра с кнопками «Печать» и «Скачать PDF».
 */
export function printOrdaDocument(options = {}) {
  const normalized = {
    title: options.title || 'Официальный документ ORDA Bank',
    subtitle: options.subtitle || '',
    docCode: options.docCode || '',
    fileName: options.fileName || '',
    metaPairs: options.metaPairs || [],
    columns: options.columns || [],
    rows: options.rows || [],
    summaryPairs: options.summaryPairs || [],
    footerNote:
      options.footerNote ||
      'Документ сформирован в системе ORDA Digital (БИК ORDKAZ22, г. Актау, 32-й микрорайон, дом 1) и подтверждён электронной подписью ORDA Shield.',
  };

  const docHtml = buildPrintableDocumentHtml(normalized);

  // Держим #orda-print-sheet готовым для системного Ctrl+P
  let sheet = document.getElementById('orda-print-sheet');
  if (!sheet) {
    sheet = document.createElement('section');
    sheet.id = 'orda-print-sheet';
    sheet.className = 'orda-print-sheet';
    document.body.appendChild(sheet);
  }
  sheet.innerHTML = docHtml;

  let printStarted = false;
  const onBeforePrint = () => {
    printStarted = true;
    document.body.classList.add('orda-printing-doc');
  };
  const onAfterPrint = () => {
    document.body.classList.remove('orda-printing-doc');
    window.removeEventListener('beforeprint', onBeforePrint);
  };

  window.addEventListener('beforeprint', onBeforePrint);
  window.addEventListener('afterprint', onAfterPrint, { once: true });

  // Синхронный вызов внутри обработчика клика (сохраняем user gesture)
  document.body.classList.add('orda-printing-doc');
  try {
    window.print();
  } catch {
    // ignore sandboxed iframe error and show preview modal below
  }

  // Если нативный диалог печати не запустился (например, iframe запрещает print), показываем предпросмотр
  setTimeout(() => {
    if (!printStarted) {
      document.body.classList.remove('orda-printing-doc');
      window.removeEventListener('beforeprint', onBeforePrint);
      window.removeEventListener('afterprint', onAfterPrint);
      openPrintPreviewModal(docHtml, normalized);
    }
  }, 220);
}
