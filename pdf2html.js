/* Rebuilds a PDF page's layout as simple HTML: heading sizes, bold, italic, colour,
   centred lines, filled boxes and tables (from cell backgrounds), and divider lines.
   pdfToHtml(pdfjsLib, pdfDocument, {sample:true}) -> {html, text}. Works in the page and in Node (no colour there). */
(function (root) {
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
  const app = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

  async function shapes(lib, page) {
    const OPS = lib.OPS, ol = await page.getOperatorList();
    let ctm = [1, 0, 0, 1, 0, 0], fill = [0, 0, 0], stroke = [0, 0, 0], lw = 1;
    const st = [], rects = [], lines = [];
    let pend = [];
    const rgb = a0 => { const a = Array.from(a0 && a0.length !== undefined ? a0 : Object.values(a0 || {})); return rgbA(a); };
    const rgbA = a => a.length >= 3 ? a.slice(0, 3).map(v => v > 1 ? v / 255 : v) : [a[0] > 1 ? a[0] / 255 : a[0], a[0] > 1 ? a[0] / 255 : a[0], a[0] > 1 ? a[0] / 255 : a[0]];
    for (let i = 0; i < ol.fnArray.length; i++) {
      const fn = ol.fnArray[i], a = ol.argsArray[i];
      if (fn === OPS.save) st.push([ctm, fill, stroke, lw]);
      else if (fn === OPS.restore) { const s = st.pop(); if (s) [ctm, fill, stroke, lw] = s; }
      else if (fn === OPS.transform) ctm = mul(ctm, a);
      else if (fn === OPS.setFillRGBColor) fill = typeof a[0] === 'string' ? hex(a[0]) : rgb(a);
      else if (fn === OPS.setStrokeRGBColor) stroke = typeof a[0] === 'string' ? hex(a[0]) : rgb(a);
      else if (fn === OPS.setFillGray) fill = rgb([a[0]]);
      else if (fn === OPS.setStrokeGray) stroke = rgb([a[0]]);
      else if (fn === OPS.setLineWidth) lw = a[0];
      else if (fn === OPS.constructPath) {
        const ops = a[0], co = a[1]; let k = 0, cur = null;
        for (const op of ops) {
          if (op === OPS.rectangle) { const [x, y, w, h] = co.slice(k, k + 4); k += 4; const p = [app(ctm, x, y), app(ctm, x + w, y + h)]; pend.push({ t: 'r', x1: Math.min(p[0][0], p[1][0]), y1: Math.min(p[0][1], p[1][1]), x2: Math.max(p[0][0], p[1][0]), y2: Math.max(p[0][1], p[1][1]) }); }
          else if (op === OPS.moveTo) { cur = app(ctm, co[k], co[k + 1]); k += 2; }
          else if (op === OPS.lineTo) { const p = app(ctm, co[k], co[k + 1]); k += 2; if (cur) pend.push({ t: 'l', x1: Math.min(cur[0], p[0]), y1: Math.min(cur[1], p[1]), x2: Math.max(cur[0], p[0]), y2: Math.max(cur[1], p[1]) }); cur = p; }
          else if (op === OPS.curveTo) k += 6; else if (op === OPS.curveTo2 || op === OPS.curveTo3) k += 4;
        }
      }
      else if (fn === OPS.fill || fn === OPS.eoFill || fn === OPS.fillStroke || fn === OPS.eoFillStroke || fn === OPS.closeFillStroke || fn === OPS.closeEOFillStroke) { pend.forEach(p => { if (p.t === 'r') rects.push({ ...p, c: fill }); }); pend = []; }
      else if (fn === OPS.stroke || fn === OPS.closeStroke) { const w = lw * Math.hypot(ctm[0], ctm[1]); pend.forEach(p => lines.push({ ...p, w, c: stroke })); pend = []; }
      else if (fn === OPS.endPath) pend = [];
    }
    return { rects, lines };
  }
  const hex = h => { h = h.replace('#', ''); return [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16) / 255); };
  const isWhite = c => c && c[0] > .97 && c[1] > .97 && c[2] > .97;
  const isDark = c => c && c[0] < .25 && c[1] < .25 && c[2] < .25;
  const css = c => `rgb(${c.map(v => Math.round(v * 255)).join(',')})`;

  async function pageToBlocks(lib, page, sample) {
    const vp = page.getViewport({ scale: 1 }), W = vp.width, H = vp.height;
    const tc = await page.getTextContent();
    const { rects, lines } = await shapes(lib, page);
    // fonts: bold / italic from the font's real name
    const fontInfo = {};
    for (const it of tc.items) {
      if (!it.fontName || fontInfo[it.fontName]) continue;
      let name = (tc.styles[it.fontName] || {}).fontFamily || '';
      try { const f = page.commonObjs.get(it.fontName); if (f && f.name) name = f.name; } catch (e) {}
      fontInfo[it.fontName] = { bold: /bold|black|heavy|semibold|demi/i.test(name) || /,Bold/.test(name), italic: /italic|oblique/i.test(name) };
    }
    // cells: filled, non-white rectangles big enough to hold text
    const cells = rects.filter(r => !isWhite(r.c) && (r.x2 - r.x1) > 18 && (r.y2 - r.y1) > 10 && (r.x2 - r.x1) < W * .98);
    // drop cells that contain other cells (page backgrounds)
    const cellsF = cells.filter(c => !cells.some(o => o !== c && o.x1 >= c.x1 - 1 && o.x2 <= c.x2 + 1 && o.y1 >= c.y1 - 1 && o.y2 <= c.y2 + 1 && (o.x2 - o.x1) * (o.y2 - o.y1) < (c.x2 - c.x1) * (c.y2 - c.y1) * .9));
    // text runs -> lines
    const runs = tc.items.filter(it => it.str && it.str.trim()).map(it => {
      const t = it.transform, size = Math.hypot(t[2], t[3]) || it.height || 10;
      const r = { x: t[4], y: t[5], w: it.width, size, str: it.str, ...(fontInfo[it.fontName] || {}) };
      const cx = r.x + Math.min(r.w, 30) / 2, cy = r.y + size * .3; r.cell = cellsF.findIndex(c => cx >= c.x1 - 2 && cx <= c.x2 + 2 && cy >= c.y1 - 2 && cy <= c.y2 + 2); return r;
    });
    runs.sort((a, b) => b.y - a.y || a.x - b.x);
    const lns = [];
    for (const r of runs) {
      const l = lns.find(l => Math.abs(l.y - r.y) < Math.max(2, r.size * .35) && l.cell === r.cell);
      if (l) l.runs.push(r); else lns.push({ y: r.y, cell: r.cell, runs: [r] });
    }
    lns.forEach(l => {
      l.runs.sort((a, b) => a.x - b.x);
      l.x1 = l.runs[0].x; l.x2 = Math.max(...l.runs.map(r => r.x + r.w)); l.size = Math.max(...l.runs.map(r => r.size));
      l.bold = l.runs.every(r => r.bold); l.italic = l.runs.every(r => r.italic);
    });
    // colour from the drawn page
    if (sample) {
      const s = 2, cv = sample(W * s, H * s), ctx = cv.getContext('2d');
      await page.render({ canvasContext: ctx, viewport: page.getViewport({ scale: s }) }).promise;
      const img = ctx.getImageData(0, 0, cv.width, cv.height).data;
      lns.forEach(l => {
        let n = 0, R = 0, G = 0, B = 0; const y0 = Math.max(0, Math.floor((H - l.y - l.size * .8) * s)), y1 = Math.min(cv.height - 1, Math.ceil((H - l.y) * s));
        for (let y = y0; y <= y1; y += 1) for (let x = Math.max(0, Math.floor(l.x1 * s)); x < Math.min(cv.width, l.x2 * s); x += 2) {
          const i = (y * cv.width + x) * 4, r = img[i], g = img[i + 1], b = img[i + 2];
          if ((r + g + b) / 3 < 150) { R += r; G += g; B += b; n++; }
        }
        if (n > 4) { const c = [R / n / 255, G / n / 255, B / n / 255]; const spread = Math.max(...c) - Math.min(...c); if (spread > .12) l.color = c; }
      });
    }
    // horizontal dividers: long thin lines or rects not touching a cell
    const thin = [...lines.filter(l => (l.y2 - l.y1) < 2 && (l.x2 - l.x1) > W * .45), ...rects.filter(r => (r.y2 - r.y1) < 2.5 && (r.x2 - r.x1) > W * .45 && !isWhite(r.c))];
    const divs = thin.filter(d => !cellsF.some(c => d.y1 >= c.y1 - 3 && d.y1 <= c.y2 + 3 && d.x1 < c.x2 && d.x2 > c.x1)).map(d => ({ y: d.y1 }));
    // rows of cells (same top and bottom), then blocks in reading order
    const rows = [];
    cellsF.forEach((c, i) => { const r = rows.find(r => Math.abs(r.y1 - c.y1) < 3 && Math.abs(r.y2 - c.y2) < 3); if (r) r.cells.push(i); else rows.push({ y1: c.y1, y2: c.y2, cells: [i] }); });
    rows.forEach(r => r.cells.sort((a, b) => cellsF[a].x1 - cellsF[b].x1));
    const blocks = [];
    lns.filter(l => l.cell < 0).forEach(l => blocks.push({ y: l.y + l.size, kind: 'line', l }));
    rows.forEach(r => { if (r.cells.some(i => lns.some(l => l.cell === i))) blocks.push({ y: r.y2, kind: 'row', r }); });
    divs.forEach(d => blocks.push({ y: d.y, kind: 'hr' }));
    blocks.sort((a, b) => b.y - a.y);
    return { W, H, lns, cells: cellsF, blocks };
  }

  function linesHtml(ls, body, L, Rm, inCell) {
    const out = []; let para = null;
    const style = l => { const ratio = l.size / body; if (inCell) return 'p'; return ratio >= 2.1 ? 'h1' : ratio >= 1.6 ? 'h2' : ratio >= 1.25 ? 'h3' : 'p'; };
    const inner = l => { let s = l.runs.map((r, i) => { const prev = l.runs[i - 1], gap = prev ? r.x - (prev.x + prev.w) : 0; return (prev && gap > r.size * .15 && !/^\s/.test(r.str) && !/\s$/.test(prev.str) ? ' ' : '') + esc(r.str); }).join('');
      if ((l.bold || (inCell && l.size >= body * 1.25)) && style(l) === 'p') s = `<b>${s}</b>`; if (l.italic) s = `<i>${s}</i>`;
      if (l.color && !isDark(l.color)) s = `<span style="color:${css(l.color)}">${s}</span>`; return s; };
    const flush = () => { if (para) { out.push(para.html()); para = null; } };
    ls.forEach((l, i) => {
      const tag = style(l), center = (l.x1 - L) > 6 && (Rm - l.x2) > 6 && Math.abs((l.x1 + l.x2) / 2 - (L + Rm) / 2) < Math.max(6, (Rm - L) * .04), small = l.size < body * .85, large = inCell && l.size >= body * 1.25;
      const label = /^[A-Z][\w &'/]{1,30}:/.test(l.runs.map(r => r.str).join('').trim());
      const bullet = /^[•●◦▪‣\-*]\s/.test(l.runs.map(r => r.str).join('').trim());
      const prev = ls[i - 1], joinable = para && para.tag === tag && tag === 'p' && !bullet && !label && !large && !para.bullet && prev && (prev.y - l.y) < l.size * 1.9 && prev.bold === l.bold && !!para.center === !!center && para.wrap && (center || Math.abs(l.x1 - L) < l.size * 1.5);
      if (joinable) { para.parts.push(inner(l)); para.wrap = l.x2 > Rm - l.size * 4; return; }
      flush();
      const cls = [center ? 'gc' : '', small ? 'gsm' : '', large ? 'gl' : ''].filter(Boolean).join(' ');
      para = { tag, center, bullet, parts: [inner(l).replace(/^(?:<[^>]+>)*[•●◦▪‣\-*]\s*/, m => m.replace(/[•●◦▪‣\-*]\s*$/, ''))], wrap: l.x2 > Rm - l.size * 4,
        html() { const t = this.parts.join(' '); return this.bullet ? `<ul><li>${t}</li></ul>` : `<${this.tag}${cls ? ` class="${cls}"` : ''}>${t}</${this.tag}>`; } };
    });
    flush();
    return out.join('').replace(/<\/ul><ul>/g, '');
  }

  async function pdfToHtml(lib, doc, opts) {
    opts = opts || {};
    const pages = [];
    for (let i = 1; i <= doc.numPages; i++) pages.push(await pageToBlocks(lib, await doc.getPage(i), opts.sample));
    // body size = most common line size
    const sz = {}; pages.forEach(p => p.lns.forEach(l => { const k = Math.round(l.size * 2) / 2; sz[k] = (sz[k] || 0) + l.runs.reduce((a, r) => a + r.str.length, 0); }));
    const body = +Object.entries(sz).sort((a, b) => b[1] - a[1])[0]?.[0] || 11;
    let html = '', text = '';
    pages.forEach(p => {
      let table = null;
      const endTable = () => { if (table) { html += table.length === 1 && table[0].length === 1 ? `<div class="gbox">${table[0][0]}</div>` : `<table><tbody>${table.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`; table = null; } };
      let run = [];
      const free = p.lns.filter(l => l.cell < 0), xs = free.map(l => l.x1).sort((a, b) => a - b), xe = free.map(l => l.x2).sort((a, b) => a - b);
      const PL = xs.length ? xs[Math.floor(xs.length * .1)] : 72, PR = xe.length ? xe[Math.floor(xe.length * .92)] : p.W - 72;
      const endRun = () => { if (run.length) { html += linesHtml(run, body, PL, PR); run = []; } };
      p.blocks.forEach(b => {
        if (b.kind === 'line') { endTable(); run.push(b.l); text += b.l.runs.map(r => r.str).join(' ') + '\n'; return; }
        endRun();
        if (b.kind === 'hr') { endTable(); html += '<hr>'; return; }
        const cellsHtml = b.r.cells.map(i => { const ls = p.lns.filter(l => l.cell === i).sort((a, c) => c.y - a.y || a.x1 - c.x1); text += ls.map(l => l.runs.map(r => r.str).join(' ')).join('\n') + '\n'; const c = p.cells[i]; return linesHtml(ls, body, c.x1 + 4, c.x2 - 4, true) || '<br>'; });
        if (b.r.cells.length === 1) { endTable(); html += `<div class="gbox">${cellsHtml[0]}</div>`; }
        else { if (table && table[0].length !== cellsHtml.length) endTable(); (table = table || []).push(cellsHtml); }
      });
      endRun(); endTable();
    });
    return { html, text };
  }
  root.pdfToHtml = pdfToHtml;
  if (typeof module !== 'undefined') module.exports = pdfToHtml;
})(typeof window !== 'undefined' ? window : globalThis);
