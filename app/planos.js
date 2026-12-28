/* ID por pedido, planos de pagamento, Plano Geral do cliente e testemunha em novos pedidos */
const pedidosBrutos = cid => [...DB.mem.values()].filter(r => r.tabela === 'pedidos' && r.dados.cliente_id === cid).map(r => r.dados)
  .sort((a, b) => (a.criado_em || 0) - (b.criado_em || 0) || String(a.data).localeCompare(b.data) || String(a.id).localeCompare(b.id));
/* calcula os números em falta sem gravar; os eliminados contam, para nunca reutilizar um ID */
const numerosDe = cid => {
  const l = pedidosBrutos(cid), m = new Map(), cod = um(cid)?.codigo || 'SEM-CODIGO';
  let n = Math.max(0, ...l.map(p => +(/-P(\d+)$/.exec(p.ref || '')?.[1] || 0)));
  for (const p of l) m.set(p.id, p.ref || `${cod}-P${String(++n).padStart(2, '0')}`);
  return m;
};
const refPedido = p => !p ? '' : p.ref || numerosDe(p.cliente_id).get(p.id) || '';
const guardarBase = guardar;
guardar = async function (tabela, dados, ...r) {
  if (tabela === 'pedidos' && dados.cliente_id && um(dados.cliente_id)?.codigo) {
    dados.id ||= DB.uid(); dados.criado_em ||= um(dados.id)?.criado_em || (um(dados.id) ? 0 : Date.now());
    const m = numerosDe(dados.cliente_id);
    for (const p of pedidosBrutos(dados.cliente_id)) if (!p.ref && p.id !== dados.id) await guardarBase('pedidos', { ...p, ref: m.get(p.id) }, 'atribuiu o ID do pedido');
    dados.ref ||= um(dados.id)?.ref || m.get(dados.id) || numerosDe(dados.cliente_id).get(dados.id) ||
      `${um(dados.cliente_id).codigo}-P${String(Math.max(0, ...[...m.values()].map(v => +v.split('-P').pop())) + 1).padStart(2, '0')}`;
  }
  return guardarBase(tabela, dados, ...r);
};

