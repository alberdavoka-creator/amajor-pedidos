'use strict';
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hoje = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const kz = v => { const n = Number(v || 0), [i, d] = Math.abs(n).toFixed(2).split('.'); return (n < 0 && Number(Math.abs(n).toFixed(2)) > 0 ? '-' : '') + i.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ',' + d + ' Kz'; }; /* 3 000,00 Kz */
const dt = s => s ? s.slice(0, 10).split('-').reverse().join('/') : '';
const dh = t => new Date(t).toLocaleString('pt-PT');
const todos = DB.todos, um = DB.um;
let user = null;
/* PCA e Subgerente têm as mesmas permissões do Gerente */
const ehGer = p => p === 'gerente' || p === 'pca';
const PERFIS = [['pca', 'PCA'], ['gerente', 'Gerente'], ['subgerente', 'Subgerente'], ['operador', 'Operador']];
const ordemPerfil = u => PERFIS.findIndex(x => x[0] === u.perfil);
const nomePerfil = p => (PERFIS.find(x => x[0] === p) || [p, p])[1];
const gerente = () => ehGer(user?.perfil);

/* ---------- Permissões do operador (definidas pelo gerente) ---------- */
const PERM = [
  ['Pode visualizar', [['v_indicadores', 'Indicadores do Início (carteira, vencido, recebido, pedidos)'], ['v_saldo', 'Saldo da conta no Início'], ['v_lanc_op', 'Últimos lançamentos do Operador (os seus, do dia)'], ['v_lanc_ger', 'Últimos lançamentos do Gerente (do dia)'], ['v_cobrancas', 'Cobranças e crédito vencido'], ['v_produtos', 'Produtos de empréstimo'], ['v_relatorios', 'Relatórios da carteira e dos pagamentos']]],
  ['Pode fazer', [['f_clientes', 'Cadastrar e editar clientes'], ['f_pedidos', 'Registar pedidos de empréstimo'], ['f_pagamentos', 'Receber pagamentos e emitir recibos'], ['f_notificar', 'Enviar notificações (SMS, WhatsApp, e-mail)']]],
  ['Pode gerir', [['g_aprovar', 'Aprovar pedidos'], ['g_editar_ped', 'Editar pedidos'], ['g_recusar', 'Recusar pedidos'], ['g_reestruturar', 'Reestruturar empréstimos / mudar taxa'], ['g_reembolsar', 'Reembolsar pagamentos'], ['g_produtos', 'Criar e editar produtos']]],
  ['Pode imprimir e exportar', [['i_fecho', 'Relatório de fecho do dia (o seu)'], ['i_recibo', 'Recibos'], ['i_termo', 'Termo de contrato do pedido'], ['i_requisitos', 'Requisitos de qualificação ao crédito'], ['i_plano', 'Plano de pagamento e extracto do cliente'], ['i_tabelas', 'Tabelas e requisitos da empresa'], ['e_excel', 'Exportar para Excel'], ['copia', 'Cópia de segurança (ficheiro com todos os dados)']]]
];
const PERM_DEF = { copia: false, g_decidir: false, g_aprovar: false, g_recusar: false, g_reestruturar: false, g_reembolsar: false, g_produtos: false }; /* o que não estiver aqui é permitido por defeito */
const PERM_LEG = { g_aprovar: 'g_decidir', g_recusar: 'g_decidir', v_lanc_op: 'v_lancamentos', v_lanc_ger: 'v_lancamentos' }; /* operadores criados antes da separação mantêm o que já tinham */
const permVal = (p, k) => p?.[k] ?? p?.[PERM_LEG[k]] ?? PERM_DEF[k] ?? true;
const pode = k => gerente() || permVal(user?.perm, k);
const veLanc = () => pode('v_lanc_op') || pode('v_lanc_ger');
const permDoForm = fd => { const p = Object.fromEntries(PERM.flatMap(([, l]) => l.map(([k]) => [k, fd.get('perm_' + k) === '1']))); p.g_decidir = p.g_aprovar || p.g_recusar; return p; };
const htmlPerms = (perm, perfil) => `<div class="perms" ${ehGer(perfil) ? 'hidden' : ''}><h2>Permissões</h2><div class="dica">Marque o que este utilizador pode ver, fazer e imprimir.</div><div class="pbt"><button type="button" class="btn s" data-a="permMarcar" data-id="1">Marcar todas</button><button type="button" class="btn s" data-a="permMarcar" data-id="0">Limpar</button></div>${PERM.map(([g, l]) => `<h3>${esc(g)}</h3>${l.map(([k, t]) => `<label class="chk"><input type="checkbox" name="perm_${k}" value="1" ${permVal(perm, k) ? 'checked' : ''}> ${esc(t)}</label>`).join('')}`).join('')}</div>`;
/* o operador só vê da auditoria o que ele próprio ou o gerente lançaram, sem utilizadores, empresa, produtos, caixa e exclusões */
const AUD_RESERVADA = new Set(['utilizadores', 'empresa', 'produtos', 'caixa', 'configuracoes']);
const perfilAut = a => (a.quem_id && um(a.quem_id)?.perfil) || todos('utilizadores').find(u => u.nome === a.quem)?.perfil;
const auditVisivel = a => gerente() || (!AUD_RESERVADA.has(a.tabela) && !/^excluiu/.test(a.accao || '') && (a.quem_id === user?.id || a.quem === user?.nome || ehGer(perfilAut(a))));
const empresa = () => {
  const e = { id: 'empresa', nome: 'Comércio e Prestação de Serviços, Lda', nif: '5001964143', morada: '', telefone: '', email: '', slogan: '', local: '', subgerente: '', rodape: '', ...um('empresa') };
  if (!e.morada_rua && !e.morada_casa && !e.morada_cidade && e.morada) e.morada_rua = e.morada; /* morada antiga passa para a 1.ª linha */
  if (!e.rep1_nome && e.representante_nome) { e.rep1_nome = e.representante_nome; e.rep1_cargo = e.representante_cargo || ''; }
  const m = [e.morada_rua, e.morada_casa && 'Casa ' + e.morada_casa, e.morada_cidade].filter(Boolean).join(', ');
  if (m) e.morada = m;
  return e;
};
/* AMAJOR só aparece como logotipo: tira o prefixo "AMAJOR –" de nomes já gravados */
const nomeEmp = x => String(x.nome || '').replace(/^\s*AMAJOR\s*[–—-]?\s*/i, '').trim() || 'Comércio e Prestação de Serviços, Lda';
const TAXAS = [10, 10.5, 11, 11.5, 12, 12.5, ...Array.from({ length: 18 }, (_, i) => 15 + i * 5)]; /* 10%, 11%, 11,5%, 12%, 12,5%, 15%, 20% ... 100% */
const pct = n => String(n).replace('.', ',') + '%';
const COMISSOES = [0, 1, 1.5, 2, 2.5, 3, 4, 5, 7.5, 10], ESFORCOS = [10, 15, 20, 25, 30, 35, 40, 45, 50, 60, 70];
const opPct = (lista, v) => { const l = [...lista], n = Number(v); if (v !== '' && v != null && isFinite(n) && !l.includes(n)) l.push(n); return l.sort((x, y) => x - y).map(n => [String(n), pct(n)]); };
const valPadrao = (v, padrao) => v === '' || v == null ? padrao : v;
let PRE_APROVAR = null;
const opTaxa = v => { const l = [...TAXAS], n = Number(v); if (v !== '' && v != null && isFinite(n) && n > 0 && !l.includes(n)) l.push(n); return l.sort((a, b) => a - b).map(n => [String(n), pct(n)]); };
let codigoForm = '';
const LOGO = '<img class="logo" src="logo.gif" alt="AMAJOR">';
const LOGO_TELA = LOGO + '<div class="slogan">COMÉRCIO E PRESTAÇÃO DE SERVIÇOS, LDA.</div>';
const camposEmpresa = () => [
  F('', 'I. Identificação da empresa', 'secao'),
  F('nome', 'Denominação Social', 'text', { req: 1 }), F('nif', 'NIF', 'text', { req: 1, valida: vNif, dica: '9 a 14 letras ou dígitos, sem espaços.' }),
  F('natureza_juridica', 'Natureza Jurídica', 'text', { dica: 'Ex.: Sociedade por quotas.' }),
  F('morada_rua', 'Sede Social: Rua/Bairro', 'text', { dica: 'Ex.: Rua da Missão, Bairro Maculusso.' }), F('morada_casa', 'Sede Social: Casa', 'text', { dica: 'Número da casa ou do edifício.' }), F('morada_cidade', 'Sede Social: Cidade/Distrito', 'text', { dica: 'Ex.: Luanda, Ingombota.' }),
  F('capital_social', 'Capital Social', 'text', { dica: 'Ex.: 100.000,00 Kz.' }),
  F('', 'II. Contactos da empresa', 'secao'),
  F('telefone', 'Telefone', 'tel', { valida: vTel, dica: '9 dígitos, começa por 9 (ex.: 923 456 789).' }), F('email', 'E-mail', 'email', { valida: vEmail }),
  F('', 'III. Representação legal: Primeiro Representante', 'secao'),
  F('rep1_nome', 'Nome Completo', 'text'), F('rep1_cargo', 'Cargo', 'text', { dica: 'Ex.: Director Executivo.' }), F('rep1_telefone', 'Contactos: Telefone', 'tel', { valida: vTel }), F('rep1_email', 'Contactos: E-mail', 'email', { valida: vEmail }),
  F('', 'III. Representação legal: Segundo Representante', 'secao'),
  F('rep2_nome', 'Nome Completo', 'text'), F('rep2_cargo', 'Cargo', 'text'), F('rep2_telefone', 'Contactos: Telefone', 'tel', { valida: vTel }), F('rep2_email', 'Contactos: E-mail', 'email', { valida: vEmail }),
  F('', 'IV. Actividade empresarial', 'secao'),
  F('objecto_social', 'Objecto Social', 'textarea'), F('sector_actividade', 'Sector de Actividade', 'text'),
  F('', 'Documentos impressos', 'secao'),
  F('slogan', 'Slogan (aparece no cabeçalho dos documentos)', 'text'), F('local', 'Local de emissão (para a data dos documentos)', 'text', { dica: 'Ex.: Cuito - Bié. Se ficar vazio, usa Cuito - Bié.' }), F('pca', 'Nome do PCA (assinatura dos documentos)', 'text', { dica: 'Se ficar vazio, usa Amáuro Jorge.' }), F('subgerente', 'Nome do Subgerente (assinatura do Termo)', 'text'), F('rodape', 'Rodapé personalizado (opcional; se vazio, usa NIF, morada e contactos)', 'textarea')];

