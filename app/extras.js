'use strict';
/* Funcionalidades acrescentadas (carregado depois de app.js) */

/* ---------- Auxiliares usados por app.js ---------- */
const clienteActivo = c => !c.estado || c.estado === 'activo';
const rotEstado = c => { const e = c.estado === 'bloqueado' ? 'suspenso' : c.estado; return (ESTADOS_CLIENTE.find(x => x[0] === e) || [0, e || 'Activo'])[1]; };
const msgClienteInactivo = c => c.estado === 'pendente' ? 'Cliente "Pendente": antes do desembolso, receba os documentos na empresa e active o cliente na ficha dele.' : `O cliente está "${rotEstado(c)}": só clientes com Estado "Activo" podem pedir crédito. Peça ao Gerente para actualizar o Estado do Cliente.`;
function moradaCliente(c) {
  const loc = c.municipio || c.municipio_outro;
  if (!(c.provincia || loc || c.rua || c.bairro || c.casa)) return c.morada || '';
  return [c.rua, c.casa && 'n.º ' + c.casa, c.bairro && 'Bairro ' + c.bairro, loc, c.provincia && 'Província de ' + c.provincia, 'Angola'].filter(Boolean).join(', ');
}
const lerLocal = (k, def = '') => { try { return localStorage.getItem(k) ?? def; } catch { return def; } };
const gravarLocal = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sem armazenamento */ } };
const notifAuto = () => lerLocal('notifAuto', '1') !== '0';
const fmtNum = v => { const [i, d] = Number(v).toFixed(2).split('.'); return i.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + d; };

/* ---------- Entrada: bloqueio, ajuda e impressão digital ---------- */
const msgBloqueio = u => ehGer(u?.perfil)
  ? `Acesso bloqueado após ${MAX_TENT} tentativas incorrectas. Toque em "Esqueceu a palavra-passe?" para a recuperar.`
  : `Acesso bloqueado após ${MAX_TENT} tentativas incorrectas. Consulte o Gerente para recuperar a palavra-passe: ele define uma nova em Mais › Utilizadores.`;
function avisoEntrada() { const a = avisoLogin; avisoLogin = ''; return a ? `<div class="card aviso">⛔ ${esc(a)}</div>` : ''; }
const bioUid = () => lerLocal('bio');
const bioActiva = () => { const u = bioUid() && um(bioUid()); return !!u && !u.apagado && u.estado === 'activo'; };
const temBiometria = () => !!(window.Android && typeof Android.biometria === 'function');
function ajudaEntrada() {
  return `<details class="lg-esq"><summary>Esqueceu a palavra-passe?</summary><div class="mu">• Operador: consulte o Gerente. Ele define uma nova palavra-passe em Mais › Utilizadores.<br>• Gerente: use o código de recuperação que anotou ao criar a conta.</div><button type="button" class="btn s full" data-a="recuperar">Recuperar com o código (gerente)</button></details>`;
}
let bioAuto = true; /* pede a impressão digital uma vez, ao abrir a aplicação */
function arrancarBiometria() {
  if (!bioAuto) return; bioAuto = false;
  if (temBiometria() && bioActiva() && !user) setTimeout(() => { if (!user) Android.biometria('entrar'); }, 400);
}
function utilizadorDaSessao() {
  if (temBiometria() && bioActiva()) return null; /* com desbloqueio biométrico activo, pede-a sempre ao abrir */
  const u = um(sessionStorage.getItem('uid'));
  return u && !u.apagado && u.estado === 'activo' ? u : null;
}
window.aoBiometria = (modo, ok, msg) => {
  if (modo === 'entrar') {
    if (!ok) return toast('Rosto ou impressão digital não confirmados. Entre com a palavra-passe.');
    const u = um(bioUid());
    if (!u || u.apagado || u.estado !== 'activo') return toast('Este utilizador já não está activo. Entre com a palavra-passe.');
    tentLimpar(u.login); entrar(u);
  } else if (modo === 'activar') {
    if (!ok) return toast('Não foi possível activar: ' + (msg || 'cancelado') + '. Confirme que há um rosto ou impressão digital registado no telefone.');
    gravarLocal('bio', user.id); toast('Desbloqueio biométrico activado neste telefone.'); desenhar();
  }
};

/* ---------- Saldo da conta ---------- */
function saldoConta() {
  const mov = todos('caixa'), soma = t => L.r2(mov.filter(m => m.tipo === t).reduce((a, m) => a + m.valor, 0));
  const base = soma('inicial'), adic = soma('adicao'), subt = soma('subtracao'), inicial = L.r2(base + adic - subt);
  const recebido = L.r2(todos('pagamentos').filter(p => !p.estornado).reduce((t, p) => t + p.valor, 0));
  const entregue = L.r2(todos('emprestimos').reduce((t, e) => t + e.capital - (e.comissao_valor || 0), 0));
  return { definido: mov.some(m => m.tipo === 'inicial'), base, adic, subt, inicial, recebido, entregue, actual: L.r2(inicial + recebido - entregue) };
}
const inicioOriginal = V.inicio;
V.inicio = () => {
  const [t, h] = inicioOriginal();
  if (!pode('v_saldo')) return [t, h];
  const s = saldoConta();
  const ini = `<span class="mu">Saldo Inicial da Conta</span><b>${s.definido || s.adic || s.subt ? kz(s.inicial) : 'Não definido'}</b>`;
  return [t, `<div class="kpis">${gerente() ? `<a class="kpi" href="#/configuracoes">${ini}</a>` : `<div class="kpi">${ini}</div>`}
    <a class="kpi" href="#/extractoconta"><span class="mu">Saldo Actual da Conta</span><b style="${s.actual < 0 ? 'color:var(--er)' : ''}">${kz(s.actual)}</b><span class="mu">recebido ${kz(s.recebido)} · entregue ${kz(s.entregue)} · toque para ver o extracto</span></a></div>` + h];
};

/* ---------- Extracto de movimento da conta (a conta do Início) ---------- */
function dadosConta() {
  const [a, b] = periodo(), mv = [], SEM = '0000-00-00';
  const tipos = { inicial: ['Saldo inicial da conta', 0], adicao: ['Adição ao saldo (entrada)', 1], subtracao: ['Subtracção ao saldo (retirada)', 3] };
  for (const c of todos('caixa')) { const [d, o] = tipos[c.tipo] || [c.tipo, 1], sai = c.tipo === 'subtracao'; mv.push({ d: c.data || SEM, o, k: c.criado || 0, doc: '', desc: d + (c.motivo && c.tipo !== 'inicial' ? ' — ' + c.motivo : ''), ent: sai ? 0 : c.valor, sai: sai ? c.valor : 0 }); }
  for (const p of todos('pagamentos').filter(p => !p.estornado)) { const e = um(p.emprestimo_id); mv.push({ d: p.data || SEM, o: 2, k: p.criado || 0, doc: p.recibo || '', desc: `Recebimento · ${e?.numero || ''} · ${abreviar(clienteNome(e?.cliente_id))}`, ent: p.valor, sai: 0 }); }
  for (const e of todos('emprestimos')) {
    const nome = abreviar(clienteNome(e.cliente_id));
    mv.push({ d: e.desembolso || SEM, o: 4, k: e.criado || 0, doc: e.numero || '', desc: `Desembolso · ${e.numero || ''} · ${nome} (valor aprovado)`, ent: 0, sai: e.capital });
    if (e.comissao_valor) mv.push({ d: e.desembolso || SEM, o: 5, k: e.criado || 0, doc: e.numero || '', desc: `Comissão de serviço · ${e.numero || ''} · ${nome} (${pct(e.comissao_pct || 0)} do valor solicitado)`, ent: e.comissao_valor, sai: 0 });
  }
  mv.sort((x, y) => x.d.localeCompare(y.d) || x.o - y.o || x.k - y.k);
  let saldo = 0, abertura = 0, ent = 0, sai = 0; const linhas = [];
  for (const m of mv) {
    if (m.d < a) { saldo = L.r2(saldo + m.ent - m.sai); abertura = saldo; continue; }
    if (m.d > b) continue;
    if (!linhas.length && a !== '0000') linhas.push(['', '', 'Saldo anterior ao período', '', '', abertura]);
    saldo = L.r2(saldo + m.ent - m.sai); ent = L.r2(ent + m.ent); sai = L.r2(sai + m.sai);
    linhas.push([m.d.startsWith('0000') ? '' : dt(m.d), m.doc, m.desc, m.ent || '', m.sai || '', saldo]);
  }
  if (!linhas.length && a !== '0000') linhas.push(['', '', 'Saldo anterior ao período', '', '', abertura]);
  linhas.push(['', '', 'TOTAIS E SALDO FINAL', ent, sai, saldo]);
  return { a, b, abertura, ent, sai, final: saldo, linhas };
}
REL.conta = { t: 'Extracto de movimento da conta', f: () => { const x = dadosConta(); return { sub: `${x.a === '0000' ? 'Desde o início' : dt(x.a)} a ${dt(x.b)}`, cab: ['Data', 'Documento', 'Descrição', 'Entrada', 'Saída', 'Saldo'], linhas: x.linhas, semTotal: true }; } };
const tabelaConta = () => {
  const x = dadosConta(), ex = pode('e_excel');
  return `<div class="kpis"><div class="kpi"><span class="mu">Saldo anterior</span><b>${kz(x.abertura)}</b></div><div class="kpi"><span class="mu">Entradas</span><b>${kz(x.ent)}</b></div><div class="kpi"><span class="mu">Saídas</span><b>${kz(x.sai)}</b></div><div class="kpi"><span class="mu">Saldo final</span><b style="${x.final < 0 ? 'color:var(--er)' : ''}">${kz(x.final)}</b></div></div>
  <div class="tw"><table><tr><th>Data</th><th>Documento</th><th>Descrição</th><th class="n">Entrada</th><th class="n">Saída</th><th class="n">Saldo</th></tr>${x.linhas.map((l, i) => `<tr${i === x.linhas.length - 1 ? ' style="font-weight:700"' : ''}><td>${esc(l[0])}</td><td>${esc(l[1])}</td><td>${esc(l[2])}</td><td class="n">${l[3] === '' ? '' : kz(l[3])}</td><td class="n">${l[4] === '' ? '' : kz(l[4])}</td><td class="n">${kz(l[5])}</td></tr>`).join('')}</table></div>
  <div style="margin-top:10px"><button class="btn" data-a="rel" data-id="conta">Imprimir / PDF</button>${ex ? '<button class="btn s" data-a="relx" data-id="conta">Excel</button>' : ''}</div>`;
};
V.extractoconta = () => {
  if (!pode('v_saldo')) return ['Extracto da conta', '<p class="mu">Não tem permissão para ver o saldo da conta.</p>'];
  return ['Extracto da conta', `<div id="cxper"><label>De</label><input type="date" id="de" value=""><label>Até</label><input type="date" id="ate" value="${hoje()}"></div>
    <p class="mu">Movimento da conta mostrada no Início: saldo inicial, adições e retiradas, recebimentos de clientes e desembolsos. Deixe "De" vazio para ver desde o início.</p><div id="cxtab">${tabelaConta()}</div>`];
};
document.addEventListener('change', ev => { if (ev.target.closest('#cxper') && $('#cxtab')) $('#cxtab').innerHTML = tabelaConta(); });

