/* Documentos Digitais para o Cliente: opção adicional; o PDF para visualizar e imprimir fica como estava */
const DOC_CLIENTE = /^(recibo|plano|extracto|comprovativo|requisitos|termo|ficha|dossiê)/i;
const OBS_DIGITAL = 'Comprovativo gerado via AmaJor App: dispensa assinaturas';
const dataCompleta = (d = new Date()) => `${['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'][d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`;
/* monta o documento digital (sem assinaturas, só o emissor): corpo para imprimir e página completa para ver e enviar */
async function documentoDigital(html) {
  const doc = document.createElement('template'); doc.innerHTML = html;
  const c = doc.content;
  c.querySelectorAll('.via + .via').forEach(v => v.remove()); /* recibos: só a via do cliente */
  c.querySelectorAll('.assin, .assinT, .dataDoc').forEach(x => x.remove());
  for (const img of c.querySelectorAll('img')) {
    if (img.getAttribute('src').startsWith('data:')) continue;
    const b = await (await fetch(img.getAttribute('src'))).blob();
    img.src = await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); });
  }
  const caixa = document.createElement('div'); caixa.appendChild(c);
  const corpo = `${caixa.innerHTML}<p style="text-align:center;margin-top:16px">Emitido por: <b>${esc(user.nome)}</b></p><p style="text-align:center">${esc(empresa().local || 'Cuito - Bié')}, ${dataCompleta()}</p>`;
  /* a observação do rodapé passa a ser a dos documentos digitais */
  const final = corpo.includes(OBS_DOC) ? corpo.replaceAll(OBS_DOC, OBS_DIGITAL) : `${corpo}<p style="text-align:center"><i>Observação: ${OBS_DIGITAL}</i></p>`;
  const css = (await (await fetch('app.css')).text()).replace(/@media print/g, '@media all');
  /* empurra para a página seguinte o que ficaria cortado (página = 1052 px) */
  const paginar = `onload=function(){var H=1052;document.body.style.minWidth=0;document.querySelectorAll('.quebra').forEach(function(e){var t=e.getBoundingClientRect().top+scrollY;e.style.height=(H-t%H)%H+'px'});document.querySelectorAll('tr,p,h1,h2,li,img').forEach(function(e){var r=e.getBoundingClientRect(),t=r.top+scrollY,f=H-t%H;if(r.height<H&&r.height>f){if(e.tagName=='TR')[].forEach.call(e.cells,function(d){d.style.paddingTop=f+'px'});else{e.style.display=e.tagName=='IMG'?'block':e.style.display;e.style.marginTop=f+'px'}}})}`;
  return { corpo: final, pagina: `<!doctype html><html data-tema="claro"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style><style>html,body{margin:0;padding:0;background:#fff!important;color:#000!important}#print{display:block!important;width:100%;max-width:100%;box-sizing:border-box;padding:24px 28px}</style></head><body><div id="print">${final}</div><script>${paginar}<\/script></body></html>` };
}
/* número (formato internacional) do único cliente que aparece no documento; vazio se houver dúvida */
function telefoneDoDocumento(html) {
  const t = document.createElement('template'); t.innerHTML = html;
  const texto = t.content.textContent, clientes = todos('clientes');
  let achados = clientes.filter(c => c.codigo && texto.includes(c.codigo));
  if (!achados.length) achados = clientes.filter(c => c.nome && texto.includes(c.nome));
  if (achados.length !== 1) return '';
  const n = String(achados[0].telefone || '').replace(/\D/g, '').replace(/^00/, '');
  return n.length === 9 ? '244' + n : n.length > 9 ? n : '';
}
/* ver o documento digital dentro da aplicação, antes de imprimir ou enviar */
async function verDigital(html, nome) {
  const doc = await documentoDigital(html);
  document.getElementById('verDoc')?.remove();
  const el = document.createElement('div'); el.id = 'verDoc';
  el.style.cssText = 'position:fixed;inset:0;z-index:1000;background:#555;display:flex;flex-direction:column';
  el.innerHTML = '<div class="card" style="margin:0;display:flex;gap:6px"><button class="btn" data-o="imprimir">🖨️ Imprimir</button><button class="btn" data-o="enviar">📤 Enviar</button><button class="btn s" data-o="ampliar">🔍 Ampliar</button><button class="btn s" data-o="fechar">✕ Fechar</button></div><div class="area" style="flex:1;overflow:auto"><iframe sandbox="allow-scripts" title="Documento digital" style="border:0;background:#fff;display:block;width:720px;transform-origin:0 0"></iframe></div>';
  document.body.appendChild(el);
  const area = el.querySelector('.area'), quadro = el.querySelector('iframe');
  let ampliado = false;
  const ajustar = () => {
    const k = ampliado ? 1 : Math.min(1, area.clientWidth / 720);
    quadro.style.transform = `scale(${k})`;
    quadro.style.height = area.clientHeight / k + 'px';
    quadro.style.marginBottom = area.clientHeight - area.clientHeight / k + 'px'; /* a redução não deixa espaço vazio */
    quadro.style.marginRight = 720 * (k - 1) + 'px';
  };
  quadro.srcdoc = doc.pagina; ajustar();
  el.onclick = ev => {
    const o = ev.target.dataset.o;
    if (o === 'fechar') el.remove();
    if (o === 'ampliar') { ampliado = !ampliado; ev.target.textContent = ampliado ? '🔍 Reduzir' : '🔍 Ampliar'; ajustar(); }
    if (o === 'imprimir') imprimirNormal(doc.corpo, nome);
    if (o === 'enviar') Web.enviarDocumento(nome, doc.pagina, telefoneDoDocumento(html));
  };
}
addEventListener('hashchange', () => document.getElementById('verDoc')?.remove());
const imprimirNormal = imprimir;
imprimir = async function (html, nome) {
  if (!DOC_CLIENTE.test(nome) ) return imprimirNormal(html, nome);
  document.getElementById('escolhaDoc')?.remove();
  const el = document.createElement('div'); el.id = 'escolhaDoc';
  el.style.cssText = 'position:fixed;inset:0;z-index:999;background:rgba(0,0,0,.6);display:flex;align-items:flex-end';
  el.innerHTML = '<div class="card" style="width:100%;margin:0"><button class="btn full" data-o="pdf">PDF (visualizar e imprimir)</button><button class="btn full" data-o="digital">📄 Documento Digital para o Cliente (ver, imprimir, enviar)</button><button class="btn s full" data-o="">Cancelar</button></div>';
  el.onclick = ev => {
    const o = ev.target.dataset.o; if (o === undefined) return;
    el.remove();
    if (o === 'pdf') imprimirNormal(html, nome);
    if (o === 'digital') verDigital(html, nome).catch(() => toast('Não foi possível gerar o documento digital.'));
  };
  document.body.appendChild(el);
};