function toast(m) { const t = $('#toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(toast.h); toast.h = setTimeout(() => t.style.display = 'none', 3500); }
const tag = e => `<span class="tag ${/atraso|vencida|recusado|bloqueado|estornado|suspenso|desactivado/.test(e) ? 'er' : /liquidado|paga|aprovado|^activo/.test(e) ? 'ok' : /pendente|parcial|reestruturado|avalia/.test(e) ? 'av' : ''}">${esc(e)}</span>`;

/* ---------- Definição das fichas (tabelas) ---------- */
const F = (k, r, t = 'text', extra = {}) => ({ k, r, t, ...extra });
const SIM = (...o) => ({ o });
const clienteNome = id => um(id)?.nome || '—';
const opClientes = () => todos('clientes').sort((a, b) => a.nome.localeCompare(b.nome)).map(c => [c.id, c.nome]);
const opEmp = () => todos('emprestimos').map(e => [e.id, e.numero + ' · ' + clienteNome(e.cliente_id)]);
const E = {
  clientes: { t: 'Clientes', s: 'Cliente', campos: [
    F('nome', 'Nome completo', 'text', { req: 1, valida: vNomeCompleto, dica: 'Escreva o nome completo, como consta no BI ou passaporte.' }),
    F('nascimento', 'Data de nascimento', 'date', { valida: vIdade, dica: 'O cliente tem de ter 18 anos ou mais.' }),
    F('sexo', 'Sexo', 'select', { o: [['', '— escolha —'], ['Feminino', 'Feminino'], ['Masculino', 'Masculino']], req: 1, dica: 'Define Sr./Sra. e a concordância em todos os documentos.' }),
    F('estado_civil', 'Estado civil', 'select', SIM('', 'Solteiro(a)', 'Casado(a)', 'União de facto', 'Divorciado(a)', 'Viúvo(a)')),
    F('naturalidade_provincia', 'Naturalidade: província'), F('naturalidade_municipio', 'Naturalidade: município'),
    F('documento', 'N.º do BI ou passaporte', 'text', { req: 1, unico: 1, valida: vDoc, dica: 'Sem espaços nem símbolos (ex.: 000123456LA041). Confira com o documento original.' }),
    F('documento_validade', 'Validade do documento', 'date', { valida: vFuturo, dica: 'O documento não pode estar caducado.' }),
    F('documento_emissao', 'Data de emissão do documento', 'date', { valida: v => v > hoje() ? 'A data de emissão não pode ser futura.' : '', dica: 'Consta no BI. Usada no termo de contrato.' }),
    F('nif', 'NIF', 'text', { valida: vNif, dica: '9 a 14 letras ou dígitos, sem espaços.' }),
    F('telefone', 'Telefone', 'tel', { req: 1, valida: vTel, dica: '9 dígitos, começa por 9 (ex.: 923 456 789). Usado nas notificações SMS e WhatsApp.' }),
    F('telefone_alternativo', 'Número alternativo', 'tel', { valida: vTel }),
    F('email', 'Email', 'email', { valida: vEmail, dica: 'Necessário para enviar notificações por e-mail.' }),
    F('pais', 'País', 'fixo', { fixo: 'Angola' }),
    F('provincia', 'Província', 'select', { o: opProv, dica: 'Escolha a província; depois aparecem os municípios dela.' }),
    F('municipio', 'Município', 'select', { o: opMun, dep: 'provincia', dica: 'Só aparecem os municípios da província escolhida.' }),
    F('municipio_outro', 'Outro município (só se não constar da lista)', 'text'),
    F('bairro', 'Bairro', 'text', { dica: 'Preencha à mão.' }), F('rua', 'Rua', 'text', { dica: 'Preencha à mão.' }), F('casa', 'Número da casa', 'text', { dica: 'Preencha à mão. Se não tiver número, escreva S/N.' }),
    F('profissao', 'Profissão'), F('sector', 'Sector', 'select', SIM('', 'Público', 'Privado')), F('empregador', 'Entidade empregadora'),
    F('rendimento', 'Rendimento mensal (Kz)', 'number', { dica: 'Necessário para analisar pedidos de crédito.' }), F('outras_dividas', 'Outras dívidas (prestação mensal, Kz)', 'number'), F('banco', 'Banco', 'select', { o: (v, val) => opBanco(v) }), F('banco_outro', 'Outro banco (se não constar da lista)'), F('agencia', 'Agência'), F('conta', 'N.º da conta bancária'), F('iban', 'IBAN', 'text', { valida: vIban, dica: 'AO06 já está preenchido: escreva os 21 dígitos restantes.' }),
    F('registo', 'Data de registo', 'date', { def: hoje }), F('estado', 'Estado do Cliente', 'select', { o: ESTADOS_CLIENTE, dica: 'Só clientes Activos podem pedir crédito.' })] },
  produtos: { t: 'Produtos de empréstimo', s: 'Produto', gerente: 1, campos: [
    F('nome', 'Nome', 'text', { req: 1 }), F('taxa', 'Taxa (% sobre o valor solicitado; ao mês nos outros tipos)', 'select', { o: opTaxa, num: 1, req: 1 }), F('tipo_juro', 'Tipo de juro', 'select', SIM('global')),
    F('regime', 'Regime da taxa', 'select', SIM('fixa', 'variável')), F('metodo', 'Amortização (juro composto)', 'select', { o: [['price', 'Prestações constantes'], ['sac', 'Amortização constante']] }),
    F('minimo', 'Valor mínimo (Kz)', 'number', { req: 1 }), F('maximo', 'Valor máximo (Kz)', 'number', { req: 1 }), F('prazo_max', 'Prazo máximo (meses)', 'number', { req: 1, valida: vInt1, dica: 'Número inteiro de meses.' }),
    F('comissao', 'Comissão (% descontada no desembolso)', 'number', { valida: vPct, dica: 'Entre 0 e 100.' }), F('seguro', 'Seguro (% repartido pelas prestações)', 'number', { valida: vPct, dica: 'Mantenha 0: o total a pagar é sempre o capital + a taxa.' }),
    F('taxa_mora', 'Taxa de mora (% ao mês)', 'number', { valida: vPct, dica: 'Entre 0 e 100.' }), F('carencia', 'Dias de carência antes da mora', 'number', { valida: vDias, dica: 'Número inteiro de dias (0 a 365).' })] },
  garantias: { t: 'Garantias', s: 'Garantia', campos: [
    F('emprestimo_id', 'Empréstimo', 'select', { o: opEmp, req: 1 }), F('tipo', 'Tipo', 'select', SIM('Viatura', 'Imóvel', 'Equipamento', 'Electrodoméstico', 'Salário', 'Outro')),
    F('descricao', 'Descrição', 'textarea', { req: 1 }), F('valor', 'Valor avaliado (Kz)', 'number'), F('documentos', 'Documentos entregues')] },
  fiadores: { t: 'Fiadores', s: 'Fiador', campos: [
    F('emprestimo_id', 'Empréstimo', 'select', { o: opEmp, req: 1 }), F('nome', 'Nome', 'text', { req: 1 }), F('documento', 'N.º do BI'), F('nif', 'NIF'),
    F('telefone', 'Contacto', 'tel'), F('rendimento', 'Rendimento mensal (Kz)', 'number'), F('relacao', 'Relação com o cliente')] },
  contactos: { t: 'Contactos de cobrança', s: 'Contacto de cobrança', campos: [
    F('emprestimo_id', 'Empréstimo', 'select', { o: opEmp, req: 1 }), F('data', 'Data', 'date', { def: hoje, req: 1 }), F('meio', 'Meio', 'select', SIM('Telefone', 'SMS/WhatsApp', 'Visita', 'Carta')),
    F('nota', 'Resultado do contacto', 'textarea', { req: 1 }), F('promessa_data', 'Promessa de pagamento (data)', 'date'), F('promessa_valor', 'Valor prometido (Kz)', 'number'),
    F('responsavel', 'Responsável', 'text', { def: () => user.nome })] },
  documentos: { t: 'Documentos', s: 'Documento', campos: [
    F('tipo', 'Tipo', 'select', { o: () => TIPOS_DOC, dica: 'Escolha o tipo certo: o app usa-o para verificar os requisitos de qualificação ao crédito.' }),
    F('cliente_id', 'Cliente', 'select', { o: () => [['', '—'], ...opClientes()] }),
    F('entrega', 'Data de entrega', 'date', { def: hoje }), F('validade', 'Validade', 'date'), F('ficheiro', 'Ou ficheiro PDF (máx. 1 MB)', 'file')] }
};

/* ---------- Auditoria e gravação ---------- */
const semSegredos = o => o && Object.fromEntries(Object.entries(o).filter(([k]) => !['hash', 'sal', 'rec_hash', 'rec_sal', 'perguntas', 'conteudo'].includes(k)));
function auditar(tabela, novo, antes, accao, resumo) {
  const a = semSegredos(antes), n = semSegredos(novo), alt = {};
  if (a) for (const k in n) if (JSON.stringify(a[k]) !== JSON.stringify(n[k])) alt[k] = [a[k] ?? '', n[k]];
  return ['auditoria', { quando: Date.now(), quem: user?.nome || 'sistema', quem_id: user?.id, dispositivo: DB.meta.dispositivo, tabela, registo_id: novo.id, accao: accao || (antes ? 'alterou' : 'criou'), resumo: resumo || novo.nome || novo.numero || novo.recibo || novo.tipo || clienteNome(um(novo.emprestimo_id)?.cliente_id || novo.cliente_id), alteracoes: alt }];
}
async function guardar(tabela, dados, accao, resumo) {
  const antes = dados.id ? um(dados.id) : null;
  dados.id ||= DB.uid();
  if (!antes) { dados.criado_por ||= user?.id; dados.criado_em ||= Date.now(); } /* quem registou e quando (para o fecho do dia) */
  else if (antes.criado_por && !dados.criado_por) { dados.criado_por = antes.criado_por; dados.criado_em = antes.criado_em; }
  await DB.gravar([[tabela, dados], auditar(tabela, dados, antes, accao, resumo)]);
  Sync.agora();
  return dados;
}
function numero(prefixo, tabela, campo) {
  const p = `${prefixo}-${DB.meta.dispositivo}-`;
  const m = Math.max(0, ...todos(tabela).map(x => x[campo]?.startsWith(p) ? +x[campo].slice(p.length) : 0));
  return p + String(m + 1).padStart(4, '0');
}

/* ---------- Cálculos sobre a carteira ---------- */
function situacao(e, ref = hoje()) {
  const f = x => x.emprestimo_id === e.id;
  return L.resumo(e, todos('prestacoes').filter(f), todos('pagamentos').filter(f), ref);
}
const carteira = () => todos('emprestimos').map(e => ({ e, s: situacao(e) }));

/* ---------- Formulários ---------- */
const enviarForms = {};
class ErroCampo extends Error { constructor(campo, msg) { super(msg); this.campo = campo; } }
class ErrosForm extends Error { constructor(erros) { super('Corrija os campos assinalados'); this.erros = erros; } }
const optHtml = (ops, v) => ops.map(o => { const [a, b] = Array.isArray(o) ? o : [o, o || '—']; return `<option value="${esc(a)}" ${String(a) === String(v) ? 'selected' : ''}>${esc(b)}</option>`; }).join('');
function form(campos, val, botao, aoGravar, idf = 'f') {
  enviarForms[idf] = async fd => {
    const d = {}, erros = {};
    for (const c of campos) {
      if (c.t === 'file' || c.t === 'fixo' || c.t === 'secao' || c.t === 'perms') continue;
      let v = String(fd.get(c.k) ?? '').trim();
      if (v && c.valida === vIban) v = 'AO06' + v.replace(/\D/g, '');
      if (v && c.valida === vTel) v = telLimpo(v);
      if (c.req && !v) { erros[c.k] = 'Campo obrigatório. ' + (c.dica || 'Preencha: ' + c.r + '.'); continue; }
      if (c.t === 'number' || c.num) {
        const bruto = v; v = v === '' ? 0 : Number(v.replace(/\s/g, '').replace(',', '.'));
        if (!isFinite(v) || v < 0) { erros[c.k] = 'Valor inválido. Use só números positivos (ex.: 1500 ou 1500,50).'; continue; }
        if (bruto && c.valida) { const m = c.valida(v, fd); if (m) { erros[c.k] = m; continue; } }
      } else if (v && c.valida) { const m = c.valida(v, fd); if (m) { erros[c.k] = m; continue; } }
      d[c.k] = v;
    }
    if (Object.keys(erros).length) throw new ErrosForm(erros);
    await aoGravar(d, fd);
  };
  return `<form id="${idf}" novalidate>${campos.map(c => {
    if (c.t === 'secao') return `<h2>${esc(c.r)}</h2>`;
    if (c.t === 'perms') return htmlPerms(val.perm, val.perfil);
    const v = val[c.k] ?? (typeof c.def === 'function' ? c.def() : c.def ?? '');
    let i;
    if (c.t === 'fixo') i = `<input value="${esc(c.fixo)}" disabled>`;
    else if (c.t === 'select') { const ops = typeof c.o === 'function' ? c.o(v, val) : c.o; i = `<select name="${c.k}" ${c.dep ? `data-dep="${c.dep}"` : ''}>${optHtml(ops, v)}</select>`; }
    else if (c.t === 'textarea') i = `<textarea name="${c.k}" rows="3">${esc(v)}</textarea>`;
    else if (c.t === 'file') i = `<input type="file" name="${c.k}" accept="image/*,application/pdf" ${c.multiple ? 'multiple' : ''}>`;
    else if (c.ic) i = `<div class="campo"><span class="ic">${c.ic}</span><input name="${c.k}" placeholder="${esc(c.ph || c.r)}" type="${c.t}" autocomplete="off" autocapitalize="none" value="${esc(v)}">${c.olho ? `<span class="olho" role="button" tabindex="0" aria-label="Mostrar palavra-passe" data-a="verSenha">${IC.olhoOff}</span>` : ''}</div>`;
    else if (c.valida === vTel || c.valida === vIban) {
      const tel = c.valida === vTel, resto = tel ? telLimpo(v) : String(v).replace(/\s/g, '').replace(/^AO06/i, '');
      i = `<div style="display:flex;align-items:center;gap:8px"><b>${tel ? '+244' : 'AO06'}</b><input name="${c.k}" type="tel" inputmode="numeric" maxlength="${tel ? 9 : 21}" value="${esc(resto)}" style="flex:1;min-width:0"></div>`;
    }
    else i = `<input name="${c.k}" ${c.ph ? `placeholder="${esc(c.ph)}"` : ''} type="${c.t === 'number' ? 'text' : c.t}" ${c.t === 'number' ? 'inputmode="decimal"' : ''} ${c.t === 'password' ? 'autocomplete="off"' : ''} value="${esc(v)}">`;
    return `<label>${esc(c.r)}${c.req ? ' *' : ''}</label>${i}${c.dica ? `<div class="dica">${esc(c.dica)}</div>` : ''}`;
  }).join('')}<button class="btn full">${esc(botao)}</button></form>`;
}
/* mostra, junto de cada campo com problema, o aviso do que o operador deve fazer */
function falhaForm(e, f) {
  const erros = e instanceof ErrosForm ? e.erros : e instanceof ErroCampo ? { [e.campo]: e.message } : null;
  if (!erros) return toast(e.message);
  f ||= $('#f'); let primeiro = null; const soltos = [];
  f?.querySelectorAll('.erro').forEach(x => x.remove()); f?.querySelectorAll('.inv').forEach(x => x.classList.remove('inv'));
  for (const [k, m] of Object.entries(erros)) {
    const el = f?.querySelector(`[name="${k}"]`);
    if (!el) { soltos.push(m); continue; }
    el.classList.add('inv');
    const el0 = el.closest('.campo') || (el.previousElementSibling?.tagName === 'B' ? el.parentElement : el), ref = el0.nextElementSibling?.classList.contains('dica') ? el0.nextElementSibling : el0;
    ref.insertAdjacentHTML('afterend', `<div class="erro">⚠ ${esc(m)}</div>`);
    primeiro ||= el;
  }
  if (primeiro) primeiro.scrollIntoView({ block: 'center', behavior: 'smooth' });
  const n = Object.keys(erros).length;
  toast(soltos[0] || (n > 1 ? `Corrija os ${n} campos assinalados a vermelho.` : 'Corrija o campo assinalado a vermelho.'));
}
function lerFicheiro(f) {
  const url = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); });
  if (!f.type.startsWith('image/')) { if (f.size > 1048576) throw new Error('O ficheiro excede 1 MB'); return url(f); }
  return createImageBitmap(f).then(img => {
    const k = Math.min(1, 1200 / Math.max(img.width, img.height)), c = document.createElement('canvas');
    c.width = img.width * k; c.height = img.height * k; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.7);
  });
}

/* ---------- Autenticação local ---------- */
async function hashSenha(senha, sal) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(senha), 'PBKDF2', false, ['deriveBits']);
  const b = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(sal), iterations: 150000 }, k, 256);
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
const camposUser = novo => [F('nome', 'Nome', 'text', { req: 1 }), F('login', 'Utilizador (login)', 'text', { req: 1 }), F('sexo', 'Sexo', 'select', SIM('', 'Feminino', 'Masculino')), F('nascimento', 'Data de nascimento', 'date', { dica: 'Usada para a mensagem de felicitações no seu aniversário.' }), F('email', 'E-mail', 'email', { req: 1 }), F('telefone', 'Telefone', 'tel', { req: 1, valida: vTel }), F('senha', novo ? 'Palavra-passe (mín. 6)' : 'Nova palavra-passe (vazio = manter)', 'password', { req: novo, dica: 'Pelo menos 6 caracteres.' })];
async function prepararUser(d, antes) {
  d.login = d.login.toLowerCase();
  if (todos('utilizadores').some(u => u.login === d.login && u.id !== antes?.id)) throw new ErroCampo('login', 'Esse login já existe: escolha outro.');
  d.email = d.email.trim().toLowerCase();
  if (todos('utilizadores').some(u => u.email?.toLowerCase() === d.email && u.id !== antes?.id)) throw new ErroCampo('email', 'Este e-mail já está cadastrado.');
  const { senha, ...r } = d, u = { ...antes, ...r };
  if (senha) { if (senha.length < 6) throw new ErroCampo('senha', 'A palavra-passe precisa de pelo menos 6 caracteres.'); u.sal = DB.uid(); u.hash = await hashSenha(senha, u.sal); }
  return u;
}