/* ---------- Configurações ---------- */
const dtTipoCaixa = { inicial: 'Saldo inicial definido', adicao: 'Adição (entrada)', subtracao: 'Subtracção (retirada)' };
V.configuracoes = () => {
  const t = temaPref(), android = temBiometria();
  const sel = (id, ops, v) => `<select id="${id}">${optHtml(ops, v)}</select>`;
  let h = `<h2>Aparência</h2><div class="card"><label>Modo</label>${sel('tema', [['auto', 'Automático (segue o telefone)'], ['claro', 'Claro'], ['escuro', 'Escuro']], t)}</div>
    <h2>Segurança</h2><div class="card">${android
      ? (bioActiva() ? `<div class="row"><b>Rosto ou impressão digital</b>${tag('activo')}</div><div class="mu">Activada neste telefone (para ${esc(um(bioUid())?.nome || '')}). Ao abrir a aplicação, é pedido o rosto ou a impressão digital em vez da palavra-passe.</div><button class="btn d full" data-a="bioDesactivar">Desactivar desbloqueio biométrico</button>`
        : `<b>Rosto ou impressão digital</b><div class="mu">Entre sem escrever a palavra-passe. Precisa de um rosto ou impressão digital registado nas definições do telefone; o rosto só aparece se o telefone o permitir a outras aplicações.</div><button class="btn full" data-a="bioActivar">Activar rosto ou impressão digital</button>`)
      : '<div class="mu">O desbloqueio por rosto ou impressão digital está disponível na aplicação Android (APK).</div>'}
      <div class="mu" style="margin-top:8px">Palavra-passe: ${MAX_TENT} tentativas; depois o acesso fica bloqueado neste telefone e é preciso consultar o Gerente.</div></div>
    <h2>Notificações</h2><div class="card"><label>Propor o envio de notificação ao cliente depois de cada serviço</label>${sel('notifAutoSel', [['1', 'Sim'], ['0', 'Não']], notifAuto() ? '1' : '0')}<div class="mu">As notificações abrem o SMS, o WhatsApp ou o e-mail do telefone com a mensagem pronta: basta tocar em enviar.</div></div>`;
  if (!gerente()) return ['Configurações', h + '<p class="mu">O saldo inicial da conta só pode ser configurado pelo Gerente.</p>'];
  const s = saldoConta(), movs = todos('caixa').sort((a, b) => (b.data || '').localeCompare(a.data || '') || 0);
  h += `<h2>Saldo inicial da conta (só Gerente)</h2><div class="card">
    <div class="row"><span class="mu">Saldo inicial definido</span><span>${s.definido ? kz(s.base) : 'Não definido'}</span></div>
    <div class="row"><span class="mu">+ Adições</span><span>${kz(s.adic)}</span></div><div class="row"><span class="mu">− Subtracções</span><span>${kz(s.subt)}</span></div>
    <div class="row"><b>Saldo Inicial da Conta</b><b>${kz(s.inicial)}</b></div>
    <div class="row"><span class="mu">+ Recebido de clientes</span><span>${kz(s.recebido)}</span></div><div class="row"><span class="mu">− Entregue em créditos (líquido de comissão)</span><span>${kz(s.entregue)}</span></div>
    <div class="row"><b>Saldo Actual da Conta</b><b style="${s.actual < 0 ? 'color:var(--er)' : ''}">${kz(s.actual)}</b></div></div>
    <h2>Definir o saldo inicial</h2>` + form([F('valor', 'Saldo inicial (Kz)', 'number', { req: 1, dica: 'Valor com que a conta da empresa começa.' })], { valor: s.definido ? s.base : '' }, s.definido ? 'Substituir saldo inicial' : 'Definir saldo inicial', async d => {
    if (s.definido && !confirm(`Já existe um saldo inicial de ${kz(s.base)}. Substituir por ${kz(d.valor)}?`)) return;
    await guardar('caixa', { ...(um('caixa-inicial') || {}), apagado: false, id: 'caixa-inicial', tipo: 'inicial', valor: L.r2(d.valor), data: hoje(), motivo: 'Saldo inicial', utilizador_id: user.id }, 'definiu o saldo inicial', kz(d.valor));
    toast('Saldo inicial guardado'); desenhar();
  }, 'f1') + `<h2>Adicionar ou subtrair ao saldo inicial</h2><p class="mu">Adicionar: entrada de dinheiro na empresa. Subtrair: retirada para devolver um valor tomado por empréstimo para a empresa.</p>` + form([
    F('tipo', 'Operação', 'select', { o: [['adicao', 'Adicionar (entrada)'], ['subtracao', 'Subtrair (retirada para devolução de empréstimo)']] }),
    F('valor', 'Valor (Kz)', 'number', { req: 1, valida: v => v > 0 ? '' : 'Indique um valor maior que 0.' }), F('data', 'Data', 'date', { def: hoje, req: 1, valida: v => v > hoje() ? 'A data não pode ser futura.' : '' }),
    F('motivo', 'Motivo', 'textarea', { req: 1, dica: 'Ex.: devolução do empréstimo tomado ao Sr. X; entrada de capital.' })], {}, 'Registar operação', async d => {
    if (!confirm(`${d.tipo === 'adicao' ? 'Adicionar' : 'Subtrair'} ${kz(d.valor)} ao saldo inicial?`)) return;
    await guardar('caixa', { tipo: d.tipo, valor: L.r2(d.valor), data: d.data, motivo: d.motivo, utilizador_id: user.id }, d.tipo === 'adicao' ? 'adicionou ao saldo inicial' : 'subtraiu do saldo inicial', kz(d.valor));
    toast('Operação registada'); desenhar();
  }, 'f2') + `<h2>Registos de saldo (movimentos)</h2>` + (movs.length ? `<div class="card"><label class="sel"><input type="checkbox" id="selTudoMov" data-a="selTudoMov"> <b>Seleccionar tudo</b></label><button class="btn d full" data-a="excluirMovSel">Excluir seleccionados</button><div class="mu">Os registos excluídos vão para a Reciclagem e deixam de contar no saldo.</div></div>` : '') + (movs.map(m => `<div class="card"><div class="row"><label class="sel"><input type="checkbox" class="selMov" value="${esc(m.id)}"></label><b style="flex:1">${esc(dtTipoCaixa[m.tipo] || m.tipo)}</b><b>${m.tipo === 'subtracao' ? '−' : '+'} ${kz(m.valor)}</b></div><div class="mu">${dt(m.data)} · ${esc(um(m.utilizador_id)?.nome || '')}${m.motivo ? ' · ' + esc(m.motivo) : ''}</div></div>`).join('') || '<p class="mu">Sem movimentos.</p>');
  return ['Configurações', h];
};
Object.assign(A, {
  bioEntrar: () => !temBiometria() ? toast('O desbloqueio por rosto ou impressão digital só funciona na aplicação Android.') : bioActiva() ? Android.biometria('entrar') : toast('Ainda não activou o desbloqueio por rosto ou impressão digital. Entre com a palavra-passe e active-a em Mais › Configurações.'),
  verSenha(id, x, b) { const o = document.querySelector('.olho'), i = o?.parentElement.querySelector('input'); if (!i) return; const ver = i.type === 'password'; i.type = ver ? 'text' : 'password'; o.innerHTML = ver ? IC.olhoOn : IC.olhoOff; },
  defLogin() {
    if (document.getElementById('dl')) return;
    const el = document.createElement('div'); el.id = 'dl'; el.className = 'lg-dl';
    el.innerHTML = `<div class="cx"><h2 style="margin-top:0">Definições</h2><label>Aparência</label><select id="tema">${[['auto', 'Automático (segue o telefone)'], ['claro', 'Claro'], ['escuro', 'Escuro']].map(([v, t]) => `<option value="${v}" ${temaPref() === v ? 'selected' : ''}>${t}</option>`).join('')}</select><button type="button" class="btn s full" data-a="dlNuvem" style="margin-top:14px">Ligar a uma empresa existente</button><button type="button" class="btn full" data-a="dlFechar">Fechar</button></div>`;
    document.body.appendChild(el);
  },
  dlFechar: () => document.getElementById('dl')?.remove(),
  dlNuvem() { document.getElementById('dl')?.remove(); ecraEntrada('nuvem'); },
  bioActivar: () => temBiometria() ? Android.biometria('activar') : toast('O desbloqueio por rosto ou impressão digital só funciona na aplicação Android.'),
  bioDesactivar() { try { localStorage.removeItem('bio'); } catch { /* ignora */ } toast('Desbloqueio biométrico desactivado.'); desenhar(); }
});

/* ---------- Menu "Mais" ---------- */
V.mais = () => {
  const i = (h, r) => `<a class="card" href="#/${h}">${r}</a>`;
  return ['Mais', i('relatorios', '📄 Relatórios (PDF e Excel)') + i('documentos', '🖨️ Tabelas e requisitos (para imprimir)') + i('cobrancas', '☎️ Cobranças') + i('produtos', '🏷️ Produtos de empréstimo') + i('nuvem', '☁️ Sincronização entre telefones') +
    (gerente() ? i('empresa', '🏢 Dados da empresa') + i('utilizadores', '👥 Utilizadores') : '') + i('configuracoes', '⚙️ Configurações') + i('auditoria', '🕑 Auditoria') + i('copia', '💾 Cópia de segurança') +
    (gerente() ? '<button class="btn s full" data-a="novoCodigo">🔑 Novo código de recuperação</button>' : '') + `<button class="btn d full" data-a="sair">Sair (${esc(user.nome)} · ${esc(nomePerfil(user.perfil))})</button>`];
};

