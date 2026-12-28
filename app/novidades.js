/* Foto de perfil, Suporte (operador → gerente), lançamentos por período */

/* ---------- Foto de perfil ---------- */
const fotoDe = id => um('perfil-' + id)?.foto || '';
function avatarHtml(u, tam = 40) {
  if (!u) return '';
  const f = fotoDe(u.id), est = `width:${tam}px;height:${tam}px`;
  if (f) return `<img class="av" style="${est}" src="${esc(f)}" alt="">`;
  const ini = String(u.nome || '?').trim().split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase();
  return `<span class="av" style="${est};font-size:${Math.round(tam * 0.4)}px">${esc(ini)}</span>`;
}
async function reduzirFoto(f) { /* recorte quadrado de 256 px: a foto fica leve para sincronizar */
  if (!f.type.startsWith('image/')) throw new Error('Escolha uma fotografia (imagem).');
  const img = await createImageBitmap(f), t = 256, l = Math.min(img.width, img.height), c = document.createElement('canvas');
  c.width = c.height = t;
  c.getContext('2d').drawImage(img, (img.width - l) / 2, (img.height - l) / 2, l, l, 0, 0, t, t);
  return c.toDataURL('image/jpeg', 0.8);
}
async function gravarFoto(uid, ficheiro) { /* ficheiro vazio = remover a foto; cada utilizador só muda a sua */
  if (uid !== user?.id) throw new Error('Cada utilizador só pode alterar a sua própria foto.');
  const foto = ficheiro ? await reduzirFoto(ficheiro) : '';
  await DB.gravar([['perfis', { id: 'perfil-' + uid, user_id: uid, foto, email: (DB.meta.nuvem?.email || '').toLowerCase(), criado_por: user.id }]]);
  Sync.agora();
}
V.perfil = () => ['O meu perfil', `<div class="perfil">${avatarHtml(user, 120)}<b>${esc(user.nome)}</b><span class="mu">${esc(nomePerfil(user.perfil))} · ${esc(user.login)}</span></div>
  <label>Foto de perfil</label><input type="file" id="fotoIn" accept="image/*"><div class="dica">Escolha uma fotografia da galeria ou tire uma agora. Só você pode alterar a sua foto. É reduzida e enviada na sincronização.</div>
  ${fotoDe(user.id) ? '<button class="btn d full" data-a="fotoRemover">Remover foto</button>' : ''}`];
A.fotoRemover = async () => { await gravarFoto(user.id, null); toast('Foto removida'); desenhar(); };
document.addEventListener('change', async ev => {
  if (ev.target.id !== 'fotoIn' || !ev.target.files[0]) return;
  try { await gravarFoto(user.id, ev.target.files[0]); toast('Foto guardada'); desenhar(); } catch (e) { toast(e.message); }
});

/* ---------- Início: foto no cartão de saudação e aviso de suporte ao gerente ---------- */
/* ---------- Conversas de suporte: estado, não lidas, contactos ---------- */
const meuPerfil = () => gerente() ? 'gerente' : 'operador';
const supOculto = c => (DB.meta.supOcultos?.[user.id + ':' + c.id] || 0) >= ultima(c).quando;
const convsVisiveis = () => todos('suporte').filter(c => (c.de_id === user.id || c.para_id === user.id || gerente()) && !supOculto(c));
const msgsDe = cid => todos('suporte_msg').filter(m => m.conversa_id === cid);
const fio = c => [{ id: c.id, conversa_id: c.id, de_id: c.de_id, de_nome: c.de_nome, de_perfil: c.de_perfil || 'operador', texto: c.texto, texto_original: c.texto_original, editado: c.editado, anexo: c.anexo, quando: c.quando, lida_em: c.lida_em }, ...msgsDe(c.id)].sort((a, b) => a.quando - b.quando);
const chaveVisto = c => user.id + ':' + c.id;
const naoLidas = c => fio(c).filter(m => m.de_id !== user.id && m.quando > (DB.meta.supVisto?.[chaveVisto(c)] || 0)).length;
const totalNaoLidas = () => convsVisiveis().reduce((t, c) => t + naoLidas(c), 0);
function marcarVisto(c) {
  const mx = Math.max(...fio(c).map(m => m.quando)), v = DB.meta.supVisto || {};
  if (mx > (v[chaveVisto(c)] || 0)) DB.setMeta('supVisto', { ...v, [chaveVisto(c)]: mx });
  const pend = msgsDe(c.id).filter(m => m.de_id !== user.id && !m.lida_em);
  if (pend.length) DB.gravar(pend.map(m => ['suporte_msg', { ...m, lida_em: Date.now(), lida_por: user.id }])).then(() => Sync.agora());
}
const inicioAntes = V.inicio;
V.inicio = () => {
  let [t, h] = inicioAntes();
  h = h.replace('<div class="saud"><b>', `<div class="saud"><a class="avl" href="#/perfil" aria-label="O meu perfil">${avatarHtml(user, 56)}</a><b>`);
  const n = totalNaoLidas();
  if (n) h = `<a class="card aviso" href="#/suporte"><b>${gerente() ? '🆘 Suporte' : '💬 Resposta do Gerente'}: ${n} mensagem(ns) por ler</b><div>Toque para abrir.</div></a>` + h;
  return [t, h];
};

