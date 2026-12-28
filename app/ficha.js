/* Ficha de cadastro do cliente (PDF) e identificação da máquina na auditoria */

/* nome da máquina: no APK vem do Android; no navegador é deduzido da identificação do próprio navegador */
function maquina() {
  try { const m = window.Android?.maquina?.(); if (m) return m; } catch { /* versão antiga da app */ }
  const ua = navigator.userAgent || '';
  const modelo = /Android [\d.]+; ([^;)]+)/.exec(ua)?.[1]?.replace(/ Build.*/, '');
  const so = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iPhone/iPad' : /Windows/.test(ua) ? 'Computador Windows' : /Mac OS/.test(ua) ? 'Computador Mac' : /Linux/.test(ua) ? 'Computador Linux' : 'Máquina não identificada';
  const nav = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : '';
  return [modelo && modelo !== 'K' ? modelo : '', so, nav].filter(Boolean).join(' · ');
}
const maquinaTxt = (nome, codigo) => [nome || 'modelo não registado', codigo ? `código ${codigo}` : ''].filter(Boolean).join(' · ');

/* todas as linhas de auditoria levam a máquina usada */
const gravarSemMaquina = DB.gravar;
DB.gravar = lista => gravarSemMaquina(lista.map(([t, d]) => [t, t === 'auditoria' && !d.maquina ? { ...d, maquina: maquina() } : d]));

/* quem cadastrou e em que máquina fica gravado no próprio cliente e não muda com as edições */
const guardarSemCadastro = guardar;
guardar = async function (tabela, dados, ...r) {
  if (tabela === 'clientes') {
    const antes = dados.id ? um(dados.id) : null;
    const carimbo = antes || { cadastro_nome: user?.nome || '', cadastro_maquina: maquina(), cadastro_dispositivo: DB.meta.dispositivo };
    for (const k of ['cadastro_nome', 'cadastro_maquina', 'cadastro_dispositivo']) if (carimbo[k]) dados[k] = carimbo[k];
  }
  return guardarSemCadastro(tabela, dados, ...r);
};

const dataHoraCompleta = t => t ? `${dataCompleta(new Date(t))}, às ${new Date(t).toLocaleTimeString('pt-PT')}` : 'Não registado';
function tempoDecorrido(t) {
  const a = new Date(t), b = new Date();
  const dia = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  let m = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth();
  if (L.maisMeses(dia(a), m) > dia(b)) m--;
  const d = L.dias(L.maisMeses(dia(a), m), dia(b)), anos = Math.floor(m / 12), meses = m % 12;
  const l = [anos && `${anos} ${anos === 1 ? 'ano' : 'anos'}`, meses && `${meses} ${meses === 1 ? 'mês' : 'meses'}`, d && `${d} ${d === 1 ? 'dia' : 'dias'}`].filter(Boolean);
  return l.join(', ').replace(/, ([^,]*)$/, ' e $1') || 'cadastrado hoje';
}
/* uma conta com perfil PCA que não seja a do PCA não é apresentada como PCA */
const cargo = u => !u || (u.perfil === 'pca' && chaveNome(u.nome) !== chaveNome(nomePCA())) ? '' : nomePerfil(u.perfil);

/* dados do cadastro: do próprio cliente; nos registos antigos, da auditoria */
function dadosCadastro(c) {
  const a = todos('auditoria').filter(x => x.tabela === 'clientes' && x.registo_id === c.id && x.accao === 'criou').sort((x, y) => x.quando - y.quando)[0];
  const u = um(c.criado_por || a?.quem_id);
  return { quando: c.criado_em || a?.quando, nome: c.cadastro_nome || u?.nome || a?.quem || 'Não registado', cargo: cargo(u), maquina: c.cadastro_maquina || a?.maquina, codigo: c.cadastro_dispositivo || a?.dispositivo };
}

function htmlFicha(c) {
  const k = dadosCadastro(c);
  const linha = (r, v) => `<tr><td class="l" style="width:38%"><b>${esc(r)}</b></td><td class="l">${esc(v)}</td></tr>`;
  const tabela = linhas => `<table class="rel-tabela ficha"><tbody>${linhas.join('')}</tbody></table>`;
  const valor = f => { const v = f.k === 'estado' ? rotEstado(c) : c[f.k]; return v === undefined || v === null || v === '' ? '—' : f.t === 'date' ? dt(v) : f.t === 'number' ? kz(v) : v; };
  const dados = [linha('ID do cliente', c.codigo || '—'), ...E.clientes.campos.filter(f => f.t !== 'file' && f.t !== 'secao').map(f => linha(f.r, f.t === 'fixo' ? c[f.k] || f.fixo || 'Angola' : valor(f))), ...(c.morada && !c.provincia ? [linha('Morada', c.morada)] : [])];
  const anexos = todos('documentos').filter(d => d.cliente_id === c.id).map(d => `${d.tipo || 'Documento'}${d.entrega ? ' (' + dt(d.entrega) + ')' : ''}`);
  const html = `<div class="ficha-doc"><h1>Ficha de Cadastro do Cliente</h1>
    <h3>Dados cadastrais</h3>${tabela(dados)}
    <p style="text-align:left"><b>Documentos juntos:</b> ${esc(anexos.join('; ') || 'nenhum')}</p>
    <h3>Cadastro</h3>${tabela([linha('Cadastrado por', [k.nome, k.cargo].filter(Boolean).join(' · ')), linha('Data e hora do cadastro', dataHoraCompleta(k.quando)), ...(k.quando ? [linha('Tempo de cadastro', tempoDecorrido(k.quando))] : []), linha('Máquina usada no cadastro', maquinaTxt(k.maquina, k.codigo))])}
    <h3>Impressão</h3>${tabela([linha('Emitido por', [user.nome, cargo(user)].filter(Boolean).join(' · ')), linha('Data e hora da emissão', dataHoraCompleta(Date.now())), linha('Máquina usada na emissão', maquinaTxt(maquina(), DB.meta.dispositivo))])}</div>`;
  return htmlRelatorio({ html, chave: 'ficha|' + c.id, papelAcima: 1, assinam: [[oCliente(c), c.nome], [oEmissor(user), user.nome]] });
}

A.fichaCliente = async id => {
  const c = um(id); if (!c) throw new Error('Cliente não encontrado.');
  const html = htmlFicha(c);
  await DB.gravar([auditar('clientes', c, c, 'emitiu a ficha para impressão', `${c.codigo ? c.codigo + ' · ' : ''}${c.nome}`)]);
  Sync.agora();
  return imprimir(html, 'Ficha de cadastro ' + String(c.codigo || c.nome).replace(/[^\p{L}\p{N} ._-]/gu, ''));
};

const vClienteSemFicha = V.cliente;
V.cliente = (...a) => {
  const [t, h] = vClienteSemFicha(...a);
  return [t, um(a[0]) ? `<button class="btn full" data-a="fichaCliente" data-id="${esc(a[0])}">Ficha de cadastro PDF (ver e imprimir)</button>` + h : h];
};