/* linhas do plano: do empréstimo aprovado ou, antes da decisão, simuladas */
const planoDe = p => {
  const e = um('emp-' + p.id);
  if (e && !e.apagado) { const s = situacao(e); return { aprovado: 1, divida: s.divida, linhas: s.linhas.map(l => ({ n: l.numero, venc: l.vencimento, total: L.r2(l.capital + l.juros + l.encargos), pago: l.valorPago, saldo: l.saldo })) }; }
  const pr = um(p.produto_id); if (!pr) return { linhas: [], divida: 0 };
  return { divida: 0, linhas: L.plano({ capital: p.valor, taxa: p.taxa ?? pr.taxa, n: p.prazo, periodicidade: p.periodicidade, metodo: pr.metodo, tipoJuro: pr.tipo_juro, seguro: pr.seguro, primeiro: L.maisMeses(p.data, 1) }).map(x => ({ n: x.numero, venc: x.vencimento, total: x.total, pago: 0, saldo: x.total })) };
};
const tabelaPlano = (cab, linhas) => `<table class="rel-tabela"><thead><tr>${cab.map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>${linhas.map(l => `<tr>${l.map(v => `<td class="c">${v}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
/* Plano Geral: as mesmas colunas do Plano de pagamento, com todos os contratos do cliente e a Dívida global */
const htmlPlanoGeral = (cid, lista, titulo) => {
  const c = um(cid);
  const emps = carteira().filter(x => x.e.cliente_id === cid).map(x => ({ ...x, ref: refPedido(um(x.e.pedido_id)) }))
    .sort((a, b) => a.ref.localeCompare(b.ref, 'pt', { numeric: true }));
  const total = f => L.r2(emps.reduce((t, x) => t + f(x), 0));
  const global = kz(total(x => x.s.divida));
  const linhas = emps.flatMap(({ e, s, ref }) => s.linhas.map(l => ({ l, num: `${ref ? ref.split('-').pop() : e.numero}/${l.numero}` })))
    .sort((a, b) => a.l.vencimento.localeCompare(b.l.vencimento) || a.num.localeCompare(b.num, 'pt', { numeric: true }))
    .map(({ l, num }) => [num, dt(l.vencimento), l.capital, l.juros, l.encargos, L.r2(l.capital + l.juros + l.encargos), l.valorPago, l.mora, l.saldo, l.estado]);
  const pendentes = lista.filter(p => p.estado !== 'recusado' && !emps.some(x => x.e.pedido_id === p.id));
  const r = { t: titulo, intro: empresa().texto_plano_pagamento || '', papelAcima: 1,
    declaracao_cliente: `${g(c, 'DECLARAÇÃO DO CLIENTE', 'DECLARAÇÃO DA CLIENTE', 'DECLARAÇÃO DO(A) CLIENTE')}\n\nEu, ${c?.nome || '________________________________'}, declaro que tomei conhecimento e aceito as condições de pagamento dos créditos que me foram concedidos, conforme o plano abaixo apresentado, incluindo os valores das prestações, as respectivas datas de vencimento e a Dívida global de ${global}.\n\nComprometo-me a cumprir pontualmente as obrigações assumidas, respeitando o calendário de pagamentos estabelecido, até à liquidação integral da Dívida global.`,
    identificacao: { sexo: c?.sexo, nome: c?.nome || '', id: c?.codigo || '', contrato: emps.map(x => `${x.e.numero} (${x.ref.split('-').pop()})`).join(', ') || '—', condicoes: `${emps.length} crédito(s) no valor total de ${kz(total(x => x.e.capital))} · Dívida global de ${global}` },
    assinam: [[oCliente(c), clienteNome(cid)], ['Pela empresa', '']],
    cab: ['N.º', 'Vencimento', 'Capital', 'Juros', 'Encargos', 'Total', 'Pago', 'Mora', 'Saldo', 'Estado'], linhas };
  let extra = `<p><b>DÍVIDA GLOBAL (com mora): ${global}</b></p>`;
  if (pendentes.length) extra += `<p>Pedidos pendentes, não incluídos na Dívida global: ${pendentes.map(p => `${esc(refPedido(p))} (${kz(p.valor)})`).join(', ')}.</p>`;
  return selar(montarRelatorio(r).replace('<div class="nlinhas">', () => extra + '<div class="nlinhas">'), 'planoGeral|' + cid);
};
const htmlPlano = (cid, lista, titulo, unico) => {
  if (!unico) return htmlPlanoGeral(cid, lista, titulo);
  const c = um(cid), dados = lista.map(p => ({ p, ref: esc(refPedido(p)), ...planoDe(p) }));
  const estado = d => d.aprovado ? (d.divida > 0.004 ? 'Aprovado' : 'Liquidado') : 'Pendente (provisório)';
  let h = `<h1>${titulo}</h1><div class="emitido">Emitido em ${dh(Date.now())} por ${esc(user.nome)}</div><p><b>${g(c, 'Nome do Cliente', 'Nome da Cliente', 'Nome do(a) Cliente')}:</b> ${esc(c.nome)}<br><b>${g(c, 'ID do Cliente', 'ID da Cliente', 'ID do(a) Cliente')}:</b> ${esc(c.codigo || '')}</p>`;
  h += tabelaPlano(['ID do pedido', 'Data', 'Valor solicitado', 'Situação', 'Dívida actual'], dados.map(d => [d.ref, dt(d.p.data), kz(d.p.valor), estado(d), d.aprovado ? kz(d.divida) : '—']));
  if (!unico) h += `<p><b>DÍVIDA GLOBAL (pedidos aprovados, com mora): ${kz(L.r2(dados.reduce((t, d) => t + d.divida, 0)))}</b></p>`;
  const linhas = dados.flatMap(d => d.linhas.map(l => ({ ...l, de: d.linhas.length, ref: d.ref + (d.aprovado ? '' : ' *') }))).sort((a, b) => a.venc.localeCompare(b.venc));
  h += tabelaPlano(['Vencimento', 'ID do pedido', 'Prestação', 'Valor', 'Pago', 'Saldo'], linhas.map(l => [dt(l.venc), l.ref, `${l.n}ª`, kz(l.total), kz(l.pago), kz(l.saldo)]));
  if (unico) { const soma = k => kz(L.r2(linhas.reduce((t, l) => t + l[k], 0))); h = h.replace(/<\/tbody><\/table>$/, `<tr><td class="c"><b>TOTAL</b></td><td></td><td></td><td class="c"><b>${soma('total')}</b></td><td class="c"><b>${soma('pago')}</b></td><td class="c"><b>${soma('saldo')}</b></td></tr></tbody></table>`); }
  if (dados.some(d => !d.aprovado)) h += `<p>* Pedido pendente: valores e datas provisórios${unico ? '' : ', não incluídos na dívida global'}.</p>`;
  const assinam = [['Emitido por', user.nome], ['O PCA', gerenteDoc().nome]];
  return htmlRelatorio({ html: h, assinam, papelAcima: 1, chave: unico ? 'planoPedido|' + lista[0].id : 'planoGeral|' + cid });
};
const imprimirPlano = (cid, lista, titulo, unico) => imprimir(htmlPlano(cid, lista, titulo, unico), `${titulo} ${um(cid).codigo || ''}`);
const pedidosValidos = cid => todos('pedidos').filter(p => p.cliente_id === cid && p.estado !== 'recusado').sort((a, b) => refPedido(a).localeCompare(refPedido(b), 'pt', { numeric: true }));
const pedidosDoPlano = cid => {
  const l = pedidosValidos(cid);
  for (const e of todos('emprestimos').filter(e => e.cliente_id === cid)) { const p = um(e.pedido_id); if (p && !l.some(x => x.id === p.id)) l.push(p); }
  return l.sort((a, b) => refPedido(a).localeCompare(refPedido(b), 'pt', { numeric: true }));
};
A.planoPedido = id => { const p = um(id); return imprimirPlano(p.cliente_id, [p], 'Plano de Pagamento do Pedido', true); };
A.planoGeral = cid => { const l = pedidosDoPlano(cid); if (!l.length) throw new Error('Este cliente não tem pedidos com plano de pagamento.'); return imprimirPlano(cid, l, 'Plano Geral de Pagamento do Cliente'); };
A.imprimirPlanoCliente = () => { const id = $('#clientePlanoPdf')?.value; if (!id) throw new Error('Seleccione um cliente.'); return A.planoGeral(id); };

/* mostrar o ID nas listas, no pedido e na dívida */
const comRefs = h => h.replace(/(href="#\/verpedido\/([^"]+)"><div class="row"><b>)/g, (m, a, id) => um(id) ? a + esc(refPedido(um(id))) + ' · ' : m);
const botaoGeral = cid => `<button class="btn" data-a="planoGeral" data-id="${cid}">Plano Geral de Pagamento do Cliente</button>`;
const vEmprestimo = V.emprestimo;
V.emprestimo = id => { const [t, h] = vEmprestimo(id), e = um(id); return [t, e ? botaoGeral(e.cliente_id) + h : h]; };
const vCliente = V.cliente;
V.cliente = (...a) => {
  let [t, h] = vCliente(...a);
  for (const e of todos('emprestimos').filter(e => e.cliente_id === a[0] && um(e.pedido_id))) h = h.split(esc(e.numero + ' · Pedido de')).join(esc(refPedido(um(e.pedido_id)) + ' · ' + e.numero + ' · Pedido de'));
  return [t, um(a[0]) ? botaoGeral(a[0]) + comRefs(h) : h];
};
const vPedidos = V.pedidos;
V.pedidos = (...a) => { const [t, h] = vPedidos(...a); return [t, comRefs(h)]; };
const vVerPedido = V.verpedido;
V.verpedido = id => {
  const [t, h] = vVerPedido(id), p = um(id); if (!p) return [t, h];
  return [t, `<div class="card"><div class="row"><span class="mu">ID do pedido</span><b>${esc(refPedido(p))}</b></div></div>` + h + (p.estado === 'recusado' ? '' : `<button class="btn s" data-a="planoPedido" data-id="${id}">Plano de pagamento deste pedido PDF</button>` + botaoGeral(p.cliente_id))];
};

/* novo pedido de cliente antigo: a testemunha permanece ou é nova? */
const CAMPOS_TEST = ['nome', 'sexo', 'estado_civil', 'nascimento', 'bi', 'bi_emissao', 'telefone'].map(k => 'testemunha_' + k);
/* ao escolher um cliente: mostra os dados dele e repete os do último pedido (valor e taxa ficam por escolher) */
const REPETIR = ['produto_id', 'comissao', 'taxa_esforco', 'periodicidade', 'prazo', 'finalidade', 'bens_garantia'];
function preencherPedido(f, originais) {
  const cid = f.elements.cliente_id.value, c = um(cid);
  const ult = todos('pedidos').filter(p => p.cliente_id === cid && p.estado !== 'recusado').sort((a, b) => (b.criado_em || 0) - (a.criado_em || 0) || b.data.localeCompare(a.data))[0];
  const origem = ult || c?.pedido_online;
  REPETIR.forEach((k, i) => {
    const x = f.elements[k], v = origem?.[k] ?? '';
    if (v === '') { x.value = originais[i]; return; }
    if (x.tagName === 'SELECT' && ![...x.options].some(o => o.value === String(v))) x.add(new Option(k === 'produto_id' ? um(v)?.nome || v : v + '%', v));
    x.value = v;
  });
  document.getElementById('dadosCliente')?.remove();
  if (!c) return;
  const d = [['ID', c.codigo], ['Nome', c.nome], ['Documento', c.documento], ['NIF', c.nif], ['Telefone', c.telefone], ['Morada', c.morada], ['Rendimento', c.rendimento ? kz(c.rendimento) : '']].filter(x => x[1]);
  f.elements.cliente_id.insertAdjacentHTML('afterend', `<div class="card" id="dadosCliente">${d.map(([r, v]) => `<div class="row"><span class="mu">${r}</span><span>${esc(v)}</span></div>`).join('')}</div>`);
}
function perguntaTestemunha() {
  const f = document.getElementById('f'), [, v, id] = location.hash.split('/');
  if (v !== 'pedido' || id || !f?.elements.cliente_id) return;
  const campos = CAMPOS_TEST.map(k => f.elements[k]), iniciais = campos.map(x => x.value);
  const partes = campos.flatMap(x => [x.previousElementSibling?.tagName === 'LABEL' ? x.previousElementSibling : x.previousElementSibling?.previousElementSibling, x, x.nextElementSibling?.className === 'dica' ? x.nextElementSibling : null]).concat(f.querySelector('.leitura-test')).filter(Boolean);
  const caixa = document.createElement('div');
  campos[0].previousElementSibling.before(caixa);
  let anterior;
  const originais = REPETIR.map(k => f.elements[k].value);
  const aplicar = () => {
    const o = f.elements.testemunha_opcao?.value;
    campos.forEach((x, i) => x.value = o === 'mesma' ? anterior[CAMPOS_TEST[i]] || '' : iniciais[i]);
    if (o === 'nova') campos.forEach((x, i) => { if (iniciais[i] === (anterior[CAMPOS_TEST[i]] || '')) x.value = ''; });
    partes.forEach(x => x.style.display = anterior && o !== 'nova' ? 'none' : '');
  };
  const mudarCliente = () => {
    preencherPedido(f, originais);
    anterior = todos('pedidos').filter(p => p.cliente_id === f.elements.cliente_id.value && p.testemunha_nome).sort((a, b) => (b.criado_em || 0) - (a.criado_em || 0) || b.data.localeCompare(a.data))[0];
    caixa.innerHTML = anterior ? `<label>Testemunha deste novo pedido *</label><select name="testemunha_opcao">${optHtml([['', '— escolha —'], ['mesma', 'Permanece: ' + anterior.testemunha_nome], ['nova', 'Nova testemunha']], '')}</select>` : '';
    aplicar();
  };
  f.elements.cliente_id.addEventListener('change', mudarCliente);
  caixa.addEventListener('change', aplicar);
  mudarCliente();
  const gravar = enviarForms.f;
  enviarForms.f = fd => {
    if (anterior && !fd.get('testemunha_opcao')) throw new ErrosForm({ testemunha_opcao: 'Indique se a testemunha permanece ou se é nova.' });
    if (fd.get('testemunha_opcao') === 'nova' && !String(fd.get('testemunha_nome')).trim()) throw new ErrosForm({ testemunha_nome: 'Escreva o nome da nova testemunha.' });
    return gravar(fd);
  };
}
const desenharAntesPlanos = desenhar;
desenhar = function () { desenharAntesPlanos(); if (user) perguntaTestemunha(); };
