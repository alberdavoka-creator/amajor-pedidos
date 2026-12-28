/* Tema claro/escuro: "auto" segue o telefone; "claro" e "escuro" são escolhas manuais */
(function () {
  const pref = () => { try { return localStorage.getItem('tema') || 'auto'; } catch { return 'auto'; } };
  function sistema() {
    try { if (window.Android && Android.temaSistema) return Android.temaSistema() === 'escuro' ? 'escuro' : 'claro'; } catch { /* usa o navegador */ }
    return matchMedia('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro';
  }
  function aplicar() {
    const p = pref(), t = p === 'auto' ? sistema() : p;
    document.documentElement.dataset.tema = t;
    const m = document.querySelector('meta[name=theme-color]');
    if (m) m.setAttribute('content', t === 'escuro' ? '#0b3b52' : '#0077ad');
  }
  window.temaPref = pref;
  window.temaDefinir = p => { try { localStorage.setItem('tema', p); } catch { /* ignora */ } aplicar(); };
  window.aoTema = () => { if (pref() === 'auto') aplicar(); }; /* chamado pelo Android quando o telefone muda de tema */
  try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', window.aoTema); } catch { /* navegador antigo */ }
  aplicar();
  document.addEventListener('DOMContentLoaded', aplicar);
})();
