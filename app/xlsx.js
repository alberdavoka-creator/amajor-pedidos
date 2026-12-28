/* Gerador de ficheiros .xlsx (ZIP sem compressão), funciona offline */
(function (g) {
  const T = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc = b => { let c = ~0; for (let i = 0; i < b.length; i++) c = T[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
  function zip(files) {
    const enc = new TextEncoder(), parts = [], cd = []; let off = 0;
    const rec = (len, f) => { const b = new Uint8Array(len), v = new DataView(b.buffer); f(v); return b; };
    for (const [nome, txt] of files) {
      const n = enc.encode(nome), d = enc.encode(txt), c = crc(d);
      const comum = (v, o) => { v.setUint16(o, 20, true); v.setUint16(o + 2, 0x800, true); v.setUint16(o + 8, 0x21, true); v.setUint32(o + 10, c, true); v.setUint32(o + 14, d.length, true); v.setUint32(o + 18, d.length, true); v.setUint16(o + 22, n.length, true); };
      const h = rec(30, v => { v.setUint32(0, 0x04034b50, true); comum(v, 4); });
      const e = rec(46, v => { v.setUint32(0, 0x02014b50, true); v.setUint16(4, 20, true); comum(v, 6); v.setUint32(42, off, true); });
      parts.push(h, n, d); cd.push(e, n); off += 30 + n.length + d.length;
    }
    const tam = cd.reduce((s, b) => s + b.length, 0);
    const fim = rec(22, v => { v.setUint32(0, 0x06054b50, true); v.setUint16(8, files.length, true); v.setUint16(10, files.length, true); v.setUint32(12, tam, true); v.setUint32(16, off, true); });
    const all = [...parts, ...cd, fim], out = new Uint8Array(all.reduce((s, b) => s + b.length, 0));
    let p = 0; for (const b of all) { out.set(b, p); p += b.length; }
    return out;
  }
  const x = s => String(s).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const col = i => (i >= 26 ? col(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + i % 26);
  /* folhas: [{nome, cab:[...], linhas:[[...]]}] */
  function livro(folhas) {
    const usados = new Set();
    const nomes = folhas.map((f, i) => { let n = f.nome.replace(/[\\\/?*\[\]:]/g, ' ').slice(0, 31) || 'Folha'; if (usados.has(n)) n = n.slice(0, 28) + i; usados.add(n); return n; });
    const H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    const NS = 'http://schemas.openxmlformats.org/', R = NS + 'officeDocument/2006/relationships';
    const files = [
      ['[Content_Types].xml', H + `<Types xmlns="${NS}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${folhas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
      ['_rels/.rels', H + `<Relationships xmlns="${NS}package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ['xl/workbook.xml', H + `<workbook xmlns="${NS}spreadsheetml/2006/main" xmlns:r="${R}"><sheets>${nomes.map((n, i) => `<sheet name="${x(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
      ['xl/_rels/workbook.xml.rels', H + `<Relationships xmlns="${NS}package/2006/relationships">${folhas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${folhas.length + 1}" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
      ['xl/styles.xml', H + `<styleSheet xmlns="${NS}spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf fontId="1" applyFont="1"/><xf numFmtId="4" applyNumberFormat="1"/></cellXfs></styleSheet>`]
    ];
    folhas.forEach((f, i) => {
      const linhas = [f.cab, ...f.linhas];
      const rows = linhas.map((l, r) => `<row r="${r + 1}">${l.map((v, c) => {
        const ref = col(c) + (r + 1);
        if (r && typeof v === 'number' && isFinite(v)) return `<c r="${ref}"${Number.isInteger(v) ? '' : ' s="2"'}><v>${v}</v></c>`;
        return `<c r="${ref}" t="inlineStr"${r ? '' : ' s="1"'}><is><t xml:space="preserve">${x(v ?? '').slice(0, 32000)}</t></is></c>`;
      }).join('')}</row>`).join('');
      files.push([`xl/worksheets/sheet${i + 1}.xml`, H + `<worksheet xmlns="${NS}spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="${Math.max(1, f.cab.length)}" width="20" customWidth="1"/></cols><sheetData>${rows}</sheetData></worksheet>`]);
    });
    return zip(files);
  }
  if (typeof module !== 'undefined') module.exports = { livro }; else g.XLSX = { livro };
})(this);
