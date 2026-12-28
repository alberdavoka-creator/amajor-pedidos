/* Saudação, felicitações em datas especiais e aviso de sigilo profissional ao abrir a sessão */
(function () {
  const dois = n => String(n).padStart(2, '0');

  function pascoa(ano) { /* algoritmo de Gauss/Meeus (calendário gregoriano) */
    const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), gg = Math.floor((b - f + 1) / 3),
      h = (19 * a + b - d - gg + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
      mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(ano, mes - 1, dia);
  }
  const chave = d => dois(d.getMonth() + 1) + '-' + dois(d.getDate());
  const somar = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

  const FIXAS = {
    '01-01': 'Feliz Ano Novo! Que este ano traga saúde, paz e muitas realizações.',
    '02-04': 'Hoje assinala-se o Início da Luta Armada de Libertação Nacional. Feliz feriado!',
    '03-08': 'Feliz Dia Internacional da Mulher! Parabéns a todas as mulheres pela sua força e dedicação.',
    '04-04': 'Feliz Dia da Paz e Reconciliação Nacional!',
    '05-01': 'Feliz Dia do Trabalhador! Obrigado pelo seu empenho e dedicação.',
    '06-01': 'Feliz Dia Internacional da Criança!',
    '09-17': 'Feliz Dia do Herói Nacional!',
    '11-02': 'Dia de Finados: um dia de memória e de respeito.',
    '11-11': 'Feliz Dia da Independência Nacional! Viva Angola!',
    '12-25': 'Feliz Natal! Que este dia seja de paz, alegria e união junto de quem ama.',
    '12-31': 'Feliz Passagem de Ano! Que o novo ano seja de prosperidade e saúde.'
  };

  function mensagemFesta(hoje) {
    const msg = [], p = pascoa(hoje.getFullYear()), k = chave(hoje);
    if (FIXAS[k]) msg.push(FIXAS[k]);
    if (k === chave(somar(p, -47))) msg.push('Feliz Carnaval!');
    if (k === chave(somar(p, -2))) msg.push('Sexta-feira Santa: desejamos um dia de reflexão e paz.');
    if (k === chave(p)) msg.push('Feliz Páscoa! Que seja um tempo de renovação e esperança.');
    return msg;
  }

  function aniversario(u, hoje) {
    const n = String(u?.nascimento || ''); if (!/^\d{4}-\d{2}-\d{2}$/.test(n)) return '';
    const mmdd = n.slice(5), bissexto = y => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    const hojeK = chave(hoje), alvo = mmdd === '02-29' && !bissexto(hoje.getFullYear()) ? '02-28' : mmdd;
    if (hojeK !== alvo) return '';
    const idade = hoje.getFullYear() - +n.slice(0, 4);
    return `Feliz aniversário${idade > 0 && idade < 120 ? ` pelos seus ${idade} anos` : ''}, ${nomeSobrenome(u.nome)}! Desejamos-lhe muita saúde, felicidade e sucessos. 🎂🎉`;
  }

  function saudacaoHora(h) { return h >= 5 && h < 12 ? 'Bom dia' : h >= 12 && h < 18 ? 'Boa tarde' : 'Boa noite'; }

  function dados() {
    const agora = new Date(), niver = aniversario(user, agora), festas = mensagemFesta(agora);
    return {
      titulo: `${saudacaoHora(agora.getHours())}, ${esc(nomeSobrenome(user.nome))}`,
      boasVindas: g(user, 'Bem-vindo', 'Bem-vinda', 'Bem-vindo(a)') + ' ao AmaJor.',
      festas: [niver, ...festas].filter(Boolean)
    };
  }
  const htmlFestas = f => f.length ? `<div class="fest">${f.map(m => `<div>${esc(m)}</div>`).join('')}</div>` : '';

  const AVISO_FIXO = '<div class="avfixo"><div>⚠️ • Caro Operador, tenha cuidado com o lançamento dos dados do cliente. Um erro pode causar danos difíceis de reparar.</div><div class="bg">Boa Gestão!</div></div>';
  /* cartão de saudação no topo da área de trabalho */
  const inicioAnterior = V.inicio;
  V.inicio = () => {
    const [t, h] = inicioAnterior(), d = dados();
    return [t, `<div class="saud"><b>${d.titulo}</b><div>${esc(d.boasVindas)}</div>${htmlFestas(d.festas)}</div>` + AVISO_FIXO + h];
  };

  /* janela mostrada uma vez em cada abertura de sessão */
  window.mostrarBoasVindas = function () {
    if (!user || document.getElementById('bv')) return;
    try { if (sessionStorage.getItem('bv')) return; sessionStorage.setItem('bv', '1'); } catch { /* mostra na mesma */ }
    const d = dados(), el = document.createElement('div');
    el.id = 'bv'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
    el.innerHTML = `<div class="cx">${LOGO}<h2>${d.titulo}</h2><p style="text-align:center;margin:0 0 8px">${esc(d.boasVindas)}</p>${htmlFestas(d.festas)}
      <div class="sg"><b>Observação</b><div style="margin-top:4px">Trate os dados dos clientes com todo o cuidado: use-os apenas para o serviço, não os partilhe com terceiros nem os deixe visíveis a outras pessoas, e mantenha sempre o sigilo profissional.</div></div>
      <button class="btn full" data-a="bvOk" style="margin-top:12px">Compreendi e quero continuar</button></div>`;
    document.body.appendChild(el);
  };
  A.bvOk = () => document.getElementById('bv')?.remove();
})();