/* botão Suporte no canto superior direito do Início */
const desenharAntes = desenhar;
desenhar = function () {
  desenharAntes();
  if (!user || codigoPendente || !$('header')) return;
  const v = location.hash.split('/')[1] || 'inicio';
  if (v === 'conversa') renderMsgs(true);
  if (v !== 'inicio') return;
  const n = totalNaoLidas();
  $('header').insertAdjacentHTML('beforeend', `<button class="sup" data-a="suporte">🆘 Suporte${n ? ` (${n})` : ''}</button>`);
};
A.suporte = () => { location.hash = '#/suporte'; };

/* ---------- Suporte: conversa entre operador e gerente ---------- */
const ASSUNTOS = ['Erro ao lançar dados', 'Problema com um pagamento', 'Não consigo sincronizar', 'Dúvida de utilização', 'Outro assunto'];
const modeloSup = ass => `Olá, sou ${user.nome}.\n\nPreciso de ajuda: ${ass.toLowerCase()}.\n\nO que eu estava a fazer:\n\nCliente ou contrato:\n\nO que apareceu no ecrã:\n\nObrigado.`;
let modeloActual = '';
const MAX_ANEXO = 5 * 1024 * 1024;
async function lerAnexo(f) { /* foto (reduzida) ou PDF, até 5 MB */
  if (!f?.size) return null;
  if (f.size > MAX_ANEXO) throw new Error('O ficheiro excede 5 MB.');
  const url = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); });
  if (f.type === 'application/pdf') return { nome: f.name, tipo: f.type, dados: await url(f) };
  if (!f.type.startsWith('image/')) throw new Error('Só pode enviar fotografia ou PDF.');
  const img = await createImageBitmap(f), k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return { nome: f.name.replace(/\.[^.]+$/, '') + '.jpg', tipo: 'image/jpeg', dados: c.toDataURL('image/jpeg', 0.8) };
}
const MAX_FICHEIROS = 10;
async function lerAnexos(lista) { /* vários ficheiros, cada um até 5 MB */
  const fs = [...lista].filter(f => f?.size);
  if (fs.length > MAX_FICHEIROS) throw new Error(`Escolha no máximo ${MAX_FICHEIROS} ficheiros de cada vez.`);
  const r = []; for (const f of fs) r.push(await lerAnexo(f));
  return r;
}
const estadoSup = c => DB.mem.get(c.id)?.sujo ? ['por enviar', 'av'] : c.estado === 'lida' ? ['lida', 'ok'] : c.estado === 'resolvida' ? ['resolvida', 'ok'] : ['enviada', ''];
const hora = q => new Date(q).toLocaleString('pt-PT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const ultima = c => fio(c).at(-1);
const resumoMsg = m => (m.texto ? m.texto.replace(/\s+/g, ' ').slice(0, 70) : '') || (m.anexo ? '📎 ' + m.anexo.nome : '');

/* Chat, Telefone ou WhatsApp com a outra pessoa */
function contactoOutro(c) {
  if (c) return um(c.de_id === user.id ? c.para_id : c.de_id);
  return todos('utilizadores').find(u => ehGer(u.perfil) && u.estado === 'activo' && u.telefone);
}
function botoesContacto(c, chat) {
  const o = contactoOutro(c), tel = o?.telefone ? telLimpo(o.telefone) : '';
  return `<div class="cont">${chat ? '<span class="btn on">💬 Chat</span>' : `<a class="btn s" href="#/conversa/${esc(c?.id || '')}">💬 Chat</a>`}` +
    (tel ? `<a class="btn s" href="tel:+244${tel}">📞 Telefone</a><a class="btn s" href="https://wa.me/244${tel}">🟢 WhatsApp</a>`
      : `<span class="mu">Telefone e WhatsApp: número de ${gerente() ? 'o operador' : 'o gerente'} não registado.</span>`) + '</div>';
}

V.suporte = () => gerente() ? suporteGerente() : suporteOperador();
const cartaoConversa = c => {
  const u = ultima(c), n = naoLidas(c), g = gerente(), [t, cor] = g ? [c.estado, c.estado === 'nova' ? 'er' : 'ok'] : estadoSup(c);
  return `<a class="card" href="#/conversa/${esc(c.id)}"><div class="row"><b>${g ? avatarHtml(um(c.de_id === user.id ? c.para_id : c.de_id), 28) + ' ' + esc(c.de_id === user.id ? (c.para_nome || 'Destinatário') : c.de_nome) : esc(c.assunto)}</b><span>${n ? `<span class="tag er">${n} por ler</span> ` : ''}<span class="tag ${cor}">${esc(t)}</span></span></div>
    <div class="mu">${g ? esc(c.assunto) + ' · ' : ''}${hora(u.quando)}</div><div>${esc(u.de_id === user.id ? 'Você: ' : '')}${esc(resumoMsg(u))}</div></a>`;
};
const listaConversas = () => { const l = convsVisiveis().sort((a, b) => ultima(b).quando - ultima(a).quando); return l.length ? l.map(cartaoConversa).join('') + '<button class="btn s full" data-a="limparConversas">🗑️ Limpar lista</button><div class="mu" style="text-align:center">Dica: deslize uma conversa para a esquerda para a excluir.</div>' : '<p class="mu">Ainda não há conversas.</p>'; };
function renderConversas() { const b = $('#conv'); if (b) { b.innerHTML = listaConversas(); wrapSup(); } }

function suporteOperador() {
  modeloActual = modeloSup(ASSUNTOS[0]);
  const destinatarios = todos('utilizadores').filter(u => u.id !== user.id);
  return ['Suporte', `<p class="mu">Escolha o utilizador a quem pretende enviar a mensagem. Cada destinatário terá uma conversa separada.</p>` +
    form([F('para_id', 'Enviar mensagem a', 'select', { o: destinatarios.map(u => [u.id, `${u.nome} (${nomePerfil(u.perfil)})`]), req: 1 }), F('assunto', 'Assunto', 'select', SIM(...ASSUNTOS)), F('texto', 'Mensagem', 'textarea', { req: 1, dica: 'Mensagem pronta: pode editá-la, apagar ou escrever a sua. Preencha os espaços em branco.' }),
      F('anexo', 'Fotos ou PDF (opcional, até 5 MB cada)', 'file', { multiple: 1 })], { texto: modeloActual }, 'Enviar mensagem', async (d, fd) => {
      if (d.texto.trim() === modeloActual.trim()) throw new ErroCampo('texto', 'Complete a mensagem (o que fazia, cliente, o que apareceu) antes de enviar.');
      let anx = []; try { anx = await lerAnexos(fd.getAll('anexo')); } catch (e) { throw new ErroCampo('anexo', e.message); }
      const t0 = Date.now(), alvo = um(d.para_id); if (!alvo) throw new Error('O destinatário já não existe na lista de Utilizadores.'); const m = { id: DB.uid(), de_id: user.id, de_nome: user.nome, de_perfil: user.perfil, para_id: alvo.id, para_nome: alvo.nome, para_email: alvo.email || '', assunto: d.assunto, texto: d.texto, anexo: anx[0] || null, quando: t0, estado: 'nova', ultima_actividade: t0, dispositivo: DB.meta.dispositivo, criado_por: user.id };
      
      /* o 1.º ficheiro vai com a mensagem; os restantes seguem como mensagens seguintes da conversa */
      const ack = ehGer(alvo.perfil) ? { id: DB.uid(), conversa_id: m.id, de_id: alvo.id, de_nome: alvo.nome, de_perfil: 'sistema', texto: `Olá, ${user.sexo === 'Feminino' ? 'cara' : 'caro'} ${user.nome}.\nA sua mensagem foi recebida e será respondida brevemente. Por favor, aguarde.`, quando: t0 + 1, automatica: true, criado_por: alvo.id } : null;
      await DB.gravar([['suporte', m]]);
      await DB.gravar([...(ack ? [['suporte_msg', ack]] : []), ...anx.slice(1).map((a, i) => ['suporte_msg', { id: DB.uid(), conversa_id: m.id, de_id: user.id, de_nome: user.nome, de_perfil: user.perfil, texto: '', anexo: a, quando: t0 + i + 2, criado_por: user.id }])]);
      location.hash = '#/conversa/' + m.id; Sync.agora();
    }, 'fsup') + `<h2>As minhas conversas</h2><div id="conv">${listaConversas()}</div>`];
}
function suporteGerente() {
  const alvos = todos('utilizadores').filter(u => u.id !== user.id);
  return ['Suporte', `<p class="mu">Conversas com utilizadores e outros gerentes. Pode iniciar uma conversa directa.</p>` + form([F('para_id', 'Enviar mensagem a', 'select', { o: alvos.map(u => [u.id, `${u.nome} (${nomePerfil(u.perfil)})`]), req: 1 }), F('assunto', 'Assunto', 'text', { req: 1 }), F('texto', 'Mensagem', 'textarea', { req: 1 })], {}, 'Iniciar conversa', async d => { const alvo = um(d.para_id); if (!alvo) throw new Error('Destinatário não encontrado na lista de Utilizadores.'); const t = Date.now(), m = { id: DB.uid(), de_id: user.id, de_nome: user.nome, de_perfil: user.perfil, para_id: alvo.id, para_nome: alvo.nome, para_email: alvo.email || '', assunto: d.assunto, texto: d.texto, quando: t, ultima_actividade: t, estado: 'nova', criado_por: user.id }; await DB.gravar([['suporte', m]]); Sync.agora(); location.hash = '#/conversa/' + m.id; }, 'fchatnovo') + `<h2>Conversas</h2><div id="conv">${listaConversas()}</div>`];
}

/* ecrã da conversa */
document.addEventListener('click', ev => { const x = ev.target.closest('.bol .mu'); const b = x?.closest('.bol'); if (b) { const id = b.querySelector('[data-a=\"supEditar\"]')?.dataset.id; const m = id && um(id); if (m?.editado) alert('Mensagem original:\n\n' + (m.texto_original || '')); } });
const anexoHtml = a => !a ? '' : a.tipo.startsWith('image/')
  ? `<img class="anx" data-n="${esc(a.nome)}" src="${esc(a.dados)}" alt=""><span class="mu cv">Clique para visualizar</span><a class="gua" download="${esc(a.nome)}" href="${esc(a.dados)}">⬇ Guardar ${esc(a.nome)}</a>`
  : `<a class="btn s" download="${esc(a.nome)}" href="${esc(a.dados)}">📄 ${esc(a.nome)}</a>`;
const bolha = m => {
  const meu = m.de_id === user.id, sujo = DB.mem.get(m.id)?.sujo;
  return `<div class="bol ${meu ? 'meu' : 'out'}">${meu ? '' : `<b>${esc(m.de_nome)}</b>`}${m.texto ? `<div class="tx">${esc(m.texto)}</div>` : ''}${m.editado ? `<button type="button" class="btn s" data-a="supHistorico" data-id="${esc(m.id)}">Mensagem editada · Ver original</button>` : ''}${anexoHtml(m.anexo)}<span class="hr">${hora(m.quando)}${meu ? (sujo ? ' ⏳' : (m.lida_em ? ' ✓✓ Lida' : ' ✓ Enviada')) : ''}</span>${meu && m.conversa_id ? `<button type="button" class="btn s" data-a="supEditar" data-id="${esc(m.id)}">Editar</button>` : ''}</div>`;
};
function renderMsgs(forcar) {
  const box = $('#msgs'); if (!box) return;
  const c = um(box.dataset.c); if (!c) return;
  const f = fio(c), sig = f.map(m => m.id + (DB.mem.get(m.id)?.sujo ? 's' : '')).join();
  if (box.dataset.sig !== sig) {
    const fim = forcar || box.scrollHeight - box.scrollTop - box.clientHeight < 80;
    box.innerHTML = f.map(bolha).join(''); box.dataset.sig = sig;
    if (fim) box.scrollTop = box.scrollHeight;
  }
  marcarVisto(c);
}
V.conversa = id => {
  const c = um(id);
  if (!c || DB.mem.get(id)?.tabela !== 'suporte' || (!gerente() && c.de_id !== user.id && c.para_id !== user.id)) return ['Conversa', '<p class="mu">Conversa não encontrada.</p>'];
  if (c.estado === 'nova' && (gerente() || c.para_id === user.id)) DB.gravar([['suporte', { ...c, estado: 'lida', lida_em: Date.now(), tratado_por: user.id, tratado_em: Date.now() }]]).then(() => Sync.agora());
  if (Date.now() - (c.ultima_actividade || c.quando) >= 30 * 60 * 1000) return ['Conversa encerrada', '<p class="mu">Esta conversa foi encerrada automaticamente após 30 minutos de inactividade. Inicie um novo chat para continuar.</p><a class="btn full" href="#/suporte">Novo chat</a><button class="btn d full" data-a="excluirConversa" data-id="' + esc(id) + '">🗑️ Excluir da minha lista</button>'];
  enviarForms.fchat = async fd => {
    const texto = String(fd.get('texto') || '').trim(), anx = await lerAnexos(fd.getAll('anexo'));
    if (!texto && !anx.length) throw new Error('Escreva uma mensagem ou junte um ficheiro.');
    const t0 = Date.now(), base = { conversa_id: id, de_id: user.id, de_nome: user.nome, de_perfil: user.perfil, criado_por: user.id }, actual = um(id);
    if (Date.now() - (actual.ultima_actividade || actual.quando) >= 30 * 60 * 1000) throw new Error('Conversa encerrada após 30 minutos de inactividade. Inicie um novo chat.');
    await DB.gravar([['suporte', { ...actual, ultima_actividade: t0, estado: 'nova' }]]);
    /* um registo por ficheiro (cada um até 5 MB); o texto segue com o primeiro */
    const msgs = anx.length ? anx.map((a, i) => ({ ...base, id: DB.uid(), texto: i ? '' : texto, anexo: a, quando: t0 + i })) : [{ ...base, id: DB.uid(), texto, quando: t0 }];
    await DB.gravar(msgs.map(m => ['suporte_msg', m]));
    $('#fchat').reset(); $('#anexoNome').textContent = '';
    renderMsgs(true); Sync.agora();
  };
  return [gerente() ? (c.de_id === user.id ? (c.para_nome || 'Conversa') : c.de_nome) : (c.para_nome || 'Suporte'), `<div class="card"><div class="row"><b>${esc(c.assunto)}</b><span class="mu">${gerente() ? esc(c.estado) : esc(estadoSup(c)[0])}</span></div>${botoesContacto(c, true)}</div>
    <div id="msgs" data-c="${esc(id)}"></div>
    <form id="fchat" class="comp" novalidate><textarea name="texto" rows="2" placeholder="Escreva a sua mensagem…"></textarea>
      <div class="cbar"><label class="btn s clip">📎 Fotos ou PDF<input type="file" name="anexo" accept="image/*,application/pdf" multiple></label><span id="anexoNome" class="mu"></span><button class="btn">Enviar</button></div></form>
    ${gerente() ? (c.estado === 'resolvida' ? `<button class="btn s full" data-a="supEstado" data-id="${esc(id)}" data-x="lida">Reabrir conversa</button>` : `<button class="btn s full" data-a="supEstado" data-id="${esc(id)}" data-x="resolvida">✅ Marcar como resolvida</button>`) : ''}
    <button class="btn d full" data-a="excluirConversa" data-id="${esc(id)}">🗑️ Excluir da minha lista</button>${gerente() ? `<button class="btn d full" data-a="excluirConversaTodos" data-id="${esc(id)}">Excluir para todos</button>` : ''}`];
};
document.addEventListener('change', ev => {
  if (ev.target.name !== 'anexo' || ev.target.form?.id !== 'fchat') return;
  const fs = [...ev.target.files], grande = fs.find(f => f.size > MAX_ANEXO);
  if (grande || fs.length > MAX_FICHEIROS) { ev.target.value = ''; $('#anexoNome').textContent = ''; return toast(grande ? `"${grande.name}" excede 5 MB.` : `Escolha no máximo ${MAX_FICHEIROS} ficheiros.`); }
  $('#anexoNome').textContent = fs.length > 1 ? fs.length + ' ficheiros' : fs[0]?.name || '';
});
document.addEventListener('change', ev => { /* mesmo aviso no primeiro pedido */
  if (ev.target.name !== 'anexo' || ev.target.form?.id !== 'fsup') return;
  const fs = [...ev.target.files], grande = fs.find(f => f.size > MAX_ANEXO);
  if (grande) { ev.target.value = ''; toast(`"${grande.name}" excede 5 MB.`); } else if (fs.length) toast(fs.length + ' ficheiro(s) escolhido(s).');
});

/* clicar numa foto do chat abre-a em ecrã inteiro (toque na foto = ampliar) */
document.addEventListener('click', ev => {
  const im = ev.target.closest('img.anx'); if (!im) return;
  document.getElementById('vf')?.remove();
  const v = document.createElement('div'); v.id = 'vf';
  const barra = document.createElement('div'); barra.className = 'vbar';
  const fechar = document.createElement('button'); fechar.type = 'button'; fechar.dataset.a = 'vfFechar'; fechar.textContent = '✕ Fechar';
  const guardar = document.createElement('a'); guardar.href = im.src; guardar.download = im.dataset.n || 'foto.jpg'; guardar.textContent = '⬇ Guardar';
  const caixa = document.createElement('div'); caixa.className = 'vimg';
  const g = document.createElement('img'); g.src = im.src; g.alt = ''; g.addEventListener('click', () => caixa.classList.toggle('zoom'));
  barra.append(fechar, guardar); caixa.append(g); v.append(barra, caixa); document.body.appendChild(v);
});
A.vfFechar = () => document.getElementById('vf')?.remove();
document.addEventListener('keydown', ev => { if (ev.key === 'Escape') A.vfFechar(); });

A.supHistorico = id => { const m = um(id); if (!m?.editado) return; alert(`Mensagem original:\n\n${m.texto_original || ''}\n\nMensagem editada:\n\n${m.texto || ''}`); };
A.supEditar = async id => {
  const m = um(id), tab = DB.mem.get(id)?.tabela; if (!m || m.de_id !== user.id || !['suporte','suporte_msg'].includes(tab)) throw new Error('Só pode editar a sua própria mensagem.');
  const novo = prompt('Editar mensagem:', m.texto || ''); if (novo === null || novo.trim() === (m.texto || '').trim()) return;
  await DB.gravar([[tab, { ...m, texto_original: m.texto || '', texto: novo.trim(), editado: true, editado_em: Date.now() }]]); Sync.agora(); renderMsgs(true);
};

A.supEstado = async (id, est) => {
  if (!gerente()) throw new Error('Apenas o gerente.');
  const m = um(id); if (!m) return;
  await DB.gravar([['suporte', { ...m, estado: est, tratado_por: user.id, tratado_em: Date.now() }]]);
  Sync.agora(); desenhar();
};

/* janela que obriga a tocar em "Sincronização" para a mensagem seguir; sem palavra-passe se o telefone já está ligado */
function syTela(modo, id, texto = '') {
  let el = document.getElementById('sy');
  if (!el) { el = document.createElement('div'); el.id = 'sy'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); document.body.appendChild(el); }
  const caixa = h => { el.innerHTML = `<div class="cx">${h}</div>`; };
  const btn = (a, r, c = '') => `<button type="button" class="btn ${c} full" data-a="${a}" data-id="${esc(id)}" style="margin-top:10px">${r}</button>`;
  if (modo === 'inicio') caixa(`<h2>Mensagem guardada</h2><p style="text-align:center">Para a enviar ao Gerente, toque em <b>Sincronização</b>.</p>${btn('syEnviar', '🔄 Sincronização')}`);
  else if (modo === 'aenviar') caixa(`<h2>A sincronizar…</h2><p style="text-align:center" class="mu">Aguarde um instante.</p>`);
  else if (modo === 'ok') caixa(`<h2>✅ Mensagem enviada</h2><p style="text-align:center">O Gerente já a pode ver. Continue a conversa em Suporte.</p>${btn('syFechar', 'Concluir')}`);
  else if (modo === 'falhou') caixa(`<h2>Ainda não foi enviada</h2><p style="text-align:center">${esc(texto)}</p><p class="mu" style="text-align:center">A mensagem fica guardada e segue assim que houver ligação.</p>${btn('syEnviar', '🔄 Tentar de novo')}${btn('syFechar', 'Fechar', 's')}`);
  else if (modo === 'ligar') {
    const n = DB.meta.nuvem, campos = n ? [F('senha', 'Palavra-passe da nuvem', 'password', { req: 1 })]
      : [F('url', 'Project URL', 'url', { req: 1 }), F('chave', 'Chave anon / publishable', 'text', { req: 1 }), F('email', 'Email desta pessoa na nuvem', 'email', { req: 1 }), F('senha', 'Palavra-passe da nuvem', 'password', { req: 1 })];
    caixa(`<h2>Ligar à nuvem</h2><p class="mu" style="text-align:center">${esc(texto || (n ? 'A sessão terminou: confirme a palavra-passe da nuvem.' : 'Este telefone ainda não está ligado. Só precisa de o fazer uma vez.'))}</p>` +
      form(campos, n || {}, 'Ligar e enviar', async d => {
        await Sync.ligar(n?.url || d.url, n?.chave || d.chave, n?.email || d.email, d.senha);
        await A.syEnviar(id);
      }, 'fsy') + btn('syFechar', 'Fechar (fica guardada)', 's'));
  }
}
A.syEnviar = async id => {
  if (!DB.meta.nuvem || !DB.meta.sessao) return syTela('ligar', id);
  syTela('aenviar', id);
  await Sync.agora();
  for (let i = 0; i < 40 && DB.mem.get(id)?.sujo && Sync.estado.texto === 'A sincronizar…'; i++) await new Promise(r => setTimeout(r, 500));
  if (!DB.mem.get(id)?.sujo) { desenhar(); return syTela('ok', id); }
  const erro = Sync.estado.erro || Sync.estado.texto;
  if (/sess|jwt|token|401|expir|credenc|invalid/i.test(erro)) return syTela('ligar', id, 'A sessão da nuvem terminou: confirme a palavra-passe.');
  syTela('falhou', id, erro);
};
A.syFechar = () => { document.getElementById('sy')?.remove(); desenhar(); };