/* ---------- Documentos oficiais da empresa (prontos a imprimir) ---------- */
const tabelaDoc = (cab, linhas) => `<table><thead><tr>${cab.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${linhas.map(l => `<tr>${l.map(v => `<td class="c">${v}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
function htmlValores() {
  return `<h1 class="dt">${esc(DOC_VALORES.titulo.toUpperCase())}</h1>` + DOC_VALORES.grupos.map(g =>
    `<h2 class="dh">${esc(g.nome.toUpperCase())}</h2>${g.sub ? `<h2 class="dh">${esc(g.sub.toUpperCase())}</h2>` : ''}` +
    tabelaDoc(['Nº', 'Quantia a receber', 'Quantia global', 'Q. a reembolsar', g.col5, 'Taxa'], g.linhas.map(l => [esc(l[0]), fmtNum(l[1]), fmtNum(l[2]), fmtNum(l[3]), typeof l[4] === 'number' ? fmtNum(l[4]) : esc(l[4]), esc(l[5])]))).join('');
}
REL.valores = { t: 'Tabela de Valores e Taxas', doc: 1, f: () => ({ html: htmlValores() }) };
REL.comissoes = { t: 'Tabela de Comissões e Taxas de Serviço', doc: 1, f: () => ({ html: htmlComissoes(), assinam: [[DOC_COMISSOES.assina[0], DOC_COMISSOES.assina[1]]] }) };
REL.requisitosEmpresa = { t: 'Requisitos para Qualificação do Cliente na Empresa', doc: 1, f: () => ({ html: htmlRequisitosEmpresa() }) };
V.documentos = () => ['Tabelas e requisitos', `<p class="mu">Documentos oficiais da empresa, prontos a imprimir ou guardar em PDF. Toque em "PDF" e escolha "Guardar como PDF" ou uma impressora.</p>` +
  ['valores', 'comissoes', 'requisitosEmpresa'].map(k => `<div class="card"><b>${esc(REL[k].t)}</b><div style="margin-top:8px"><button class="btn" data-a="rel" data-id="${k}">PDF</button></div></div>`).join('') +
  `<div class="card"><b>Requisitos de Qualificação ao Crédito</b><div class="mu">Formam-se sozinhos a partir dos dados do cliente e do pedido. Abra um pedido e toque em "Requisitos PDF".</div><a class="btn s" href="#/pedidos">Ir aos pedidos</a></div>
   <div class="card"><b>Plano de pagamento em PDF</b><div class="mu">Escolha o cliente para imprimir o plano de pagamento correspondente.</div><label>Cliente</label><select id="clientePlanoPdf"><option value="">Seleccione o cliente</option>${todos('clientes').filter(c => carteira().some(x => x.e.cliente_id === c.id)).map(c => `<option value="${esc(c.id)}">${esc(c.nome)}</option>`).join('')}</select><button class="btn full" data-a="imprimirPlanoCliente">Imprimir Plano de Pagamento PDF</button></div>
   <button class="btn full" data-a="relLoteDocs">Exportar as 3 tabelas num só PDF</button>`];

/* ---------- Requisitos de qualificação ao crédito (gerados do cliente e do pedido) ---------- */
function requisitosPedido(p) {
  const c = um(p.cliente_id) || {}, pr = um(p.produto_id) || {}, docs = todos('documentos').filter(d => d.cliente_id === p.cliente_id);
  const tem = t => docs.some(d => d.tipo === t), testemunhaValida = !!(p.testemunha_nome && p.testemunha_nascimento && !vIdade(p.testemunha_nascimento)), primeira = !todos('emprestimos').some(e => e.cliente_id === p.cliente_id);
  const out = [], ok = (g, r, obs = '') => out.push({ g, r, e: 'ok', obs }), falta = (g, r, obs) => out.push({ g, r, e: 'falta', obs }), conf = (g, r, obs) => out.push({ g, r, e: 'conf', obs });
  const check = (g, r, cond, obs, grave = true) => cond ? ok(g, r) : (grave ? falta : conf)(g, r, obs);
  const hojeS = hoje(), proximoAno = `${+hojeS.slice(0, 4) + 1}-01-01`;
  const LIM = p.taxa_esforco ?? 40;
  const G1 = 'Dados do cliente', G2 = 'Dados do pedido', G3 = 'Documentos exigidos pela empresa';
  check(G1, 'Cliente com Estado "Activo"', clienteActivo(c), `Estado actual: ${rotEstado(c)}. Peça ao Gerente para actualizar.`);
  check(G1, 'Maior de 18 anos', !!c.nascimento && vIdade(c.nascimento) === '', c.nascimento ? vIdade(c.nascimento) : 'Indique a data de nascimento do cliente.');
  check(G1, 'BI ou passaporte indicado', !!c.documento, 'Indique o n.º do BI ou passaporte.');
  check(G1, 'Telefone válido', !!c.telefone && telValido(c.telefone), 'Indique um telefone com 9 dígitos.');
  if (c.provincia && (c.municipio || c.municipio_outro) && c.bairro) ok(G1, 'Morada completa (província, município e bairro)');
  else if (c.morada && !c.provincia) conf(G1, 'Morada completa (província, município e bairro)', 'Morada antiga em texto livre: edite o cliente e escolha a província e o município.');
  else falta(G1, 'Morada completa (província, município e bairro)', 'Complete a morada no cadastro do cliente.');
  check(G1, 'Funcionário público ou privado com fonte de renda segura', !!(c.profissao && c.empregador && c.rendimento > 0), 'Indique profissão, entidade empregadora e rendimento mensal.');
  /* pedido */
  const R = 'Valor solicitado não superior ao rendimento mensal';
  if (!(c.rendimento > 0)) falta(G2, R, 'Rendimento mensal do cliente não indicado.');
  else if (p.valor <= c.rendimento) ok(G2, R);
  else if (p.excecao === 'autorizada') ok(G2, R, 'Aprovado pelo Gerente.');
  else conf(G2, R, `Valor acima do rendimento (${kz(c.rendimento)}): aguarda análise e aprovação do Gerente.`);
  const dentro = pr.id && p.valor >= pr.minimo && p.valor <= pr.maximo && Number.isInteger(p.prazo) && p.prazo * (L.PERIODOS[p.periodicidade] || 1) <= pr.prazo_max + 0.01;
  check(G2, 'Valor e prazo dentro dos limites do produto', !!dentro, pr.id ? `Produto ${pr.nome}: ${kz(pr.minimo)} a ${kz(pr.maximo)}, até ${pr.prazo_max} meses.` : 'Produto não encontrado.');
  if (pr.id && c.rendimento > 0) {
    try {
      const sim = L.plano({ capital: p.valor, taxa: p.taxa ?? pr.taxa, n: p.prazo, periodicidade: p.periodicidade, metodo: pr.metodo, tipoJuro: pr.tipo_juro, seguro: pr.seguro, primeiro: L.maisMeses(p.data, 1) });
      const ef = Math.round((sim[0].total / L.PERIODOS[p.periodicidade] + (c.outras_dividas || 0)) / c.rendimento * 100);
      check(G2, `Taxa de esforço até ${LIM}% do rendimento`, ef <= LIM, `Taxa de esforço: ${ef}%.`, false);
    } catch { conf(G2, `Taxa de esforço até ${LIM}% do rendimento`, 'Não foi possível calcular.'); }
  } else conf(G2, `Taxa de esforço até ${LIM}% do rendimento`, 'Indique o rendimento do cliente.');
  check(G2, 'Sem crédito em atraso', !carteira().some(x => x.e.cliente_id === p.cliente_id && x.s.estado === 'em atraso'), 'O cliente tem crédito em atraso.');
  /* documentos exigidos (para clientes novos são obrigatórios; para recorrentes, apenas aviso) */
  const nota = primeira ? '' : ' (cliente com crédito anterior: confirme se precisa de actualização)';
  const docBase = (r, t, obs) => check(G3, r, tem(t), (obs || `Junte o documento "${t}" na ficha do cliente.`) + nota, primeira);
  const doc = (r, t, obs) => { docBase(r, t, obs); out[out.length - 1].tipo = t; };
  doc('Requerimento reconhecido pelo Cartório Notarial', DOC_REQUERIMENTO);
  doc('Cópia colorida do BI', DOC_BI);
  if (!c.documento_validade) falta(G3, 'BI com data de validade em dia', 'Indique a validade do BI no cadastro do cliente.');
  else if (c.documento_validade < hojeS) falta(G3, 'BI com data de validade em dia', `BI caducado em ${dt(c.documento_validade)}.`);
  else if (c.documento_validade < proximoAno) conf(G3, 'BI com data de validade em dia', `Caduca em ${dt(c.documento_validade)}: a empresa pede caducidade no ano seguinte ou depois.`);
  else ok(G3, 'BI com data de validade em dia');
  doc('Cartão multicaixa do banco do salário, com o código', DOC_MULTICAIXA);
  doc('Extracto bancário da conta de 4 meses', DOC_EXTRACTO);
  doc('Garantia: terreno ou artigo de valor igual ou superior ao valor solicitado', DOC_GARANTIA, `Junte o documento "${DOC_GARANTIA}" e confirme que o valor é igual ou superior a ${kz(p.valor)}.`);
  check(G3, 'Testemunha familiar residente, maior de 18 anos', testemunhaValida || tem(DOC_TESTEMUNHA), 'Registo da testemunha completo e maior de 18 anos.');
  if (/^(Casado|União)/.test(c.estado_civil || '')) doc(`${g(c, 'Cônjuge/parceira presente (cliente casado', 'Cônjuge/parceiro presente (cliente casada', 'Cônjuge/parceiro(a) presente (cliente casado(a)')} ou em união de facto)`, DOC_CONJUGE);
  doc('Requerimento e Termo de Responsabilidade e Compromisso de Confissão da dívida (reconhecidos no Cartório)', DOC_TERMO);
  doc('Declaração da Confissão da dívida', DOC_DECLARACAO);
  conf(G3, 'Legalidade dos documentos conferida com os dados do formulário', 'Confirmação manual do operador.');
  const nf = out.filter(x => x.e === 'falta').length, nc = out.filter(x => x.e === 'conf').length;
  return { itens: out, falta: nf, conf: nc, resultado: nf ? `COM PENDÊNCIAS (${nf} em falta)` : nc ? 'QUALIFICADO, sujeito à confirmação dos itens assinalados' : 'QUALIFICADO', primeira };
}
const iconeReq = e => e === 'ok' ? '✔' : e === 'falta' ? '✖' : '⚠';
function destinoReq(p, i) {
  const cid = p.cliente_id, cli = '#/editar/clientes/' + cid;
  if (i.g === 'Dados do cliente') return cli;
  if (i.g === 'Dados do pedido') return /rendimento/.test(i.r) && !((um(cid)?.rendimento || 0) > 0) ? cli : /atraso/.test(i.r) ? '#/cliente/' + cid : '#/pedido/' + p.id;
  if (i.tipo) { const d = todos('documentos').find(z => z.cliente_id === cid && z.tipo === i.tipo); return d ? '#/editar/documentos/' + d.id : `#/editar/documentos//cliente_id=${cid}&tipo=${encodeURIComponent(i.tipo)}`; }
  return /Testemunha/.test(i.r) ? '#/dadostermo/' + p.id : cli;
}
function painelRequisitos(p) {
  const r = requisitosPedido(p); let g = '';
  const linhas = r.itens.map(x => `${x.g !== g ? `<div class="mu" style="margin-top:8px"><b>${esc(g = x.g)}</b></div>` : ''}<a class="req ${x.e}" href="${esc(destinoReq(p, x))}"><span>${iconeReq(x.e)}</span><div>${esc(x.r)}${x.obs ? `<div class="mu">${esc(x.obs)}</div>` : ''}</div><b class="ir">›</b></a>`).join('');
  return `<h2>Requisitos de Qualificação ao Crédito</h2><div class="card"><div class="row"><b>${esc(r.resultado)}</b>${r.falta ? '<span class="tag er">pendências</span>' : '<span class="tag ok">ok</span>'}</div>${linhas}<div class="mu" style="margin-top:8px">Toque num requisito para o preencher ou editar. Formado automaticamente com os dados do cliente e do pedido.${r.primeira ? ' Cliente novo: todos os documentos são exigidos.' : ''}</div></div>`;
}
function htmlRequisitos(p) {
  const x = empresa(), c = um(p.cliente_id) || {}, pr = um(p.produto_id) || {}, r = requisitosPedido(p), li = (k, v) => v ? `<div><b>${k}:</b> ${esc(v)}</div>` : '';
  const ger = gerenteDoc();
  const rot = { ok: 'Cumpre', falta: 'Em falta', conf: 'Confirmar' };
  const dd = (k, v) => v ? `<td><b>${k}:</b> ${esc(v)}</td>` : '<td></td>';
  const cel = [dd('Cliente', tratado(c)), dd(g(c, 'ID do cliente', 'ID da cliente', 'ID do(a) cliente'), c.codigo), dd('BI / Passaporte', c.documento), dd('Telefone', c.telefone), dd('Produto', pr.nome), dd('Valor solicitado', kz(p.valor)), dd('Prestações', `${p.prazo} (${p.periodicidade})`), dd('Data do pedido', dt(p.data)), dd('Estado do pedido', p.estado)];
  const dados = `<table class="dados">${[0, 3, 6].map(n => `<tr>${cel.slice(n, n + 3).join('')}</tr>`).join('')}<tr>${moradaCliente(c) ? `<td colspan="3"><b>Morada:</b> ${esc(moradaCliente(c))}</td>` : ''}</tr></table>`;
  return selar(`<div class="rqdoc">${cabecalhoEmp(x)}<h1 class="dt">Requisitos de Qualificação ao Crédito</h1>
    ${dados}
    <table class="rq"><thead><tr><th>N.º</th><th>Requisito</th><th>Situação</th><th>Observação</th></tr></thead><tbody>${r.itens.map((i, n) => `<tr><td class="c">${n + 1}</td><td class="l">${esc(i.r)}</td><td class="c">${iconeReq(i.e)}&nbsp;${rot[i.e]}</td><td class="l">${esc(i.obs)}</td></tr>`).join('')}</tbody></table>
    <p class="tm"><b>Resultado:</b> ${esc(r.resultado)}.</p><p class="tm">Documento formado automaticamente pelo AmaJor em ${dh(Date.now())}, com base nos dados do cliente e do pedido.</p>
    ${assinaturas({ papelAcima: 1, assinam: [...(funcao(user) === 'O PCA' ? [] : [[funcao(user), user.nome]]), [oCliente(c), c.nome], ['O PCA', ger.nome]] })}${rodapeEmp(x)}</div>`, 'requisitos|' + p.id);
}
A.reqCredito = id => imprimir(htmlRequisitos(um(id)), 'requisitos');

/* ---------- Relatórios: vários PDF de uma só vez ---------- */
A.imprimirPlanoCliente = () => { const id = $('#clientePlanoPdf')?.value; if (!id) throw new Error('Seleccione um cliente.'); const e = carteira().filter(x => x.e.cliente_id === id).sort((a,b) => b.e.desembolso.localeCompare(a.e.desembolso))[0]?.e; if (!e) throw new Error('Este cliente não tem plano de pagamento.'); return imprimir(htmlRelatorio(relatorio('plano', e.id)), `Plano de pagamento ${e.numero}`); };
const htmlLote = keys => keys.map(k => htmlRelatorio(relatorio(k))).join('<div class="quebra"></div>');
V.relatorios = () => {
  const ini = hoje().slice(0, 8) + '01';
  return ['Relatórios', `<label>De</label><input type="date" id="de" value="${ini}"><label>Até</label><input type="date" id="ate" value="${hoje()}">
    <div class="card"><b>Vários PDF de uma só vez</b><div class="mu">Marque os relatórios e toque em "Exportar marcados". Saem todos no mesmo PDF, cada um numa página nova. Também pode exportar um de cada vez.</div>
      <div style="margin-top:8px"><button class="btn" data-a="relSel">Exportar marcados</button><button class="btn s" data-a="relTodos">Exportar todos</button><button class="btn s" data-a="relMarcar" data-id="1">Marcar todos</button><button class="btn s" data-a="relMarcar" data-id="0">Limpar</button></div></div>
    ${Object.entries(REL).map(([k, r]) => `<div class="card"><label class="chk"><input type="checkbox" class="rsel" value="${k}"> <b>${esc(r.t)}</b></label><div style="margin-top:8px"><button class="btn" data-a="rel" data-id="${k}">PDF</button>${r.doc ? '' : `<button class="btn s" data-a="relx" data-id="${k}">Excel</button>`}</div></div>`).join('')}
    <button class="btn full" data-a="excelTudo">Exportar toda a base de dados para Excel</button>`];
};
Object.assign(A, {
  relMarcar: v => document.querySelectorAll('.rsel').forEach(c => { c.checked = v === '1'; }),
  relSel() {
    const k = [...document.querySelectorAll('.rsel:checked')].map(c => c.value);
    if (!k.length) throw new Error('Marque pelo menos um relatório.');
    return imprimir(htmlLote(k), 'relatorios');
  },
  relTodos: () => imprimir(htmlLote(Object.keys(REL)), 'relatorios'),
  relLoteDocs: () => imprimir(htmlLote(['valores', 'comissoes', 'requisitosEmpresa']), 'tabelas')
});

