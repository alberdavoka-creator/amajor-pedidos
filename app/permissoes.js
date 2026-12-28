/* Permissões do operador e relatório de fecho do dia */
const SEM_PERM = '<p class="mu">Não tem permissão para aceder a esta área. Peça ao Gerente.</p>';

/* ---------- Ecrãs protegidos ---------- */
function guardaV(nome, ok, titulo) {
  const o = V[nome]; if (!o) return;
  V[nome] = (...a) => ok(...a) ? o(...a) : [titulo, SEM_PERM];
}
guardaV('cobrancas', () => pode('v_cobrancas'), 'Cobranças');
guardaV('produtos', () => pode('v_produtos'), 'Produtos');
guardaV('documentos', () => gerente() || pode('i_tabelas') || pode('i_plano'), 'Tabelas e requisitos');
guardaV('copia', () => pode('copia'), 'Cópia de segurança');
guardaV('auditoria', () => gerente() || veLanc(), 'Os meus lançamentos');
guardaV('lancamentos', () => veLanc(), 'Lançamentos');
guardaV('pedido', id => pode(id ? 'g_editar_ped' : 'f_pedidos'), 'Pedido');
guardaV('pagar', () => pode('f_pagamentos'), 'Pagamento');
guardaV('notificar', () => pode('f_notificar'), 'Notificar');
guardaV('editar', t => t === 'produtos' || pode('f_clientes'), 'Editar');

/* relatório permitido? */
const PERM_REL = { recibo: 'i_recibo', comprovativo: 'i_recibo', plano: 'i_plano', extracto: 'i_plano', valores: 'i_tabelas', comissoes: 'i_tabelas', requisitosEmpresa: 'i_tabelas', fecho: 'i_fecho', conta: 'v_saldo' };
const okRel = k => gerente() || (k === 'fichaEmpresa' ? false : pode(PERM_REL[k] || 'v_relatorios'));
function guardaA(nome, ok, msg) {
  const o = A[nome]; if (!o) return;
  A[nome] = (...a) => { if (!ok(...a)) throw new Error(msg || 'Não tem permissão para esta acção.'); return o(...a); };
}
guardaA('rel', k => okRel(k), 'Não tem permissão para imprimir este documento.');
guardaA('relx', k => okRel(k) && pode('e_excel'), 'Não tem permissão para exportar para Excel.');
guardaA('excelTudo', () => gerente(), 'Apenas o gerente exporta toda a base de dados.');
guardaA('copiar', () => pode('copia'), 'Não tem permissão para a cópia de segurança.');
guardaA('termoPedido', () => pode('i_termo'), 'Não tem permissão para imprimir o termo.');
guardaA('termoCliente', () => pode('i_termo'), 'Não tem permissão para imprimir o termo.');
guardaA('termo', () => pode('i_termo'), 'Não tem permissão para imprimir o termo.');
const PERM_DOSSIE = ['i_termo', 'i_requisitos', 'i_recibo', 'i_plano'];
guardaA('dossieEmp', () => gerente() || PERM_DOSSIE.every(pode), 'O dossiê reúne termo, requisitos, plano e recibos: precisa de permissão para imprimir todos eles.');
guardaA('dossieCliente', () => gerente() || PERM_DOSSIE.every(pode), 'O dossiê reúne termo, requisitos, plano e recibos: precisa de permissão para imprimir todos eles.');
guardaA('reqCredito', () => pode('i_requisitos'), 'Não tem permissão para imprimir os requisitos.');
guardaA('estornar', () => pode('g_reembolsar'), 'Não tem permissão para reembolsar pagamentos.');
guardaA('relTodos', () => pode('v_relatorios'), 'Não tem permissão.');
A.relTodos = () => imprimir(htmlLote(Object.keys(REL).filter(k => !REL[k].esp && okRel(k))), 'relatorios');
A.permMarcar = v => document.querySelectorAll('.perms input[type=checkbox]').forEach(c => { c.checked = v === '1'; });
document.addEventListener('change', ev => {
  if (ev.target.name === 'perfil') document.querySelector('.perms')?.toggleAttribute('hidden', ehGer(ev.target.value));
});

