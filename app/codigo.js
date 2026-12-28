/* Código único e QR em cada documento · verificação de códigos · nada de exportar */

/* SHA-256 (síncrono, para se poder montar o documento de uma só vez) */
function sha256(texto) {
  const K = [], H = [];
  for (let n = 2; K.length < 64; n++) {
    let primo = true; for (let d = 2; d * d <= n; d++) if (n % d === 0) { primo = false; break; }
    if (!primo) continue;
    if (H.length < 8) H.push((Math.sqrt(n) % 1) * 2 ** 32 | 0);
    K.push((Math.cbrt(n) % 1) * 2 ** 32 | 0);
  }
  const dados = new TextEncoder().encode(texto), b = new Uint8Array((dados.length + 72) >> 6 << 6), v = new DataView(b.buffer), W = new Int32Array(64);
  b.set(dados); b[dados.length] = 128; v.setUint32(b.length - 4, dados.length * 8);
  const rot = (x, n) => x >>> n | x << (32 - n);
  for (let o = 0; o < b.length; o += 64) {
    for (let i = 0; i < 64; i++) W[i] = i < 16 ? v.getInt32(o + i * 4) : (rot(W[i - 2], 17) ^ rot(W[i - 2], 19) ^ W[i - 2] >>> 10) + W[i - 7] + (rot(W[i - 15], 7) ^ rot(W[i - 15], 18) ^ W[i - 15] >>> 3) + W[i - 16] | 0;
    let [a, c, d, e, f, g2, h, i2] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = i2 + (rot(f, 6) ^ rot(f, 11) ^ rot(f, 25)) + (f & g2 ^ ~f & h) + K[i] + W[i] | 0, t2 = (rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + (a & c ^ a & d ^ c & d) | 0;
      i2 = h; h = g2; g2 = f; f = e + t1 | 0; e = d; d = c; c = a; a = t1 + t2 | 0;
    }
    [a, c, d, e, f, g2, h, i2].forEach((x, i) => H[i] = H[i] + x | 0);
  }
  return H.flatMap(x => [x >>> 24, x >>> 16 & 255, x >>> 8 & 255, x & 255]);
}

/* O código resulta só da identidade do documento (tipo + registo), nunca do conteúdo:
   é o mesmo em todos os telefones e não muda quando os dados são alterados. */
function codigoDoc(chave) {
  const A32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; /* sem I, L, O, U: não se confundem ao copiar */
  let bits = 0, n = 0, c = '';
  for (const x of sha256('AmaJor|' + chave)) { bits = (bits << 8 | x) & 0xFFFF; n += 8; while (n >= 5 && c.length < 16) c += A32[bits >> (n -= 5) & 31]; }
  return 'AMJ-' + c.match(/.{4}/g).join('-');
}
function seloDoc(chave) {
  const cod = codigoDoc(chave), q = qrcode(0, 'M'); q.addData(cod, 'Byte'); q.make();
  return `<div class="selo">${q.createSvgTag({ cellSize: 2, margin: 0, scalable: true })}</div><div class="cod">Código do documento: <b>${cod}</b></div>`;
}
/* o selo vai no rodapé, fora da área do texto */
const selar = (html, chave) => html.replaceAll('<div class="rod">', '<div class="rod">' + seloDoc(chave));