/* ---------- Reciclagem e recuperação (exclusivo do Gerente) ---------- */
A.recuperarEliminado = async id => {
  if (!gerente()) throw new Error('Apenas o Gerente pode recuperar registos.');
  const r=DB.mem.get(id); if (!r?.dados?.apagado) throw new Error('Este registo já não está na reciclagem.');
  if (!confirm('Recuperar este registo? Ele voltará a aparecer na aplicação.')) return;
  const d={...r.dados, apagado:false, recuperado_em:Date.now(), recuperado_por:user.id};
  delete d.apagado_em; delete d.apagado_por; delete d.apagado_por_nome;
  if (r.tabela === 'utilizadores') d.estado = d.estado_antes_exclusao || 'activo';
  if (d.estado_antes_exclusao) { d.estado=d.estado_antes_exclusao; delete d.estado_antes_exclusao; }
  await guardar(r.tabela,d,'recuperou registo eliminado',d.nome || d.numero || id);
  toast('Registo recuperado.'); desenhar();
};
A.eliminarDefinitivo = async id => {
  if (!gerente()) throw new Error('Apenas o Gerente pode eliminar definitivamente.');
  const r=DB.mem.get(id); if (!r?.dados?.apagado) throw new Error('O registo não está na reciclagem.');
  if (r.tabela === 'auditoria') throw new Error('Os registos de auditoria são preservados para rastreabilidade.');
  if (!confirm('ATENÇÃO: esta operação é irreversível. Eliminar definitivamente este registo do Supabase e dos dispositivos sincronizados?')) return;
  const d=r.dados;
  await guardar('auditoria',{quando:Date.now(),quem:user.nome,quem_id:user.id,dispositivo:DB.meta.dispositivo,tabela:r.tabela,registo_id:id,accao:'eliminou definitivamente',resumo:d.nome||d.numero||d.email||id});
  await Sync.agora(); /* tenta enviar primeiro a auditoria da exclusão */
  const online=await Sync.excluirDefinitivamente(id);
  /* se estiver sem internet, a fila persistente já foi gravada pelo Sync */
  await Sync.agora(); toast(online ? 'Registo eliminado definitivamente no Supabase.' : 'Exclusão guardada. Será sincronizada quando houver internet.'); desenhar();
};

A.limparCategoriasSupabase = async () => {
  throw new Error('A exclusão total foi desactivada. Seleccione na Reciclagem os registos a eliminar.');
  if (!gerente()) throw new Error('Apenas o Gerente pode executar esta limpeza.');
  const tabelas = ['clientes', 'pedidos', 'produtos', 'pagamentos'];
  const resumo = 'clientes, pedidos, produtos e pagamentos';
  if (!DB.meta.nuvem || !DB.meta.sessao) throw new Error('Ligue a AmaJor ao Supabase e inicie sessão como Gerente.');
  if (!navigator.onLine) throw new Error('Ligue o dispositivo à internet antes de continuar.');
  const confirmacao = 'CONFIRMAÇÃO FINAL — EXCLUSÃO IRREVERSÍVEL\n\nSerão eliminados do Supabase TODOS os registos das categorias: clientes, pedidos, produtos e pagamentos.\n\nNa última verificação havia 41 registos (4 clientes, 4 pedidos, 17 produtos e 16 pagamentos). Os totais serão novamente determinados pelo servidor.\n\nAs contas, membros, perfis, dados da empresa e auditoria serão preservados. Continuar?';
  if (!confirm(confirmacao)) return;
  /* Regista a operação na auditoria local e confirma o envio antes da limpeza. */
  await DB.gravar([['auditoria', {
    quando: Date.now(), quem: user.nome, quem_id: user.id,
    dispositivo: DB.meta.dispositivo, tabela: 'registos',
    accao: 'iniciou limpeza administrativa', resumo
  }]]);
  await Sync.agora();
  if (Sync.estado.texto !== 'Actualizada') {
    throw new Error('A auditoria não foi confirmada na sincronização. Nenhum registo foi eliminado. Estado: ' + Sync.estado.texto);
  }
  const resultado = await Sync.limparCategorias(tabelas);
  await Sync.agora();
  const linhas = Array.isArray(resultado) ? resultado.map(x => `${x.tabela}: ${x.eliminados}`).join(' · ') : '';
  toast('Limpeza concluída no Supabase. ' + (linhas || 'As categorias seleccionadas foram processadas.'));
  desenhar();
};

/* ---------- Utilizadores: excluir ---------- */
const utilizadorOriginal = V.utilizador;
V.utilizador = id => {
  const r = utilizadorOriginal(id);
  if (gerente() && id && id !== user.id && r[1]) r[1] += `<button class="btn d full" data-a="excluirUser" data-id="${id}">Excluir utilizador</button>`;
  return r;
};
A.excluirUser = async id => {
  if (!gerente()) throw new Error('Apenas o gerente.');
  const u = um(id); if (!u) return;
  if (id === user.id) throw new Error('Não pode excluir o seu próprio utilizador.');
  if (ehGer(u.perfil) && !todos('utilizadores').some(x => ehGer(x.perfil) && x.estado === 'activo' && x.id !== id)) throw new Error('Não pode excluir o único Gerente activo.');
  if (!confirm(`Excluir o utilizador "${u.nome}"? Deixa de poder entrar. Os lançamentos que fez continuam no histórico.`)) return;
  await guardar('utilizadores', { ...u, estado_antes_exclusao: u.estado || 'activo', apagado: true, apagado_em: Date.now(), apagado_por: user.id, apagado_por_nome: user.nome, estado: 'bloqueado' }, 'excluiu o utilizador', u.nome);
  tentLimpar(u.login); toast('Utilizador excluído'); location.hash = '#/utilizadores';
};

/* ---------- Notificações por SMS, WhatsApp e e-mail ---------- */
let notifCtx = { dest: [], voltar: '#/inicio', assunto: '' };
const gerentesActivos = () => todos('utilizadores').filter(u => ehGer(u.perfil) && u.estado === 'activo');
function prepararNotificacao(tipo, id) {
  const emp = nomeLegal(empresa()), dest = [], vistos = new Set();
  const equipa = (u, msg) => { if (u && !vistos.has(u.id) && u.id !== user.id) { vistos.add(u.id); dest.push({ rotulo: `${nomePerfil(u.perfil)}: ${u.nome}`, tel: u.telefone || '', email: u.email || '', msg }); } };
  const cli = (c, msg) => dest.unshift({ rotulo: `Cliente: ${c.nome}`, tel: c.telefone || '', email: c.email || '', msg });
  let titulo = 'Notificar', voltar = '#/inicio', assunto = emp;
  if (tipo === 'cliente') {
    const c = um(id); voltar = '#/cliente/' + id; assunto = 'Registo concluído';
    cli(c, `Olá, ${nomeSobrenome(c.nome)}.\nO seu registo na ${emp} foi concluído com sucesso. O seu ID de cliente é ${c.codigo || '—'}. Obrigado pela confiança.`);
    for (const g of gerentesActivos()) equipa(g, `[AmaJor] Novo cliente registado: ${c.nome} (${c.codigo || 's/ ID'}), por ${user.nome}.`);
  } else if (tipo === 'pedido') {
    const p = um(id), c = um(p.cliente_id) || {}, pr = um(p.produto_id) || {}; voltar = '#/verpedido/' + id; assunto = 'Pedido de crédito registado';
    cli(c, `Olá, ${nomeSobrenome(c.nome)}.\nO seu pedido de crédito de ${kz(p.valor)} (${p.prazo} prestações, ${pr.nome || 'crédito'}) foi registado na ${emp} e aguarda a decisão. Será ${g(c, 'informado', 'informada', 'informado(a)')} em breve.`);
    for (const g of gerentesActivos()) equipa(g, `[AmaJor] Novo pedido de crédito: ${c.nome}, ${kz(p.valor)}, ${p.prazo} prestações. Aguarda a sua decisão.${p.excecao === 'sugerida' ? ' Valor acima do rendimento mensal: aguarda a sua análise e aprovação.' : ''}`);
  } else if (tipo === 'decisao') {
    const p = um(id), c = um(p.cliente_id) || {}, e = um('emp-' + p.id); voltar = (e ? '#/emprestimo/' + e.id : '#/verpedido/' + id); assunto = 'Decisão sobre o pedido de crédito';
    if (p.estado === 'aprovado' && e) cli(c, `Olá, ${nomeSobrenome(c.nome)}.\nO seu crédito de ${kz(e.capital)} foi APROVADO na ${emp} (contrato ${e.numero}). Valor a receber: ${kz(e.capital - (e.comissao_valor || 0))}. A 1.ª prestação vence em ${dt(e.primeiro)}. Obrigado.`);
    else if (p.estado === 'recusado') cli(c, `Olá, ${nomeSobrenome(c.nome)}.\nInformamos que o seu pedido de crédito de ${kz(p.valor)} não foi aprovado. Para esclarecimentos, contacte a ${emp}${emp.endsWith('.') ? '' : '.'}`);
    const quem = um(p.decidido_por)?.nome || 'o Gerente';
    equipa(um(p.utilizador_id), `[AmaJor] O pedido de ${c.nome} (${kz(p.valor)}) foi ${p.estado} por ${quem}.`);
    for (const g of gerentesActivos()) equipa(g, `[AmaJor] O pedido de ${c.nome} (${kz(p.valor)}) foi ${p.estado} por ${quem}.`);
  } else if (tipo === 'pagamento') {
    const pg = um(id), e = um(pg.emprestimo_id), c = um(e.cliente_id) || {}, s = situacao(e); voltar = '#/emprestimo/' + e.id; assunto = 'Pagamento recebido ' + pg.recibo;
    cli(c, `Olá, ${nomeSobrenome(c.nome)}.\nRecebemos ${kz(pg.valor)} (recibo ${pg.recibo}) do contrato ${e.numero}. Saldo em dívida: ${kz(s.divida)}. Obrigado.`);
    const resumo = `[AmaJor] Pagamento de ${kz(pg.valor)} recebido de ${c.nome} (contrato ${e.numero}, recibo ${pg.recibo}), por ${um(pg.utilizador_id)?.nome || ''}.`;
    equipa(um(pg.utilizador_id), resumo); for (const g of gerentesActivos()) equipa(g, resumo);
  }
  return { dest, voltar, assunto, titulo };
}
V.notificar = (tipo, id) => {
  const ctx = prepararNotificacao(tipo, id); notifCtx = ctx;
  const sem = ctx.dest.length === 0;
  return ['Notificar', `<form id="fnotif" novalidate>
    <p class="mu">Escolha como avisar. O telefone abre o SMS, o WhatsApp ou o e-mail com a mensagem pronta: toque em enviar. Pode editar o texto.</p>
    ${ctx.dest.map((d, i) => `<div class="card"><b>${esc(d.rotulo)}</b><div class="mu">${esc(d.tel || 'sem telefone')} · ${esc(d.email || 'sem e-mail')}</div>
      <textarea id="nt${i}" rows="4">${esc(d.msg)}</textarea>
      <div style="margin-top:6px"><button type="button" class="btn" data-a="notif" data-id="sms" data-x="${i}" ${d.tel ? '' : 'disabled'}>SMS</button><button type="button" class="btn" data-a="notif" data-id="wa" data-x="${i}" ${d.tel ? '' : 'disabled'}>WhatsApp</button><button type="button" class="btn" data-a="notif" data-id="email" data-x="${i}" ${d.email ? '' : 'disabled'}>E-mail</button></div>
      ${d.tel || d.email ? '' : '<div class="mu">Falta o contacto. Edite a ficha para o adicionar.</div>'}</div>`).join('')}
    ${sem ? '<p class="mu">Não há destinatários com mensagem para este serviço.</p>' : ''}
    <button type="button" class="btn s full" data-a="notifFim">Concluir</button></form>`];
};
Object.assign(A, {
  notif(canal, i) {
    const d = notifCtx.dest[i], txt = ($('#nt' + i)?.value || '').trim();
    if (!d) return; if (!txt) throw new Error('Escreva a mensagem.');
    if (canal === 'email') { if (vEmail(d.email)) throw new Error('E-mail inválido: ' + d.email + '. Corrija a ficha.'); location.href = `mailto:${d.email}?subject=${encodeURIComponent(notifCtx.assunto)}&body=${encodeURIComponent(txt)}`; return; }
    if (!telValido(d.tel)) throw new Error('Telefone inválido: ' + d.tel + '. Corrija a ficha.');
    location.href = canal === 'sms' ? `sms:+244${telLimpo(d.tel)}?body=${encodeURIComponent(txt)}` : `https://wa.me/244${telLimpo(d.tel)}?text=${encodeURIComponent(txt)}`;
  },
  notifFim: () => { location.hash = notifCtx.voltar; }
});

