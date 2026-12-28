/* Base de dados local (IndexedDB). Tudo fica em memória para consultas rápidas. */
const DB = (() => {
  let idb; const mem = new Map(), meta = {};
  const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const fim = t => new Promise((ok, no) => { t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error); });
  const uid = () => crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
  async function abrir() {
    const o = indexedDB.open('gestao-emprestimos', 1);
    o.onupgradeneeded = () => { o.result.createObjectStore('registos', { keyPath: 'id' }); o.result.createObjectStore('meta'); };
    idb = await req(o);
    const t = idb.transaction(['registos', 'meta']);
    const [regs, ks, vs] = await Promise.all([req(t.objectStore('registos').getAll()), req(t.objectStore('meta').getAllKeys()), req(t.objectStore('meta').getAll())]);
    regs.forEach(r => mem.set(r.id, r)); ks.forEach((k, i) => meta[k] = vs[i]);
    if (!meta.dispositivo) await setMeta('dispositivo', uid().replace(/-/g, '').slice(0, 4).toUpperCase());
    if (navigator.storage?.persist) navigator.storage.persist();
  }
  async function setMeta(k, v) { meta[k] = v; const t = idb.transaction('meta', 'readwrite'); t.objectStore('meta').put(v, k); await fim(t); }
  async function gravarRegistos(regs) {
    if (!regs.length) return;
    const t = idb.transaction('registos', 'readwrite');
    regs.forEach(r => t.objectStore('registos').put(r));
    await fim(t); regs.forEach(r => mem.set(r.id, r));
  }
  const todos = tab => { const a = []; for (const r of mem.values()) if (r.tabela === tab && !r.dados.apagado) a.push(r.dados); return a; };
  const um = id => mem.get(id)?.dados;
  async function eliminarLocal(ids) {
    const lista = [...new Set(ids)].filter(id => mem.has(id));
    if (!lista.length) return;
    const t = idb.transaction('registos', 'readwrite');
    lista.forEach(id => t.objectStore('registos').delete(id));
    await fim(t); lista.forEach(id => mem.delete(id));
  }
  const registo = (tabela, dados) => {
    const d = { ...dados, id: dados.id || uid() };
    const ts = Math.max(Date.now(), (mem.get(d.id)?.ts || 0) + 1);
    return { id: d.id, tabela, dados: d, ts, sujo: 1 };
  };
  /* grava várias alterações numa única transacção */
  async function gravar(lista) { const regs = lista.map(([t, d]) => registo(t, d)); await gravarRegistos(regs); return regs.map(r => r.dados); }
  return { abrir, setMeta, meta, mem, todos, um, gravar, gravarRegistos, eliminarLocal, uid };
})();