/* ---------- Ecrãs ---------- */
const IC = {
  user: '<svg viewBox="0 0 24 24"><circle cx="12" cy="7.5" r="4.5"/><path d="M3 21c0-5 4-8 9-8s9 3 9 8z"/></svg>',
  cadeado: '<svg viewBox="0 0 24 24"><path d="M12 1.5a5 5 0 0 0-5 5V9H5.5A1.5 1.5 0 0 0 4 10.5v10A1.5 1.5 0 0 0 5.5 22h13a1.5 1.5 0 0 0 1.5-1.5v-10A1.5 1.5 0 0 0 18.5 9H17V6.5a5 5 0 0 0-5-5zm0 2.5a2.5 2.5 0 0 1 2.5 2.5V9h-5V6.5A2.5 2.5 0 0 1 12 4zm0 8.5a2 2 0 0 1 1 3.7V18h-2v-1.8a2 2 0 0 1 1-3.7z"/></svg>',
  olhoOn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M1.5 12S5.5 4.5 12 4.5 22.5 12 22.5 12 18.5 19.5 12 19.5 1.5 12 1.5 12z"/><circle cx="12" cy="12" r="3.2" fill="currentColor"/></svg>',
  olhoOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M1.5 12S5.5 4.5 12 4.5 22.5 12 22.5 12 18.5 19.5 12 19.5 1.5 12 1.5 12z"/><circle cx="12" cy="12" r="3.2" fill="currentColor"/><path d="M3.5 21 20.5 3"/></svg>',
  entrar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h5a1.5 1.5 0 0 1 1.5 1.5v13A1.5 1.5 0 0 1 19 20h-5"/><path d="M3 12h11M10 7.5 14.5 12 10 16.5"/></svg>',
  digital: '<i class="mk" style="--m:url(ic-digital.png)"></i>',
  roda: '<svg viewBox="0 0 24 24"><path d="M19.4 13a7.600 7.600 0 0 0 0-2l2.100-1.600a.5.5 0 0 0 .1-.6l-2-3.500a.5.5 0 0 0-.6-.2l-2.500 1a7.300 7.300 0 0 0-1.700-1l-.4-2.600a.5.500 0 0 0-.5-.4h-4a.5.5 0 0 0-.5.4l-.4 2.600a7.300 7.300 0 0 0-1.700 1l-2.500-1a.5.5 0 0 0-.6.2l-2 3.500a.5.5 0 0 0 .1.6L4.600 11a7.600 7.600 0 0 0 0 2l-2.100 1.600a.5.5 0 0 0-.1.6l2 3.500a.5.5 0 0 0 .6.2l2.500-1a7.300 7.300 0 0 0 1.700 1l.4 2.600a.5.5 0 0 0 .5.4h4a.5.5 0 0 0 .5-.4l.4-2.600a7.300 7.300 0 0 0 1.700-1l2.500 1a.5.5 0 0 0 .6-.2l2-3.500a.5.5 0 0 0-.1-.6zM12 15.500a3.500 3.500 0 1 1 0-7 3.500 3.500 0 0 1 0 7z"/></svg>',
  mao: '<i class="mk" style="--m:url(ic-mao.png)"></i>'
};
let avisoLogin = '';
function ecraEntrada(modo) {
  $('header').innerHTML = '<h1>AmaJor 1.0</h1>'; $('nav').innerHTML = '';
  const vazio = !todos('utilizadores').length;
  if (modo === 'nuvem') { $('main').innerHTML = `<h2>Ligar a uma empresa existente</h2><p class="mu">Use os dados do projecto Supabase criado pelo gerente.</p>${formNuvem(() => ecraEntrada())}<button class="btn s full" data-a="entrada">Voltar</button>`; return; }
  if (vazio) {
    $('main').innerHTML = `${LOGO_TELA}<h2>Primeira utilização</h2><p class="mu">No telefone do gerente, crie a conta. Nos outros telefones, ligue-se à empresa.</p><button class="btn s full" data-a="entradaNuvem">Já existe: ligar este telefone</button><h2>Criar conta do gerente</h2>` +
      form(camposUser(true), {}, 'Criar e entrar', async d => {
        const u = await prepararUser(d); u.perfil = 'gerente'; u.estado = 'activo'; u.id = DB.uid(); user = u;
        await guardar('utilizadores', u);
        const base = { tipo_juro: 'global', regime: 'fixa', metodo: 'price', comissao: 2, seguro: 0, taxa_mora: 5, carencia: 3 };
        for (const [nome, taxa, minimo, maximo, prazo_max] of [['Crédito a curto prazo', 50, 50000, 200000, 3], ['Crédito a médio prazo', 50, 300000, 500000, 4], ['Crédito a longo prazo', 50, 800000, 1500000, 8], ['Crédito habitacional', 50, 2000000, 4000000, 12]])
          await guardar('produtos', { ...base, nome, taxa, minimo, maximo, prazo_max });
        entrar(u);
      });
    return;
  }
  $('header').innerHTML = ''; /* sem barra no topo: o ecrã de entrada ocupa tudo */
  $('main').innerHTML = avisoEntrada() + `<div class="login"><div class="lg-topo">${LOGO}
    <div class="lg-bv"><span class="ic">${IC.mao}</span><span class="sep"></span><div><b>Bem-vindo!</b><span>Faça o seu login para continuar</span></div></div>` +
    form([F('login', 'Utilizador', 'text', { req: 1, ph: 'Utilizador', ic: IC.user }), F('senha', 'Palavra-passe', 'password', { req: 1, ph: 'Palavra-passe', ic: IC.cadeado, olho: 1, dica: `Tem ${MAX_TENT} tentativas. Depois, o acesso fica bloqueado neste telefone.` })], {}, 'Entrar', async d => {
      const login = d.login.toLowerCase(), u = todos('utilizadores').find(x => x.login === login && x.estado === 'activo');
      if (tentBloqueado(login, u)) { avisoLogin = msgBloqueio(u); return ecraEntrada(); }
      if (!u || await hashSenha(d.senha, u.sal) !== u.hash) {
        const n = tentFalhou(login, u), r = MAX_TENT - n;
        if (r <= 0) { avisoLogin = msgBloqueio(u); return ecraEntrada(); }
        throw new ErroCampo('senha', `Palavra-passe incorrecta (tentativa ${n} de ${MAX_TENT}). ` + (r === 1 ? 'Resta 1 tentativa: se falhar, o acesso fica bloqueado neste telefone.' : `Restam ${r} tentativas.`));
      }
      tentLimpar(login); entrar(u);
    }) + `<div class="lg-ac"><button type="button" class="lg-l" data-a="bioEntrar"><span class="ic">${IC.digital}</span>Acesso Biométrico</button><span class="sep"></span><button type="button" class="lg-l" data-a="defLogin"><span class="ic">${IC.roda}</span>Definições</button></div>` + ajudaEntrada() + `</div>
    <div class="lg-onda"><svg viewBox="0 0 400 120" preserveAspectRatio="none" aria-hidden="true"><path d="M0 28 C90 52 170 60 260 46 C320 36 365 22 400 6 L400 120 L0 120Z" fill="#00c8f0"/><path d="M0 52 C80 70 150 80 240 66 C310 55 360 44 400 38 L400 120 L0 120Z" fill="#0a56d6"/><path d="M0 84 C100 70 200 62 400 58 L400 120 L0 120Z" fill="#0847b8"/></svg><p>AmaJor © ${new Date().getFullYear()}. Todos os direitos reservados.</p></div></div>`;
  $('#f button')?.insertAdjacentHTML('afterbegin', IC.entrar);
  arrancarBiometria();
}
function entrar(u) {
  user = u; sessionStorage.setItem('uid', u.id); sessionStorage.removeItem('bv'); location.hash = '#/inicio';
  try { DB.gravar([auditar('sessao', { id: DB.uid(), nome: u.nome, utilizador_id: u.id }, null, 'iniciou sessão', u.nome)]).then(() => Sync.agora()).catch(() => {}); } catch { /* o login não depende do registo de actividade */ }
  desenhar();
  Sync.agora();
  if (gerente()) atribuirCodigos();
}
async function atribuirCodigos() { /* clientes registados antes desta versão recebem o seu ID único */
  try { for (const c of todos('clientes').filter(c => !c.codigo)) await DB.gravar([['clientes', { ...c, codigo: numero('CLI', 'clientes', 'codigo') }]]); Sync.agora(); } catch (e) { /* tenta na próxima entrada */ }
}

/* ---------- Código de recuperação (só gerentes) ---------- */
let codigoPendente = null;
const limparCodigo = c => c.toUpperCase().replace(/[^A-Z0-9]/g, '');
function mostrarCodigo() {
  const letras = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; /* 32 símbolos, sem 0/O nem 1/I */
  codigoPendente = [...crypto.getRandomValues(new Uint8Array(12))].map(b => letras[b % 32]).join('').replace(/(.{4})(?=.)/g, '$1-');
  $('header').innerHTML = '<h1>Código de recuperação</h1>'; $('nav').innerHTML = '';
  $('main').innerHTML = `<div class="card"><p>Anote este código num papel e guarde-o em local seguro. Serve para definir uma nova palavra-passe se a esquecer.</p>
    <p style="font:700 24px monospace;text-align:center" id="codigo">${codigoPendente}</p><p class="mu">Utilizador: ${esc(user.login)}. O código não volta a ser mostrado e substitui o anterior.</p></div>
    <button class="btn full" data-a="codigoAnotado">Já anotei o código</button>`;
}
function ecraRecuperar() {
  $('main').innerHTML = LOGO_TELA + '<h2>Recuperar a palavra-passe</h2><p class="mu">Para gerentes. Os operadores pedem uma nova ao gerente.</p>' +
    form([F('login', 'Utilizador', 'text', { req: 1 }), F('codigo', 'Código de recuperação', 'text', { req: 1 }), F('senha', 'Nova palavra-passe (mín. 6)', 'password', { req: 1 })], {}, 'Definir nova palavra-passe', async d => {
      const u = todos('utilizadores').find(x => x.login === d.login.toLowerCase() && x.estado === 'activo' && ehGer(x.perfil));
      if (!u?.rec_hash || await hashSenha(limparCodigo(d.codigo), u.rec_sal) !== u.rec_hash) throw new Error('Utilizador ou código errados');
      const novo = await prepararUser({ login: u.login, senha: d.senha }, u);
      delete novo.rec_hash; delete novo.rec_sal; /* o código usado deixa de servir */
      user = novo; await guardar('utilizadores', novo, 'recuperou a palavra-passe'); tentLimpar(novo.login); entrar(novo);
    }) + '<button class="btn s full" data-a="entrada">Voltar</button>';
}

function formNuvem(depois) {
  const n = DB.meta.nuvem || {};
  return form([F('url', 'Project URL', 'url', { req: 1 }), F('chave', 'Chave anon / publishable', 'text', { req: 1 }), F('email', 'Email desta pessoa na nuvem', 'email', { req: 1 }), F('senha', 'Palavra-passe da nuvem', 'password', { req: 1 })], n, 'Ligar e sincronizar', async d => {
    toast('A ligar…'); await Sync.ligar(d.url, d.chave, d.email, d.senha); await Sync.agora();
    if (Sync.estado.erro) throw new Error(Sync.estado.erro);
    toast('Ligado. Dados sincronizados.'); depois();
  });
}

const cartaoEmp = ({ e, s }) => `<a class="card" href="#/emprestimo/${e.id}"><div class="row"><b>${esc(clienteNome(e.cliente_id))}</b>${tag(s.estado)}</div><div class="row mu"><span>${esc(e.numero)} · ${kz(e.capital)}</span><span>Dívida ${kz(s.divida)}</span></div>${s.diasAtraso ? `<div class="mu">${s.diasAtraso} dias de atraso · vencido ${kz(s.vencido)}</div>` : ''}</a>`;

