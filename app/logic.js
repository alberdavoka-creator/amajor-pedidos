/* Cálculos financeiros (sem dependências) */
(function (g) {
  const r2 = v => Math.round((Number(v) + Number.EPSILON) * 100) / 100;
  const D = s => new Date(s + 'T00:00:00Z');
  const iso = d => d.toISOString().slice(0, 10);
  const dias = (a, b) => Math.round((D(b) - D(a)) / 86400000);
  const maisDias = (s, n) => { const d = D(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
  function maisMeses(s, n) {
    const d = D(s), dia = d.getUTCDate();
    d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n);
    const ult = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    d.setUTCDate(Math.min(dia, ult)); return iso(d);
  }
  const PERIODOS = { mensal: 1, quinzenal: 0.5, semanal: 7 / 30 };
  const vencimento = (primeiro, i, per) => per === 'semanal' ? maisDias(primeiro, 7 * i)
    : per === 'quinzenal' ? maisDias(primeiro, 15 * i) : maisMeses(primeiro, i);

  /* taxa: % ao mês; seguro: % do capital, repartido pelas prestações */
  function plano({ capital, taxa, n, periodicidade = 'mensal', metodo = 'price', tipoJuro = 'composto', primeiro, seguro = 0 }) {
    capital = r2(capital); n = Math.trunc(n);
    /* REGRA DA EMPRESA: o total a pagar é sempre capital + taxa% (ex.: 50% → x1,5), qualquer que seja o prazo.
       Por isso o juro é sempre 'global' e o seguro não acresce ao total. */
    tipoJuro = 'global'; seguro = 0;
    if (!(capital > 0) || !(n > 0) || !(taxa >= 0) || !primeiro) throw new Error('Dados do plano inválidos');
    const i = taxa / 100 * PERIODOS[periodicidade];
    const pmt = i ? capital * i / (1 - Math.pow(1 + i, -n)) : capital / n;
    const enc = r2(capital * seguro / 100), encP = r2(enc / n);
    /* tipoJuro 'global': a taxa incide uma só vez sobre o valor recebido (ex.: 100 000 a 50% = 150 000 a pagar),
       repartida em prestações iguais, qualquer que seja o prazo */
    const jurosGlobal = tipoJuro === 'global' ? r2(capital * taxa / 100) : 0, jP = r2(jurosGlobal / n), cP = r2(capital / n);
    let saldo = capital, jRest = jurosGlobal; const out = [];
    for (let k = 0; k < n; k++) {
      const ultima = k === n - 1;
      const juros = tipoJuro === 'global' ? (ultima ? jRest : jP) : r2((tipoJuro === 'simples' ? capital : saldo) * i);
      jRest = r2(jRest - juros);
      let amort = tipoJuro === 'global' ? cP : tipoJuro === 'simples' || metodo === 'sac' ? r2(capital / n) : r2(pmt - juros);
      if (k === n - 1 || amort > saldo) amort = saldo;
      saldo = r2(saldo - amort);
      const encargos = k === n - 1 ? r2(enc - encP * (n - 1)) : encP;
      out.push({ numero: k + 1, vencimento: vencimento(primeiro, k, periodicidade), capital: amort, juros, encargos, total: r2(amort + juros + encargos) });
    }
    return out;
  }

  /* Estado de uma prestação na data ref, dadas as parcelas já pagas [{data,capital,juros,encargos,mora}] */
  function estadoPrestacao(p, linhas, ref, taxaMora = 0, carencia = 0) {
    let base = r2(p.capital + p.juros + p.encargos), inicio = p.vencimento, acum = 0;
    const pago = { capital: 0, juros: 0, encargos: 0, mora: 0 };
    const acumular = ate => {
      if (base > 0.004 && ate > inicio && dias(p.vencimento, ate) > carencia) {
        acum += base * taxaMora / 100 / 30 * dias(inicio, ate); inicio = ate;
      }
    };
    for (const l of linhas) {
      acumular(l.data);
      for (const k in pago) pago[k] = r2(pago[k] + (l[k] || 0));
      base = r2(base - (l.capital || 0) - (l.juros || 0) - (l.encargos || 0));
    }
    acumular(ref);
    if (p.mora_fixa != null) acum = p.mora_fixa; /* prestação encerrada por reestruturação */
    const f = k => Math.max(0, r2(p[k] - pago[k]));
    const falta = { capital: f('capital'), juros: f('juros'), encargos: f('encargos'), mora: Math.max(0, r2(acum - pago.mora)) };
    const saldo = r2(falta.capital + falta.juros + falta.encargos);
    const valorPago = r2(pago.capital + pago.juros + pago.encargos + pago.mora);
    const atraso = (saldo + falta.mora > 0.004 && ref > p.vencimento) ? dias(p.vencimento, ref) : 0;
    const estado = p.anulada ? 'anulada' : saldo + falta.mora <= 0.004 ? 'paga' : atraso ? 'vencida' : valorPago > 0 ? 'parcial' : 'pendente';
    return { ...p, pago, falta, saldo, mora: falta.mora, valorPago, atraso, estado };
  }

  /* A distribuição é sempre recalculada a partir dos pagamentos válidos, por ordem de data.
     Assim, estornos e lançamentos de vários telefones nunca deixam o plano incoerente. */
  function resumo(emp, prests, pags, ref) {
    const ordem = [...prests].sort((a, b) => a.numero - b.numero);
    const feitas = new Map(ordem.map(p => [p.id, []])), distribuicoes = {};
    const estados = data => ordem.map(p => estadoPrestacao(p, feitas.get(p.id), data, emp.taxa_mora, emp.carencia));
    let excesso = 0;
    const validos = pags.filter(p => !p.estornado && p.data <= ref)
      .sort((a, b) => a.data.localeCompare(b.data) || (a.criado || 0) - (b.criado || 0) || a.id.localeCompare(b.id));
    for (const pg of validos) {
      const d = distribuir(estados(pg.data), pg.valor);
      distribuicoes[pg.id] = d.distribuicao; excesso = r2(excesso + d.sobra);
      for (const x of d.distribuicao) feitas.get(x.prestacao_id).push({ data: pg.data, ...x });
    }
    const linhas = estados(ref);
    const s = k => r2(linhas.reduce((t, l) => t + k(l), 0));
    const vencidas = linhas.filter(l => l.estado === 'vencida');
    const saldo = s(l => l.saldo), mora = s(l => l.mora);
    const estado = saldo + mora <= 0.004 ? 'liquidado' : vencidas.length ? 'em atraso' : emp.reestruturado ? 'reestruturado' : 'em curso';
    return {
      linhas, distribuicoes, excesso, saldo, mora, divida: r2(saldo + mora), capitalEmDivida: s(l => l.falta.capital),
      vencido: r2(vencidas.reduce((t, l) => t + l.saldo + l.mora, 0)),
      diasAtraso: vencidas.reduce((m, l) => Math.max(m, l.atraso), 0), estado,
      proxima: linhas.find(l => l.estado !== 'paga' && l.estado !== 'anulada')
    };
  }

  /* Distribui um pagamento: prestação mais antiga primeiro; mora, encargos, juros, capital */
  function distribuir(linhas, valor) {
    let resto = r2(valor); const out = [];
    for (const l of linhas) {
      if (resto <= 0) break;
      const d = { prestacao_id: l.id, numero: l.numero, capital: 0, juros: 0, encargos: 0, mora: 0 };
      for (const k of ['mora', 'encargos', 'juros', 'capital']) {
        const x = Math.min(resto, l.falta[k]);
        if (x > 0) { d[k] = r2(x); resto = r2(resto - x); }
      }
      if (d.capital || d.juros || d.encargos || d.mora) out.push(d);
    }
    return { distribuicao: out, sobra: resto };
  }

  const api = { r2, dias, maisDias, maisMeses, plano, estadoPrestacao, resumo, distribuir, PERIODOS };
  if (typeof module !== 'undefined') module.exports = api; else g.L = api;
})(this);