/* ---------- Eventos ---------- */
document.addEventListener('change', ev => {
  const t = ev.target;
  if (t.id === 'tema') temaDefinir(t.value);
  if (t.id === 'notifAutoSel') gravarLocal('notifAuto', t.value);
  if (t.tagName === 'SELECT' && t.name === 'produto_id') {
    const x = (t.form || document).querySelector('select[name="taxa"]'), pr = um(t.value);
    /* a taxa é escolhida em cada pedido: não é preenchida pelo produto */
    const y = (t.form || document).querySelector('select[name="comissao"]');
    if (y && pr) y.innerHTML = optHtml(opPct(COMISSOES, pr.comissao ?? 2), String(pr.comissao ?? 2));
  }
  if (t.tagName === 'SELECT' && t.name === 'provincia') {
    const m = (t.form || document).querySelector('select[name="municipio"]');
    if (m) {
      m.innerHTML = optHtml(opMun('', { provincia: t.value }), '');
      const dica = m.nextElementSibling;
      if (dica?.classList.contains('dica')) dica.textContent = listaParcial(t.value) ? 'Lista de municípios incompleta para esta província: se não encontrar o município, escreva-o em "Outro município".' : 'Só aparecem os municípios da província escolhida.';
    }
  }
  limparErro(t);
});
document.addEventListener('input', ev => limparErro(ev.target));
function limparErro(el) {
  if (!el.classList?.contains('inv')) return;
  el.classList.remove('inv');
  for (let n = el.nextElementSibling, k = 0; n && k < 2; n = n.nextElementSibling, k++) if (n.classList.contains('erro')) n.remove();
}

/* ---------- Termo de Contrato de Cliente ---------- */
const EMPRESA_TERMO = { nif: '5001964143', morada: 'Cuito, Bairro Azul 2, Rua e casa S/N' }; /* usados se os Dados da empresa estiverem vazios */
function nomeLegal(x) { return `AmaJor - ${nomeEmp(x).replace(/\.+$/, '')}.`; }
function gerenteDoc() { return { nome: nomePCA(), perfil: 'pca', sexo: 'Masculino' }; } /* só o PCA assina; o nome não depende das contas de utilizador */
function camposTermo() {
  return [F('finalidade', 'Finalidade (subsidiar as despesas de…)', 'textarea', { dica: 'Ex.: saúde, educação, obras na residência.' }),
    F('bens_garantia', 'Bens dados em garantia', 'textarea', { dica: 'Ex.: terreno de 20x15 m no Bairro Azul; televisor. Sai na Cláusula 4 do termo.' }),
    F('testemunha_nome', 'Testemunha: nome completo'),
    F('testemunha_sexo', 'Testemunha: sexo', 'select', SIM('', 'Feminino', 'Masculino')),
    F('testemunha_estado_civil', 'Testemunha: estado civil', 'select', SIM('', 'Solteiro(a)', 'Casado(a)', 'União de facto', 'Divorciado(a)', 'Viúvo(a)')),
    F('testemunha_nascimento', 'Testemunha: data de nascimento', 'date', { valida: v => vIdade(v) ? 'A testemunha tem de ter 18 anos ou mais.' : '' }),
    F('testemunha_bi', 'Testemunha: n.º do BI', 'text', { valida: vDoc }),
    F('testemunha_bi_emissao', 'Testemunha: data de emissão do BI', 'date', { valida: v => v > hoje() ? 'A data de emissão não pode ser futura.' : '' }),
    F('testemunha_telefone', 'Testemunha: telefone', 'tel', { valida: vTel }),
    F('testemunha_telefone_alternativo', 'Testemunha: número alternativo', 'tel', { valida: vTel }),
    F('testemunha_bi_validade', 'Testemunha: validade do BI', 'date', { valida: vFuturo }),
    ...[['naturalidade_provincia', 'naturalidade (província)'], ['naturalidade_municipio', 'naturalidade (município)'], ['provincia', 'residência (província)'], ['municipio', 'residência (município)'], ['bairro', 'comuna/bairro'], ['rua', 'rua'], ['casa', 'casa n.º']].map(([k, r]) => F('testemunha_' + k, 'Testemunha: ' + r))];
}
V.dadostermo = id => {
  const p = um(id); if (!p) return ['Pedido', ''];
  return ['Testemunha e garantia', `<p class="mu">Dados que saem no termo de contrato de ${esc(clienteNome(p.cliente_id))}.</p>` + form(camposTermo(), p, 'Guardar', async d => {
    await guardar('pedidos', { ...um(id), ...d }, 'actualizou os dados do termo', clienteNome(p.cliente_id));
    toast('Guardado'); location.hash = '#/verpedido/' + id;
  })];
};

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
function idadeEm(nasc) {
  if (!nasc) return '';
  const h = hoje(); return +h.slice(0, 4) - +nasc.slice(0, 4) - (h.slice(5) < nasc.slice(5) ? 1 : 0);
}
/* valores do crédito: do empréstimo aprovado ou, antes da decisão, simulados a partir do pedido */
function dadosCredito(p) {
  if (!p) return null;
  const e = um('emp-' + p.id), pr = um(p.produto_id);
  let linhas;
  if (e) linhas = todos('prestacoes').filter(x => x.emprestimo_id === e.id).sort((a, b) => a.numero - b.numero).map(x => ({ venc: x.vencimento, total: L.r2(x.capital + x.juros + x.encargos) }));
  else if (pr) linhas = L.plano({ capital: p.valor, taxa: p.taxa ?? pr.taxa, n: p.prazo, periodicidade: p.periodicidade, metodo: pr.metodo, tipoJuro: pr.tipo_juro, seguro: pr.seguro, primeiro: L.maisMeses(p.data, 1) }).map(x => ({ venc: x.vencimento, total: x.total }));
  if (!linhas?.length) return null;
  const v = linhas.map(l => l.total);
  return { total: L.r2(v.reduce((a, b) => a + b, 0)), n: linhas.length, primeira: v[0], ultima: v[v.length - 1], iguais: Math.max(...v) - Math.min(...v) <= 1,
    inicio: linhas[0].venc, fim: linhas[linhas.length - 1].venc, per: e?.periodicidade || p.periodicidade };
}
const pedidoDoTermo = c => todos('pedidos').filter(p => c.id && p.cliente_id === c.id && p.estado !== 'recusado').sort((a, b) => b.data.localeCompare(a.data))[0];

function htmlTermo(c, p = pedidoDoTermo(c)) {
  const x = empresa(), q = p || {}, k = dadosCredito(p);
  const nif = x.nif || EMPRESA_TERMO.nif, sede = x.morada || EMPRESA_TERMO.morada;
  const t = { nome: q.testemunha_nome, sexo: q.testemunha_sexo, estado_civil: q.testemunha_estado_civil };
  /* campo preenchido, ou linha em branco para completar à mão */
  const v = (val, n = 16) => val || val === 0 ? `<u>${esc(val)}</u>` : '_'.repeat(n);
  const data = s => s ? `${v(+s.slice(8, 10))} de ${v(MESES[+s.slice(5, 7) - 1])} de ${v(s.slice(0, 4))}` : `___ de ____________ de 20___`;
  const dia = s => s ? `${v(+s.slice(8, 10))} de ${v(MESES[+s.slice(5, 7) - 1])} do ano ${v(s.slice(0, 4))}` : `___ de ______________ do ano 20___`;
  const valorKz = n => n == null ? `______________ <b>Kz</b> (________________________)` : `${v(fmtNum(n))} <b>Kz</b> (${v(extensoKz(n))})`;
  const funcionario = c.sector === 'Privado' ? g(c, 'funcionário do sector privado, da empresa', 'funcionária do sector privado, da empresa', 'funcionário(a) do sector privado, da empresa')
    : g(c, 'funcionário Público do(a)', 'funcionária Pública do(a)', 'funcionário(a) Público(a) do(a)');
  const devedor = g(c, 'O Confidente devedor', 'A Confidente devedora', 'O/A Confidente devedor(a)');
  const comPct = Number(q.comissao ?? um(q.produto_id)?.comissao ?? 0), comVal = q.valor ? L.r2(q.valor * comPct / 100) : 0;
  const comTxt = comVal > 0 ? ` Sobre o valor solicitado de ${valorKz(q.valor)} incide a comissão de serviço de ${v(pct(comPct))}, no montante de ${valorKz(comVal)}, descontada no acto da entrega do valor.` : '';
  const pelo = g(c, 'pelo Confidente devedor', 'pela Confidente devedora', 'pelo(a) Confidente devedor(a)');
  const conta = g(c, 'do devedor', 'da devedora', 'do(a) devedor(a)');
  const perNome = { mensal: 'mensais', quinzenal: 'quinzenais', semanal: 'semanais' }[k?.per] || 'mensais';
  let parcelas;
  if (!k) parcelas = `______ (____________) parcelas mensais e consecutivas de ${valorKz(null)}`;
  else if (k.n === 1) parcelas = `${v(1)} (${v('uma')}) parcela única de ${valorKz(k.total)}`;
  else if (k.iguais) parcelas = `${v(k.n)} (${v(extenso(k.n, true))}) parcelas ${perNome} e consecutivas de ${valorKz(k.primeira)}`;
  else parcelas = `${v(k.n)} (${v(extenso(k.n, true))}) parcelas ${perNome} e consecutivas, a primeira de ${valorKz(k.primeira)} e a última de ${valorKz(k.ultima)}, conforme o plano de pagamento em anexo`;
  /* o nome do banco já pode trazer a palavra "Banco": não a repetir */
  const banco = c.banco && String(c.banco).trim() ? v(/^banco\b/i.test(String(c.banco).trim()) ? String(c.banco).trim() : 'Banco ' + String(c.banco).trim()) : 'Banco __________';
  const nomeGer = gerenteDoc()?.nome || '', nomeSub = x.subgerente || todos('utilizadores').find(u => u.perfil === 'subgerente' && u.estado === 'activo')?.nome || (gerente() ? '' : user.nome);
  const clausula = (n, html) => `<p class="tm"><span class="clau">Cláusula n.º ${n}</span> ${html}</p>`;
  const assina = (titulo, nome) => `<div><h3>${esc(titulo)}</h3><div class="linha"></div><div class="nm">${esc(nome || '')}</div><p>Data da assinatura _____/_____/_____</p></div>`;
  return selar(`<div class="termo">${cabecalhoEmp(x)}<h1 class="dt">Termo de Contrato de Cliente</h1>
    <p class="tm">Pelo presente Instrumento Particular, como ${g(c, 'Primeiro', 'Primeira', 'Primeiro(a)')} Outorgante, ${g(c, 'o', 'a', 'o(a)')} ${sr(c)} ${v(c.nome, 40)}, estado civil ${v(estadoCivil(c))} de ${v(idadeEm(c.nascimento), 4)} anos de idade, ${g(c, 'portador', 'portadora', 'portador(a)')} do BI n.º ${v(c.documento)}, emitido pela Direcção Nacional de Identificação Civil e Criminal, aos ${data(c.documento_emissao)}, ${funcionario} ${v(c.empregador)}, titular da conta bancária n.º ${v(c.conta || c.iban, 22)} junto do ${banco}, Agência de ${v(c.agencia, 12)}, doravante ${g(c, 'denominado Confidente Devedor', 'denominada Confidente Devedora', 'denominado(a) Confidente Devedor(a)')}, terminal telefónico n.º ${v(c.telefone)}, ${g(c, 'acompanhado', 'acompanhada', 'acompanhado(a)')} pela testemunha ${t.nome ? sr(t) + ' ' : ''}${v(t.nome, 40)}, estado civil ${v(estadoCivil(t), 12)} de ${v(idadeEm(q.testemunha_nascimento), 4)} anos de idade, ${g(t, 'portador', 'portadora', 'portador(a)')} do BI n.º ${v(q.testemunha_bi, 20)}, emitido pela Direcção Nacional de Identificação Civil e Criminal, aos ${data(q.testemunha_bi_emissao)}, terminal telefónico n.º ${v(q.testemunha_telefone)}; e, como Segunda Outorgante, <b>${esc(nomeLegal(x).replace(/\.$/, ''))}</b>, pessoa jurídica de direito privado, sociedade por quota com sede no ${esc(sede)}, sob o n.º de NIF: <b>${esc(nif)}</b>, doravante denominada Confidente Credora, as partes têm justo e contratado pelas seguintes cláusulas:</p>
    ${clausula(1, `${devedor} neste acto se confessa ${g(c, 'devedor', 'devedora', 'devedor(a)')} da Entidade Credora, de valores monetários de ${valorKz(k?.total)}, com a finalidade de subsidiar as despesas de ${v(q.finalidade, 26)}.`)}
    ${clausula(2, `As partes entendem que o valor da dívida, devidamente concordado, será pago ${pelo} em ${parcelas}, tendo o seu início de pagamento no dia ${dia(k?.inicio)}, e o encerramento no dia ${dia(k?.fim)}.`)}
    ${clausula(3, 'O não pagamento de qualquer das parcelas acima estabelecidas no prazo estipulado importará na incidência de multa de 5% (cinco por cento), com o vencimento antecipado de todas as demais parcelas, sem prejuízo de juros de 1% (um por cento) ao mês.')}
    ${clausula(4, `Em garantia do cumprimento da obrigação ora assumida, ${g(c, 'o Confidente devedor', 'a Confidente devedora', 'o/a Confidente devedor(a)')} oferece à Confidente Credora, a título de caução, a recuperação dos seguintes bens de sua propriedade: (${v(q.bens_garantia, 80)}).`)}
    ${clausula(5, `Com as assinaturas deste instrumento, o Credor dá quitação do valor requerido ${pelo}, e o comprovativo do valor transferido na conta bancária ${conta} será anexado com os respectivos documentos.${comTxt}`)}
    ${clausula(6, 'Para dirimir eventuais litígios decorrentes deste contrato, as partes elegem o Foro da Comarca do Cartório Notarial do Cuito-Bié, para a referida autenticação e fazer parte do acordo.')}
    <p class="tm">Declaram as partes, outrossim, que este instrumento tem validade de título Executivo Extrajudicial na forma do artigo 13/21 do 10 de Maio do Código de Processo Civil angolano.</p>
    <p class="tm">E, por estarem assim, justos e contratados, assinam o presente instrumento em duas vias de igual teor, na presença de duas testemunhas, para que surta seus jurídicos e legais efeitos. Elegendo o foro da Comarca do Cartório Notarial do Cuito, Província do Bié, para dirimir eventuais dúvidas oriundas deste contrato.</p>
    <div class="fim">${linhaData(x)}
    <div class="assinT">${assina(g(c, 'O Confidente Devedor', 'A Confidente Devedora', 'O/A Confidente Devedor(a)'), c.nome)}${assina(g(c, 'Testemunha do Devedor', 'Testemunha da Devedora', 'Testemunha do/a Devedor(a)'), t.nome)}</div>
    <div class="assinT dois">${assina('O Subgerente', nomeSub)}${assina('O Gerente da Empresa', nomeGer)}</div></div>
    ${rodapeEmp(x)}</div>`, p ? 'termo|' + p.id : 'termo|cliente|' + c.id);
}
function gerarTermo(c, p) {
  p ||= pedidoDoTermo(c);
  const falta = [!c.sexo && 'sexo', !c.nascimento && 'data de nascimento', !c.estado_civil && 'estado civil', !c.documento_emissao && 'emissão do BI', !c.empregador && 'entidade empregadora', !(c.conta || c.iban) && 'conta bancária', !c.banco && 'banco', !c.agencia && 'agência',
    !p && 'pedido de crédito', p && !p.finalidade && 'finalidade', p && !p.bens_garantia && 'bens em garantia', p && !p.testemunha_nome && 'testemunha'].filter(Boolean);
  if (falta.length) toast(`Ficam em branco no termo: ${falta.join(', ')}.`);
  return imprimir(htmlTermo(c, p), 'termo');
}
A.termoPedido = id => { const p = um(id); return gerarTermo(um(p.cliente_id), p); };