/* ---------- Menu Mais ---------- */
V.mais = () => {
  const i = (h, r) => `<a class="card" href="#/${h}">${r}</a>`;
  return ['Mais',
    (pode('v_relatorios') || pode('i_fecho') ? i('relatorios', '📄 Relatórios (PDF e Excel)') : '') +
    (pode('i_tabelas') ? i('documentos', '🖨️ Tabelas e requisitos (para imprimir)') : '') +
    (pode('v_cobrancas') ? i('cobrancas', '☎️ Cobranças') : '') +
    (pode('v_produtos') ? i('produtos', '🏷️ Produtos de empréstimo') : '') +
    i('nuvem', '☁️ Sincronização entre telefones') +
    (gerente() ? i('empresa', '🏢 Dados da empresa') + i('utilizadores', '👥 Utilizadores') : '') +
    i('configuracoes', '⚙️ Configurações') +
    (gerente() ? i('auditoria', '🕑 Auditoria') + i('lixeira', '🗑️ Reciclagem e recuperação') : veLanc() ? i('lancamentos', '🕑 Os meus lançamentos') : '') +
    i('perfil', '🖼️ O meu perfil e foto') +
    '<button class="btn s full" data-a="manual">📘 Manual de Utilizador (PDF, para imprimir)</button>' +
    '<button class="btn s full" data-a="manualWord">✏️ Manual de Utilizador (Word, editável)</button>' +
    (pode('copia') ? i('copia', '💾 Cópia de segurança') : '') +
    (gerente() ? '<button class="btn s full" data-a="novoCodigo">🔑 Novo código de recuperação</button>' : '') +
    `<button class="btn d full" data-a="sair">Sair (${esc(user.nome)} · ${esc(user.perfil)})</button>`];
};

/* ---------- Esconde botões sem permissão (as acções também são bloqueadas acima) ---------- */
function aplicarPermissoes() {
  if (!user || gerente()) return;
  const rm = s => document.querySelectorAll(s).forEach(e => e.remove());
  if (!pode('f_clientes')) rm('main a.btn[href^="#/editar/"]:not([href^="#/editar/produtos"])');
  if (!pode('f_pedidos')) rm('main a.btn[href="#/pedido"], main a.btn[href^="#/pedido//"]');
  if (!pode('g_editar_ped')) rm('main a.btn[href^="#/pedido/"]:not([href^="#/pedido//"])');
  if (!pode('f_pagamentos')) rm('main a.btn[href^="#/pagar"]');
  if (!pode('f_notificar')) rm('main a.btn[href^="#/notificar"]');
  if (!pode('i_termo')) rm('main button[data-a="termoPedido"], main button[data-a="termoCliente"], main button[data-a="termo"]');
  if (!pode('i_requisitos')) rm('main button[data-a="reqCredito"]');
  if (!pode('i_plano')) rm('main button[data-id="plano"], main button[data-id="extracto"]');
  if (!pode('i_recibo')) { rm('main button[data-id="recibo"]'); rm('main button[data-id="comprovativo"]'); }
  if (!pode('e_excel')) rm('main button[data-a="relx"]');
}
const desenharBase = desenhar;
desenhar = function () { desenharBase(); aplicarPermissoes(); };