const linhaAud = a => `<div class="card" data-aud="${esc(a.id)}"><div class="row"><b>${esc(a.quem)} ${esc(a.accao)}</b><span class="mu">${dh(a.quando)}</span></div><div class="mu">${esc(a.tabela)} · ${esc(a.resumo)} · máquina: ${esc([a.maquina, a.dispositivo].filter(Boolean).join(' · código '))}</div>${Object.entries(a.alteracoes || {}).map(([k, v]) => `<div class="mu">${esc(k)}: ${esc(v[0])} → ${esc(v[1])}</div>`).join('')}</div>`;
const actividade = n => todos('auditoria').filter(auditVisivel).sort((a, b) => b.quando - a.quando).slice(0, n).map(linhaAud).join('') || '<p class="mu">Sem lançamentos.</p>';
/* lançamentos separados: do Operador e do Gerente (o operador só vê os seus; e só os do dia no Início) */
const diaAud = ts => { const d = new Date(ts); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const meuLanc = a => a.quem_id ? a.quem_id === user.id : a.quem === user.nome;
const lancOp = a => !!perfilAut(a) && !ehGer(perfilAut(a)) && (gerente() || meuLanc(a));
const lancGer = a => ehGer(perfilAut(a));
function listaLanc(f, { n = 300, de = '', ate = '', vazio = 'Sem lançamentos.', deslizar = false } = {}) {
  const ocultos = new Set(um('lanc-ocultos')?.ids || []);
  const cartao = a => deslizar ? `<div class="swr" data-tab="auditoria" data-acao="lanc" data-id="${esc(a.id)}" data-edit="#/lancamento/${esc(a.id)}">${linhaAud(a)}</div>` : linhaAud(a);
  return todos('auditoria').filter(a => auditVisivel(a) && f(a) && (!deslizar || !ocultos.has(a.id)) && (!de || diaAud(a.quando) >= de) && (!ate || diaAud(a.quando) <= ate))
    .sort((a, b) => b.quando - a.quando).slice(0, n).map(cartao).join('') || `<p class="mu">${vazio}</p>`;
}

function filtro(html) { return `<input type="search" id="q" placeholder="Pesquisar…" style="margin-bottom:10px"><div id="lista">${html || '<p class="mu">Ainda não há registos.</p>'}</div>`; }

function lancInicio() {
  const g = gerente(), dia = hoje(), o = g ? {} : { de: dia, ate: dia, vazio: 'Sem lançamentos hoje.' };
  let h = '';
  if (pode('v_lanc_op')) h += `<h2 class="tl tl-op">Últimos lançamentos do Operador${g ? '' : ' (hoje)'}</h2>` + listaLanc(lancOp, { ...o, n: 8, deslizar: g });
  if (pode('v_lanc_ger')) h += `<h2 class="tl tl-ger">Últimos lançamentos do Gerente${g ? '' : ' (hoje)'}</h2>` + listaLanc(lancGer, { ...o, n: 8, deslizar: g });
  return h + (g ? '<div class="mu" style="margin:6px 0">Deslize para a direita para visualizar e para a esquerda para excluir da lista (a auditoria completa é preservada).</div><a class="btn s full" href="#/auditoria">Ver auditoria completa</a>' : '<a class="btn s full" href="#/lancamentos">📅 Ver lançamentos de outros dias</a>');
}
const V = {
  lixeira() {
    if (!gerente()) return ['Acesso reservado', '<p class="mu">Apenas o Gerente pode consultar a reciclagem.</p>'];
    const apagados = [...DB.mem.values()].filter(r => r.tabela !== 'auditoria' && r.dados?.apagado).sort((a,b) => (b.dados.apagado_em || b.ts) - (a.dados.apagado_em || a.ts));
    const nomeTab = t => ({clientes:'Cliente',pedidos:'Pedido',produtos:'Produto',utilizadores:'Utilizador',auditoria:'Auditoria',emprestimos:'Empréstimo',prestacoes:'Prestação',pagamentos:'Pagamento',caixa:'Movimento',documentos:'Documento'}[t] || t);
    const cards = apagados.map(r => { const d=r.dados, titulo=d.nome || d.numero || d.recibo || d.assunto || d.email || d.tipo || r.id, prot = r.tabela === 'auditoria'; return `<div class="card"><div class="row">${prot ? '' : `<label class="sel"><input type="checkbox" class="selLix" value="${esc(r.id)}"></label>`}<b style="flex:1">${esc(nomeTab(r.tabela))}: ${esc(titulo)}</b>${tag('Eliminado')}</div><div class="mu">${dh(d.apagado_em || r.ts)} · por ${esc(d.apagado_por_nome || 'Gerente')}</div><div class="row"><button class="btn s" data-a="recuperarEliminado" data-id="${esc(r.id)}">Recuperar</button>${prot ? '<span class="mu">Auditoria protegida</span>' : `<button class="btn d" data-a="eliminarDefinitivo" data-id="${esc(r.id)}">Eliminar definitivamente</button>`}</div></div>`; }).join('');
    const eliminaveis = apagados.filter(r => r.tabela !== 'auditoria').length;
    const barraSel = eliminaveis ? `<div class="card"><label class="sel"><input type="checkbox" id="selTudoLix" data-a="selTudoLix"> <b>Seleccionar tudo</b> <span class="mu">(${eliminaveis} registo(s) que o Gerente pode excluir)</span></label><div class="row"><button class="btn s" data-a="recuperarSel">Recuperar seleccionados</button><button class="btn d" data-a="eliminarSel">Eliminar seleccionados</button></div><div class="mu">A auditoria e os lançamentos dos utilizadores nunca são eliminados em bloco.</div></div>` : '';
    return ['Reciclagem e recuperação', `<p class="mu">Os registos abaixo estão ocultos das listas normais. Recupere-os ou elimine-os definitivamente. A auditoria da operação será preservada.</p><div class="card">${apagados.length} registo(s) na reciclagem · ${((DB.meta.exclusoesPendentes||[]).length)} exclusão(ões) definitiva(s) pendente(s)</div>${barraSel}${cards || '<p class="mu">A reciclagem está vazia.</p>'}`];
  },
  inicio() {
    const c = carteira(), act = c.filter(x => x.s.estado !== 'liquidado'), mes = hoje().slice(0, 7);
    const recebido = todos('pagamentos').filter(p => !p.estornado && p.data.startsWith(mes)).reduce((t, p) => t + p.valor, 0);
    const soma = k => act.reduce((t, x) => t + x.s[k], 0);
    const hojeL = todos('pagamentos').filter(p => !p.estornado && p.data === hoje());
    const pend = todos('pedidos').filter(p => p.estado === 'pendente').length;
    return ['Início', (!pode('v_indicadores') ? '' : `<div class="kpis">
      <a class="kpi" href="#/emprestimos"><span class="mu">Carteira activa (${act.length})</span><b>${kz(soma('divida'))}</b></a>
      <a class="kpi" href="#/cobrancas"><span class="mu">Crédito vencido</span><b style="color:var(--er)">${kz(soma('vencido'))}</b></a>
      <a class="kpi" href="#/relatorios"><span class="mu">Recebido hoje (${hojeL.length})</span><b>${kz(hojeL.reduce((t, p) => t + p.valor, 0))}</b></a>
      <a class="kpi" href="#/relatorios"><span class="mu">Recebido no mês</span><b>${kz(recebido)}</b></a>
      <a class="kpi" href="#/pedidos"><span class="mu">Pedidos pendentes</span><b>${pend}</b></a>
      <a class="kpi" href="#/nuvem"><span class="mu">Sincronização</span><b>${esc(Sync.estado.texto)}</b></a></div>`) + (!veLanc() ? '' : lancInicio())];
  },
  clientes() {
    return ['Clientes', `<a class="btn full" href="#/editar/clientes">+ Novo cliente</a>` + filtro(todos('clientes').sort((a, b) => a.nome.localeCompare(b.nome)).map(c => `<a class="card" href="#/cliente/${c.id}"><div class="row"><b>${esc(c.nome)}</b>${tag(c.estado)}</div><div class="mu">${esc(c.codigo ? c.codigo + ' · ' : '')}${esc(c.documento)} · ${esc(c.telefone)}</div></a>`).join(''))];
  },
  cliente(id) {
    const c = um(id); if (!c) return ['Cliente', ''];
    return [c.nome, `<div class="card">${c.codigo ? `<div class="row"><span class="mu">ID do cliente</span><b>${esc(c.codigo)}</b></div>` : ''}${E.clientes.campos.map(f => c[f.k] ? `<div class="row"><span class="mu">${esc(f.r)}</span><span>${esc(f.k === 'estado' ? rotEstado(c) : f.t === 'date' ? dt(c[f.k]) : f.t === 'number' ? kz(c[f.k]) : c[f.k])}</span></div>` : '').join('')}${c.morada && !c.provincia ? `<div class="row"><span class="mu">Morada</span><span>${esc(c.morada)}</span></div>` : ''}</div>
      <a class="btn" href="#/editar/clientes/${id}">Editar</a><a class="btn s" href="#/notificar/cliente/${id}">Notificar</a><a class="btn" href="#/pedido//${id}">Novo pedido</a><a class="btn s" href="#/editar/documentos//cliente_id=${id}">Juntar documentos</a><button class="btn s" data-a="termoCliente" data-id="${id}">Termo de contrato</button><button class="btn s" data-a="dossieCliente" data-id="${id}">Dossiê completo PDF</button><button class="btn s" data-a="rel" data-id="extracto" data-x="${id}">Extracto PDF</button><button class="btn s" data-a="relx" data-id="extracto" data-x="${id}">Extracto Excel</button>
      <h2>Empréstimos</h2>${carteira().filter(x => x.e.cliente_id === id).map(cartaoEmp).join('') || '<p class="mu">Nenhum.</p>'}
      <h2>Pedidos</h2>${todos('pedidos').filter(p => p.cliente_id === id).map(cartaoPedido).join('') || '<p class="mu">Nenhum.</p>'}
      <h2>Documentos</h2>${listaDe('documentos', d => d.cliente_id === id)}`];
  },
  pedidos() {
    return ['Pedidos', `<a class="btn full" href="#/pedido">+ Novo pedido</a>` + filtro(todos('pedidos').sort((a, b) => (a.estado !== 'pendente') - (b.estado !== 'pendente') || b.data.localeCompare(a.data)).map(cartaoPedido).join(''))];
  },
  pedido(id, clienteId) {
    const p = id ? um(id) : {};
    if (id && p.estado !== 'pendente' && p.estado !== 'recusado') return verPedido(p); /* recusados podem ser corrigidos e reenviados */
    const prods = todos('produtos');
    const campos = [
      F('cliente_id', 'Cliente', 'select', { o: opClientes, req: 1 }), F('produto_id', 'Produto', 'select', { o: () => [['', '— escolha —'], ...prods.map(x => [x.id, x.nome])], req: 1 }),
      F('taxa', 'Taxa (% sobre o valor solicitado)', 'select', { o: v => [['', '— escolha a taxa —'], ...opTaxa(v || '')], num: 1, req: 1, dica: 'Obrigatório em cada pedido: escolha a taxa a aplicar (10% a 100%). Não é preenchida pelo Produto.' }),
      F('comissao', 'Comissão de serviço (% do valor solicitado)', 'select', { o: (v, val) => opPct(COMISSOES, valPadrao(v, um(val?.produto_id)?.comissao ?? 2)), num: 1, dica: 'Ao escolher o Produto, aparece a comissão dele; pode escolher outra percentagem. É descontada no desembolso.' }),
      F('taxa_esforco', 'Taxa de esforço máxima (% do rendimento)', 'select', { o: (v) => opPct(ESFORCOS, valPadrao(v, 40)), num: 1, dica: 'Limite da prestação mensal (mais outras dívidas) face ao rendimento do cliente. Acima dele, o pedido fica assinalado.' }),
      F('data', 'Data', 'date', { def: hoje, req: 1 }), F('valor', 'Valor solicitado (Kz)', 'number', { req: 1, dica: 'Se o valor ultrapassar o rendimento mensal do cliente, o pedido segue automaticamente para análise e aprovação do Gerente.' }),
      F('periodicidade', 'Periodicidade', 'select', SIM('mensal', 'quinzenal', 'semanal')), F('prazo', 'Número de prestações', 'number', { req: 1, valida: vInt1, dica: 'Número inteiro, no mínimo 1.' }),
      ...camposTermo(), F('parecer', 'Parecer de risco', 'textarea')];
    const f = form(campos, id ? p : { cliente_id: clienteId, ...um(clienteId)?.pedido_online }, 'Guardar pedido', async d => {
      const c = um(d.cliente_id), pr = um(d.produto_id);
      if (!c || !pr) throw new Error('Registe primeiro o cliente e o produto');
      if (!clienteActivo(c) && !(c.estado === 'pendente' && c.pedido_online)) throw new ErroCampo('cliente_id', msgClienteInactivo(c));
      validarLimites(pr, d.valor, d.prazo, d.periodicidade);
      let excecao = p.excecao === 'autorizada' && p.valor === d.valor ? 'autorizada' : '';
      if (c.rendimento > 0 && d.valor > c.rendimento && excecao !== 'autorizada') {
        if (gerente()) {
          if (!confirm(`O valor (${kz(d.valor)}) ultrapassa o rendimento mensal do cliente (${kz(c.rendimento)}). Como Gerente, aprova este pedido?`)) return;
          excecao = 'autorizada';
        } else {
          excecao = 'sugerida'; /* fica na conta do Gerente para análise e aprovação */
          toast(`O valor ultrapassa o rendimento mensal do cliente (${kz(c.rendimento)}). O pedido foi enviado ao Gerente para análise e aprovação.`);
        }
      }
      const reab = p.estado === 'recusado' ? { motivo_recusa_anterior: p.motivo || p.motivo_recusa_anterior || '', motivo: '', decidido_por: '' } : {};
      const r = await guardar('pedidos', { ...p, ...d, ...reab, estado: 'pendente', excecao, utilizador_id: p.utilizador_id || user.id }, excecao === 'sugerida' ? 'enviou ao Gerente (valor acima do rendimento)' : p.estado === 'recusado' ? 'corrigiu e reenviou para reavaliação' : undefined);
      location.hash = (!id && notifAuto() ? '#/notificar/pedido/' : '#/verpedido/') + r.id;
    });
    return [id ? 'Editar pedido' : 'Novo pedido', f];
  },
  verpedido(id) { return verPedido(um(id)); },
  emprestimos() {
    return ['Empréstimos', (gerente() ? '<div class="mu" style="margin-bottom:8px">Dois toques abrem o empréstimo · deslize à direita para editar · à esquerda para excluir.</div>' : '') + filtro(carteira().sort((a, b) => b.s.diasAtraso - a.s.diasAtraso || b.e.desembolso.localeCompare(a.e.desembolso)).map(cartaoEmp).join(''))];
  },
  emprestimo(id) {
    const e = um(id); if (!e) return ['Empréstimo', ''];
    const s = situacao(e), pags = todos('pagamentos').filter(p => p.emprestimo_id === id).sort((a, b) => b.data.localeCompare(a.data) || b.criado - a.criado);
    const i = (r, v) => `<div class="row"><span class="mu">${r}</span><span>${v}</span></div>`;
    return [e.numero, `<div class="card"><div class="row"><a href="#/cliente/${e.cliente_id}"><b>${esc(clienteNome(e.cliente_id))}</b></a>${tag(s.estado)}</div>
      ${i('Valor aprovado', kz(e.capital))}${i('Comissão descontada', kz(e.comissao_valor))}${i('Valor entregue', kz(e.capital - e.comissao_valor))}${i('Taxa', e.tipo_juro === 'global' ? `${pct(e.taxa)} sobre o valor solicitado (total a pagar ${kz(L.r2(e.capital * (1 + e.taxa / 100)))})` : `${pct(e.taxa)} ao mês (${esc(e.tipo_juro)}, ${esc(e.regime)})`)}${i('Amortização', e.tipo_juro === 'simples' || e.tipo_juro === 'global' ? 'Parcelas iguais' : e.metodo === 'sac' ? 'Amortização constante' : 'Prestações constantes')}${i('Periodicidade', esc(e.periodicidade))}${i('Desembolso', dt(e.desembolso))}${i('1.º vencimento', dt(e.primeiro))}${i('Fim', dt(e.fim))}
      ${i('<b>Saldo em dívida</b>', `<b>${kz(s.saldo)}</b>`)}${i('Mora', kz(s.mora))}${i('Total para liquidar hoje', kz(s.divida))}${s.excesso ? `<div style="color:var(--er)">Atenção: há ${kz(s.excesso)} pagos a mais. Verifique pagamentos duplicados.</div>` : ''}</div>
      ${s.divida > 0.004 ? `<a class="btn" href="#/pagar/${id}">Receber pagamento</a>` : ''}
      <button class="btn" data-a="dossieEmp" data-id="${id}">Dossiê completo PDF</button><button class="btn s" data-a="rel" data-id="plano" data-x="${id}">Plano PDF</button><button class="btn s" data-a="rel" data-id="recibo" data-x="${id}">Recibo de entrega PDF</button><button class="btn s" data-a="relx" data-id="plano" data-x="${id}">Plano Excel</button>
      <a class="btn s" href="#/editar/garantias//emprestimo_id=${id}">+ Garantia</a><a class="btn s" href="#/editar/fiadores//emprestimo_id=${id}">+ Fiador</a><a class="btn s" href="#/editar/contactos//emprestimo_id=${id}">+ Cobrança</a><a class="btn s" href="#/editar/documentos//emprestimo_id=${id}&cliente_id=${e.cliente_id}">+ Documento</a>
      ${pode('g_reestruturar') && s.divida > 0.004 ? `<a class="btn d" href="#/reestruturar/${id}">Reestruturar / mudar taxa</a>` : ''}
      ${gerente() ? `${e.pedido_id ? `<a class="btn s" href="#/verpedido/${e.pedido_id}">Rever a conclusão do pedido</a>` : ''}<button class="btn d" data-a="cancelarFundo" data-id="${id}">Desaprovar / cancelar o recebimento do fundo com reembolso</button>` : ''}
      <h2>Plano de pagamento</h2><div class="tw"><table><tr><th>N.º</th><th>Vence</th><th class="n">Capital</th><th class="n">Juros</th><th class="n">Encargos</th><th class="n">Total</th><th class="n">Pago</th><th class="n">Mora</th><th class="n">Saldo</th><th>Estado</th></tr>${s.linhas.map(l => `<tr><td>${l.numero}</td><td>${dt(l.vencimento)}</td>${[l.capital, l.juros, l.encargos, l.capital + l.juros + l.encargos, l.valorPago, l.mora, l.saldo].map(v => `<td class="n">${kz(v).replace(' Kz', '')}</td>`).join('')}<td>${tag(l.estado)}</td></tr>`).join('')}</table></div>
      <h2>Pagamentos</h2>${pags.map(p => `<div class="card"><div class="row"><b>${kz(p.valor)}</b>${p.estornado ? tag('estornado') : `<span class="mu">${dt(p.data)}</span>`}</div><div class="mu">${esc(p.recibo)} · ${esc(p.meio)} ${esc(p.referencia)} · ${esc(um(p.utilizador_id)?.nome)}</div>${(s.distribuicoes[p.id] || []).map(d => `<div class="mu">Prest. ${d.numero}: capital ${kz(d.capital)}, juros ${kz(d.juros)}, encargos ${kz(d.encargos)}, mora ${kz(d.mora)}</div>`).join('')}${p.estornado ? '' : `<button class="btn s" data-a="rel" data-id="comprovativo" data-x="${p.id}">Comprovativo de Liquidação PDF</button><a class="btn s" href="#/notificar/pagamento/${p.id}">Notificar</a>${pode('g_reembolsar') ? `<button class="btn d" data-a="estornar" data-id="${p.id}">Reembolsar</button>` : ''}`}</div>`).join('') || '<p class="mu">Sem pagamentos.</p>'}
      <h2>Garantias</h2>${listaDe('garantias', x => x.emprestimo_id === id)}<h2>Fiadores</h2>${listaDe('fiadores', x => x.emprestimo_id === id)}<h2>Cobranças</h2>${listaDe('contactos', x => x.emprestimo_id === id)}<h2>Documentos</h2>${listaDe('documentos', x => x.emprestimo_id === id)}`];
  },
  pagar(id) {
    const e = um(id), s = situacao(e);
    const sugestao = s.vencido || (s.proxima ? L.r2(s.proxima.saldo + s.proxima.mora) : s.divida);
    return ['Receber pagamento', `<div class="card"><b>${esc(clienteNome(e.cliente_id))}</b><div class="mu">${esc(e.numero)} · dívida hoje ${kz(s.divida)} · vencido ${kz(s.vencido)}</div></div>` +
      form([F('data', 'Data', 'date', { def: hoje, req: 1 }), F('valor', 'Valor recebido (Kz)', 'number', { req: 1, dica: 'Maior que 0 e não superior à dívida de hoje.' }), F('meio', 'Meio', 'select', SIM('Numerário', 'Transferência', 'TPA')), F('referencia', 'Referência')], { valor: sugestao }, 'Registar pagamento', async d => {
        if (d.data > hoje()) throw new ErroCampo('data', 'A data não pode ser futura: escolha hoje ou uma data passada.');
        if (d.data < e.desembolso) throw new ErroCampo('data', 'A data é anterior ao desembolso (' + dt(e.desembolso) + '). Corrija a data.');
        if (d.data < (e.data_reestruturacao || '')) throw new ErroCampo('data', 'A data é anterior à reestruturação (' + dt(e.data_reestruturacao) + '). Corrija a data.');
        const ult = todos('pagamentos').filter(p => p.emprestimo_id === id && !p.estornado).reduce((m, p) => p.data > m ? p.data : m, '');
        if (d.data < ult) throw new ErroCampo('data', 'Já existe um pagamento posterior (' + dt(ult) + '). Use uma data igual ou posterior.');
        const na = situacao(e, d.data);
        if (!(d.valor > 0) || d.valor > na.divida + 0.004) throw new ErroCampo('valor', 'O valor deve ser maior que 0 e não superior à dívida (' + kz(na.divida) + '). Corrija o valor.');
        if (!confirm(`Registar ${kz(d.valor)} de ${clienteNome(e.cliente_id)}?`)) return;
        const pg = await guardar('pagamentos', { ...d, valor: L.r2(d.valor), emprestimo_id: id, utilizador_id: user.id, recibo: numero('REC', 'pagamentos', 'recibo'), criado: Date.now() }, 'recebeu', `${kz(d.valor)} de ${clienteNome(e.cliente_id)} (${e.numero})`);
        toast('Pagamento registado'); location.hash = notifAuto() ? '#/notificar/pagamento/' + pg.id : '#/emprestimo/' + id;
      })];
  },
  reestruturar(id) {
    if (!pode('g_reestruturar')) return ['Reestruturar', ''];
    const e = um(id), s = situacao(e);
    return ['Reestruturar', `<p class="mu">O capital por pagar (${kz(s.capitalEmDivida)}) e os juros, encargos e mora já vencidos formam um novo capital, com novo plano.</p>` +
      form([F('taxa', 'Nova taxa (% ao mês)', 'select', { o: opTaxa, num: 1, req: 1 }), F('prazo', 'Novo número de prestações', 'number', { req: 1 }), F('primeiro', 'Novo 1.º vencimento', 'date', { req: 1, def: () => L.maisMeses(hoje(), 1) }), F('motivo', 'Motivo', 'textarea', { req: 1 })], { taxa: e.taxa }, 'Reestruturar', async d => {
        if (d.primeiro <= hoje()) throw new Error('O vencimento tem de ser futuro');
        const agora = situacao(e);
        const novoCapital = L.r2(agora.linhas.reduce((t, l) => t + l.falta.capital + (l.vencimento <= hoje() ? l.falta.juros + l.falta.encargos + l.falta.mora : 0), 0));
        const plano = L.plano({ ...e, capital: novoCapital, taxa: d.taxa, n: d.prazo, primeiro: d.primeiro, seguro: 0 });
        if (!confirm(`Novo capital ${kz(novoCapital)} em ${d.prazo} prestações. Confirmar?`)) return;
        const max = Math.max(...agora.linhas.map(l => l.numero));
        const antigas = agora.linhas.filter(l => l.saldo + l.mora > 0.004).map(l => ['prestacoes', { ...um(l.id), capital: l.pago.capital, juros: l.pago.juros, encargos: l.pago.encargos, mora_fixa: l.pago.mora, anulada: l.valorPago === 0 }]);
        const novas = plano.map(p => ['prestacoes', { ...p, numero: max + p.numero, emprestimo_id: id }]);
        const emp = { ...e, taxa: d.taxa, fim: plano.at(-1).vencimento, reestruturado: true, data_reestruturacao: hoje(), motivo_reestruturacao: d.motivo };
        await DB.gravar([...antigas, ...novas, ['emprestimos', emp], auditar('emprestimos', emp, e, 'reestruturou')]); Sync.agora();
        location.hash = '#/emprestimo/' + id;
      })];
  },
  cobrancas() {
    const l = carteira().filter(x => x.s.estado === 'em atraso').sort((a, b) => b.s.diasAtraso - a.s.diasAtraso);
    return ['Cobranças', l.map(x => {
      const c = um(x.e.cliente_id) || {}, ult = todos('contactos').filter(k => k.emprestimo_id === x.e.id).sort((a, b) => b.data.localeCompare(a.data))[0];
      return `<div class="card">${cartaoEmp(x)}<div class="mu">Multa/mora: ${kz(x.s.mora)}${ult ? ` · Último contacto ${dt(ult.data)} (${esc(ult.responsavel)})${ult.promessa_data ? `, promessa ${dt(ult.promessa_data)} ${kz(ult.promessa_valor)}` : ''}` : ' · Sem contactos'}</div><a class="btn" href="tel:${esc(c.telefone)}">Ligar</a><a class="btn s" href="#/editar/contactos//emprestimo_id=${x.e.id}">Registar contacto</a></div>`;
    }).join('') || '<p class="mu">Não há créditos em atraso.</p>'];
  },
  editar(tabela, id, pre) {
    const def = E[tabela];
    if (def.gerente && !pode('g_produtos')) return [def.t, '<p>Apenas o gerente.</p>'];
    const antes = id ? um(id) : null, val = antes ? { ...antes, ...(antes.estado === 'bloqueado' ? { estado: 'suspenso' } : {}) } : Object.fromEntries(new URLSearchParams(pre || ''));
    if (tabela === 'clientes') codigoForm = antes?.codigo || numero('CLI', 'clientes', 'codigo');
    let f = form(def.campos, val, 'Guardar', async (d, fd) => {
      if (tabela === 'documentos' && val.emprestimo_id) { d.emprestimo_id = val.emprestimo_id; d.cliente_id ||= um(val.emprestimo_id)?.cliente_id || ''; }
      for (const c of def.campos) if (c.unico && todos(tabela).some(x => x.id !== id && x[c.k]?.toLowerCase() === d[c.k].toLowerCase())) throw new Error('Já existe um registo com este ' + c.r);
      if (tabela === 'clientes') {
        const igual = clienteRepetido(d, id);
        if (igual) { if (!antes) avisarRepetido(igual); throw new Error(`Este BI/NIF já pertence a ${igual.nome}.`); }
      }
      if (tabela === 'produtos' && d.maximo < d.minimo) throw new Error('O máximo é inferior ao mínimo');
      if (tabela === 'clientes') {
        d.codigo = antes?.codigo || codigoForm; d.pais = 'Angola';
        if (!antes && !d.provincia) throw new ErroCampo('provincia', 'Escolha a província do cliente.');
        if (d.provincia && !d.municipio && !d.municipio_outro) throw new ErroCampo('municipio', 'Escolha o município na lista ou escreva-o em "Outro município".');
        d.morada = moradaCliente(d) || antes?.morada || '';
      }
      const file = fd.get('ficheiro');
      if (tabela === 'documentos') {
        if (file?.size && file.type.startsWith('image/')) throw new Error('Para imagens, use os botões de frente e verso.');
        if (ladosDoc.frente && !ladosDoc.verso && !ladosDoc.semVerso) throw new Error('Fotografe o verso ou toque em "Ignorar (sem verso)".');
        if (!id && !file?.size && !ladosDoc.frente) throw new Error('Fotografe a frente do documento ou junte um PDF.');
      }
      if (file?.size) { d.conteudo = await lerFicheiro(file); d.ficheiro = file.name; }
      else if (tabela === 'documentos' && fotoDoc) { d.conteudo = fotoDoc; d.ficheiro = 'documento.jpg'; }
      if (tabela === 'documentos') await aplicarLidos(d.cliente_id, fd);
      const r = await guardar(tabela, { ...antes, ...d });
      if (tabela === 'clientes' && ['desactivado', 'suspenso'].includes(d.estado)) { const pendentes = todos('pedidos').filter(q => q.cliente_id === r.id && q.estado === 'pendente'); if (pendentes.length) await DB.gravar(pendentes.map(q => ['pedidos', { ...q, estado: 'recusado', motivo_recusa: `Cliente ${d.estado}.`, decidido_por: user.id, decidido_em: Date.now() }])); Sync.agora(); }
      toast('Guardado');
      if (tabela === 'clientes' && !antes && notifAuto()) { location.hash = '#/notificar/cliente/' + r.id; return; }
      history.back();
    });
    if (tabela === 'clientes') f = f.replace('<button class="btn full">', () => `<div class="card"><div class="row"><span class="mu">ID único do cliente</span><b>${esc(codigoForm)}</b></div></div><button type="button" class="btn s full" data-a="termo">Gerar termo de contrato</button><button class="btn full">`);
    const ver = antes?.conteudo ? (antes.conteudo.startsWith('data:image/') ? `<img class="doc anx" data-n="${esc(antes.ficheiro || 'documento')}" src="${esc(antes.conteudo)}"><div class="mu cv">Clique para visualizar</div>` : antes.conteudo.startsWith('data:application/pdf') ? `<a class="btn s" download="${esc(antes.ficheiro)}" href="${esc(antes.conteudo)}">Abrir ${esc(antes.ficheiro)}</a><div class="mu cv">Clique para visualizar</div>` : '') : '';
    if (tabela === 'documentos') { limparLados(); f = botoesDocumento() + f; }
    return [tabela === 'documentos' && !id ? 'Juntar documentos' : (id ? 'Editar: ' : 'Novo: ') + def.s, ver + f];
  },
  produtos() {
    return ['Produtos', (pode('g_produtos') ? '<a class="btn full" href="#/editar/produtos">+ Novo produto</a>' : '') + todos('produtos').map(p => `<a class="card" href="#/editar/produtos/${p.id}"><b>${esc(p.nome)}</b><div class="mu">${pct(p.taxa)} ao mês · ${kz(p.minimo)} a ${kz(p.maximo)} · até ${p.prazo_max} meses</div></a>`).join('')];
  },
  mais() {
    const i = (h, r) => `<a class="card" href="#/${h}">${r}</a>`;
    return ['Mais', i('relatorios', '📄 Relatórios (PDF e Excel)') + i('cobrancas', '☎️ Cobranças') + i('produtos', '🏷️ Produtos de empréstimo') + i('nuvem', '☁️ Sincronização entre telefones') + (gerente() ? i('empresa', '🏢 Dados da empresa') + i('utilizadores', '👥 Utilizadores') : '') + i('auditoria', '🕑 Auditoria') + (gerente() ? i('lixeira', '🗑️ Reciclagem e recuperação') : '') + i('copia', '💾 Cópia de segurança') + (gerente() ? '<button class="btn s full" data-a="novoCodigo">🔑 Novo código de recuperação</button>' : '') + `<button class="btn d full" data-a="sair">Sair (${esc(user.nome)} · ${esc(nomePerfil(user.perfil))})</button>`];
  },
  empresa() {
    if (!gerente()) return ['Dados da empresa', '<p>Apenas o gerente.</p>'];
    return ['Dados da empresa', LOGO_TELA + '<button class="btn s full" data-a="rel" data-id="fichaEmpresa">🖨️ Imprimir dados da empresa</button>' + form(camposEmpresa(), empresa(), 'Guardar', async d => {
      await guardar('empresa', { ...um('empresa'), ...d, id: 'empresa' }); toast('Guardado'); location.hash = '#/mais';
    })];
  },
  utilizadores() {
    if (!gerente()) return ['Utilizadores', ''];
    return ['Utilizadores', '<a class="btn full" href="#/utilizador">+ Novo utilizador</a>' + todos('utilizadores').sort((a, b) => ordemPerfil(a) - ordemPerfil(b) || a.nome.localeCompare(b.nome)).map(u => `<a class="card" href="#/utilizador/${u.id}"><div class="row"><b>${avatarHtml(u, 28)} ${esc(u.nome)}</b>${tag(u.estado)}</div><div class="mu">${esc(u.login)} · ${esc(nomePerfil(u.perfil))}</div></a>`).join('')];
  },
  utilizador(id) {
    if (!gerente()) return ['Utilizador', ''];
    const antes = id ? um(id) : null;
    return ['Utilizador', (id ? avatarHtml(antes, 80, 1) : '') + form([...camposUser(!id), F('perfil', 'Perfil', 'select', { o: PERFIS }), F('estado', 'Estado', 'select', SIM('activo', 'bloqueado')), F('perm', 'Permissões', 'perms')], antes || { perfil: 'operador' }, 'Guardar', async (d, fd) => {
      const u = await prepararUser(d, antes);
      if (!ehGer(u.perfil)) u.perm = permDoForm(fd); else delete u.perm;
      if (id === user.id && (!ehGer(u.perfil) || u.estado !== 'activo')) throw new Error('Não pode retirar o seu próprio acesso');
      await guardar('utilizadores', u); tentLimpar(u.login); if (id === user.id) user = u; location.hash = '#/utilizadores';
    })];
  },
  auditoria() { return [gerente() ? 'Auditoria' : 'Os meus lançamentos', filtro(actividade(300))]; },
  nuvem() {
    const s = Sync.estado, n = [...DB.mem.values()].filter(r => r.sujo).length;
    return ['Sincronização', `<div class="card"><div class="row"><b>${esc(s.texto)}</b><span class="mu">${s.ultima ? dh(s.ultima) : ''}</span></div><div class="mu">${n} registo(s) por enviar · este telefone: ${esc(DB.meta.dispositivo)}</div>${s.erro ? `<div style="color:var(--er)">${esc(s.erro)}</div>` : ''}</div>${DB.meta.nuvem ? '<button class="btn full" data-a="sync">Sincronizar agora</button>' : ''}<h2>Ligação</h2>${formNuvem(() => desenhar())}`];
  },
  relatorios() {
    const ini = hoje().slice(0, 8) + '01';
    return ['Relatórios', `<label>De</label><input type="date" id="de" value="${ini}"><label>Até</label><input type="date" id="ate" value="${hoje()}">
      ${Object.entries(REL).map(([k, r]) => `<div class="card"><b>${r.t}</b><div style="margin-top:8px"><button class="btn" data-a="rel" data-id="${k}">PDF</button><button class="btn s" data-a="relx" data-id="${k}">Excel</button></div></div>`).join('')}
      <button class="btn full" data-a="excelTudo">Exportar toda a base de dados para Excel</button>`];
  },
  copia() {
    return ['Cópia de segurança', `<p>Guarde uma cópia regularmente, sobretudo se não usar a sincronização.</p><button class="btn full" data-a="copiar">Descarregar cópia (.json)</button>${gerente() ? '<label>Restaurar de um ficheiro (junta aos dados actuais)</label><input type="file" id="restaurar" accept=".json,application/json">' : ''}`];
  }
};

function listaDe(tabela, f) {
  return todos(tabela).filter(f).map(x => `<a class="card" href="#/editar/${tabela}/${x.id}"><b>${esc(x.nome || x.tipo || dt(x.data))}</b><div class="mu">${esc([x.descricao, x.nota, x.relacao, x.telefone, x.ficheiro, x.valor ? kz(x.valor) : '', x.validade ? 'válido até ' + dt(x.validade) : ''].filter(Boolean).join(' · '))}</div>${x.conteudo ? '<div class="mu cv">Clique para visualizar</div>' : ''}</a>`).join('') || '<p class="mu">Nenhum.</p>';
}
const cartaoPedido = p => `<a class="card" href="#/verpedido/${p.id}"><div class="row"><b>${esc(clienteNome(p.cliente_id))}</b>${tag(p.estado)}</div><div class="mu">${kz(p.valor)} · ${p.prazo} prestações · ${esc(um(p.produto_id)?.nome)} · ${dt(p.data)}</div>${p.excecao === 'sugerida' ? '<div class="mu" style="color:var(--er)">⚠ Aguarda aprovação do Gerente: valor acima do rendimento mensal</div>' : ''}</a>`;
function validarLimites(pr, valor, prazo, per) {
  if (valor < pr.minimo || valor > pr.maximo) throw new ErroCampo('valor', `Valor fora do limite do produto: ${kz(pr.minimo)} a ${kz(pr.maximo)}. Ajuste o valor ou escolha outro produto.`);
  if (!Number.isInteger(prazo) || prazo < 1 || prazo * L.PERIODOS[per] > pr.prazo_max + 0.01) throw new ErroCampo('prazo', `Prazo máximo do produto: ${pr.prazo_max} meses. Reduza o número de prestações.`);
}

function verPedido(p) {
  if (!p) return ['Pedido', ''];
  const c = um(p.cliente_id) || {}, pr = um(p.produto_id) || {};
  const sim = L.plano({ capital: p.valor, taxa: p.taxa ?? pr.taxa, n: p.prazo, periodicidade: p.periodicidade, metodo: pr.metodo, tipoJuro: pr.tipo_juro, seguro: pr.seguro, primeiro: L.maisMeses(p.data, 1) });
  const mensal = sim[0].total / L.PERIODOS[p.periodicidade];
  const esforco = c.rendimento ? Math.round((mensal + (c.outras_dividas || 0)) / c.rendimento * 100) : null;
  let h = `<div class="card"><div class="row"><a href="#/cliente/${p.cliente_id}"><b>${esc(c.nome)}</b></a>${tag(p.estado)}</div><div class="mu">${esc(pr.nome)} · ${kz(p.valor)} · ${p.prazo} prestações (${esc(p.periodicidade)})</div><div class="mu">1.ª prestação ≈ ${kz(sim[0].total)} · total a pagar ${kz(sim.reduce((t, x) => t + x.total, 0))}</div>${esforco === null ? '<div class="mu">Rendimento não indicado</div>' : `<div class="mu" ${esforco > (p.taxa_esforco ?? 40) ? 'style="color:var(--er)"' : ''}>Taxa de esforço: ${esforco}% do rendimento (limite ${pct(p.taxa_esforco ?? 40)})</div>`}<div class="mu">Comissão de serviço: ${pct(p.comissao ?? pr.comissao ?? 0)} · ${kz(L.r2(p.valor * (p.comissao ?? pr.comissao ?? 0) / 100))}</div><div class="mu">Finalidade: ${esc(p.finalidade)}</div><div class="mu">Parecer: ${esc(p.parecer)}</div>${p.motivo ? `<div class="mu">Decisão: ${esc(p.motivo)}</div>` : ''}${p.motivo_recusa_anterior ? `<div class="mu">Recusa anterior: ${esc(p.motivo_recusa_anterior)}</div>` : ''}</div>`;
  h += painelRequisitos(p);
  h += `<button class="btn" data-a="termoPedido" data-id="${p.id}">Termo de contrato PDF</button><a class="btn s" href="#/dadostermo/${p.id}">Testemunha e garantia</a><button class="btn s" data-a="reqCredito" data-id="${p.id}">Requisitos PDF</button><a class="btn s" href="#/notificar/${p.estado === 'pendente' ? 'pedido' : 'decisao'}/${p.id}">Notificar</a>`;
  if (p.estado === 'pendente') {
    h += `<a class="btn s" href="#/pedido/${p.id}">Editar</a>`;
    if (gerente()) h += `<button class="btn d" data-a="excluirPedido" data-id="${p.id}">Excluir pedido</button>`;
    if (pode('g_aprovar') || pode('g_recusar')) h += `<h2>Decisão</h2>` + form([
      F('decisao', 'Decisão', 'select', SIM(...[pode('g_aprovar') && 'aprovado', pode('g_recusar') && 'recusado'].filter(Boolean))), F('motivo', 'Motivo da decisão', 'textarea', { req: 1 }),
      F('capital', 'Valor aprovado (Kz)', 'number', { req: 1 }), F('desembolso', 'Data de desembolso', 'date', { def: hoje, req: 1 }),
      F('primeiro', '1.º vencimento', 'date', { def: () => p.periodicidade === 'mensal' ? L.maisMeses(hoje(), 1) : L.maisDias(hoje(), p.periodicidade === 'semanal' ? 7 : 15), req: 1 })
    ], { capital: p.valor }, 'Confirmar decisão', async d => {
      if (!pode(d.decisao === 'aprovado' ? 'g_aprovar' : 'g_recusar')) throw new Error('Não tem permissão para esta decisão.');
      const ped = { ...p, estado: d.decisao, motivo: d.motivo, decidido_por: user.id, ...(d.decisao === 'aprovado' && p.excecao === 'sugerida' ? { excecao: 'autorizada' } : {}) };
      if (d.decisao === 'recusado') { await guardar('pedidos', ped, 'recusou', c.nome); if (notifAuto()) location.hash = '#/notificar/decisao/' + p.id; else desenhar(); return; }
      validarLimites(pr, d.capital, p.prazo, p.periodicidade);
      if (!clienteActivo(c)) throw new ErroCampo('cliente_id', msgClienteInactivo(c));
      if (d.primeiro <= d.desembolso) throw new Error('O 1.º vencimento deve ser depois do desembolso');
      if (!confirm(`Aprovar e desembolsar ${kz(d.capital)}?`)) return;
      const plano = L.plano({ capital: d.capital, taxa: p.taxa ?? pr.taxa, n: p.prazo, periodicidade: p.periodicidade, metodo: pr.metodo, tipoJuro: pr.tipo_juro, seguro: pr.seguro, primeiro: d.primeiro });
      const id = 'emp-' + p.id; /* um pedido gera um único empréstimo */
      const emp = { id, pedido_id: p.id, cliente_id: p.cliente_id, numero: numero('CT', 'emprestimos', 'numero'), capital: d.capital, taxa: p.taxa ?? pr.taxa, n: p.prazo, periodicidade: p.periodicidade, metodo: pr.metodo, tipo_juro: pr.tipo_juro, tipoJuro: pr.tipo_juro, regime: pr.regime, taxa_mora: pr.taxa_mora, carencia: pr.carencia, comissao_pct: p.comissao ?? pr.comissao ?? 0, comissao_valor: L.r2((p.valor ?? d.capital) * (p.comissao ?? pr.comissao ?? 0) / 100), desembolso: d.desembolso, primeiro: d.primeiro, fim: plano.at(-1).vencimento };
      await DB.gravar([['pedidos', ped], ['emprestimos', emp], ...plano.map(x => ['prestacoes', { ...x, id: `${id}-${x.numero}`, emprestimo_id: id }]), auditar('emprestimos', emp, null, 'aprovou', `${c.nome} · ${kz(d.capital)}`)]);
      Sync.agora(); location.hash = notifAuto() ? '#/notificar/decisao/' + p.id : '#/emprestimo/' + id;
      setTimeout(() => imprimir(htmlRelatorio(relatorio('recibo', id)), 'Recibo ' + emp.numero.replace(/^CT/, 'REC')), 500); /* recibo de entrega dos fundos, automático */
    });
    else h += '<p class="mu">A aguardar a decisão do gerente.</p>';
  } else if (p.estado === 'recusado') {
    h += `<a class="btn s" href="#/pedido/${p.id}">Editar e reenviar para avaliação</a><button class="btn" data-a="reabrirPedido" data-id="${p.id}">Reavaliar pedido</button><p class="mu">"Reavaliar" devolve o pedido ao estado pendente; o Gerente decide de novo, com a recusa anterior registada.</p>`;
  } else if (um('emp-' + p.id)) h += `<a class="btn" href="#/emprestimo/emp-${p.id}">Ver empréstimo</a>`;
  return ['Pedido', h];
}

/* ---------- Relatórios ---------- */
const periodo = () => [$('#de')?.value || '0000', $('#ate')?.value || hoje()];
const nEmp = e => [e.numero, clienteNome(e.cliente_id)];
const REL = {
  carteira: { t: 'Carteira activa', f: () => ({ cab: ['Contrato', 'Cliente', 'Desembolso', 'Valor aprovado', 'Capital em dívida', 'Dívida total', 'Estado'], linhas: carteira().filter(x => x.s.estado !== 'liquidado').map(({ e, s }) => [...nEmp(e), dt(e.desembolso), e.capital, s.capitalEmDivida, s.divida, s.estado]) }) },
  vencido: { t: 'Crédito vencido', f: () => ({ cab: ['Contrato', 'Cliente', 'Telefone', 'Dias de atraso', 'Vencido', 'Mora', 'Dívida total'], linhas: carteira().filter(x => x.s.diasAtraso).map(({ e, s }) => [...nEmp(e), um(e.cliente_id)?.telefone, s.diasAtraso, s.vencido, s.mora, s.divida]) }) },
  avencer: { t: 'Prestações a vencer (30 dias)', f: () => ({ cab: ['Vencimento', 'Contrato', 'Cliente', 'N.º', 'Saldo da prestação'], linhas: carteira().flatMap(({ e, s }) => s.linhas.filter(l => l.saldo > 0 && l.vencimento >= hoje() && l.vencimento <= L.maisDias(hoje(), 30)).map(l => [l.vencimento, ...nEmp(e), l.numero, l.saldo])).sort((a, b) => a[0].localeCompare(b[0])).map(l => [dt(l[0]), ...l.slice(1)]) }) },
  pagamentos: { t: 'Pagamentos do período (caixa)', f: () => { const [a, b] = periodo(); return { sub: `${dt(a)} a ${dt(b)}`, cab: ['Data', 'Recibo', 'Contrato', 'Cliente', 'Meio', 'Operador', 'Valor'], linhas: todos('pagamentos').filter(p => !p.estornado && p.data >= a && p.data <= b).sort((x, y) => x.data.localeCompare(y.data)).map(p => { const e = um(p.emprestimo_id); return [dt(p.data), p.recibo, ...nEmp(e), p.meio, um(p.utilizador_id)?.nome, p.valor]; }) }; } },
  juros: { t: 'Juros recebidos no período', f: () => { const [a, b] = periodo(), linhas = carteira().flatMap(({ e, s }) => todos('pagamentos').filter(p => p.emprestimo_id === e.id && !p.estornado && p.data >= a && p.data <= b).map(p => { const d = s.distribuicoes[p.id] || [], t = k => L.r2(d.reduce((x, y) => x + y[k], 0)); return [dt(p.data), p.recibo, ...nEmp(e), t('capital'), t('juros'), t('encargos'), t('mora')]; })); return { sub: `${dt(a)} a ${dt(b)}`, cab: ['Data', 'Recibo', 'Contrato', 'Cliente', 'Capital', 'Juros', 'Encargos', 'Mora'], linhas }; } }
};
const RELX = {
  extracto: id => { const c = um(id), l = []; for (const { e, s } of carteira().filter(x => x.e.cliente_id === id)) { l.push([dt(e.desembolso), e.numero, 'Desembolso', e.capital, 0, '']); for (const p of todos('pagamentos').filter(p => p.emprestimo_id === e.id && !p.estornado)) l.push([dt(p.data), e.numero, 'Pagamento ' + p.recibo, 0, p.valor, '']); l.push([dt(hoje()), e.numero, 'Saldo actual em dívida', 0, 0, s.divida]); } return { t: 'Extracto de cliente', assinam: [[oCliente(c), c.nome], ['Pela empresa', '']], sub: `${tratado(c)} · ${c.documento}`, cab: ['Data', 'Contrato', 'Movimento', 'Desembolso', 'Pagamento', 'Dívida'], linhas: l }; },
  plano: id => { const e = um(id), s = situacao(e), c = um(e.cliente_id); return { t: 'Plano de pagamento ' + e.numero, intro: empresa().texto_plano_pagamento || '', declaracao_cliente: `${g(c, 'DECLARAÇÃO DO CLIENTE', 'DECLARAÇÃO DA CLIENTE', 'DECLARAÇÃO DO(A) CLIENTE')}\n\nEu, ${c?.nome || '________________________________'}, declaro que tomei conhecimento e aceito as condições de pagamento do crédito que me foi concedido, conforme o plano abaixo apresentado, incluindo os valores das prestações, as respectivas datas de vencimento e o montante total a liquidar.\n\nComprometo-me a cumprir pontualmente as obrigações assumidas, respeitando o calendário de pagamentos estabelecido, até à liquidação integral do crédito.`, papelAcima: 1, assinam: [[oCliente(c), clienteNome(e.cliente_id)], ['Pela empresa', '']], identificacao: { sexo: c?.sexo, nome: c?.nome || '', id: c?.codigo || '', contrato: e.numero, condicoes: `${kz(e.capital)} em ${e.n} prestações` + (e.tipo_juro === 'global' ? ` · taxa de ${pct(e.taxa)} sobre o valor solicitado` : ` · ${pct(e.taxa)} ao mês`) + (e.comissao_valor ? ` · comissão de serviço de ${pct(e.comissao_pct)} sobre o valor solicitado (${kz(e.comissao_valor)}), descontada na entrega` : '') }, cab: ['N.º', 'Vencimento', 'Capital', 'Juros', 'Encargos', 'Total', 'Pago', 'Mora', 'Saldo', 'Estado'], linhas: s.linhas.map(l => [l.numero, dt(l.vencimento), l.capital, l.juros, l.encargos, L.r2(l.capital + l.juros + l.encargos), l.valorPago, l.mora, l.saldo, l.estado]) }; },
  recibo: id => { /* recibo de entrega dos fundos ao cliente (desembolso) */
    const e = um(id), c = um(e.cliente_id), ped = um(e.pedido_id), op = um(ped?.decidido_por) || user, entregue = L.r2(e.capital - (e.comissao_valor || 0));
    return { recibo: 1, cli: { nome: clienteNome(e.cliente_id), sexo: c?.sexo, codigo: c?.codigo || '' }, ctr: e.numero, t: 'Recibo ' + e.numero.replace(/^CT/, 'REC'),
      declaracao: `Eu, ${op.nome}, confirmo efectuar a entrega de ${kz(entregue)} (${extensoKz(entregue)}), ${g(c, 'ao Sr.', 'à Sra.', 'ao(à) Sr.(a)')} ${clienteNome(e.cliente_id)}, nesta data, ${+e.desembolso.slice(8, 10)} de ${MESES[+e.desembolso.slice(5, 7) - 1]} de ${e.desembolso.slice(0, 4)}.`,
      cab: ['Descrição', 'Valor'], linhas: [['Data', dt(e.desembolso)], ['Valor aprovado', e.capital], ...(e.comissao_valor ? [[`Comissão de serviço descontada (${pct(e.comissao_pct)} do valor solicitado)`, e.comissao_valor]] : []), ['TOTAL ENTREGUE', entregue]],
      assinam: [[oCliente(c), clienteNome(e.cliente_id)], [oEmissor(op), op.nome]], papelAcima: 1 };
  },
  comprovativo: id => { /* Comprovativo de Liquidação: o cliente declara a liquidação segundo o plano de pagamento */
    const p = um(id), e = um(p.emprestimo_id), s = situacao(e), c = um(e.cliente_id), v = p.valor_original ?? p.valor, dist = s.distribuicoes[p.id] || [];
    const total = L.r2(todos('prestacoes').filter(z => z.emprestimo_id === e.id).reduce((a, z) => a + z.capital + z.juros + z.encargos, 0));
    const unica = todos('prestacoes').filter(z => z.emprestimo_id === e.id).length === 1; /* liquidação mensal e única: sem número de prestação */
    const nums = dist.map(d => d.numero + 'ª'), ref = nums.length === 1 ? `à ${nums[0]} prestação` : nums.length > 1 ? `às ${nums.join(', ').replace(/, ([^,]*)$/, ' e $1')} prestações` : 'à prestação';
    return { recibo: 1, cli: { nome: clienteNome(e.cliente_id), sexo: c?.sexo, codigo: c?.codigo || '' }, ctr: e.numero, t: 'Comprovativo de Liquidação ' + p.recibo,
      declaracao: unica ? `Eu, ${clienteNome(e.cliente_id)}, confirmo efectuar a liquidação referente ao montante total de ${kz(total)} (${extensoKz(total)}).` : `Eu, ${clienteNome(e.cliente_id)}, confirmo efectuar a liquidação de ${kz(v)} (${extensoKz(v)}), referente ${ref} do montante total de ${kz(total)} (${extensoKz(total)}).`,
      cab: ['Descrição', 'Valor'], linhas: [['Data', dt(p.data)], ['Meio', `${p.meio} ${p.referencia || ''}`.trim()], ...dist.map(d => [unica ? 'Montante total (capital, juros, encargos, mora)' : `Prestação ${d.numero} (capital, juros, encargos, mora)`, L.r2(d.capital + d.juros + d.encargos + d.mora)]), ['TOTAL LIQUIDADO', v], ...(p.valor_reembolsado ? [['VALOR REEMBOLSADO', p.valor_reembolsado], ['VALOR CONSIDERADO PAGO', p.valor]] : []), ['Saldo em dívida actual', s.divida]],
      assinam: [[oCliente(c), clienteNome(e.cliente_id)], [oEmissor(um(p.utilizador_id)), um(p.utilizador_id)?.nome]], papelAcima: 1 };
  }
};
/* cada relatório leva a chave (tipo + registo ou período) de onde sai o código do documento */
const relatorio = (k, x) => { const r = REL[k] ? { t: REL[k].t, ...REL[k].f() } : RELX[k](x); r.chave = `${k}|${REL[k] ? r.sub || '' : x}`; return r; };
/* linhas de assinatura no fim de cada documento */
const dataExtenso = (d = new Date()) => `${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`;
const linhaData = x => `<p class="dc dataDoc">${esc((x || empresa()).local || 'Cuito - Bié')}, ${dataExtenso()}</p>`; /* data da emissão, automática */
const nomePapel = papel => /gerente/i.test(papel) || /empresa/i.test(papel) ? (typeof gerenteDoc === 'function' && gerenteDoc()?.nome) || '' : '';
const assinaturas = r0 => { const r = { ...r0, papelAcima: r0.papelAcima === 0 ? 0 : 1 }; return `<div class="fimdoc">${linhaData()}<div class="assin${r.papelAcima ? ' acima' : ''}">${(r.assinam || [['Elaborado por', user.nome], [oGerente(gerenteDoc()), '']]).map(([papel, nome]) => [papel, nome || nomePapel(papel)]).map(([papel, nome]) => r.papelAcima ? `<div><b class="papel">${esc(papel)}</b><span>${esc(nome)}</span></div>` : `<div><span>${esc(papel)}${nome ? '<br>' + esc(nome) : ''}</span></div>`).join('')}</div></div>`; };
const comPadrao = x => ({ ...x, nif: x.nif || EMPRESA_TERMO.nif, morada: x.morada || EMPRESA_TERMO.morada }); /* NIF e morada por defeito, iguais aos do Termo */
const nomeCab = x => nomeEmp(x).replace(/\.+$/, '') + '.'; /* termina sempre com ponto: ..., LDA. */
const cabecalhoEmp = x0 => { const x = comPadrao(x0); return `<div class="emp">${LOGO}<b>${esc(nomeCab(x))}</b>${x.nif ? `<span class="nif">NIF: ${esc(x.nif)}</span>` : ''}${x.slogan ? `<i class="slg">${esc(x.slogan)}</i>` : ''}</div>`; };
const OBS_DOC = 'Documento gerado automaticamente pelo Sistema AmaJor, Lda.';
const rodapeEmp = x0 => {
  const x = comPadrao(x0);
  const l = String(x.rodape || '').split(/\r?\n/).map(t => t.trim()).filter(Boolean);
  const t = l.length ? l : [[x.morada && 'Morada: ' + x.morada].filter(Boolean).join(' · '), [x.telefone && 'Tel.: ' + x.telefone, x.email].filter(Boolean).join(' · ')].filter(Boolean);
  return `<div class="rod"><div class="obs">Observação: ${esc(OBS_DOC)}</div>${t.map(r => `<div>${esc(r)}</div>`).join('')}</div>`;
};
/* colunas de dados do cliente ficam à esquerda; as restantes ficam centradas; valores em dinheiro à direita */
const colCliente = c => /^(Cliente|Operador)$/.test(c); /* só os nomes ficam à esquerda; tudo o resto fica centrado */
function htmlRecibo(r) {
  const x = empresa();
  const linhas = r.linhas.map(([d, v]) => `<tr${/^TOTAL (RECEBIDO|ENTREGUE|LIQUIDADO)$/.test(d) ? ' class="tt"' : ''}><td class="l">${esc(d)}</td><td class="n">${typeof v === 'number' ? kz(v) : esc(v)}</td></tr>`).join('');
  const via = t => `<section class="via">${cabecalhoEmp(x)}<div class="rt"><h1>${esc(r.t)}</h1><span>${t}</span></div>
    <div class="cli"><div><b>${g(r.cli, 'Nome do Cliente', 'Nome da Cliente', 'Nome do(a) Cliente')}:</b> ${esc(r.cli.nome)}</div>${r.cli.codigo ? `<div><b>${g(r.cli, 'ID do Cliente', 'ID da Cliente', 'ID do(a) Cliente')}:</b> ${esc(r.cli.codigo)}</div>` : ''}<div><b>Contrato:</b> ${esc(r.ctr)}</div></div><p class="declaracao-recibo">${esc(r.declaracao || '')}</p>
    <table><thead><tr><th class="l">Descrição</th><th class="n">Valor</th></tr></thead><tbody>${linhas}</tbody></table>${assinaturas(r)}${rodapeEmp(x)}</section>`;
  return via(g(r.cli, 'Via do Cliente', 'Via da Cliente', 'Via do/a Cliente')) + via('Via da Empresa'); /* 2 por página */
}
const htmlRelatorio = r => selar(montarRelatorio(r), r.chave || 'documento|' + r.t);
function montarRelatorio(r) {
  if (r.recibo) return htmlRecibo(r);
  if (r.html) return cabecalhoEmp(empresa()) + r.html + (r.assinam === undefined ? linhaData() : assinaturas(r)) + rodapeEmp(empresa());
  const colDin = r.cab.map(c => /Valor|Capital|Juros|Encargos|Total|Pago|Pagamento|Mora|Saldo|Dívida|Vencido|Desembolso|Entrada|Saída/.test(c));
  const cel = (v, i) => colCliente(r.cab[i]) ? `<td class="l nome">${esc(abreviar(v))}</td>` : `<td class="c">${typeof v === 'number' && colDin[i] ? kz(v) : esc(v)}</td>`;
  const tot = r.cab.map((c, i) => i && colDin[i] && !r.semTotal && !r.t.startsWith('Recibo') && !r.t.startsWith('Extracto') && r.linhas.length && r.linhas.every(l => typeof l[i] === 'number') ? L.r2(r.linhas.reduce((t, l) => t + l[i], 0)) : null);
  const emitido = `<div class="emitido">${r.sub ? esc(r.sub) + '<br>' : ''}Emitido em ${dh(Date.now())} por ${esc(user.nome)}</div>`;
  const ident = r.identificacao ? `<section class="identificacao-doc"><b>${g(r.identificacao, 'IDENTIFICAÇÃO DO CLIENTE', 'IDENTIFICAÇÃO DA CLIENTE', 'IDENTIFICAÇÃO DO(A) CLIENTE')}</b><div><b>${g(r.identificacao, 'Nome do Cliente', 'Nome da Cliente', 'Nome do(a) Cliente')}:</b> ${esc(r.identificacao.nome)}</div>${r.identificacao.id ? `<div><b>${g(r.identificacao, 'ID do Cliente', 'ID da Cliente', 'ID do(a) Cliente')}:</b> ${esc(r.identificacao.id)}</div>` : ''}<div><b>Contrato:</b> ${esc(r.identificacao.contrato)}</div><div><b>Condições:</b> ${esc(r.identificacao.condicoes)}</div></section>` : '';
  const decl = r.declaracao_cliente ? `<section class="declaracao-cliente-plano"><p><b>${esc(r.declaracao_cliente.split('\n\n')[0])}</b></p>${r.declaracao_cliente.split('\n\n').slice(1).map(p => `<p>${esc(p)}</p>`).join('')}</section>` : '';
  return `${cabecalhoEmp(empresa())}<h1>${esc(r.t)}</h1>${emitido}${ident}${r.intro ? `<p class="intro-plano">${esc(r.intro)}</p>` : ''}${decl}<table class="rel-tabela"><thead><tr>${r.cab.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${r.linhas.map(l => `<tr>${l.map(cel).join('')}</tr>`).join('')}${tot.some(v => v !== null) ? `<tr>${tot.map((v, i) => `<th class="c">${v !== null ? kz(v) : i ? '' : 'TOTAL'}</th>`).join('')}</tr>` : ''}</tbody></table><div class="nlinhas">${r.linhas.length} linha(s)</div>${assinaturas(r)}${rodapeEmp(empresa())}`;
}
async function imprimir(html, nome) {
  $('#print').innerHTML = html;
  await Promise.all([...document.querySelectorAll('#print img')].map(i => i.decode().catch(() => {}))); /* o logotipo tem de estar carregado */
  setTimeout(() => window.Android ? Android.imprimir(nome) : window.print(), 100);
}
function descarregar(nome, dados, tipo) {
  if (window.Android) { /* versão APK: o Android pergunta onde guardar */
    const r = new FileReader(); r.onload = () => Android.guardar(nome, tipo, r.result.split(',')[1]); r.readAsDataURL(new Blob([dados], { type: tipo })); return;
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([dados], { type: tipo })); a.download = nome;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  toast('Guardado nas Transferências: ' + nome);
}
const XT = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const folhaEmp = () => { const e = comPadrao(empresa()); return { nome: 'Dados da Empresa', cab: ['Dado', 'Valor'], linhas: [['Denominação Social', nomeCab(e)], ['NIF', e.nif], ['Morada', e.morada], ['Telefone', e.telefone], ['E-mail', e.email]] }; };
function excelTudo() {
  const folhas = ['empresa', 'clientes', 'produtos', 'pedidos', 'emprestimos', 'prestacoes', 'pagamentos', 'garantias', 'fiadores', 'contactos', 'documentos', 'utilizadores', 'caixa', 'auditoria'].map(tab => {
    const d = todos(tab).map(semSegredos).map(x => x.alteracoes ? { ...x, quando: dh(x.quando), alteracoes: JSON.stringify(x.alteracoes) } : x);
    const cab = [...new Set(d.flatMap(Object.keys))];
    return { nome: tab, cab: cab.length ? cab : ['(vazio)'], linhas: d.map(x => cab.map(k => x[k])) };
  });
  const dist = carteira().flatMap(({ e, s }) => Object.entries(s.distribuicoes).flatMap(([pid, l]) => l.map(d => [e.numero, um(pid).recibo, d.numero, d.capital, d.juros, d.encargos, d.mora])));
  folhas.splice(7, 0, { nome: 'distribuicao', cab: ['Contrato', 'Recibo', 'Prestação', 'Capital', 'Juros', 'Encargos', 'Mora'], linhas: dist });
  return XLSX.livro([folhaEmp(), ...folhas]);
}

/* ---------- Acções ---------- */
const A = {
  entrada: () => ecraEntrada(), entradaNuvem: () => ecraEntrada('nuvem'),
  recuperar: () => ecraRecuperar(), novoCodigo: () => mostrarCodigo(),
  async codigoAnotado() {
    if (!codigoPendente) return;
    const rec_sal = DB.uid(), rec_hash = await hashSenha(limparCodigo(codigoPendente), rec_sal);
    user = { ...um(user.id), rec_sal, rec_hash }; codigoPendente = null;
    await guardar('utilizadores', user, 'criou código de recuperação'); desenhar();
  },
  sair() { user = null; codigoPendente = null; sessionStorage.removeItem('uid'); sessionStorage.removeItem('bv'); document.getElementById('bv')?.remove(); ecraEntrada(); Sync.removerAvisos(); },
  sync: () => Sync.agora(),
  async reabrirPedido(id) {
    const p = um(id);
    if (!p || p.estado !== 'recusado') throw new Error('Só pedidos recusados podem ser reavaliados.');
    if (!gerente() && !pode('f_pedidos')) throw new Error('Não tem permissão para reavaliar pedidos.');
    const c = um(p.cliente_id);
    if (!clienteActivo(c)) throw new Error(msgClienteInactivo(c));
    if (!confirm('Devolver este pedido para reavaliação?')) return;
    await guardar('pedidos', { ...p, estado: 'pendente', motivo_recusa_anterior: p.motivo || p.motivo_recusa_anterior || '', motivo: '', decidido_por: '' }, 'reabriu para reavaliação', clienteNome(p.cliente_id));
    desenhar();
  },
  rel: (k, x) => imprimir(htmlRelatorio(relatorio(k, x)), k),
  termo() { /* a partir do formulário do cliente, ainda sem gravar */
    const f = $('#f'); if (!f) return;
    const fd = new FormData(f), c = {};
    for (const k of E.clientes.campos) if (k.t !== 'file') c[k.k] = String(fd.get(k.k) ?? '').trim();
    c.pais = 'Angola'; c.morada = moradaCliente(c);
    if (!c.nome || !c.documento) throw new Error('Preencha primeiro o nome e o N.º do BI ou passaporte');
    c.codigo = codigoForm;
    return gerarTermo(c);
  },
  async termoCliente(id) {
    let c = um(id);
    if (!c.codigo) c = await guardar('clientes', { ...c, codigo: numero('CLI', 'clientes', 'codigo') }, 'atribuiu ID de cliente');
    return gerarTermo(c);
  },
  relx(k, x) { const r = relatorio(k, x); descarregar(`${r.t.replace(/[^\p{L}\p{N} ._-]/gu, '')} ${hoje()}.xlsx`, XLSX.livro([{ nome: r.t, cab: r.cab, linhas: r.linhas }, folhaEmp()]), XT); },
  excelTudo: () => descarregar(`Base de dados ${hoje()}.xlsx`, excelTudo(), XT),
  async estornar(id) {
    const p = um(id); if (!p || p.estornado) return;
    const valorTxt = prompt(`Quanto deseja reembolsar? (máximo ${kz(p.valor)})`, String(p.valor)); if (valorTxt === null) return;
    const valor = Number(String(valorTxt).replace(/\s/g, '').replace(',', '.'));
    if (!(valor > 0) || valor > p.valor) throw new Error('Indique um valor válido, superior a zero e até ao montante recebido.');
    const motivo = prompt('Motivo do reembolso:'); if (!motivo?.trim()) return;
    const original = p.valor_original ?? p.valor, reembolsado = L.r2((p.valor_reembolsado || 0) + valor), restante = L.r2(original - reembolsado);
    await guardar('pagamentos', { ...p, valor_original: original, valor_reembolsado: reembolsado, valor: restante, estornado: restante <= 0.004, motivo_estorno: motivo.trim() }, 'reembolsou', `${p.recibo} ${kz(valor)}`); desenhar();
  },
  copiar: () => descarregar(`copia-emprestimos ${hoje()}.json`, JSON.stringify([...DB.mem.values()]), 'application/json')
};

function desenhar() {
  if (!user) return ecraEntrada();
  if (codigoPendente) return; /* não tapar o código enquanto não for anotado */
  mostrarBoasVindas();
  const [, v = 'inicio', ...args] = location.hash.split('/');
  const [titulo, html] = (V[v] || V.inicio)(...args);
  $('header').innerHTML = `<h1>${esc(titulo)}</h1><button data-a="sync">${navigator.onLine ? '' : 'Offline · '}${esc(Sync.estado.texto)}</button>`;
  $('main').innerHTML = html;
  if (window.marcarDeslizar) marcarDeslizar(v);
  const sec = { cliente: 'clientes', pedido: 'pedidos', verpedido: 'pedidos', emprestimo: 'emprestimos', pagar: 'emprestimos', configuracoes: 'mais', documentos: 'mais', relatorios: 'mais', extractoconta: 'mais', notificar: 'inicio', suporte: 'inicio', lancamentos: 'inicio', perfil: 'mais' }[v] || v;
  $('nav').innerHTML = [['inicio', '🏠', 'Início'], ['clientes', '👤', 'Clientes'], ['pedidos', '📝', 'Pedidos'], ['emprestimos', '💰', 'Empréstimos'], ['mais', '☰', 'Mais']].map(([h, i, r]) => `<a href="#/${h}" class="${h === sec ? 'on' : ''}"><b>${i}</b>${r}</a>`).join('');
}

document.addEventListener('click', async ev => {
  const l = window.Android && ev.target.closest('a[download]');
  if (l && l.href.startsWith('data:')) { ev.preventDefault(); const [cab, b64] = l.href.split(','); Android.guardar(l.download, cab.slice(5).split(';')[0], b64); return; }
  const b = ev.target.closest('[data-a]'); if (!b) return;
  try { await A[b.dataset.a](b.dataset.id, b.dataset.x); } catch (e) { toast(e.message); }
});
document.addEventListener('submit', async ev => {
  ev.preventDefault(); const btn = ev.target.querySelector('button:not([type="button"])'); if (btn.disabled) return; btn.disabled = true;
  try { await enviarForms[ev.target.id](new FormData(ev.target)); } catch (e) { falhaForm(e, ev.target); }
  btn.disabled = false;
});
document.addEventListener('input', ev => {
  if (ev.target.id !== 'q') return;
  const q = ev.target.value.toLowerCase(); for (const c of $('#lista').children) c.hidden = !c.textContent.toLowerCase().includes(q);
});
document.addEventListener('change', async ev => {
  if (ev.target.id !== 'restaurar') return;
  try {
    const l = JSON.parse(await ev.target.files[0].text());
    if (!Array.isArray(l) || !l.every(r => r.id && r.tabela && r.dados)) throw new Error('Ficheiro inválido');
    await DB.gravarRegistos(l.filter(r => !DB.mem.get(r.id) || DB.mem.get(r.id).ts < r.ts).map(r => ({ ...r, sujo: 1 })));
    toast('Cópia restaurada'); Sync.agora();
  } catch (e) { toast(e.message); }
});

let totalAntes = 0;
Sync.aoMudar = novos => {
  if (!user) return;
  const outros = novos.filter(r => r.tabela === 'auditoria' && r.dados.dispositivo !== DB.meta.dispositivo && auditVisivel(r.dados));
  if (outros.length) { const u = outros.at(-1).dados; toast(`${outros.length} novo(s) lançamento(s). ${u.quem} ${u.accao} ${u.resumo}`); }
  const u = um(user.id); if (u) { if (u.estado !== 'activo') return A.sair(); user = u; }
  /* não redesenhar por cima de um formulário em preenchimento */
  const b = $('header button'); if (b) b.textContent = Sync.estado.texto;
  const mudou = novos.length > 0 || DB.mem.size !== totalAntes; totalAntes = DB.mem.size;
  if (mudou && !$('main form') && !$('#q') && !$('#de') && !$('#dfecho') && !$('.selLix:checked') && !$('.selMov:checked')) desenhar();
};
addEventListener('hashchange', () => { desenhar(); scrollTo(0, 0); });
addEventListener('online', () => Sync.agora());
/* sincroniza de 5 em 5 segundos, sem acumular pedidos quando a rede está lenta */
/* também no ecrã de entrada (há dados por enviar mesmo sem sessão na app) e ao sair da aplicação */
const sincAuto = () => { if (Sync.estado.texto !== 'A sincronizar…') Sync.agora(); };
setInterval(() => { if (document.visibilityState === 'visible') sincAuto(); }, 5000);
document.addEventListener('visibilitychange', sincAuto);

/* Época dos dados: esta versão começa do zero. Na primeira abertura, apaga os dados antigos DESTE telefone antes de qualquer
   sincronização, para que nada antigo suba ao Supabase (mesmo sem limpar o armazenamento). Para nova limpeza geral no futuro, mude o valor. */
const EPOCA_DADOS = '2026-12-20-sem-dados-antigos';
async function aplicarEpocaDados() {
  if (DB.meta.epoca === EPOCA_DADOS) return;
  await DB.eliminarLocal([...DB.mem.keys()]);
  for (const k of ['nuvem', 'sessao']) await DB.setMeta(k, null);
  await DB.setMeta('cursor', 0); await DB.setMeta('exclusoesPendentes', []);
  await DB.setMeta('supVisto', {}); await DB.setMeta('supOcultos', {});
  try { sessionStorage.removeItem('uid'); } catch { /* ignora */ }
  await DB.setMeta('epoca', EPOCA_DADOS);
}
DB.abrir().then(aplicarEpocaDados).then(() => {
  user = utilizadorDaSessao();
  desenhar();
  if (!user && DB.meta.removerFcm) Sync.removerAvisos();
  if ('serviceWorker' in navigator && location.protocol !== 'file:' && !window.Android) navigator.serviceWorker.register('sw.js');
}).catch(e => { $('main').textContent = 'Não foi possível abrir a base de dados: ' + e.message; });

/* ---------- não repetir clientes: compara o BI/passaporte e o NIF ---------- */
function clienteRepetido(d, id) {
  const n = v => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const meus = [n(d.documento), n(d.nif)].filter(v => v.length >= 5);
  return meus.length ? todos('clientes').find(c => c.id !== id && [n(c.documento), n(c.nif)].some(v => meus.includes(v))) : undefined;
}
function avisarRepetido(c) {
  document.getElementById('repetido')?.remove();
  const el = document.createElement('div'); el.id = 'repetido'; el.className = 'lg-dl';
  const botao = (o, cor, texto) => `<button type="button" class="btn full" data-o="${o}" style="background:${cor};color:#fff">${texto}</button>`;
  el.innerHTML = `<div class="cx" role="alertdialog" aria-modal="true"><p style="margin:0 0 4px"><b>O cliente que pretende cadastrar já está na base de dados</b></p><p class="mu">${esc(c.nome)}${c.codigo ? ' · ' + esc(c.codigo) : ''}</p>${botao('voltar', '#5f6b7a', 'Voltar')}${botao('ficha', '#0a4bc2', 'Abrir Ficha de Cadastro do Cliente')}${botao('pedido', '#1b7a3a', 'Adicionar pedido')}${botao('outro', '#a85100', 'Fechar e Cadastrar outro Cliente')}</div>`;
  el.onclick = ev => {
    const o = ev.target.dataset.o; if (!o) return;
    el.remove();
    if (o === 'voltar') history.back();
    else location.replace(o === 'ficha' ? '#/cliente/' + c.id : o === 'pedido' ? '#/pedido//' + c.id : '#/novocliente');
  };
  document.body.append(el);
}
addEventListener('hashchange', () => document.getElementById('repetido')?.remove());