/* ---------- Dossiê completo do cliente: todos os documentos, desde o primeiro pedido ---------- */
function htmlDossie(c) {
  const partes = [], indice = [];
  const junta = (titulo, html) => { indice.push(titulo); partes.push(html); };
  const porData = (a, b) => String(a.data).localeCompare(String(b.data)) || (a.criado || 0) - (b.criado || 0);
  const emprestimos = todos('emprestimos').filter(e => e.cliente_id === c.id).sort((a, b) => a.desembolso.localeCompare(b.desembolso));
  junta('Ficha de Cadastro do Cliente', htmlFicha(c));
  const pedidos = pedidosDoPlano(c.id);
  if (pedidos.length) junta('Plano Geral de Pagamento do Cliente (dívida total, desde o primeiro pedido)', htmlPlano(c.id, pedidos, 'Plano Geral de Pagamento do Cliente'));
  if (emprestimos.length) junta('Extracto de cliente', htmlRelatorio(relatorio('extracto', c.id)));
  const feitos = new Set();
  const doPedido = p => { const r = refPedido(p); junta(`Termo de contrato · ${r}`, htmlTermo(c, p)); junta(`Requisitos de qualificação ao crédito · ${r}`, htmlRequisitos(p)); };
  for (const e of emprestimos) {
    const ped = um(e.pedido_id);
    if (ped) { feitos.add(ped.id); doPedido(ped); }
    junta(`Plano de pagamento ${e.numero}`, htmlRelatorio(relatorio('plano', e.id)));
    junta(`Recibo de entrega ${e.numero.replace(/^CT/, 'REC')}`, htmlRelatorio(relatorio('recibo', e.id)));
    for (const p of todos('pagamentos').filter(p => p.emprestimo_id === e.id && !p.estornado).sort(porData))
      junta(`Comprovativo de Liquidação ${p.recibo}`, htmlRelatorio(relatorio('comprovativo', p.id)));
  }
  for (const p of pedidos.filter(p => !feitos.has(p.id))) doPedido(p); /* pedidos ainda sem empréstimo */
  /* documentos juntos à ficha: as fotografias são impressas; os PDF ficam assinalados no índice */
  const porAnexar = [];
  for (const d of todos('documentos').filter(d => d.cliente_id === c.id || emprestimos.some(e => e.id === d.emprestimo_id))) {
    const nome = `${d.tipo || 'Documento'}${d.entrega ? ' · ' + dt(d.entrega) : ''}`;
    if (String(d.conteudo).startsWith('data:image/')) junta(nome, `${cabecalhoEmp(empresa())}<h1>${esc(nome)}</h1><img src="${esc(d.conteudo)}" style="display:block;max-width:100%;max-height:190mm;margin:0 auto">${selar(rodapeEmp(empresa()), 'anexo|' + d.id)}`);
    else porAnexar.push(`${nome} (${d.conteudo ? 'PDF: imprimir em separado, na ficha do documento' : 'registado sem ficheiro neste telefone'})`);
  }
  const lista = l => `<ol style="text-align:left;line-height:1.7">${l.map(t => `<li>${esc(t)}</li>`).join('')}</ol>`;
  const capa = `${cabecalhoEmp(empresa())}<h1>Dossiê completo</h1>
    <p><b>${g(c, 'Nome do Cliente', 'Nome da Cliente', 'Nome do(a) Cliente')}:</b> ${esc(c.nome)}<br><b>${g(c, 'ID do Cliente', 'ID da Cliente', 'ID do(a) Cliente')}:</b> ${esc(c.codigo || '')}<br><b>Emitido em:</b> ${dh(Date.now())} por ${esc(user.nome)}</p>
    <h3>Documentos incluídos</h3>${lista(indice)}${porAnexar.length ? `<h3>Documentos não incluídos nesta impressão</h3>${lista(porAnexar)}` : ''}${rodapeEmp(empresa())}`;
  /* cada documento numa caixa própria: as regras de formatação de um não passam para os outros */
  /* a capa não é numerada; cada linha azul de um documento leva o número desse documento (as duas vias do recibo têm o mesmo) */
  const numerar = (h, i) => { const t = document.createElement('template'); t.innerHTML = h; for (const r of t.content.querySelectorAll('.rod')) r.insertAdjacentHTML('afterbegin', `<b class="ndoc">Documento ${i + 1} de ${partes.length}</b>`); return t.innerHTML; };
  return [selar(capa, 'dossie|' + c.id), ...partes.map(numerar)].map(h => `<div class="folha">${h}</div>`).join('<div class="quebra"></div>');
}
const nomeDossie = c => 'Dossiê completo ' + String(c.codigo || c.nome || 'cliente').replace(/[^\p{L}\p{N} ._-]/gu, '');
A.dossieCliente = id => {
  const c = um(id);
  if (!c || !(pedidosDoPlano(id).length || todos('emprestimos').some(e => e.cliente_id === id))) throw new Error('Este cliente ainda não tem pedidos nem empréstimos.');
  return imprimir(htmlDossie(c), nomeDossie(c));
};
A.dossieEmp = id => {
  const e = um(id); if (!e) throw new Error('Empréstimo não encontrado.');
  const c = um(e.cliente_id); return imprimir(htmlDossie(c), nomeDossie(c));
};

