/* Recuperação da palavra-passe: link por e-mail ou 3 perguntas de segurança */
const PERGUNTAS = ['Qual é o nome do seu primeiro professor?', 'Em que bairro passou a infância?', 'Qual é o nome do seu melhor amigo de infância?', 'Qual foi o seu primeiro emprego?', 'Qual é a sua comida preferida?', 'Qual é o nome da sua primeira escola?'];
const normResp = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/\s+/g, ' ');
const acharEmail = e => todos('utilizadores').find(u => u.estado === 'activo' && u.email?.toLowerCase() === e.trim().toLowerCase());
const voltar = '<button class="btn s full" data-a="entrada">Voltar</button>';
const campoNova = () => F('senha', 'Nova palavra-passe (mín. 6)', 'password', { req: 1 });
async function novaSenha(u, senha) {
  const n = await prepararUser({ login: u.login, email: u.email, senha }, u);
  user = n; await guardar('utilizadores', n, 'recuperou a palavra-passe'); tentLimpar(n.login); tentLimpar('rec:' + n.email);
  history.replaceState(null, '', '#/inicio'); entrar(n);
}

function ajudaEntrada() {
  return '<details class="lg-esq"><summary>Esqueceu a palavra-passe?</summary><button type="button" class="btn s full" data-a="recuperar">Recuperar a palavra-passe</button></details>';
}
function ecraRecuperar() {
  $('main').innerHTML = LOGO_TELA + '<h2>Recuperar a palavra-passe</h2>' +
    form([F('email', 'E-mail cadastrado', 'email', { req: 1 }), F('via', 'Como quer recuperar?', 'select', SIM('Link por e-mail', '3 perguntas de segurança'))], {}, 'Continuar', async d => {
      const u = acharEmail(d.email);
      if (!u) throw new ErroCampo('email', 'Não há utilizador activo com este e-mail neste telefone.');
      if (d.via === 'Link por e-mail') return enviarLink(u.email);
      if (!u.perguntas) throw new Error('Esta conta ainda não tem perguntas. Use o link por e-mail.');
      perguntar(u);
    }) + voltar;
}
async function enviarLink(email) {
  const c = DB.meta.nuvem;
  if (!c || !navigator.onLine) throw new Error('O link exige internet e o telefone ligado ao Supabase.');
  const destino = window.Android ? 'amajor://recuperar' : location.origin + location.pathname;
  const r = await fetch(c.url + '/auth/v1/recover?redirect_to=' + encodeURIComponent(destino), { method: 'POST', headers: { apikey: c.chave, 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) });
  if (!r.ok) throw new Error(r.status === 429 ? 'Muitos pedidos. Tente mais tarde.' : 'Não foi possível enviar o e-mail.');
  $('main').innerHTML = '<div class="card">Pedido enviado. Se o e-mail estiver registado na nuvem, receberá o link. Abra-o <b>neste telefone</b>.</div>' + voltar;
}
function perguntar(u) {
  const chave = 'rec:' + u.email;
  $('main').innerHTML = '<h2>Perguntas de segurança</h2>' +
    form([...u.perguntas.map((p, i) => F('r' + i, p.q, 'text', { req: 1 })), campoNova()], {}, 'Definir nova palavra-passe', async d => {
      const marca = { hash: u.perguntas[0].h }; /* novas perguntas levantam o bloqueio */
      if (tentBloqueado(chave, marca)) throw new Error('Demasiadas tentativas. Use o link por e-mail.');
      let certas = 0;
      for (const [i, p] of u.perguntas.entries()) if (await hashSenha(normResp(d['r' + i]), p.sal) === p.h) certas++;
      if (certas < 3) { tentFalhou(chave, marca); throw new Error('Respostas incorrectas.'); }
      await novaSenha(u, d.senha);
    }) + voltar;
}
async function ecraLink() {
  const p = new URLSearchParams(location.hash.split('?')[1]), c = DB.meta.nuvem;
  $('header').innerHTML = '<h1>Nova palavra-passe</h1>'; $('nav').innerHTML = ''; $('main').innerHTML = '<p>A confirmar o link…</p>';
  let u;
  try {
    const r = await fetch(c.url + '/auth/v1/user', { headers: { apikey: c.chave, Authorization: 'Bearer ' + p.get('access_token') } });
    if (r.ok) u = acharEmail((await r.json()).email);
  } catch { /* link inválido ou sem internet */ }
  if (!u) { $('main').innerHTML = '<div class="card aviso">Link inválido ou expirado, ou sem internet. Peça um novo.</div>' + voltar; return; }
  $('main').innerHTML = form([campoNova()], {}, 'Guardar', async d => {
    const r = await fetch(c.url + '/auth/v1/user', { method: 'PUT', headers: { apikey: c.chave, Authorization: 'Bearer ' + p.get('access_token'), 'Content-Type': 'application/json' }, body: JSON.stringify({ password: d.senha }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok && j.error_code !== 'same_password') throw new ErroCampo('senha', 'A nuvem não aceitou esta palavra-passe. Use outra, mais forte.');
    await novaSenha(u, d.senha);
  });
}
/* Cadastro obrigatório: e-mail, telefone e perguntas (inclui contas antigas) */
function ecraCompletar() {
  $('header').innerHTML = '<h1>Completar cadastro</h1>'; $('nav').innerHTML = '';
  const campos = [F('email', 'E-mail', 'email', { req: 1 }), F('telefone', 'Telefone', 'tel', { req: 1, valida: vTel })];
  for (let i = 0; i < 3; i++) campos.push(F('q' + i, `Pergunta ${i + 1}`, 'select', SIM(...PERGUNTAS.slice(i * 2), ...PERGUNTAS.slice(0, i * 2))), F('r' + i, 'Resposta', 'text', { req: 1 }));
  $('main').innerHTML = form(campos, { email: user.email || DB.meta.nuvem?.email || '', telefone: user.telefone || '' }, 'Guardar e continuar', async d => {
    if (new Set([d.q0, d.q1, d.q2]).size < 3) throw new Error('Escolha 3 perguntas diferentes.');
    const n = await prepararUser({ login: user.login, email: d.email, telefone: d.telefone }, user);
    n.perguntas = await criarPerguntas(d);
    user = n; await guardar('utilizadores', n, 'completou o cadastro'); Sync.agora(); desenhar();
  });
}
const desenharSemSeguranca = desenhar;
desenhar = function () {
  if (location.hash.startsWith('#/rec?')) return ecraLink();
  if (user && !codigoPendente && !(user.email && user.telefone && user.perguntas)) return ecraCompletar();
  desenharSemSeguranca();
};

/* ---------- O Gerente (e o PCA) repõe as perguntas de outro utilizador ---------- */
async function criarPerguntas(d) {
  const l = [];
  for (let i = 0; i < 3; i++) { const sal = DB.uid(); l.push({ q: d['q' + i], sal, h: await hashSenha(normResp(d['r' + i]), sal) }); }
  return l;
}
const podeRepor = () => !!user && gerente();
const podeReporDe = u => !!u && podeRepor() && u.id !== user.id;
V.repor = id => {
  const titulo = 'Perguntas de segurança';
  if (!podeRepor()) return [titulo, SEM_PERM];
  if (!id) return [titulo, '<p class="mu">Escolha o utilizador que esqueceu o acesso.</p>' + (todos('utilizadores').filter(podeReporDe).map(u => `<a class="card" href="#/repor/${esc(u.id)}"><b>${esc(u.nome)}</b><div class="mu">${esc(u.login)} · ${esc(nomePerfil(u.perfil))}</div></a>`).join('') || '<p class="mu">Não há utilizadores para repor.</p>')];
  const alvo = um(id);
  if (!podeReporDe(alvo)) return [titulo, SEM_PERM];
  const campos = [];
  for (let i = 0; i < 3; i++) campos.push(F('q' + i, `Pergunta ${i + 1}`, 'select', SIM(...PERGUNTAS.slice(i * 2), ...PERGUNTAS.slice(0, i * 2))), F('r' + i, 'Nova resposta', 'text', { req: 1 }));
  return [titulo, `<p class="mu">Utilizador: <b>${esc(alvo.nome)}</b> (${esc(alvo.email || 'sem e-mail')}). Deixe a própria pessoa escrever as respostas.</p>` + form(campos, {}, 'Guardar novas perguntas', async d => {
    if (new Set([d.q0, d.q1, d.q2]).size < 3) throw new Error('Escolha 3 perguntas diferentes.');
    const actual = um(id);
    if (!podeReporDe(actual)) throw new Error('Não tem permissão para esta acção.');
    const n = { ...actual, perguntas: await criarPerguntas(d), perguntas_repostas_por: user.id, perguntas_repostas_em: Date.now() };
    await DB.gravar([['utilizadores', n], auditar('utilizadores', n, actual, 'repôs as perguntas de segurança')]);
    Sync.agora(); toast('Perguntas repostas. Sincronize também o telefone do utilizador.'); location.hash = '#/repor';
  })];
};
const maisSemRepor = V.mais;
V.mais = () => {
  const [t, h] = maisSemRepor();
  return [t, (podeRepor() ? '<a class="card" href="#/repor">🔐 Repor perguntas de segurança</a>' : '') + h];
};
