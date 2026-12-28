/* Actualização do APK. Lê versao.json no Supabase (Storage, bucket público "atualizacoes"). */
const Atualizar = (() => {
  const base = () => DB.meta.nuvem?.url ? DB.meta.nuvem.url + '/storage/v1/object/public/atualizacoes/' : '';
  /* 1.0 = compilação 103 (release #3). O Android usa o código; a pessoa vê 1.x */
  const PRIMEIRA = 103;
  const nome = () => '1.' + Math.max(0, APK_CODIGO - PRIMEIRA);
  async function verificar() {
    if (!base()) return toast('Ligue primeiro este telefone à nuvem (Mais › Sincronização).');
    let v;
    try {
      const r = await fetch(base() + 'versao.json?t=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) throw 0;
      v = await r.json();
    } catch { return toast('Não foi possível verificar. Confirme a internet e tente novamente.'); }
    const m = /^1\.(\d+)$/.exec(v.versao || '');
    const codigo = m ? PRIMEIRA + Number(m[1]) : Number(v.codigo);
    if (!(codigo > APK_CODIGO)) return toast('A aplicação já está actualizada.');
    if (confirm('Há uma nova versão' + (v.notas ? ':\n' + v.notas : '.') + '\n\nDescarregar agora? No fim, abra o ficheiro AmaJor.apk e toque em Instalar.'))
      location.href = base() + 'AmaJor.apk?download=AmaJor.apk&t=' + Date.now();
  }
  return { verificar, nome };
})();
A.atualizarApp = () => Atualizar.verificar();
if (window.Android) {
  const maisAnterior = V.mais;
  V.mais = (...a) => {
    const [t, h] = maisAnterior(...a);
    const botao = `<button class="btn s full" data-a="atualizarApp">⬆️ Actualizar aplicação (versão ${Atualizar.nome()})</button>`;
    return [t, h.replace('<button class="btn d full" data-a="sair">', m => botao + m)];
  };
}
