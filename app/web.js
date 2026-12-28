/* Versão web: substitui no navegador o que no APK era feito pelo Android. Carregado em último lugar. */
const Web = (() => {
  const libs = {};
  const carregar = src => libs[src] ||= new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = src; s.onload = ok;
    s.onerror = () => { delete libs[src]; s.remove(); no(new Error('Não foi possível carregar um componente. Confirme a internet.')); };
    document.head.append(s);
  });

  /* ---------- ler QR e código de barras com a câmara, uma imagem ou um leitor USB ---------- */
  let fechar = () => {};
  async function lerCodigo(tipo) {
    fechar();
    const el = document.createElement('div'); el.className = 'wleitor';
    el.innerHTML = `<div class="cx"><b>${tipo === 'qr' ? 'Ler código QR' : 'Ler código de barras'}</b>
      <video muted playsinline></video><p class="mu">A abrir a câmara…</p>
      <label class="btn s">Escolher imagem<input type="file" accept="image/*" hidden></label>
      <input type="text" placeholder="Ou cole o código / use um leitor USB e prima Enter">
      <button type="button" class="btn d">Cancelar</button></div>`;
    document.body.append(el);
    const video = el.querySelector('video'), aviso = el.querySelector('p'), texto = el.querySelector('input[type=text]');
    let leitor, aberto = true;
    fechar = () => { aberto = false; leitor?.reset(); el.remove(); };
    const entregar = v => { if (!aberto || !v) return; fechar(); navigator.vibrate?.(80); aoLerCodigo(v); };
    el.querySelector('button').onclick = () => fechar();
    texto.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); entregar(texto.value.trim()); } };
    try {
      await carregar('lib/zxing.min.js');
      if (!aberto) return;
      const F = ZXing.BarcodeFormat;
      const formatos = tipo === 'qr' ? [F.QR_CODE] : [F.PDF_417, F.CODE_128, F.CODE_39, F.CODE_93, F.CODABAR, F.ITF, F.EAN_13, F.DATA_MATRIX];
      leitor = new ZXing.BrowserMultiFormatReader(new Map([[ZXing.DecodeHintType.POSSIBLE_FORMATS, formatos], [ZXing.DecodeHintType.TRY_HARDER, true]]));
      el.querySelector('input[type=file]').onchange = async e => {
        const url = URL.createObjectURL(e.target.files[0]);
        try { entregar((await leitor.decodeFromImageUrl(url)).getText()); }
        catch { toast('Nenhum código reconhecido na imagem.'); }
        URL.revokeObjectURL(url);
      };
      await leitor.decodeFromConstraints({ video: { facingMode: 'environment', width: { ideal: 1920 } } }, video, r => r && entregar(r.getText()));
      if (!aberto) return leitor.reset();
      aviso.textContent = 'Aponte a câmara para o código.';
    } catch {
      video.hidden = true; aviso.textContent = 'Câmara indisponível. Escolha uma imagem ou cole o código.';
    }
  }
  addEventListener('hashchange', () => fechar());

  /* ---------- fotografar o BI e reconhecer o texto no próprio navegador ---------- */
  let ocr;
  async function reconhecedor() {
    await carregar('lib/ocr/tesseract.min.js');
    const base = new URL('lib/ocr/', location.href).href;
    return ocr ||= Tesseract.createWorker('por', 1, { workerPath: base + 'worker.min.js', corePath: base.slice(0, -1), langPath: base.slice(0, -1) })
      .catch(e => { ocr = null; throw e; });
  }
  function lerFoto(origem) {
    const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*';
    if (origem === 'camara') i.capture = 'environment';
    i.onchange = async () => {
      if (!i.files[0]) return;
      toast('A ler a fotografia. Aguarde…');
      try {
        const bmp = await createImageBitmap(i.files[0], { imageOrientation: 'from-image' });
        const reduzir = max => {
          const k = Math.min(1, max / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
          c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
          c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); return c;
        };
        const { data } = await (await reconhecedor()).recognize(reduzir(2000));
        aoLerFoto(data.text, reduzir(1200).toDataURL('image/jpeg', 0.7));
      } catch { toast('Não foi possível ler a fotografia. Na primeira vez é preciso internet.'); }
    };
    i.click();
  }

  /* ---------- documento digital: PDF só para imprimir, partilhado ou descarregado ---------- */
  async function gerarPdf(pagina) {
    await carregar('lib/html2canvas.min.js'); await carregar('lib/jspdf.umd.min.js');
    const q = document.createElement('iframe');
    q.sandbox = 'allow-same-origin'; /* sem scripts dentro do documento */
    q.style.cssText = 'position:fixed;left:-10000px;top:0;width:720px;height:1052px;border:0';
    try {
      await new Promise(ok => { q.onload = ok; q.srcdoc = pagina.replace(/<script>[\s\S]*?<\/script>/g, ''); document.body.append(q); });
      const d = q.contentDocument, H = 1052;
      await Promise.all([...d.images].map(i => i.decode().catch(() => {})));
      d.body.style.minWidth = 0;
      const topo = e => e.getBoundingClientRect().top + q.contentWindow.scrollY;
      d.querySelectorAll('.quebra').forEach(e => { e.style.height = (H - topo(e) % H) % H + 'px'; });
      /* empurra para a página seguinte o que ficaria cortado */
      d.querySelectorAll('tr,p,h1,h2,li,img').forEach(e => {
        const r = e.getBoundingClientRect(), f = H - topo(e) % H;
        if (r.height >= H || r.height <= f) return;
        if (e.tagName === 'TR') [...e.cells].forEach(c => c.style.paddingTop = f + 'px');
        else { if (e.tagName === 'IMG') e.style.display = 'block'; e.style.marginTop = f + 'px'; }
      });
      const altura = d.body.scrollHeight, total = Math.max(1, Math.ceil((altura - 2) / H));
      const dono = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
      const pdf = new jspdf.jsPDF({ unit: 'pt', format: 'a4', compress: true, encryption: { userPassword: '', ownerPassword: dono, userPermissions: ['print'] } });
      for (let p = 0; p < total; p++) {
        const c = await html2canvas(d.body, { backgroundColor: '#fff', scale: 1240 / 720, width: 720, height: H, y: p * H, windowWidth: 720, windowHeight: Math.max(altura, H) });
        if (p) pdf.addPage();
        pdf.addImage(c.toDataURL('image/jpeg', 0.85), 'JPEG', 0, 0, 595.28, 595.28 * H / 720);
      }
      return pdf.output('blob');
    } finally { q.remove(); }
  }
  /* o navegador só deixa partilhar a seguir a um toque: se o PDF demorou, pede-se um novo toque */
  function entregar(ficheiro, telefone) {
    if (!navigator.canShare?.({ files: [ficheiro] })) {
      descarregar(ficheiro.name, ficheiro, ficheiro.type);
      if (telefone && confirm('Ficheiro descarregado. Abrir a conversa do cliente no WhatsApp para o anexar?')) window.open('https://wa.me/' + telefone, '_blank', 'noopener');
      return;
    }
    const el = document.createElement('div'); el.className = 'wleitor';
    el.innerHTML = '<div class="cx"><b>Ficheiro pronto</b><button type="button" class="btn" data-o="enviar">📤 Partilhar</button><button type="button" class="btn s" data-o="guardar">Descarregar</button><button type="button" class="btn d" data-o="">Fechar</button></div>';
    el.onclick = async ev => {
      const o = ev.target.dataset.o; if (o === undefined) return;
      el.remove();
      if (o === 'guardar') descarregar(ficheiro.name, ficheiro, ficheiro.type);
      if (o === 'enviar') try { await navigator.share({ files: [ficheiro] }); } catch (e) { if (e.name !== 'AbortError') descarregar(ficheiro.name, ficheiro, ficheiro.type); }
    };
    document.body.append(el);
  }
  let aGerar = false;
  async function enviarDocumento(nome, pagina, telefone) {
    if (aGerar) return toast('O documento ainda está a ser preparado');
    aGerar = true; toast('A preparar o documento. Aguarde…');
    try {
      const blob = await gerarPdf(pagina);
      entregar(new File([blob], nome.replace(/[^\p{L}\p{N} _-]/gu, '_') + '.pdf', { type: 'application/pdf' }), telefone);
    } catch (e) { console.error(e); toast('Não foi possível gerar o documento.'); }
    aGerar = false;
  }

  /* ---------- avisos do navegador (com a aplicação aberta) ---------- */
  function notificar(titulo, mensagem) {
    if (window.Notification?.permission !== 'granted') return;
    const op = { body: mensagem, icon: 'icon-192.png' };
    try { new Notification(titulo, op); }
    catch { navigator.serviceWorker?.ready.then(r => r.showNotification(titulo, op)); }
  }
  addEventListener('click', () => { if (user && window.Notification?.permission === 'default') Notification.requestPermission(); });

  /* link de recuperação por e-mail: no navegador chega como #access_token=… */
  const recuperar = () => { if (location.hash.startsWith('#access_token=')) location.replace('#/rec?' + location.hash.slice(1)); };
  recuperar(); addEventListener('hashchange', recuperar);

  return { lerCodigo, lerFoto, enviarDocumento, entregar, notificar };
})();