/* aviso de mensagens novas (com a aplicação aberta) e actualização da conversa aberta */
const aoMudarAntes = Sync.aoMudar;
let porAvisar = []; /* recebidos ainda no ecrã de entrada */
Sync.aoMudar = novos => {
  aoMudarAntes(novos);
  if (!user) { porAvisar.push(...novos); return; }
  novos = porAvisar.splice(0).concat(novos);
  const meu = meuPerfil();
  const eventos = novos.filter(r => !r.dados.apagado && (
    (r.tabela === 'suporte' && (r.dados.para_id === user.id || (gerente() && (!r.dados.para_id || !ehGer(r.dados.de_perfil))))) ||
    (r.tabela === 'suporte_msg' && r.dados.de_id !== user.id && (() => { const c = um(r.dados.conversa_id); return !!c && (c.para_id === user.id || (gerente() && (!c.para_id || !ehGer(c.de_perfil)))); })()) ||
    (r.tabela === 'clientes' && r.dados.criado_em && Math.abs(Number(r.ts) - Number(r.dados.criado_em)) < 60000) ||
    (r.tabela === 'utilizadores' && r.dados.criado_por !== user.id && r.dados.criado_em && Math.abs(Number(r.ts) - Number(r.dados.criado_em)) < 60000) ||
    (r.tabela === 'pedidos' && ['pendente','aprovado','recusado'].includes(r.dados.estado)) ||
    (r.tabela === 'auditoria' && /iniciou sessão/i.test(r.dados.accao || '') && r.dados.quem_id !== user.id)
  ));
  if (eventos.length) {
    const r = eventos.at(-1), d = r.dados; let titulo = 'AmaJor', mensagem = 'Nova actividade na aplicação.';
    if (r.tabela === 'suporte' || r.tabela === 'suporte_msg') { titulo = 'Mensagem de suporte'; mensagem = `${d.de_nome || 'Utilizador'}: ${resumoMsg(d)}`; }
    else if (r.tabela === 'clientes') { titulo = 'Novo cliente'; mensagem = `Foi registado o cliente ${d.nome || ''}.`; }
    else if (r.tabela === 'utilizadores') { titulo = 'Novo utilizador'; mensagem = `Foi cadastrado ${d.nome || 'um utilizador'}.`; }
    else if (r.tabela === 'pedidos') { titulo = d.estado === 'aprovado' ? 'Pedido aprovado' : d.estado === 'recusado' ? 'Pedido recusado' : 'Pedido pendente'; mensagem = `Pedido de ${clienteNome(d.cliente_id)}: ${d.estado}.`; }
    else if (r.tabela === 'auditoria') { titulo = 'Início de sessão'; mensagem = `${d.quem || 'Um utilizador'} iniciou sessão.`; }
    toast(`🔔 ${titulo}: ${mensagem}`);
    try { navigator.vibrate?.([180,80,180]); if (window.Android?.notificar) Android.notificar(titulo, mensagem); else Web.notificar(titulo, mensagem); const Ctx = window.AudioContext || window.webkitAudioContext; if (Ctx) { const ac = new Ctx(); const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = 880; g.gain.value = 0.12; o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + 0.22); o.onended = () => ac.close(); } } catch { /* som depende das permissões e do estado do dispositivo */ }
  }
  renderMsgs(); renderConversas();
};

