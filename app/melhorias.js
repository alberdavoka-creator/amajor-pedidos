/* 1) Dívida por pedido e dívida global no extracto e na ficha do cliente */
const dividaCliente = id => {
  const itens = carteira().filter(x => x.e.cliente_id === id).map(({ e, s }) => {
    const p = um(e.pedido_id);
    return { e, s, rotulo: `Pedido de ${dt(p?.data || e.desembolso)} (${kz(e.capital)})` };
  });
  return { itens, total: L.r2(itens.reduce((t, x) => t + x.s.divida, 0)) };
};
const extractoBase = RELX.extracto;
RELX.extracto = id => {
  const r = extractoBase(id), d = dividaCliente(id);
  r.linhas.forEach(l => {
    if (l[2] !== 'Saldo actual em dívida') return;
    const x = d.itens.find(i => i.e.numero === l[1]);
    if (x) l[2] = 'Dívida: ' + x.rotulo;
  });
  const devidos = d.itens.filter(x => x.s.divida > 0).map(x => x.e.numero);
  r.linhas.push([dt(hoje()), devidos.join(' + '), 'DÍVIDA GLOBAL', '', '', d.total]);
  return r;
};
const clienteAnterior = V.cliente;
V.cliente = (...a) => {
  const [t, h] = clienteAnterior(...a), d = dividaCliente(a[0]);
  if (!d.itens.length) return [t, h];
  const linha = (r, v) => `<div class="row"><span class="mu">${r}</span><b style="white-space:nowrap">${kz(v)}</b></div>`;
  const cartao = `<div class="card">${d.itens.map(x => linha(esc(x.e.numero + ' · ' + x.rotulo), x.s.divida)).join('')}${linha('<b>DÍVIDA GLOBAL</b>', d.total)}</div>`;
  return [t, h.replace('<h2>Empréstimos</h2>', m => '<h2>Dívida do cliente</h2>' + cartao + m)];
};

/* 2) Ver o manual dentro da aplicação (toque numa página para ampliar) */
const PAGINAS_MANUAL = 18;
A.verManual = () => {
  document.getElementById('vm')?.remove();
  const el = document.createElement('div'); el.id = 'vm';
  el.style.cssText = 'position:fixed;inset:0;z-index:1000;overflow:auto;background:#555';
  el.innerHTML = '<button class="btn full" style="position:sticky;top:0;left:0" data-a="fecharManual">✕ Fechar o manual</button>' +
    Array.from({ length: PAGINAS_MANUAL }, (_, i) => `<img loading="lazy" alt="Página ${i + 1}" src="man-${String(i + 1).padStart(2, '0')}.jpg" style="display:block;width:100%;margin-bottom:8px">`).join('');
  el.onclick = e => { if (e.target.tagName === 'IMG') e.target.style.width = e.target.style.width === '100%' ? '220%' : '100%'; };
  document.body.appendChild(el);
};
A.fecharManual = () => document.getElementById('vm')?.remove();
addEventListener('hashchange', A.fecharManual);
const maisComManual = V.mais;
V.mais = (...a) => {
  const [t, h] = maisComManual(...a);
  return [t, h.replace('<button class="btn s full" data-a="manual">', m => '<button class="btn full" data-a="verManual">👁️ Ver Manual de Utilizador</button>' + m)];
};
