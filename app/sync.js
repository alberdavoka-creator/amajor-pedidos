/* Sincronização com Supabase (REST). Última alteração prevalece. */
const Sync = (() => {
  let ocupado = false, outra = false;
  const estado = { texto: 'Não configurada', erro: '', ultima: null };
  const cfg = () => DB.meta.nuvem;
  async function pedido(caminho, op = {}, token) {
    const c = cfg();
    const r = await fetch(c.url + caminho, { ...op, headers: { apikey: c.chave, 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...op.headers } });
    const txt = await r.text(); let j; try { j = txt ? JSON.parse(txt) : null; } catch { j = txt; }
    if (!r.ok) { const e = new Error(j?.message || j?.msg || j?.error_description || 'Erro ' + r.status); e.status = r.status; throw e; }
    return j;
  }
  async function autenticar(corpo, tipo) {
    const s = await pedido('/auth/v1/token?grant_type=' + tipo, { method: 'POST', body: JSON.stringify(corpo) });
    await DB.setMeta('sessao', { acesso: s.access_token, renovar: s.refresh_token, expira: Date.now() + (s.expires_in - 60) * 1000 });
  }
  async function token() {
    if (!DB.meta.sessao) throw new Error('Sessão da nuvem terminada. Volte a ligar.');
    if (Date.now() > DB.meta.sessao.expira) await autenticar({ refresh_token: DB.meta.sessao.renovar }, 'refresh_token');
    return DB.meta.sessao.acesso;
  }
  async function lerTombstones(desde) {
    const todos = []; let offset = 0;
    for (;;) {
      const pagina = await pedido(`/rest/v1/registos_excluidos?select=id,seq&seq=gt.${Math.max(0, desde)}&order=seq.asc&limit=500&offset=${offset}`, {}, await token());
      todos.push(...pagina);
      if (pagina.length < 500) break;
      offset += pagina.length;
    }
    return todos;
  }
  async function ligar(url, chave, email, senha) {
    url = url.trim().replace(/\/+$/, '').replace(/\/rest\/v1$/, '');
    if (!/^https?:\/\//.test(url)) throw new Error('O endereço deve começar por https://');
    const anterior = DB.meta.nuvem;
    await DB.setMeta('nuvem', { url, chave: chave.trim(), email: email.trim() });
    try {
      await autenticar({ email: email.trim(), password: senha }, 'password');
      const m = await pedido('/rest/v1/membros?select=email,perfil', {}, await token());
      if (!m.length) throw new Error('Este email não está na tabela "membros". Ver o guia.');
    } catch (e) { await DB.setMeta('nuvem', anterior || null); throw e; }
    if (!anterior || anterior.url !== url) {
      await DB.setMeta('cursor', 0);
      await DB.gravarRegistos([...DB.mem.values()].map(r => ({ ...r, sujo: 1 })));
    }
  }
  async function enviar() {
    /* Aplicar todos os tombstones remotos antes de enviar dados antigos deste telefone. */
    const remotas = await lerTombstones(Math.max(0, (DB.meta.cursor || 0) - 200));
    if (remotas.length) await DB.eliminarLocal(remotas.map(x => x.id));
    /* Exclusões pendentes só saem da fila depois de tombstone E DELETE confirmados. */
    const filaExclusoes = [...(DB.meta.exclusoesPendentes || [])];
    if (filaExclusoes.length) {
      const concluidas = new Set();
      for (const item of filaExclusoes) {
        const x = typeof item === 'string' ? { id: item, tabela: 'registos', ts: Date.now() } : item;
        try {
          await pedido('/rest/v1/registos_excluidos?on_conflict=id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ id: x.id, tabela: x.tabela, ts: x.ts || Date.now() }) }, await token());
          await pedido('/rest/v1/registos?id=eq.' + encodeURIComponent(x.id), { method: 'DELETE', headers: { Prefer: 'return=minimal' } }, await token());
          concluidas.add(x.id);
        } catch (e) { throw new Error('Exclusão pendente no servidor: ' + e.message); }
      }
      await DB.setMeta('exclusoesPendentes', filaExclusoes.filter(x => !concluidas.has(typeof x === 'string' ? x : x.id)));
    }
    const sujos = [...DB.mem.values()].filter(r => r.sujo);
    let recusados = 0, motivo = '';
    const post = async lista => pedido('/rest/v1/registos?on_conflict=id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(lista.map(({ id, tabela, dados, ts }) => ({ id, tabela, dados, ts }))) }, await token());
    const limpar = lista => DB.gravarRegistos(lista.filter(r => DB.mem.get(r.id).ts === r.ts).map(r => ({ ...r, sujo: 0 })));
    const lotes = []; let atual = [], tam = 0; /* lotes de até 50 registos ou ~2 MB (há anexos até 5 MB) */
    for (const r of sujos) {
      const t = JSON.stringify(r.dados).length;
      if (atual.length && (atual.length >= 50 || tam + t > 2e6)) { lotes.push(atual); atual = []; tam = 0; }
      atual.push(r); tam += t;
    }
    if (atual.length) lotes.push(atual);
    for (const lote of lotes) {
      try { await post(lote); await limpar(lote); }
      catch (e) {
        if (!e.status || e.status === 401 || e.status >= 500) throw e;
        for (const r of lote) try { await post([r]); await limpar([r]); } catch (x) { if (!x.status) throw x; recusados++; motivo = x.message; }
      }
    }
    return recusados ? `${recusados} registo(s) recusado(s) pelo servidor: ${motivo}` : '';
  }
  async function receber() {
    let desde = Math.max(0, (DB.meta.cursor || 0) - 200), maior = DB.meta.cursor || 0; const novos = [];
    for (;;) {
      /* 1.º só a lista (leve); 2.º o conteúdo apenas do que é novo ou mais recente: evita repetir anexos grandes */
      const l = await pedido(`/rest/v1/registos?select=id,tabela,ts,seq&seq=gt.${desde}&order=seq.asc&limit=200`, {}, await token());
      if (!l.length) break;
      const faltam = l.filter(r => { const a = DB.mem.get(r.id); return !a || Number(r.ts) > a.ts; });
      for (let i = 0; i < faltam.length; i += 10) {
        const ids = faltam.slice(i, i + 10).map(r => '"' + String(r.id).replace(/"/g, '') + '"').join(',');
        const d = await pedido(`/rest/v1/registos?select=id,tabela,dados,ts&id=in.(${encodeURIComponent(ids)})`, {}, await token());
        const aplicar = d.filter(r => { const a = DB.mem.get(r.id); return !a || Number(r.ts) > a.ts; })
          .map(r => ({ id: r.id, tabela: r.tabela, dados: r.dados, ts: Number(r.ts), sujo: 0 }));
        await DB.gravarRegistos(aplicar); novos.push(...aplicar);
      }
      desde = Number(l[l.length - 1].seq); maior = Math.max(maior, desde);
    }
    /* Tombstones paginados: propaga todas as exclusões mesmo com mais de 500 itens. */
    const tombs = await lerTombstones(Math.max(0, (DB.meta.cursor || 0) - 200));
    if (tombs.length) {
      await DB.eliminarLocal(tombs.map(t => t.id));
      maior = Math.max(maior, ...tombs.map(t => Number(t.seq) || 0));
    }
    await DB.setMeta('cursor', maior);
    return novos;
  }
  async function excluirDefinitivamente(id) {
    if (!id) throw new Error('Registo inválido.');
    const fila = [...(DB.meta.exclusoesPendentes || [])];
    const atual = DB.mem.get(id);
    const item = { id, tabela: atual?.tabela || 'registos', ts: Date.now() };
    if (!fila.some(x => (typeof x === 'string' ? x : x.id) === id)) fila.push(item);
    /* Persistir a intenção antes de falar com o servidor: evita perder a operação se a rede cair a meio. */
    await DB.setMeta('exclusoesPendentes', fila);
    if (!navigator.onLine || !cfg() || !DB.meta.sessao) {
      await DB.eliminarLocal([id]);
      estado.texto = 'Exclusão pendente de sincronização';
      return false;
    }
    await pedido('/rest/v1/registos_excluidos?on_conflict=id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ id: item.id, tabela: item.tabela, ts: item.ts }) }, await token());
    await pedido('/rest/v1/registos?id=eq.' + encodeURIComponent(id), { method: 'DELETE', headers: { Prefer: 'return=minimal' } }, await token());
    await DB.setMeta('exclusoesPendentes', fila.filter(x => (typeof x === 'string' ? x : x.id) !== id));
    await DB.eliminarLocal([id]);
    return true;
  }
  async function limparCategorias(tabelas) {
    const permitidas = ['clientes', 'pedidos', 'produtos', 'pagamentos'];
    if (!Array.isArray(tabelas) || !tabelas.length || tabelas.some(t => !permitidas.includes(t)) || new Set(tabelas).size !== tabelas.length) {
      throw new Error('Seleção de categorias inválida.');
    }
    if (!cfg() || !DB.meta.sessao) throw new Error('Ligue a AmaJor ao Supabase e inicie sessão como Gerente.');
    if (!navigator.onLine) throw new Error('É necessária uma ligação à internet para esta limpeza.');
    const idsLocais = [...DB.mem.values()].filter(r => tabelas.includes(r.tabela)).map(r => r.id);
    const resultado = await pedido('/rest/v1/rpc/limpar_registos_selecionados', {
      method: 'POST',
      body: JSON.stringify({ p_tabelas: tabelas })
    }, await token());
    /* A função no servidor cria os tombstones e elimina as linhas numa única transacção. */
    await DB.eliminarLocal(idsLocais);
    const pendentes = (DB.meta.exclusoesPendentes || []).filter(x => !idsLocais.includes(typeof x === 'string' ? x : x.id));
    await DB.setMeta('exclusoesPendentes', pendentes);
    return resultado || [];
  }
  /* regista o telefone para os avisos imediatos (Firebase) */
  let registado = '';
  async function registarAvisos() {
    const t = window.Android?.tokenFcm?.();
    if (!user || !t || registado === t + cfg().email) return;
    try { await pedido('/rest/v1/rpc/registar_fcm', { method: 'POST', body: JSON.stringify({ p_token: t }) }, await token()); registado = t + cfg().email; await DB.setMeta('removerFcm', false); }
    catch { /* os avisos não podem impedir a sincronização */ }
  }
  /* ao terminar sessão: este telefone deixa de receber avisos (repete quando houver internet) */
  async function removerAvisos() {
    const t = window.Android?.tokenFcm?.();
    if (!t || !cfg() || !DB.meta.sessao) return;
    registado = '';
    await DB.setMeta('removerFcm', true);
    try { await pedido('/rest/v1/rpc/remover_fcm', { method: 'POST', body: JSON.stringify({ p_token: t }) }, await token()); await DB.setMeta('removerFcm', false); }
    catch { /* fica pendente */ }
  }
  async function agora() {
    if (!user && DB.meta.removerFcm) await removerAvisos();
    if (!cfg() || !DB.meta.sessao) { estado.texto = 'Não configurada'; return []; }
    if (ocupado) { outra = true; return []; }
    if (!navigator.onLine) { estado.texto = 'Sem internet'; Sync.aoMudar?.([]); return []; }
    ocupado = true; estado.texto = 'A sincronizar…'; let novos = [];
    try {
      const aviso = await enviar(); novos = await receber();
      estado.erro = aviso; estado.ultima = new Date(); estado.texto = aviso ? 'Com avisos' : 'Actualizada';
      await registarAvisos();
    } catch (e) { estado.erro = e.message; estado.texto = 'Falhou'; }
    ocupado = false; Sync.aoMudar?.(novos);
    if (outra) { outra = false; setTimeout(agora, 100); }
    return novos;
  }
  const api = async (caminho, op) => pedido(caminho, op, await token());
  return { api, ligar, agora, removerAvisos, excluirDefinitivamente, limparCategorias, estado };
})();