/* ---------- Lançamentos por período ---------- */
const diaMenos = n => { const d = new Date(); d.setDate(d.getDate() - n); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const lancVisivel = a => (pode('v_lanc_op') && lancOp(a)) || (pode('v_lanc_ger') && lancGer(a));
function lancPeriodo() {
  let de = $('#ldIni')?.value || diaMenos(7), ate = $('#ldFim')?.value || hoje();
  if (de > ate) [de, ate] = [ate, de];
  return listaLanc(lancVisivel, { n: 500, de, ate, vazio: 'Sem lançamentos neste período.' });
}
V.lancamentos = () => !veLanc() ? ['Lançamentos', SEM_PERM] : ['Lançamentos', `<p class="mu">Escolha o período que quer consultar.</p>
  <div class="per"><div><label>De</label><input type="date" id="ldIni" value="${diaMenos(7)}" max="${hoje()}"></div><div><label>Até</label><input type="date" id="ldFim" value="${hoje()}" max="${hoje()}"></div></div>
  <div class="atalhos"><button class="btn s" data-a="lancPer" data-id="0">Hoje</button><button class="btn s" data-a="lancPer" data-id="1">Ontem</button><button class="btn s" data-a="lancPer" data-id="7">7 dias</button><button class="btn s" data-a="lancPer" data-id="30">30 dias</button></div>
  <input type="search" id="q" placeholder="Pesquisar…" style="margin:10px 0"><div id="lista">${lancPeriodo()}</div>`];
A.lancPer = n => {
  n = Number(n); $('#ldIni').value = diaMenos(n); $('#ldFim').value = n === 1 ? diaMenos(1) : hoje();
  $('#lista').innerHTML = lancPeriodo();
};
document.addEventListener('change', ev => {
  if (ev.target.id === 'ldIni' || ev.target.id === 'ldFim') $('#lista').innerHTML = lancPeriodo();
});

/* o operador não vê a auditoria completa: consulta por período (os dias anteriores só aparecem quando os pede) */
const auditoriaAntes = V.auditoria;
V.auditoria = (...a) => gerente() ? auditoriaAntes(...a) : V.lancamentos();

/* ao mudar o assunto, a mensagem pronta acompanha-o, desde que ainda não tenha sido editada */
document.addEventListener('change', ev => {
  if (ev.target.name !== 'assunto' || ev.target.form?.id !== 'fsup') return;
  const ta = ev.target.form.querySelector('textarea');
  if (ta.value.trim() === modeloActual.trim()) { modeloActual = modeloSup(ev.target.value); ta.value = modeloActual; }
});

/* Encerramento automático do chat do Operador após 30 minutos sem actividade. */
setInterval(() => { if (!user || gerente() || document.visibilityState !== 'visible') return; const m = location.hash.match(/^#\/conversa\/([^/?]+)/); if (!m) return; const c = um(decodeURIComponent(m[1])); if (!c) return; if (Date.now() - (c.ultima_actividade || c.quando) >= 30 * 60 * 1000) { DB.gravar([['suporte', { ...c, estado: 'encerrada', encerrada_em: Date.now() }]]).then(() => Sync.agora()); location.hash = '#/suporte'; toast('Conversa encerrada após 30 minutos de inactividade. Inicie um novo chat para continuar.'); } }, 60000);


/* ---------- Suporte: excluir conversas (deslizar para a esquerda, botões ou "Limpar lista") ---------- */
function wrapSup() {
  document.querySelectorAll('main #conv a.card[href^="#/conversa/"]').forEach(a => {
    if (a.closest('.swr')) return;
    const w = document.createElement('div'); w.className = 'swr'; w.dataset.tab = 'suporte'; w.dataset.id = decodeURIComponent(a.getAttribute('href').split('/').pop()); w.dataset.edit = '';
    a.parentNode.insertBefore(w, a); w.appendChild(a);
  });
}
const marcarDeslizarSup = window.marcarDeslizar;
window.marcarDeslizar = v => { marcarDeslizarSup?.(v); if (v === 'suporte') wrapSup(); };
const ocultarConversas = ids => DB.setMeta('supOcultos', { ...(DB.meta.supOcultos || {}), ...Object.fromEntries(ids.map(id => [user.id + ':' + id, Date.now()])) });
A.excluirConversa = async id => {
  const c = um(id); if (!c || DB.mem.get(id)?.tabela !== 'suporte') return;
  if (!confirm('Excluir esta conversa da sua lista? Volta a aparecer se chegar uma mensagem nova.')) return;
  await ocultarConversas([id]); toast('Conversa excluída da sua lista');
  if (location.hash.startsWith('#/conversa/')) location.hash = '#/suporte'; else desenhar();
};
A.limparConversas = async () => {
  const l = convsVisiveis(); if (!l.length) return;
  if (!confirm(`Excluir as ${l.length} conversa(s) da sua lista? Voltam a aparecer se chegarem mensagens novas.`)) return;
  await ocultarConversas(l.map(c => c.id)); toast('Lista limpa'); desenhar();
};
A.excluirConversaTodos = async id => {
  if (!gerente()) throw new Error('Apenas o gerente pode excluir para todos.');
  const c = um(id); if (!c || DB.mem.get(id)?.tabela !== 'suporte') return;
  if (!confirm('Excluir esta conversa e todas as suas mensagens para TODOS os utilizadores? Não pode ser desfeito.')) return;
  await DB.gravar([['suporte', { ...c, apagado: true }], ...msgsDe(id).map(m => ['suporte_msg', { ...m, apagado: true }])]);
  Sync.agora(); toast('Conversa excluída para todos'); location.hash = '#/suporte';
};

/* ---------- Direitos autorais: discreto no ecrã de entrada e completo em "Mais" ---------- */
const AUTOR = 'Alberto n.Davoca Jorge', LOCAL_AUTOR = 'Cuito - Bié';
(() => {
  const entrada0 = ecraEntrada;
  ecraEntrada = function (...a) {
    const r = entrada0.apply(this, a);
    const m = document.querySelector('main');
    if (m && !m.querySelector('.autoral')) m.insertAdjacentHTML('beforeend', `<div class="autoral">© ${new Date().getFullYear()} ${AUTOR} · ${LOCAL_AUTOR}</div>`);
    return r;
  };
  const mais0 = V.mais;
  V.mais = (...a) => {
    const [t, h] = mais0(...a);
    return [t, h + `<div class="card autoral-card"><b>© Direitos autorais</b><div>${AUTOR}</div><div class="mu">${LOCAL_AUTOR}</div><div class="mu">AmaJor · Todos os direitos reservados.</div><div class="autor-ct"><b>Contactos</b><div><a href="tel:+244931900450">📞 (+244) 931 900 450</a></div><div><a href="mailto:contacto.davoca@proton.me">✉️ contacto.davoca@proton.me</a></div></div></div>`];
  };
})();
