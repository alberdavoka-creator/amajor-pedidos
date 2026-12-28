/* Pedidos feitos à distância pelos clientes (precisa de internet) */
let online = [], onlineErro = '', onlineEm = 0, onlineACarregar = false;
async function carregarOnline(forcar) {
  if (!user || onlineACarregar || !navigator.onLine || !DB.meta.sessao || (!forcar && Date.now() - onlineEm < 30000)) return;
  onlineACarregar = true; const antes = JSON.stringify([online, onlineErro]);
  try { online = await Sync.api('/rest/v1/pedidos_online?select=*&estado=eq.novo&order=criado.desc&limit=100'); onlineErro = ''; }
  catch (e) { onlineErro = e.message; }
  onlineEm = Date.now(); onlineACarregar = false;
  if (antes !== JSON.stringify([online, onlineErro]) && /^#\/(inicio|online|analisar\/.*)?$/.test(location.hash)) desenhar();
}
const aprovaCad = () => gerente() || user?.perfil === 'subgerente'; /* analisar pedidos e activar clientes */
const rpcOnline = (f, corpo) => Sync.api('/rest/v1/rpc/' + f, { method: 'POST', body: JSON.stringify(corpo) });
V.online = () => {
  carregarOnline();
  const extra = [...camposTermo(), { k: 'valor', r: 'Valor pretendido' }, { k: 'prazo', r: 'Prestações' }, { k: 'periodicidade', r: 'Periodicidade' }];
  const campos = [...E.clientes.campos, ...extra];
  const todosDados = d => campos.filter(f => d[f.k]).map(f => `<div class="row"><span class="mu">${esc(f.r)}</span><span>${esc(f.t === 'date' ? dataPt(d[f.k]) : d[f.k])}</span></div>`).join('');
  const cartoes = online.map(({ id, criado, dados: d, alertado_em }) => `<div class="card"><div class="row"><b>${esc(d.nome)}</b><span class="mu">${dh(Date.parse(criado))}</span></div>
    <div><b>${kz(+d.valor)}</b> em ${esc(d.prazo)} prestação(ões) ${esc(d.periodicidade)}</div>
    <div class="mu">Tel. <a href="tel:${esc(d.telefone)}">${esc(d.telefone)}</a></div>
    <details><summary>Ver todos os dados</summary>${todosDados(d)}</details>
    ${alertado_em ? `<div class="mu">Gerência alertada em ${dh(Date.parse(alertado_em))}</div>` : ''}
    ${aprovaCad() ? `<a class="btn full" href="#/analisar/${esc(id)}">🔍 Analisar pedido</a>` : ''}
    ${gerente() ? '' : `<button class="btn full" data-a="onlineAlertar" data-id="${esc(id)}">🔔 Alertar Gerência e PCA</button>`}</div>`).join('');
  return ['Pedidos à distância', (!navigator.onLine || !DB.meta.sessao ? '<div class="card aviso">Ligue à internet e sincronize para ver os pedidos.</div>' : onlineErro ? `<div class="card aviso">${esc(onlineErro)}</div>` : '') + (cartoes || '<p class="mu">Não há pedidos novos.</p>')];
};
A.onlineAlertar = async id => { await rpcOnline('alertar_pedido_online', { p_id: id }); toast('Gerência e PCA alertados.'); await carregarOnline(true); };
A.onlineRejeitar = async id => {
  if (!aprovaCad() || !confirm('Rejeitar este pedido? Contacte o cliente para o informar.')) return;
  await rpcOnline('tratar_pedido_online', { p_id: id, p_estado: 'rejeitado' }); await carregarOnline(true); desenhar();
};
const DOCS_ONLINE = { doc_bi: 'BI / Passaporte', doc_nif: 'NIF (documento)', doc_requerimento: 'Requerimento reconhecido no Cartório Notarial', doc_rendimento: 'Comprovativo de rendimento', doc_multicaixa: 'Cartão Multicaixa', doc_extracto: 'Extracto bancário dos últimos 4 meses', doc_morada: 'Comprovativo de morada', doc_garantia: 'Documento da garantia (terreno ou artigo)', doc_testemunha: 'BI e contacto da testemunha', doc_conjuge: 'Documento do cônjuge' };
V.analisar = id => {
  const p = online.find(x => x.id === id);
  if (!p) { carregarOnline(); return ['Analisar pedido', '<p class="mu">Pedido já tratado ou ainda a carregar.</p>']; }
  if (!aprovaCad()) return ['Analisar pedido', '<p>Apenas o Gerente, PCA ou Subgerente.</p>'];
  const d = p.dados, linha = (r, v) => `<div class="row"><span class="mu">${esc(r)}</span><span>${esc(v)}</span></div>`;
  const campos = [...E.clientes.campos, ...camposTermo(), { k: 'valor', r: 'Valor pretendido (Kz)' }, { k: 'prazo', r: 'Prestações' }, { k: 'periodicidade', r: 'Periodicidade' }];
  return ['Analisar pedido', `<div class="card">${campos.filter(f => d[f.k]).map(f => linha(f.r, f.t === 'date' ? dataPt(d[f.k]) : d[f.k])).join('')}</div>
    <h2>Documentos declarados</h2><div class="card">${Object.entries(DOCS_ONLINE).map(([k, t]) => linha(t, d[k] || 'Sem resposta')).join('')}</div>
    <label class="card" style="display:block"><input type="checkbox" id="conf" style="width:auto"> Confirmo que conferi os dados com os documentos declarados</label>
    <button class="btn full" data-a="onlineCliente" data-id="${esc(id)}">✅ Aprovar pedido</button><button class="btn d full" data-a="onlineRejeitar" data-id="${esc(id)}">Rejeitar</button>`];
};
A.onlineCliente = async id => {
  const p = online.find(x => x.id === id);
  if (!aprovaCad() || !p) return;
  const d = p.dados;
  let c = todos('clientes').find(x => String(x.documento || '').toUpperCase() === d.documento);
  if (!$('#conf')?.checked) return toast('Marque primeiro a confirmação de conferência.');
  if (c && ['suspenso', 'desactivado', 'bloqueado'].includes(c.estado)) return toast(msgClienteInactivo(c));
  if (!confirm(`Aprovar o pedido de ${d.nome}? Ainda não há desembolso.`)) return;
  await rpcOnline('tratar_pedido_online', { p_id: id, p_estado: 'tratado' }); /* primeiro, para dois gerentes não registarem em duplicado */
  const pedido = {}, pessoa = {}, docs = {};
  for (const [k, v] of Object.entries(d)) (/^(valor|prazo|periodicidade|finalidade|bens_garantia|testemunha_)/.test(k) ? pedido : k.startsWith('doc_') ? docs : pessoa)[k] = v;
  if (pedido.valor) pedido.valor = +pedido.valor;
  if (pedido.prazo) pedido.prazo = +pedido.prazo;
  if (!c) {
    c = { ...pessoa, id: DB.uid(), codigo: numero('CLI', 'clientes', 'codigo'), rendimento: +d.rendimento || 0, outras_dividas: +d.outras_dividas || 0, pais: 'Angola', registo: hoje(), estado: 'pendente' };
    c.morada = moradaCliente(c);
  }
  await guardar('clientes', { ...c, pedido_online: pedido, docs_declarados: docs }, 'aprovou um pedido à distância (sem desembolso)');
  Sync.agora(); await carregarOnline(true);
  toast('Dados preenchidos. Escolha o produto e a taxa e guarde o pedido.');
  location.hash = '#/pedido//' + c.id;
};
const clienteSemOnline = V.cliente;
V.cliente = (...a) => {
  const [t, h] = clienteSemOnline(...a), c = um(a[0]);
  if (c?.estado !== 'pendente' || !c.docs_declarados) return [t, h];
  const itens = Object.entries(DOCS_ONLINE).map(([k, n]) => c.docs_declarados[k] === 'Sim' ? `<label style="display:block"><input type="checkbox" class="entregue" style="width:auto"> ${esc(n)}</label>` : `<div class="mu">${esc(n)}: declarou não ter</div>`).join('');
  return [t, `<div class="card aviso"><b>Pendente: documentos a entregar na empresa</b>${itens}${aprovaCad() ? `<button class="btn full" data-a="activarCliente" data-id="${esc(c.id)}">Documentos entregues: activar cliente</button>` : ''}</div>` + h];
};
A.activarCliente = async id => {
  const c = um(id);
  if (!aprovaCad() || !c) return;
  if ([...document.querySelectorAll('.entregue')].some(x => !x.checked)) return toast('Ainda faltam documentos por receber.');
  if (!confirm(`Activar ${c.nome}? Depois disto o desembolso fica possível.`)) return;
  await guardar('clientes', { ...c, estado: 'activo', pedido_online: null }, 'recebeu os documentos e activou o cliente');
  Sync.agora(); desenhar();
};
const inicioSemOnline = V.inicio;
V.inicio = (...a) => {
  carregarOnline();
  const [t, h] = inicioSemOnline(...a);
  return [t, `<a class="card ${online.length ? 'aviso' : ''}" href="#/online"><b>🌐 Pedidos à distância: ${online.length}</b><div class="mu">Toque para ver.</div></a>` + h];
};
setInterval(() => { if (document.visibilityState === 'visible') carregarOnline(); }, 30000);