/* ---------- Ficha com os dados completos da empresa ---------- */
function htmlFichaEmpresa() {
  const e = empresa(), d = new Date(), pad = n => String(n).padStart(2, '0');
  const quando = `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} às ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const tab = l => `<table class="dados ficha">${l.map(([r, v]) => `<tr><td class="r">${esc(r)}:</td><td>${esc(v).replace(/\n/g, '<br>')}</td></tr>`).join('')}</table>`;
  /* campo vazio não aparece; bloco sem dados também não (nem o título) */
  const bloco = (t, l, antes = '') => { const r = l.filter(([, v]) => v && String(v).trim()); return r.length || antes ? `<h2 class="dh sec">${esc(t.toUpperCase())}</h2>${antes}${r.length ? tab(r) : ''}` : ''; };
  const rep = (titulo, n) => {
    const nome = e[n + '_nome'], cargo = e[n + '_cargo'], tel = e[n + '_telefone'], mail = e[n + '_email'];
    const cont = [tel && 'Telefone: ' + tel, mail && 'E-mail: ' + mail].filter(Boolean).join('\n');
    const r = [['Nome Completo', nome], ['Cargo', cargo], ['Contactos', cont]].filter(([, v]) => v);
    return r.length ? `<h3 class="rep">${esc(titulo)}</h3>${tab(r)}` : '';
  };
  const reps = rep('Primeiro Representante', 'rep1') + rep('Segundo Representante', 'rep2');
  const corpo = bloco('I. Identificação da Empresa', [['Denominação Social', nomeCab(e)], ['NIF', e.nif], ['Natureza Jurídica', e.natureza_juridica], ['Sede Social', e.morada], ['Capital Social', e.capital_social]]) +
    bloco('II. Contactos da Empresa', [['Telefone', e.telefone], ['E-mail', e.email]]) +
    (reps ? `<h2 class="dh sec">III. REPRESENTAÇÃO LEGAL</h2>${reps}` : '') +
    bloco('IV. Actividade Empresarial', [['Objecto Social', e.objecto_social], ['Sector de Actividade', e.sector_actividade]]);
  return `<h1 class="dt">Dados da Empresa</h1><p class="dc">Data de impressão: ${quando}</p>${corpo}`;
}
REL.fichaEmpresa = { t: 'Dados da Empresa', doc: 1, f: () => ({ html: htmlFichaEmpresa() }) };
const configComEmpresa = V.configuracoes;
V.configuracoes = () => {
  const [t, h] = configComEmpresa();
  return [t, (gerente() ? '<h2>Empresa</h2><a class="card" href="#/empresa">🏢 Dados completos da empresa (cadastrar e imprimir)</a>' : '') + h];
};

/* ---------- Tabela de comissões e requisitos de admissão: configuráveis pelo Gerente ---------- */
const guardarEmpresa = (campos, resumo) => guardar('empresa', { ...(um('empresa') || {}), ...campos, id: 'empresa' }, 'alterou ' + resumo, resumo);
const numTxt = v => String(+Number(v).toFixed(8)).replace('.', ','); /* até 8 decimais: não altera as comissões já cadastradas */
function lerNum(s) { s = String(s ?? '').trim().replace(/\s/g, ''); if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); const n = Number(s); return isFinite(n) ? n : NaN; }
const comissaoDe = l => L.r2(Number(l.valor) * Number(l.pct) / 100);

function tabComissoes() {
  const t = empresa().tab_comissoes;
  if (t?.grupos?.length) return t;
  return { grupos: DOC_COMISSOES.grupos.map(g => ({ nome: g.nome, linhas: g.linhas.map(l => ({ valor: l[1], pct: l[1] ? l[2] / l[1] * 100 : 0, obs: l[3] || '' })) })) };
}
function htmlComissoes() {
  const D = DOC_COMISSOES, T = tabComissoes(), temObs = T.grupos.some(g => g.linhas.some(l => l.obs));
  const cab = ['Nº', 'Valores a solicitar', 'Percentagem', 'Comissão de serviço'].concat(temObs ? ['Observações'] : []);
  return `<div class="cmp"><h2 class="dh">${esc(D.departamento)}</h2><h1 class="dt">${esc(D.titulo)}</h1>` + T.grupos.map(g =>
    `<h2 class="dh">${esc(g.nome)}</h2>` + tabelaDoc(cab, g.linhas.map((l, n) => [String(n + 1).padStart(2, '0'), fmtNum(l.valor), pctTxt(l.pct), fmtNum(comissaoDe(l))].concat(temObs ? [esc(l.obs || '')] : [])))).join('') +
    `<p class="dc"><b>${esc(D.fecho)}</b></p></div>`;
}
const pctTxt = p => String(+Number(p).toFixed(2)).replace('.', ',') + '%';

const linhaCom = l => `<div class="lin"><input class="cv" inputmode="decimal" placeholder="Valor a solicitar (Kz)" value="${esc(l.valor === '' || l.valor == null ? '' : numTxt(l.valor))}"><input class="cp" inputmode="decimal" placeholder="% fixa" value="${esc(l.pct === '' || l.pct == null ? '' : numTxt(l.pct))}"><span class="mu res"></span><input class="co" placeholder="Observação (opcional)" value="${esc(l.obs || '')}">
  <span class="mv"><button type="button" class="btn s" data-ec="up">↑</button><button type="button" class="btn s" data-ec="down">↓</button><button type="button" class="btn d" data-ec="del">✕</button></span></div>`;
const grupoCom = g => `<div class="card cg"><label>Nome do grupo</label><input class="gn" value="${esc(g.nome)}"><div class="mu" style="margin-top:8px">Valor a solicitar · percentagem fixa · comissão (calculada)</div><div class="rows">${g.linhas.map(linhaCom).join('')}</div>
  <button type="button" class="btn s" data-ec="addrow">+ Linha</button><button type="button" class="btn d" data-ec="delgroup">Apagar grupo</button></div>`;
V.editarcomissoes = () => {
  if (!gerente()) return ['Tabela de comissões', '<p>Apenas o gerente.</p>'];
  return ['Tabela de comissões', `<p class="mu">Preencha o valor e a percentagem de cada linha: a comissão de serviço é calculada sozinha (valor × percentagem). Pode acrescentar linhas e grupos.</p><div id="ec">${tabComissoes().grupos.map(grupoCom).join('')}</div>
    <button type="button" class="btn s full" data-ec="addgroup">+ Novo grupo</button><button type="button" class="btn full" data-a="comGuardar">Guardar tabela</button><button type="button" class="btn s full" data-a="rel" data-id="comissoes">🖨️ Imprimir tabela</button>`];
};
function actualizarRes(lin) {
  const v = lerNum(lin.querySelector('.cv').value), p = lerNum(lin.querySelector('.cp').value);
  lin.querySelector('.res').textContent = isFinite(v) && isFinite(p) ? '= ' + kz(L.r2(v * p / 100)) : '';
}

const requisitosEmp = () => {
  const r = empresa().req_empresa, n = DOC_REQUISITOS.seccoes.length;
  return { chamada: r ? r.chamada ?? '' : DOC_REQUISITOS.chamada, textos: Array.from({ length: n }, (_, i) => String(r?.textos?.[i] ?? '')) };
};
function htmlRequisitosEmpresa() {
  const D = DOC_REQUISITOS, R = requisitosEmp();
  return `<h1 class="dt">${esc(D.titulo.toUpperCase())}</h1><h2 class="dh dl">${esc(D.subtitulo.toUpperCase())}</h2>${R.chamada.trim() ? `<p class="tm">${esc(R.chamada)}</p>` : ''}`
    + D.seccoes.map((t, i) => `<h3 class="sec">${i + 1}. ${esc(t.toUpperCase())}</h3>${R.textos[i].trim() ? `<p class="tm secb">${esc(R.textos[i])}</p>` : ''}`).join('');
}
V.editarrequisitos = () => {
  if (!gerente()) return ['Requisitos de admissão', '<p>Apenas o gerente.</p>'];
  const D = DOC_REQUISITOS, R = requisitosEmp();
  return ['Requisitos de admissão', `<div class="card"><b>${esc(D.titulo.toUpperCase())}</b><div>${esc(D.subtitulo.toUpperCase())}</div></div>
    <h2>Texto inicial</h2><textarea id="ech" rows="3" placeholder="Escreva o texto que aparece abaixo do título (deixe vazio para não imprimir)">${esc(R.chamada)}</textarea>`
    + D.seccoes.map((t, i) => `<h2>${i + 1}. ${esc(t.toUpperCase())}</h2><textarea class="rs" rows="5" placeholder="Campo para preenchimento">${esc(R.textos[i])}</textarea>`).join('') +
    `<button type="button" class="btn full" data-a="reqGuardar">Guardar</button><button type="button" class="btn s full" data-a="rel" data-id="requisitosEmpresa">🖨️ Imprimir</button>`];
};

Object.assign(A, {
  async comGuardar() {
    const grupos = [...document.querySelectorAll('#ec .cg')].map((g, gi) => ({
      nome: g.querySelector('.gn').value.trim() || `Grupo ${gi + 1}`,
      linhas: [...g.querySelectorAll('.lin')].map(l => ({ valor: lerNum(l.querySelector('.cv').value), pct: lerNum(l.querySelector('.cp').value), obs: l.querySelector('.co').value.trim() }))
    }));
    for (const g of grupos) for (const l of g.linhas) if (!(l.valor > 0) || !(l.pct >= 0) || l.pct > 100) throw new Error(`Grupo "${g.nome}": cada linha precisa de um valor maior que 0 e de uma percentagem entre 0 e 100.`);
    if (!grupos.length) throw new Error('A tabela precisa de pelo menos um grupo.');
    await guardarEmpresa({ tab_comissoes: { grupos } }, 'a tabela de comissões'); toast('Tabela guardada');
  },
  async reqGuardar() {
    const textos = [...document.querySelectorAll('.rs')].map(t => t.value.trim());
    await guardarEmpresa({ req_empresa: { chamada: $('#ech').value.trim(), textos } }, 'os requisitos de admissão'); toast('Requisitos guardados');
  }
});
/* botões dos editores: mover, apagar e acrescentar */
document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-ec]'); if (!b) return;
  const a = b.dataset.ec, lin = b.closest('.lin, .lin2');
  if (a === 'up' && lin?.previousElementSibling) lin.parentNode.insertBefore(lin, lin.previousElementSibling);
  else if (a === 'down' && lin?.nextElementSibling) lin.parentNode.insertBefore(lin.nextElementSibling, lin);
  else if (a === 'del' && lin) lin.remove();
  else if (a === 'addrow') { const r = b.closest('.cg').querySelector('.rows'); r.insertAdjacentHTML('beforeend', linhaCom({ valor: '', pct: '', obs: '' })); r.lastElementChild.querySelector('.cv').focus(); }
  else if (a === 'delgroup') { if (confirm('Apagar este grupo e as suas linhas?')) b.closest('.cg').remove(); }
  else if (a === 'addgroup') $('#ec').insertAdjacentHTML('beforeend', grupoCom({ nome: '', linhas: [{ valor: '', pct: '', obs: '' }] }));
});
document.addEventListener('input', ev => { const l = ev.target.closest?.('#ec .lin'); if (l && !ev.target.classList.contains('co')) actualizarRes(l); });
new MutationObserver(() => document.querySelectorAll('#ec .lin').forEach(actualizarRes)).observe(document.querySelector('main'), { childList: true }); /* só quando o ecrã é redesenhado */

const configComPlano = V.configuracoes;
V.configuracoes = () => {
  const [t, h] = configComPlano();
  if (!gerente()) return [t, h];
  const atual = empresa().texto_plano_pagamento || '';
  return [t, h + `<h2>Plano de pagamento</h2><div class="card"><label>Texto antes da tabela de pagamentos mensais</label><textarea id="textoPlanoPagamento" rows="4" placeholder="Texto opcional que aparecerá antes da tabela…">${esc(atual)}</textarea><button class="btn full" data-a="guardarTextoPlano">Guardar texto</button><div class="mu">Se ficar vazio, o documento será emitido sem este texto.</div></div>`];
};
A.guardarTextoPlano = async () => { await guardarEmpresa({ texto_plano_pagamento: $('#textoPlanoPagamento')?.value.trim() || '' }, 'o texto do plano de pagamento'); toast('Texto guardado'); };

const configComTabelas = V.configuracoes;
V.configuracoes = () => {
  const [t, h] = configComTabelas();
  return [t, (gerente() ? '<a class="card" href="#/editarcomissoes">📊 Tabela de comissões de serviço (valores e percentagens)</a><a class="card" href="#/editarrequisitos">📋 Requisitos de admissão na empresa (Comunicado)</a>' : '') + h];
};


/* ---------- Deslizar: esquerda = excluir, direita = editar (clientes, pedidos, produtos, utilizadores) ---------- */
const ID_DESLIZAR = {
  clientes: [/^#\/cliente\/(.+)$/, id => '#/editar/clientes/' + id],
  pedidos: [/^#\/verpedido\/(.+)$/, id => '#/pedido/' + id],
  produtos: [/^#\/editar\/produtos\/(.+)$/, id => '#/editar/produtos/' + id],
  utilizadores: [/^#\/utilizador\/(.+)$/, id => '#/utilizador/' + id],
  emprestimos: [/^#\/emprestimo\/(.+)$/, id => '#/reestruturar/' + id]
};
window.marcarDeslizar = v => {
  const alvos = v === 'cliente' ? ['pedidos'] : [v === 'pedidos' ? 'pedidos' : v];
  for (const tab of alvos) {
    const cfg = ID_DESLIZAR[tab]; if (!cfg || (tab === 'emprestimos' && !gerente())) continue;
    document.querySelectorAll('main a.card').forEach(a => {
      const m = cfg[0].exec(a.getAttribute('href') || ''); if (!m || a.closest('.swr')) return;
      const w = document.createElement('div'); w.className = 'swr'; w.dataset.tab = tab; w.dataset.id = m[1]; w.dataset.edit = cfg[1](m[1]); if (tab === 'pedidos') w.dataset.acao = 'pedido'; if (tab === 'emprestimos') w.dataset.acao = 'emp';
      a.parentNode.insertBefore(w, a); w.appendChild(a);
    });
  }
};
(() => {
  let w = null, x0 = 0, y0 = 0, dx = 0, modo = '';
  const card = () => w?.firstElementChild;
  const repor = () => { const c = card(); if (c) { c.style.transition = 'transform .2s'; c.style.transform = ''; } if (w) w.classList.remove('esq', 'dir'); w = null; };
  document.addEventListener('touchstart', ev => {
    const t = ev.target.closest?.('.swr'); if (!t || ev.touches.length > 1) return;
    w = t; x0 = ev.touches[0].clientX; y0 = ev.touches[0].clientY; dx = 0; modo = ''; card().style.transition = 'none';
  }, { passive: true });
  document.addEventListener('touchmove', ev => {
    if (!w) return;
    const mx = ev.touches[0].clientX - x0, my = ev.touches[0].clientY - y0;
    if (!modo) { if (Math.abs(mx) < 8 && Math.abs(my) < 8) return; modo = Math.abs(mx) > Math.abs(my) * 1.3 ? 'h' : 'v'; }
    if (modo !== 'h') return;
    dx = Math.max(-140, Math.min(w.dataset.edit ? 140 : 0, mx)); card().style.transform = `translateX(${dx}px)`;
    w.classList.toggle('esq', dx < 0); w.classList.toggle('dir', dx > 0);
  }, { passive: true });
  document.addEventListener('touchend', async () => {
    if (!w) return;
    const alvo = w, d = dx, h = modo === 'h'; repor();
    if (!h) return;
    window.__swAgora = Date.now();
    if (alvo.dataset.acao === 'pedido') { try { if (d <= -90) await A.revisarPedido(alvo.dataset.id); else if (d >= 90) await A.aprovarPedido(alvo.dataset.id); } catch (e) { toast(e.message); } return; }
    if (alvo.dataset.acao === 'emp') { try { if (d <= -90) await A.excluirItem('emprestimos', alvo.dataset.id); else if (d >= 90) A.editarEmprestimo(alvo.dataset.id); } catch (e) { toast(e.message); } return; }
    if (d <= -90) { try { await A.excluirItem(alvo.dataset.tab, alvo.dataset.id); } catch (e) { toast(e.message); } }
    else if (d >= 90 && alvo.dataset.edit) location.hash = alvo.dataset.edit;
  });
  document.addEventListener('touchcancel', repor);
  document.addEventListener('click', ev => { if (Date.now() - (window.__swAgora || 0) < 400 && ev.target.closest('.swr')) { ev.preventDefault(); ev.stopPropagation(); } }, true);
})();
A.excluirItem = async (tab, id) => {
  if (tab === 'suporte') return A.excluirConversa(id);
  if (!gerente()) throw new Error('Apenas o gerente pode excluir.');
  if (tab === 'auditoria') return A.ocultarLancamento(id); /* só sai da lista do Início; a auditoria é preservada */
  const x = um(id); if (!x) return;
  if (tab === 'emprestimos') { if (!confirm(`Excluir o empréstimo ${x.numero} de ${clienteNome(x.cliente_id)}? O pedido volta a "pendente".`)) return; await anularEmprestimo(x, { reembolsar: false }); toast('Excluído'); return desenhar(); }
  if (tab === 'utilizadores') return A.excluirUser(id);
  const nome = x.nome || clienteNome(x.cliente_id);
  if (tab === 'clientes') {
    if (todos('emprestimos').some(e => e.cliente_id === id)) throw new Error('Este cliente tem empréstimos registados e não pode ser excluído.');
    const peds = todos('pedidos').filter(p => p.cliente_id === id);
    if (!confirm(`Excluir o cliente "${x.nome}"?${peds.length ? ` Os ${peds.length} pedido(s) dele também serão excluídos.` : ''}`)) return;
    for (const p of peds) await guardar('pedidos', { ...p, apagado: true, apagado_em: Date.now(), apagado_por: user.id, apagado_por_nome: user.nome }, 'excluiu o pedido', clienteNome(id));
    await guardar('clientes', { ...x, apagado: true, apagado_em: Date.now(), apagado_por: user.id, apagado_por_nome: user.nome }, 'excluiu o cliente', x.nome);
  } else if (tab === 'pedidos') {
    if (x.estado !== 'pendente') throw new Error('Só é possível excluir pedidos pendentes. Este pedido já foi decidido.');
    if (!confirm(`Excluir o pedido de ${nome} (${kz(x.valor)})?`)) return;
    await guardar('pedidos', { ...x, apagado: true, apagado_em: Date.now(), apagado_por: user.id, apagado_por_nome: user.nome }, 'excluiu o pedido', nome);
  } else if (tab === 'produtos') {
    if (todos('pedidos').some(p => p.produto_id === id) || todos('emprestimos').some(e => e.produto_id === id)) throw new Error('Este produto já foi usado em pedidos ou empréstimos e não pode ser excluído.');
    if (!confirm(`Excluir o produto "${x.nome}"?`)) return;
    await guardar('produtos', { ...x, apagado: true, apagado_em: Date.now(), apagado_por: user.id, apagado_por_nome: user.nome }, 'excluiu o produto', x.nome);
  } else return;
  toast('Excluído'); desenhar();
};


/* ---------- Pedidos: deslizar para a esquerda = revisar, para a direita = aprovar (também nos já decididos) ---------- */
A.revisarPedido = async id => {
  const p = um(id); if (!p) return;
  if (!gerente() && !pode('f_pedidos')) throw new Error('Não tem permissão para rever pedidos.');
  if (p.estado === 'aprovado') {
    toast('Pedido já aprovado e concluído. Reveja o contrato; para mudar condições use "Reestruturar".');
    location.hash = um('emp-' + p.id) ? '#/emprestimo/emp-' + p.id : '#/verpedido/' + p.id; return;
  }
  location.hash = '#/pedido/' + p.id; /* pendente ou recusado: abre para correcção; ao guardar, volta a avaliação */
};
A.aprovarPedido = async id => {
  const p = um(id); if (!p) return;
  if (!pode('g_aprovar')) throw new Error('Não tem permissão para aprovar pedidos.');
  if (p.estado === 'aprovado') { toast('Este pedido já foi aprovado.'); location.hash = um('emp-' + p.id) ? '#/emprestimo/emp-' + p.id : '#/verpedido/' + p.id; return; }
  if (p.estado === 'recusado') {
    const c = um(p.cliente_id); if (!clienteActivo(c)) throw new Error(msgClienteInactivo(c));
    if (!confirm('Reavaliar este pedido recusado para aprovação?')) return;
    await guardar('pedidos', { ...p, estado: 'pendente', motivo_recusa_anterior: p.motivo || p.motivo_recusa_anterior || '', motivo: '', decidido_por: '' }, 'reabriu para reavaliação', clienteNome(p.cliente_id));
  }
  location.hash = '#/verpedido/' + p.id; /* abre o formulário de decisão (já em "aprovado") */
  setTimeout(() => $('main form')?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 300);
};
A.excluirPedido = async id => { await A.excluirItem('pedidos', id); location.hash = '#/pedidos'; };


/* ---------- Reciclagem: seleccionar tudo / recuperar e eliminar seleccionados (nunca a auditoria) ---------- */
A.selTudoLix = () => { const m = $('#selTudoLix')?.checked; document.querySelectorAll('.selLix').forEach(c => c.checked = !!m); };
const idsSel = () => [...document.querySelectorAll('.selLix:checked')].map(c => c.value).filter(id => { const r = DB.mem.get(id); return r?.dados?.apagado && r.tabela !== 'auditoria'; });
A.recuperarSel = async () => {
  if (!gerente()) throw new Error('Apenas o Gerente pode recuperar registos.');
  const ids = idsSel(); if (!ids.length) throw new Error('Seleccione pelo menos um registo.');
  if (!confirm(`Recuperar ${ids.length} registo(s) seleccionado(s)?`)) return;
  for (const id of ids) {
    const r = DB.mem.get(id), d = { ...r.dados, apagado: false, recuperado_em: Date.now(), recuperado_por: user.id };
    delete d.apagado_em; delete d.apagado_por; delete d.apagado_por_nome;
    if (r.tabela === 'utilizadores') d.estado = d.estado_antes_exclusao || 'activo';
    if (d.estado_antes_exclusao) { d.estado = d.estado_antes_exclusao; delete d.estado_antes_exclusao; }
    await guardar(r.tabela, d, 'recuperou registo eliminado', d.nome || d.numero || id);
  }
  toast(`${ids.length} registo(s) recuperado(s).`); desenhar();
};
A.eliminarSel = async () => {
  if (!gerente()) throw new Error('Apenas o Gerente pode eliminar definitivamente.');
  const ids = idsSel(); if (!ids.length) throw new Error('Seleccione pelo menos um registo.');
  if (!confirm(`ATENÇÃO: eliminar definitivamente ${ids.length} registo(s) seleccionado(s)? Esta operação é irreversível. A auditoria é preservada.`)) return;
  let online = true;
  for (const id of ids) {
    const r = DB.mem.get(id), d = r.dados;
    await guardar('auditoria', { quando: Date.now(), quem: user.nome, quem_id: user.id, dispositivo: DB.meta.dispositivo, tabela: r.tabela, registo_id: id, accao: 'eliminou definitivamente', resumo: d.nome || d.numero || d.email || id });
    await Sync.agora();
    online = (await Sync.excluirDefinitivamente(id)) && online;
  }
  await Sync.agora(); toast(online ? `${ids.length} registo(s) eliminado(s) definitivamente.` : 'Exclusões guardadas. Serão sincronizadas quando houver internet.'); desenhar();
};

/* ---------- Início: lançamentos (Gerente: visualizar à direita, excluir da lista à esquerda) ---------- */
V.lancamento = id => {
  if (!gerente()) return ['Acesso reservado', '<p class="mu">Apenas o Gerente.</p>'];
  const a = um(id); if (!a) return ['Lançamento', '<p class="mu">Lançamento não encontrado.</p>'];
  const alvo = a.registo_id && um(a.registo_id) ? `<button class="btn s full" data-a="abrirRegisto" data-id="${esc(a.id)}">Abrir o registo</button>` : '';
  return ['Lançamento', linhaAud(a) + `<div class="card"><div class="row"><span class="mu">Utilizador</span><b>${esc(a.quem)}</b></div><div class="row"><span class="mu">Data e hora</span><b>${dh(a.quando)}</b></div><div class="row"><span class="mu">Acção</span><b>${esc(a.accao)}</b></div><div class="row"><span class="mu">Registo</span><b>${esc(a.tabela)}</b></div></div>${alvo}<a class="btn s full" href="#/inicio">Voltar</a>`];
};
A.abrirRegisto = id => {
  const a = um(id), rid = a?.registo_id, t = DB.mem.get(rid)?.tabela;
  const rota = { clientes: '#/cliente/', pedidos: '#/verpedido/', emprestimos: '#/emprestimo/', utilizadores: '#/utilizador/' }[t];
  if (rota) location.hash = rota + rid; else toast('Este registo não tem página própria.');
};
A.ocultarLancamento = async id => {
  if (!gerente()) throw new Error('Apenas o Gerente pode excluir lançamentos.');
  if (!confirm('Excluir este lançamento da lista do Início? O registo continua guardado na auditoria.')) return;
  const ant = um('lanc-ocultos')?.ids || [];
  await DB.gravar([['lanc_ocultos', { id: 'lanc-ocultos', ids: [...new Set([...ant, id])] }]]);
  Sync.agora(); toast('Lançamento excluído da lista.'); desenhar();
};

/* ---------- Empréstimos: deslizar (editar à direita, excluir à esquerda) e dois toques para abrir ---------- */
A.editarEmprestimo = id => {
  if (!gerente()) throw new Error('Apenas o Gerente edita empréstimos.');
  const e = um(id); if (!e) return;
  if (situacao(e).divida > 0.004) location.hash = '#/reestruturar/' + id;
  else { toast('Empréstimo liquidado: abra-o para rever o pedido ou cancelar com reembolso.'); location.hash = '#/emprestimo/' + id; }
};
async function anularEmprestimo(e, { reembolsar }) {
  const marca = { apagado: true, apagado_em: Date.now(), apagado_por: user.id, apagado_por_nome: user.nome };
  const pags = todos('pagamentos').filter(p => p.emprestimo_id === e.id && !p.estornado);
  if (pags.length && !reembolsar) throw new Error('Este empréstimo tem pagamentos recebidos. Abra-o e use "Desaprovar / cancelar o recebimento do fundo com reembolso".');
  for (const p of pags) { const original = p.valor_original ?? p.valor; await guardar('pagamentos', { ...p, valor_original: original, valor_reembolsado: original, valor: 0, estornado: true, motivo_estorno: 'Empréstimo desaprovado: reembolso total ao cliente' }, 'reembolsou', `${p.recibo} ${kz(p.valor)}`); }
  await DB.gravar(todos('prestacoes').filter(z => z.emprestimo_id === e.id).map(z => ['prestacoes', { ...z, ...marca }])); /* sem uma linha de auditoria por prestação */
  await guardar('emprestimos', { ...e, ...marca }, reembolsar ? 'desaprovou o empréstimo (com reembolso)' : 'excluiu o empréstimo', `${e.numero} · ${clienteNome(e.cliente_id)}`);
  const ped = um(e.pedido_id);
  if (ped?.estado === 'aprovado') await guardar('pedidos', { ...ped, estado: 'pendente', decidido_por: '', motivo: '' }, 'devolveu à avaliação', clienteNome(ped.cliente_id));
}
A.cancelarFundo = async id => {
  if (!gerente()) throw new Error('Apenas o Gerente pode desaprovar empréstimos.');
  const e = um(id); if (!e) return;
  const pags = todos('pagamentos').filter(p => p.emprestimo_id === id && !p.estornado), total = L.r2(pags.reduce((t, p) => t + p.valor, 0));
  if (!confirm(`Desaprovar o empréstimo ${e.numero} de ${clienteNome(e.cliente_id)} e cancelar o recebimento do fundo?${pags.length ? `\n\nSerão reembolsados ${kz(total)} já pagos pelo cliente.` : ''}\n\nO pedido volta a "pendente" para nova decisão.`)) return;
  await anularEmprestimo(e, { reembolsar: true });
  toast('Empréstimo desaprovado.'); location.hash = '#/emprestimos'; desenhar();
};
document.addEventListener('click', ev => { /* dois toques para abrir (só Gerente) */
  const a = ev.target.closest?.('.swr[data-acao=emp] a.card'); if (!a) return;
  ev.preventDefault();
  const agora = Date.now();
  if (window.__ultTap && window.__ultTap.a === a && agora - window.__ultTap.t < 500) { window.__ultTap = null; location.hash = a.getAttribute('href'); return; }
  window.__ultTap = { a, t: agora };
}, true);


/* ---------- Registos de saldo antigos: seleccionar e excluir (vão para a Reciclagem) ---------- */
A.selTudoMov = () => { const m = $('#selTudoMov')?.checked; document.querySelectorAll('.selMov').forEach(c => c.checked = !!m); };
A.excluirMovSel = async () => {
  if (!gerente()) throw new Error('Apenas o Gerente pode excluir registos de saldo.');
  const ids = [...document.querySelectorAll('.selMov:checked')].map(c => c.value).filter(id => um(id));
  if (!ids.length) throw new Error('Seleccione pelo menos um registo.');
  if (!confirm(`Excluir ${ids.length} registo(s) de saldo? Deixam de contar no saldo e ficam na Reciclagem, onde pode recuperá-los.`)) return;
  for (const id of ids) await guardar('caixa', { ...um(id), apagado: true, apagado_em: Date.now(), apagado_por: user.id, apagado_por_nome: user.nome }, 'excluiu registo de saldo', kz(um(id).valor));
  toast(`${ids.length} registo(s) excluído(s).`); desenhar();
};