/* ---------- Verificar um código ---------- */
function procurarCodigo(texto) {
  const alvo = String(texto || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^AMJ/, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  const tipos = {
    clientes: [['extracto', 'Extracto de cliente'], ['ficha', 'Ficha de cadastro'], ['dossie', 'Dossiê completo'], ['planoGeral', 'Plano Geral de Pagamento'], ['termo|cliente', 'Termo de contrato']],
    emprestimos: [['recibo', 'Recibo de entrega'], ['plano', 'Plano de pagamento']],
    pagamentos: [['comprovativo', 'Comprovativo de Liquidação']],
    pedidos: [['termo', 'Termo de contrato'], ['requisitos', 'Requisitos de qualificação'], ['planoPedido', 'Plano de pagamento do pedido']],
    documentos: [['anexo', 'Documento anexado']]
  };
  const igual = chave => codigoDoc(chave).replace(/[^A-Z0-9]/g, '').slice(3) === alvo;
  for (const r of DB.mem.values()) for (const [t, nome] of tipos[r.tabela] || []) if (igual(`${t}|${r.id}`)) return { nome, tabela: r.tabela, d: r.dados };
  for (const [chave, nome] of [['valores|', 'Tabela de Valores e Taxas'], ['comissoes|', 'Tabela de Comissões'], ['requisitosEmpresa|', 'Requisitos da Empresa'], ['fichaEmpresa|', 'Dados da Empresa'], ['manual|', 'Manual de Utilizador']]) if (igual(chave)) return { nome };
  return null;
}
function detalheCodigo(x) {
  const d = x.d, linhas = [['Documento', x.nome]];
  if (d) {
    const e = x.tabela === 'emprestimos' ? d : um(d.emprestimo_id), c = x.tabela === 'clientes' ? d : um(d.cliente_id || e?.cliente_id);
    if (c) linhas.push(['Cliente', c.nome], ['ID do cliente', c.codigo || '—']);
    if (e) linhas.push(['Contrato', e.numero], ['Valor aprovado', kz(e.capital)], ['Desembolso', dt(e.desembolso)]);
    if (x.tabela === 'pagamentos') linhas.push(['Recibo', d.recibo], ['Valor pago', kz(d.valor)], ['Data', dt(d.data)]);
    if (x.tabela === 'pedidos') linhas.push(['Pedido', refPedido(d)], ['Valor solicitado', kz(d.valor)], ['Data', dt(d.data)]);
    if (d.apagado || d.estornado) linhas.push(['Atenção', d.apagado ? 'registo eliminado' : 'pagamento reembolsado']);
  }
  return `<div class="card"><b>✔ Código reconhecido</b>${linhas.map(([r, v]) => `<div class="row"><span class="mu">${r}</span><span>${esc(v)}</span></div>`).join('')}<div class="mu">Compare estes dados (actuais) com o documento apresentado.</div></div>`;
}
V.verificar = () => ['Verificar documento', '<p class="mu">Leia o código QR com a câmara do telefone, ou copie o código impresso ao lado dele.</p><input id="codVer" placeholder="AMJ-XXXX-XXXX-XXXX-XXXX" autocapitalize="characters"><button class="btn full" data-a="verificarCodigo">Verificar</button><div id="resVer"></div>'];
A.verificarCodigo = () => {
  const x = procurarCodigo($('#codVer').value);
  $('#resVer').innerHTML = x ? detalheCodigo(x) : '<div class="card"><b style="color:var(--er)">✖ Código não encontrado neste telefone</b><div class="mu">Confirme o código e sincronize. Os relatórios internos por período não são verificáveis aqui.</div></div>';
};

/* ---------- Apenas visualizar e imprimir ---------- */
const semExportar = () => { throw new Error('A exportação está desactivada. Os documentos são apenas para visualizar e imprimir.'); };
A.relx = semExportar; A.excelTudo = semExportar; A.manualWord = semExportar;
/* o manual passa a ser impresso, sem gerar ficheiro */
A.manual = () => imprimir(Array.from({ length: PAGINAS_MANUAL }, (_, i) => `<div class="pag-manual"><img src="man-${String(i + 1).padStart(2, '0')}.jpg">${i ? '' : `<div class="rod">${seloDoc('manual|')}</div>`}</div>`).join('<div class="quebra"></div>'), 'Manual de Utilizador');

const desenharComExportar = desenhar;
desenhar = function () {
  desenharComExportar();
  if (!user) return;
  document.querySelectorAll('main [data-a="relx"], main [data-a="excelTudo"], main [data-a="manualWord"]').forEach(e => e.remove());
  const troca = [['Exportar marcados', 'Imprimir marcados'], ['Exportar todos', 'Imprimir todos'], ['"Exportar marcados"', '"Imprimir marcados"'], ['Também pode exportar um de cada vez.', 'Também pode imprimir um de cada vez.'], ['(PDF e Excel)', '(PDF)']];
  const w = document.createTreeWalker(document.querySelector('main'), NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) for (const [a, b] of troca) if (n.nodeValue.includes(a)) n.nodeValue = n.nodeValue.replace(a, b);
};
const maisSemVerificar = V.mais;
V.mais = (...a) => { const [t, h] = maisSemVerificar(...a); return [t, '<a class="card" href="#/verificar">🔎 Verificar código de um documento</a>' + h]; };