/* ---------- Relatório de fecho do dia ---------- */
const diaLocal = ts => { const d = new Date(ts); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
/* quem criou cada registo: pelo carimbo gravado no próprio registo; nos antigos, pela auditoria */
function mapaCriacao(tab) {
  const m = new Map();
  for (const a of todos('auditoria')) {
    if (a.tabela === tab && a.accao === 'criou' && !m.has(a.registo_id)) m.set(a.registo_id, { quem: a.quem_id || todos('utilizadores').find(u => u.nome === a.quem)?.id, quando: a.quando });
  }
  return m;
}
const autoriaDe = (r, mapa) => r.criado_por ? { quem: r.criado_por, quando: r.criado_em } : mapa.get(r.id);

function fechoDoDia() {
  const dia = $('#dfecho')?.value || hoje();
  const escolha = gerente() ? ($('#ofecho')?.value || user.id) : user.id;
  const todosOps = escolha === 'todos', op = todosOps ? null : um(escolha);
  const nomeOp = todosOps ? 'Todos os operadores (consolidado)' : (op?.nome || user.nome);
  const meu = a => a && a.quando && diaLocal(a.quando) === dia && (todosOps || a.quem === escolha);

  const pagsDia = todos('pagamentos').filter(p => p.data === dia && (todosOps || p.utilizador_id === escolha));
  const pags = pagsDia.filter(p => !p.estornado).sort((x, y) => (x.criado || 0) - (y.criado || 0));
  const estornos = pagsDia.filter(p => p.estornado);
  const mc = mapaCriacao('clientes'), mp = mapaCriacao('pedidos');
  const clientesNovos = todos('clientes').filter(c => meu(autoriaDe(c, mc)));
  const pedidos = todos('pedidos').filter(p => meu(autoriaDe(p, mp)));

  const total = L.r2(pags.reduce((t, p) => t + p.valor, 0));
  const meios = new Map([['Numerário', [0, 0]], ['Transferência', [0, 0]], ['TPA', [0, 0]]]);
  for (const p of pags) { const m = meios.get(p.meio) || [0, 0]; m[0]++; m[1] = L.r2(m[1] + p.valor); meios.set(p.meio, m); }
  const numerario = L.r2([...meios].filter(([k]) => /numer|dinheiro/i.test(k)).reduce((t, [, v]) => t + v[1], 0));
  const valorPedidos = L.r2(pedidos.reduce((t, p) => t + (p.valor || 0), 0));
  const valorEstornos = L.r2(estornos.reduce((t, p) => t + p.valor, 0));

  let contexto = '—';
  if (dia === hoje()) {
    const cart = carteira(), venc = cart.flatMap(({ s }) => s.linhas.filter(l => l.vencimento === dia && l.saldo > 0));
    const vencido = L.r2(cart.filter(x => x.s.estado !== 'liquidado').reduce((t, x) => t + (x.s.vencido || 0), 0));
    contexto = `${venc.length} a vencer hoje (${kz(L.r2(venc.reduce((t, l) => t + l.saldo, 0)))}) · vencido total ${kz(vencido)}`;
  }

  const detalhe = pags.map(p => {
    const e = um(p.emprestimo_id);
    return [p.recibo, e ? clienteNome(e.cliente_id) : '', e?.numero || '', p.meio, um(p.utilizador_id)?.nome || '', p.valor];
  });
  const MAX = todosOps ? 11 : 13;
  const vis = detalhe.slice(0, MAX), resto = detalhe.length - vis.length;
  const ncol = todosOps ? 6 : 5;
  const linhaDet = l => `<tr><td class="c">${esc(l[0])}</td><td class="l nome">${esc(abreviar(l[1]))}</td><td class="c">${esc(l[2])}</td><td class="c">${esc(l[3])}</td>${todosOps ? `<td class="l nome">${esc(abreviar(l[4]))}</td>` : ''}<td class="n">${kz(l[5])}</td></tr>`;
  const tabDet = `<table class="fd"><thead><tr><th>Recibo</th><th>Cliente</th><th>Contrato</th><th>Meio</th>${todosOps ? '<th>Operador</th>' : ''}<th>Valor</th></tr></thead><tbody>${vis.map(linhaDet).join('') || `<tr><td colspan="${ncol}" class="c">Sem recebimentos neste dia.</td></tr>`}${resto > 0 ? `<tr><td colspan="${ncol}" class="c">… e mais ${resto} recebimento(s), já incluídos nos totais (detalhe completo no Excel).</td></tr>` : ''}<tr class="tt"><th colspan="${ncol - 1}" class="n">TOTAL RECEBIDO</th><th class="n">${kz(total)}</th></tr></tbody></table>`;

  const meiosHtml = [...meios].map(([k, v]) => `<tr><td class="l">${esc(k)}</td><td class="c">${v[0]}</td><td class="n">${kz(v[1])}</td></tr>`).join('');
  const comprov = L.r2(total - numerario);

  const html = `<div class="fecho">
<h1 class="dt">RELATÓRIO DE FECHO DO DIA</h1>
<table class="fg"><tr><td><b>Data:</b> ${dt(dia)}</td><td><b>Operador:</b> ${esc(nomeOp)}</td><td><b>Emitido em:</b> ${esc(dh(Date.now()))}</td></tr></table>
<h2 class="dh">RESUMO DA PRODUÇÃO</h2>
<table class="fr"><tbody>
<tr><td class="l">Recebimentos efectuados</td><td class="n">${pags.length}</td><td class="l">Total recebido</td><td class="n">${kz(total)}</td></tr>
<tr><td class="l">Clientes novos cadastrados</td><td class="n">${clientesNovos.length}</td><td class="l">Pedidos de empréstimo registados</td><td class="n">${pedidos.length} · ${kz(valorPedidos)}</td></tr>
<tr><td class="l">Estornos do dia</td><td class="n">${estornos.length}${estornos.length ? ' · ' + kz(valorEstornos) : ''}</td><td class="l">Carteira (hoje)</td><td class="n">${esc(contexto)}</td></tr>
</tbody></table>
<h2 class="dh">RECEBIMENTOS POR MEIO DE PAGAMENTO</h2>
<table class="fm"><thead><tr><th>Meio</th><th>N.º</th><th>Valor</th></tr></thead><tbody>${meiosHtml}</tbody></table>
<h2 class="dh">DETALHE DOS RECEBIMENTOS</h2>
${tabDet}
<h2 class="dh">CONFERÊNCIA DE CAIXA</h2>
<table class="fc"><thead><tr><th></th><th>Segundo o sistema</th><th>Conferido / entregue</th><th>Diferença</th></tr></thead><tbody>
<tr><td class="l">Numerário a entregar</td><td class="n">${kz(numerario)}</td><td></td><td></td></tr>
<tr><td class="l">Transferências e TPA (comprovativos)</td><td class="n">${kz(comprov)}</td><td></td><td></td></tr>
</tbody></table>
<div class="obsf"><b>Observações:</b></div>
</div>`;

  return {
    html, sub: `Fecho de ${dt(dia)} · ${nomeOp}`,
    assinam: [[todosOps ? 'Elaborado por' : funcao(op || user), todosOps ? user.nome : (op?.nome || user.nome)], [oGerente(gerenteDoc()), '']],
    cab: ['Recibo', 'Cliente', 'Contrato', 'Meio', 'Operador', 'Valor'], linhas: detalhe
  };
}
REL.fecho = { t: 'Relatório de fecho do dia', esp: 1, f: fechoDoDia };

/* ---------- Ecrã Relatórios (com fecho do dia e permissões) ---------- */
V.relatorios = () => {
  const veRel = pode('v_relatorios'), veFecho = pode('i_fecho');
  if (!veRel && !veFecho) return ['Relatórios', SEM_PERM];
  const ini = hoje().slice(0, 8) + '01', excel = pode('e_excel');
  let h = '';
  if (veFecho) {
    const outros = todos('utilizadores').filter(u => u.estado === 'activo' && u.id !== user.id).sort((a, b) => a.nome.localeCompare(b.nome));
    h += `<div class="card"><b>🧾 Relatório de fecho do dia</b><div class="mu">Produção do dia: recebimentos, clientes novos, pedidos registados e conferência de caixa. Sai numa única página, com a assinatura do operador.</div>
      <label>Dia</label><input type="date" id="dfecho" value="${hoje()}">
      ${gerente() ? `<label>Operador</label><select id="ofecho"><option value="${esc(user.id)}">Eu (${esc(user.nome)})</option>${outros.map(u => `<option value="${esc(u.id)}">${esc(u.nome)} · ${esc(u.perfil)}</option>`).join('')}<option value="todos">Todos (consolidado)</option></select>` : ''}
      <div style="margin-top:8px"><button class="btn" data-a="rel" data-id="fecho">PDF</button>${excel ? '<button class="btn s" data-a="relx" data-id="fecho">Excel</button>' : ''}</div></div>`;
  }
  if (veRel) {
    h += `<label>De</label><input type="date" id="de" value="${ini}"><label>Até</label><input type="date" id="ate" value="${hoje()}">
    <div class="card"><b>Vários PDF de uma só vez</b><div class="mu">Marque os relatórios e toque em "Exportar marcados". Saem todos no mesmo PDF, cada um numa página nova. Também pode exportar um de cada vez.</div>
      <div style="margin-top:8px"><button class="btn" data-a="relSel">Exportar marcados</button><button class="btn s" data-a="relTodos">Exportar todos</button><button class="btn s" data-a="relMarcar" data-id="1">Marcar todos</button><button class="btn s" data-a="relMarcar" data-id="0">Limpar</button></div></div>
    ${Object.entries(REL).filter(([k, r]) => !r.esp && okRel(k)).map(([k, r]) => `<div class="card"><label class="chk"><input type="checkbox" class="rsel" value="${k}"> <b>${esc(r.t)}</b></label><div style="margin-top:8px">${k === 'conta' ? '<a class="btn" href="#/extractoconta">Ver</a>' : ''}<button class="btn" data-a="rel" data-id="${k}">PDF</button>${r.doc || !excel ? '' : `<button class="btn s" data-a="relx" data-id="${k}">Excel</button>`}</div></div>`).join('')}
    ${gerente() ? '<button class="btn full" data-a="excelTudo">Exportar toda a base de dados para Excel</button>' : ''}`;
  }
  return ['Relatórios', h];
};

guardaA('imprimirPlanoCliente', () => gerente() || pode('i_plano'), 'O Gerente deve autorizar a impressão do plano de pagamento.');

/* Manual de Utilizador incluído na app (funciona sem internet) */
A.manual = async () => {
  const r = await fetch('manual.pdf'), dados = r.ok ? await r.arrayBuffer() : null;
  if (!dados?.byteLength) throw new Error('Não foi possível abrir o manual.');
  descarregar('Manual de Utilizador AmaJor.pdf', dados, 'application/pdf');
};
A.manualWord = async () => {
  const r = await fetch('manual.docx'), dados = r.ok ? await r.arrayBuffer() : null;
  if (!dados?.byteLength) throw new Error('Não foi possível abrir o manual.');
  descarregar('Manual de Utilizador AmaJor.docx', dados, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
};
