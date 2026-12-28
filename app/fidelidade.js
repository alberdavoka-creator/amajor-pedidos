/* Cartão AmaJor Fidelidade (a partir do 3.º pedido) · leitura de QR e código de barras */
const MIN_PEDIDOS = 3;
const pedidosDe = id => todos('pedidos').filter(p => p.cliente_id === id).sort((a, b) => String(a.data).localeCompare(String(b.data)));
const temCartao = id => pedidosDe(id).length >= MIN_PEDIDOS;
const numeroCartao = c => 'FID-' + String(c.codigo || c.id.slice(0, 8)).replace(/^CLI-/, '').toUpperCase();

const guardarSemFidelidade = guardar;
guardar = async function (tabela, dados, ...r) {
  const novo = tabela === 'pedidos' && !(dados.id && um(dados.id));
  if (tabela === 'clientes' && ('agencia_outra' in dados || 'banco_outro' in dados)) {
    const { agencia_outra, banco_outro, ...resto } = dados;
    dados = { ...resto, ...(banco_outro ? { banco: banco_outro } : {}), ...(agencia_outra ? { agencia: agencia_outra } : {}) };
  }
  const x = await guardarSemFidelidade(tabela, dados, ...r);
  if (novo && pedidosDe(x.cliente_id).length === MIN_PEDIDOS) setTimeout(() => alert('🎉 3.º pedido: o Cartão AmaJor Fidelidade está disponível na ficha do cliente.'), 300);
  return x;
};

/* ---------- desenho do cartão (CR80 a 300 ppp) ---------- */
async function desenharCartao(c) {
  const logo = new Image(); logo.src = 'logo.png'; await logo.decode().catch(() => {});
  const foto = new Image(); if (c.foto) { foto.src = c.foto; await foto.decode().catch(() => {}); }
  const lado = desenhar => {
    const cv = document.createElement('canvas'); cv.width = 1011; cv.height = 638;
    const g = cv.getContext('2d');
    const texto = (t, x, y, tam, cor, peso = 400, max = 940) => { g.fillStyle = cor; g.font = `${peso} ${tam}px sans-serif`; g.fillText(t, x, y, max); };
    desenhar(g, texto); return cv.toDataURL('image/png');
  };
  const frente = lado((g, texto) => {
    const f = g.createLinearGradient(0, 0, 1011, 638); f.addColorStop(0, '#043a5c'); f.addColorStop(1, '#00ace0'); g.fillStyle = f; g.fillRect(0, 0, 1011, 638);
    g.fillStyle = '#fff'; g.fillRect(48, 42, 354, 116);
    if (logo.width) { const k = Math.min(330 / logo.width, 100 / logo.height); g.drawImage(logo, 225 - logo.width * k / 2, 100 - logo.height * k / 2, logo.width * k, logo.height * k); }
    g.textAlign = 'right';
    texto('CARTÃO AMAJOR', 965, 92, 44, '#fff', 800); texto('FIDELIDADE', 965, 146, 48, '#f5c542', 800);
    g.textAlign = 'left';
    g.fillStyle = '#e8f3f8'; g.fillRect(48, 244, 244, 318);
    if (foto.width) { const k = Math.max(244 / foto.width, 318 / foto.height), w = 244 / k, h = 318 / k; g.drawImage(foto, (foto.width - w) / 2, (foto.height - h) / 2, w, h, 48, 244, 244, 318); }
    else texto('Foto', 140, 412, 30, '#5b7d90');
    texto(String(c.nome).toUpperCase(), 340, 300, 40, '#fff', 800, 625);
    texto(numeroCartao(c), 340, 372, 42, '#7ff5ff', 700, 625);
    texto(`BI/Passaporte: ${c.documento || '—'}`, 340, 438, 28, '#fff', 400, 625);
    texto(`Telefone: ${c.telefone || '—'}`, 340, 482, 28, '#fff', 400, 625);
    texto(`Fiel desde ${dt(pedidosDe(c.id)[MIN_PEDIDOS - 1].data)}`, 340, 558, 28, '#f5c542', 700, 625);
  });
  const verso = lado((g, texto) => {
    const x = empresa();
    g.fillStyle = '#fff'; g.fillRect(0, 0, 1011, 638); g.fillStyle = '#043a5c'; g.fillRect(0, 0, 1011, 100); g.fillStyle = '#00ace0'; g.fillRect(0, 608, 1011, 30);
    texto(`${nomeEmp(x)} · NIF ${x.nif || EMPRESA_TERMO.nif}`, 48, 62, 30, '#fff', 700);
    const q = qrcode(0, 'M'); q.addData(codigoDoc('fidelidade|' + c.id), 'Byte'); q.make();
    const n = q.getModuleCount(), m = Math.floor(300 / n); g.fillStyle = '#000';
    for (let l = 0; l < n; l++) for (let k = 0; k < n; k++) if (q.isDark(l, k)) g.fillRect(48 + k * m, 140 + l * m, m, m);
    ['Cartão pessoal e intransmissível.', 'Apresente-o em cada atendimento.', 'Não substitui o documento de identificação.', 'Se o encontrar, entregue-o em:'].forEach((t, i) => texto(t, 385, 175 + i * 46, 27, '#043a5c', 400, 580));
    texto(x.morada || EMPRESA_TERMO.morada, 385, 359, 27, '#043a5c', 700, 580);
    texto(codigoDoc('fidelidade|' + c.id), 48, 480, 22, '#043a5c');
    g.fillStyle = '#043a5c'; g.fillRect(48, 550, 915, 3); texto('Assinatura do titular', 400, 588, 24, '#043a5c');
  });
  return [frente, verso];
}
V.fidelidade = id => {
  const c = um(id); if (!c || !temCartao(id)) return ['Cartão Fidelidade', '<p class="mu">Disponível após o 3.º pedido de crédito.</p>'];
  setTimeout(async () => {
    const lados = await desenharCartao(c), el = $('#cartaoFid');
    if (el) el.innerHTML = lados.map(s => `<img src="${s}" style="width:100%;border-radius:12px;margin-bottom:8px;border:1px solid #ccc">`).join('');
  });
  return ['Cartão AmaJor Fidelidade', `<div id="cartaoFid">A preparar…</div>
    <label>Fotografia do cliente</label><input type="file" id="fotoFid" data-id="${id}" accept="image/*">
    <button class="btn full" data-a="fidImprimir" data-id="${id}">Imprimir cartão físico</button>
    <button class="btn s full" data-a="fidDigital" data-id="${id}">Enviar cartão digital</button>
    <p class="mu">Para alterar os dados, edite a ficha do cliente. Na impressão, escolha escala 100%.</p><a class="btn s" href="#/cliente/${id}">Voltar à ficha</a>`];
};
A.fidImprimir = async id => imprimir((await desenharCartao(um(id))).map(s => `<img src="${s}" style="width:85.6mm;height:54mm;display:block;margin:0 0 6mm;-webkit-print-color-adjust:exact;print-color-adjust:exact">`).join(''), 'Cartao_Fidelidade_' + numeroCartao(um(id)));
A.fidDigital = async id => {
  const c = um(id), lados = await desenharCartao(c);
  const imgs = await Promise.all(lados.map(s => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.src = s; })));
  const cv = document.createElement('canvas'); cv.width = 1011; cv.height = 1300;
  const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 1011, 1300); g.drawImage(imgs[0], 0, 0); g.drawImage(imgs[1], 0, 662);
  const nome = `Cartao_Fidelidade_${numeroCartao(c)}.png`, url = cv.toDataURL('image/png');
  if (window.Android?.partilharImagem) return Android.partilharImagem(nome, url.split(',')[1]);
  Web.entregar(new File([await (await fetch(url)).blob()], nome, { type: 'image/png' }));
};
document.addEventListener('change', async ev => {
  if (ev.target.id !== 'fotoFid' || !ev.target.files[0]) return;
  try { await guardar('clientes', { ...um(ev.target.dataset.id), foto: await lerFicheiro(ev.target.files[0]) }); desenhar(); } catch (e) { toast(e.message); }
});

/* ---------- interpretar o conteúdo lido ---------- */
function interpretarCodigo(bruto) {
  const sem = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const d = {}, datas = [];
  const data = s => {
    const m = /^(\d{2})[\/.\-](\d{2})[\/.\-](\d{4})$/.exec(s), n = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    const v = m ? `${m[3]}-${m[2]}-${m[1]}` : n ? `${n[1]}-${n[2]}-${n[3]}` : '';
    return v && !isNaN(Date.parse(v)) ? v : '';
  };
  const rotulos = [[/^(naturalidade|natural de)$/, 'natural'], [/provincia.*(natur|nasc)|(natur|nasc).*provincia/, 'naturalidade_provincia'], [/municipio.*(natur|nasc)|(natur|nasc).*municipio/, 'naturalidade_municipio'], [/^provincia/, 'provincia'], [/^municipio/, 'municipio'], [/^(comuna|bairro|comuna ?\/ ?bairro)/, 'bairro'], [/^rua ?\/ ?casa/, 'ruacasa'], [/^rua/, 'rua'], [/^casa/, 'casa'], [/^numero (do )?bi$/, 'documento'], [/^(nome( completo)?|name|fn)$/, 'nome'], [/nasc|birth|^dob$/, 'nascimento'], [/validade|valido|expir/, 'validade'], [/emiss|issue/, 'emissao'], [/^nif$/, 'nif'], [/^(bi|n.? ?(do )?(bi|documento)|documento|passaporte|id|numero)$/, 'documento'], [/^(sexo|sex|genero)$/, 'sexo'], [/estado civil/, 'estado_civil'], [/tel|phone|movel/, 'telefone']];
  let pares = [];
  try { const j = JSON.parse(bruto); if (j && typeof j === 'object') pares = Object.entries(j).map(([k, v]) => `${k}: ${v}`); } catch { /* não é JSON */ }
  const partes = pares.length ? pares : String(bruto).split(/[\n\r|;\t\u001c\u001d\u001e]+|[?&]/).map(s => s.trim()).filter(Boolean);
  for (const p of partes) {
    let v = p, k = null;
    const m = /^([^:=]{2,30})[:=]\s*(.+)$/.exec(p);
    if (m) { v = m[2].trim(); k = rotulos.find(([re]) => re.test(sem(m[1])))?.[1]; }
    if (k === 'natural') { const [a, b] = v.split(/[,\/]| - /).map(x => x.trim()); if (b) { d.naturalidade_municipio = a; d.naturalidade_provincia = b; } else d.naturalidade_provincia = a; continue; }
    if (k === 'ruacasa') { const [a, b] = v.split(/[,\/]/).map(x => x.trim()); d.rua = a; if (b) d.casa = b; continue; }
    if (['naturalidade_provincia', 'naturalidade_municipio', 'provincia', 'municipio', 'bairro', 'rua', 'casa'].includes(k)) { d[k] = v; continue; }
    const s = sem(v), bi = /\b\d{9}[A-Z]{2}\d{3}\b/.exec(v.toUpperCase());
    if (k === 'nascimento' || k === 'validade' || k === 'emissao') { if (data(v)) d[k] = data(v); continue; }
    if (bi) d.documento ||= bi[0];
    else if (k === 'documento') d.documento ||= v.replace(/\W/g, '').toUpperCase();
    else if (k === 'nome') d.nome = v;
    else if (k === 'nif') d.nif = v.replace(/\W/g, '').toUpperCase();
    if (data(v)) datas.push(data(v));
    else if (/^(m|masculino)$/.test(s)) d.sexo ||= 'Masculino';
    else if (/^(f|feminino)$/.test(s)) d.sexo ||= 'Feminino';
    else if (/^(solteir|casad|divorciad|viuv)/.test(s)) d.estado_civil ||= { s: 'Solteiro(a)', c: 'Casado(a)', d: 'Divorciado(a)', v: 'Viúvo(a)' }[s[0]];
    else if (/^(\+?244)? ?9\d{2} ?\d{3} ?\d{3}$/.test(v)) d.telefone ||= v.replace(/\D/g, '').slice(-9);
    else if (!k && !bi && !d.nome && /^[a-z' \-]{5,80}$/.test(s) && s.includes(' ') && !/republica|angola|bairro|rua |comuna|bilhete|identidade|passaporte|nacional|solteir/.test(s)) d.nome = v;
  }
  /* datas sem rótulo: deduz e o atendente confirma */
  const hj = hoje(), adulto = `${+hj.slice(0, 4) - 18}${hj.slice(4)}`;
  datas.sort();
  for (const x of datas) {
    if (x > hj) d.validade ||= x;
    else if (x <= adulto && !d.nascimento && (x === datas[0])) d.nascimento = x;
    else d.emissao ||= x;
  }
  return d;
}

/* ---------- leitura e preenchimento ---------- */
let alvoLeitura = '';
const MORADA_BI = ['naturalidade_provincia', 'naturalidade_municipio', 'provincia', 'municipio', 'bairro', 'rua', 'casa'];
const semAcento = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const botoesFoto = alvo => `<button type="button" class="btn full" data-a="fotoBI" data-id="camara" data-x="${alvo}">📷 Fotografar BI</button><button type="button" class="btn s full" data-a="fotoBI" data-id="galeria" data-x="${alvo}">Escolher foto do BI</button>`;
const botoesLeitura = alvo => `<div class="card"><b>Ler documento ${alvo === 'testemunha' ? 'da testemunha' : 'do cliente'}</b>${botoesFoto(alvo)}<div class="row"><button type="button" class="btn" data-a="lerDoc" data-id="qr" data-x="${alvo}">▦ Ler QR</button><button type="button" class="btn" data-a="lerDoc" data-id="barras" data-x="${alvo}">‖‖ Ler código de barras</button></div><div id="lido" class="mu">Confirme sempre os dados com o documento. Pode corrigir qualquer campo antes de guardar.</div></div>`;
A.lerDoc = (tipo, alvo) => {
  alvoLeitura = alvo;
  if (window.Android?.lerCodigo) return Android.lerCodigo(tipo);
  Web.lerCodigo(tipo);
};
A.novoLer = tipo => { location.replace('#/editar/clientes'); if (tipo !== 'manual') setTimeout(() => A.lerDoc(tipo, 'cliente'), 300); };
V.novocliente = () => ['Novo cliente', `<p class="mu">Fotografe o BI (frente e, depois, verso) ou leia o código.</p><button class="btn full" data-a="novoFoto">📷 Fotografar BI</button><button class="btn full" data-a="novoLer" data-id="qr">▦ Ler código QR</button><button class="btn full" data-a="novoLer" data-id="barras">‖‖ Ler código de barras</button><button class="btn s full" data-a="novoLer" data-id="manual">Preencher à mão</button>`];
function aoLerCodigo(bruto) {
  if (alvoLeitura === 'verificar') { const c = $('#codVer'); if (c) { c.value = bruto; A.verificarCodigo(); } return; }
  const f = $('#f'); if (!f) return;
  preencherDocumento(interpretarCodigo(bruto), bruto);
}
function preencherDocumento(d, bruto) {
  const f = $('#f'), t = alvoLeitura === 'testemunha'; if (!f) return;
  /* em Angola o NIF do cidadão é o número do BI */
  if (!d.nif && /^\d{9}[A-Z]{2}\d{3}$/.test(d.documento || '')) d.nif = d.documento;
  const mapa = t ? { nome: 'testemunha_nome', documento: 'testemunha_bi', sexo: 'testemunha_sexo', estado_civil: 'testemunha_estado_civil', nascimento: 'testemunha_nascimento', emissao: 'testemunha_bi_emissao', telefone: 'testemunha_telefone', validade: 'testemunha_bi_validade', ...Object.fromEntries(MORADA_BI.map(k => [k, 'testemunha_' + k])) }
    : { nome: 'nome', documento: 'documento', sexo: 'sexo', estado_civil: 'estado_civil', nascimento: 'nascimento', validade: 'documento_validade', emissao: 'documento_emissao', nif: 'nif', telefone: 'telefone', ...Object.fromEntries(MORADA_BI.map(k => [k, k])) };
  const campos = Object.entries(mapa).map(([k, n]) => [f.querySelector(`[name="${n}"]`), d[k]]).filter(([el, v]) => el && v);
  const diferentes = campos.filter(([el, v]) => el.value && el.value !== v);
  const trocar = !diferentes.length || confirm(`${diferentes.length} campo(s) já preenchido(s) são diferentes do documento. Substituir?`);
  let n = 0;
  for (let [el, v] of campos) {
    if (el.tagName === 'SELECT') {
      const o = [...el.options].find(o => semAcento(o.value) === semAcento(v));
      if (o) v = o.value;
      else { const outro = el.name === 'municipio' && f.querySelector('[name="municipio_outro"]'); if (!outro) continue; el = outro; }
    }
    if (el.value && el.value !== v && !trocar) continue;
    el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
    el.style.outline = '2px solid #f5a623'; n++;
  }
  $('#lido').innerHTML = `<b>${n ? n + ' campo(s) preenchido(s), a laranja. Confirme e corrija se necessário.' : 'Nenhum dado reconhecido. Preencha à mão.'}</b><br>Conteúdo lido:<textarea rows="3" readonly>${esc(bruto)}</textarea>`;
  const id = location.hash.split('/')[3] || '';
  const igual = !t && clienteRepetido(d, id);
  if (igual) { if (!id) avisarRepetido(igual); else toast(`Este BI/NIF já pertence a ${igual.nome}.`); }
}

const clientesSemLeitor = V.clientes;
V.clientes = (...a) => { const [t, h] = clientesSemLeitor(...a); return [t, h.replace('href="#/editar/clientes"', 'href="#/novocliente"')]; };
const verificarSemLeitor = V.verificar;
V.verificar = () => { const [t, h] = verificarSemLeitor(); return [t, `<div class="row"><button class="btn" data-a="lerDoc" data-id="qr" data-x="verificar">▦ Ler QR</button><button class="btn" data-a="lerDoc" data-id="barras" data-x="verificar">‖‖ Ler código de barras</button></div>` + h]; };
const clienteSemCartao = V.cliente;
V.cliente = id => { const [t, h] = clienteSemCartao(id), n = pedidosDe(id).length; return [t, (um(id) ? (n >= MIN_PEDIDOS ? `<a class="btn full" href="#/fidelidade/${id}">⭐ Cartão AmaJor Fidelidade</a>` : `<p class="mu">Cartão Fidelidade: ${n} de ${MIN_PEDIDOS} pedidos.</p>`) : '') + h]; };
const editarSemLeitor = V.editar;
V.editar = (tabela, ...a) => { const [t, h] = editarSemLeitor(tabela, ...a); return [t, tabela === 'clientes' ? botoesLeitura('cliente') + h : h]; };
const termoSemLeitor = V.dadostermo;
V.dadostermo = id => { const [t, h] = termoSemLeitor(id); return [t, um(id) ? botoesLeitura('testemunha') + h : h]; };

const procurarSemCartao = procurarCodigo;
procurarCodigo = texto => {
  const limpo = s => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const c = todos('clientes').find(c => temCartao(c.id) && limpo(codigoDoc('fidelidade|' + c.id)) === limpo(String(texto)));
  return c ? { nome: 'Cartão AmaJor Fidelidade', tabela: 'clientes', d: c } : procurarSemCartao(texto);
};

/* ---------- ler o BI por fotografia (reconhecimento de texto no próprio telefone) ---------- */
function interpretarFoto(texto) {
  const linhas = String(texto).normalize('NFC').split('\n').map(s => s.trim()).filter(Boolean);
  const re = /(nome completo|^nome|filiacao|residencia|morada|naturalidade|natural de|provincia(?: de)?|data de nascimento|nascimento|sexo|altura|estado civil|emitido(?: em)?|data de emissao|emissao|valido ate|data de validade|validade)\b\s*[:.]?/g;
  const achar = s => [...semAcento(s).matchAll(re)];
  const v = {};
  linhas.forEach((l, i) => {
    const m = achar(l);
    m.forEach((x, j) => {
      const r = x[1];
      const k = /nome/.test(r) ? 'nome' : /resid|morada/.test(r) ? 'resid' : /natural/.test(r) ? 'natural' : /provincia/.test(r) ? 'prov' : /nasc/.test(r) ? 'nasc' : /sexo/.test(r) ? 'sexo' : /civil/.test(r) ? 'civil' : /emi/.test(r) ? 'emissao' : /valid/.test(r) ? 'validade' : '';
      if (!k || v[k]) return;
      let val = l.slice(x.index + x[0].length, m[j + 1]?.index).trim(), n = i + 1;
      if (!val && linhas[n] && !achar(linhas[n]).length) val = linhas[n++];
      if (k === 'resid' && linhas[n] && !achar(linhas[n]).length && !/bilhete|republica/.test(semAcento(linhas[n]))) val += ', ' + linhas[n];
      v[k] = val.replace(/^[\s:.\-]+|[\s.\-]+$/g, '');
    });
  });
  const data = s => { const m = /(\d{1,2})\s*[\/.\- ]\s*(\d{1,2})\s*[\/.\- ]\s*((?:19|20)\d{2})/.exec(s || ''); return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : ''; };
  /* datas sem rótulo legível: a dedução geral serve de reserva */
  const todas = (texto.match(/\d{2}[\/.\-]\d{2}[\/.\-]\d{4}/g) || []).join('\n');
  const { nascimento, emissao, validade } = interpretarCodigo(todas);
  const d = { nascimento: data(v.nasc) || nascimento, emissao: data(v.emissao) || emissao, validade: data(v.validade) || validade };
  /* n.º do BI: 9 dígitos, 2 letras, 3 dígitos; corrige O/0 e I/1 confundidos */
  const num = s => s.replace(/O/g, '0').replace(/[IL]/g, '1');
  for (const t of texto.toUpperCase().match(/\b[0-9OIL]{9} ?[A-Z0-9]{2} ?[0-9OIL]{3}\b/g) || []) {
    const c = t.replace(/ /g, ''), bi = num(c.slice(0, 9)) + c.slice(9, 11).replace(/0/g, 'O') + num(c.slice(11));
    if (/^\d{9}[A-Z]{2}\d{3}$/.test(bi)) { d.documento = bi; break; }
  }
  if (v.nome && /^[^\d]{5,80}$/.test(v.nome)) d.nome = v.nome;
  const sexo = semAcento(v.sexo || '');
  if (/^m\b|^masc/.test(sexo)) d.sexo = 'Masculino'; else if (/^f/.test(sexo)) d.sexo = 'Feminino';
  const civil = /solteir|casad|divorciad|viuv|uniao/.exec(semAcento(v.civil || ''))?.[0];
  if (civil) d.estado_civil = { solteir: 'Solteiro(a)', casad: 'Casado(a)', divorciad: 'Divorciado(a)', viuv: 'Viúvo(a)', uniao: 'União de facto' }[civil];
  const provincias = Object.keys(ANGOLA), eProv = s => provincias.find(p => semAcento(p) === semAcento(s));
  const partes = s => String(s || '').split(/[,;\/]| - /).map(x => x.trim()).filter(Boolean);
  const nat = partes(v.natural), prov = partes(v.prov)[0];
  if (nat[0]) { if (eProv(nat[0])) d.naturalidade_provincia = eProv(nat[0]); else d.naturalidade_municipio = nat[0]; }
  const np = prov || nat.slice(1).find(eProv);
  if (np) d.naturalidade_provincia = eProv(np) || np;
  const resto = [];
  for (const p of partes(v.resid)) {
    const s = semAcento(p);
    if (eProv(p) && !d.provincia) d.provincia = eProv(p);
    else if (/^(mun|municipio)\b/.test(s)) d.municipio = p.replace(/^\S+\s*(de |do )?/i, '');
    else if (/^(casa)\b/.test(s)) d.casa = p.replace(/^casa\s*(n\.?[º°o]?)?\s*/i, '');
    else if (/^(rua|av|avenida|travessa)\b/.test(s)) d.rua = p;
    else if (/^(bairro|b\.|comuna)/.test(s)) d.bairro ||= p.replace(/^(bairro|b\.|comuna( de| do)?)\s*/i, '');
    else resto.push(p);
  }
  if (!d.municipio && (resto.length > 1 || (resto.length && d.bairro))) d.municipio = resto.pop();
  if (!d.bairro && resto.length) d.bairro = resto.shift();
  for (const k of MORADA_BI) if (d[k]) d[k] = iniciaisMaiusculas(d[k]);
  if (alvoLeitura === 'testemunha' && d.nome) d.nome = iniciaisMaiusculas(d.nome);
  return Object.fromEntries(Object.entries(d).filter(([, x]) => x));
}
/* Iniciais maiúsculas; preposições em minúsculas; S/N, SN e numeração romana em maiúsculas */
function iniciaisMaiusculas(t) {
  return String(t).toLocaleLowerCase('pt').replace(/s\/n|[\p{L}\p{M}]+/gu, (p, i) => {
    if (/^(s\/n|sn|ii|iii|iv|vi|vii|viii|ix|xi)$/.test(p)) return p.toUpperCase();
    if (i && /^(de|da|do|das|dos|e)$/.test(p)) return p;
    return p[0].toLocaleUpperCase('pt') + p.slice(1);
  });
}
A.fotoBI = (origem, alvo) => {
  alvoLeitura = alvo;
  if (window.Android?.lerFoto) return Android.lerFoto(origem);
  Web.lerFoto(origem);
};
A.novoFoto = () => { location.replace('#/editar/clientes'); setTimeout(() => A.fotoBI('camara', 'cliente'), 300); };
function aoLerFoto(texto) { preencherDocumento(interpretarFoto(texto), texto); }

/* a leitura do BI da testemunha também no formulário do pedido (novo ou em edição) */
const pedidoSemLeitor = V.pedido;
V.pedido = (...a) => {
  const [t, h] = pedidoSemLeitor(...a), m = document.createElement('template'); m.innerHTML = h;
  let campo = m.content.querySelector('[name="testemunha_nome"]');
  while (campo && campo.tagName !== 'LABEL') campo = campo.previousElementSibling;
  if (!campo) return [t, h];
  campo.insertAdjacentHTML('beforebegin', `<div class="leitura-test">${botoesLeitura('testemunha')}</div>`);
  return [t, m.innerHTML];
};

/* ---------- Juntar documentos: fotografar e preencher os campos com o mesmo rótulo ---------- */
let fotoDoc = '', ladosDoc = { frente: '', verso: '', texto: '', textoVerso: '', semVerso: false };
const simples = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const botoesDocumento = () => `<div class="card"><div id="lados">${passosDoc()}</div><div id="lidos"></div></div>`;
A.fotoDoc = (origem, lado) => { ladoActual = lado || 'frente'; A.fotoBI(origem, 'documento'); };
let ladoActual = 'frente';
const botoesLado = (lado, nome) => `<button type="button" class="btn full" data-a="fotoDoc" data-id="camara" data-x="${lado}">📷 Fotografar ${nome}</button><button type="button" class="btn s full" data-a="fotoDoc" data-id="galeria" data-x="${lado}">${nome[0].toUpperCase() + nome.slice(1)} da galeria</button>`;
function passosDoc() {
  const l = ladosDoc;
  if (!l.frente) return botoesLado('frente', 'frente');
  const repetir = `<button type="button" class="btn s full" data-a="refazerDoc">Repetir as fotografias</button>`;
  if (!l.verso && !l.semVerso) return `<p class="mu">Frente registada. Agora o verso.</p>` + botoesLado('verso', 'verso') + `<button type="button" class="btn s full" data-a="semVerso">Ignorar (sem verso)</button>` + repetir;
  return `<p class="mu">${l.verso ? 'Frente e verso registados.' : 'Só frente (verso ignorado).'}</p>` + repetir;
}
const mostrarPassos = () => { const c = document.getElementById('lados'); if (c) c.innerHTML = passosDoc(); };
const limparLados = () => { fotoDoc = ''; ladosDoc = { frente: '', verso: '', texto: '', textoVerso: '', semVerso: false }; };
A.semVerso = () => { ladosDoc.semVerso = true; mostrarPassos(); };
A.refazerDoc = () => { limparLados(); mostrarPassos(); document.getElementById('lidos').innerHTML = ''; };
/* junta frente e verso numa só imagem, uma por cima da outra */
async function unirLados(a, b) {
  if (!b) return a;
  const imgs = await Promise.all([a, b].map(src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; })));
  const c = document.createElement('canvas'), w = Math.max(...imgs.map(i => i.width));
  c.width = w; c.height = imgs.reduce((t, i) => t + Math.round(i.height * w / i.width), 20);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  let y = 0; for (const i of imgs) { const h = Math.round(i.height * w / i.width); g.drawImage(i, 0, y, w, h); y += h + 20; }
  return c.toDataURL('image/jpeg', 0.65);
}
async function receberLado(texto, imagem) {
  if (!document.getElementById('lados')) return;
  if (!imagem) return toast('Não foi possível guardar a fotografia. Tente de novo.');
  ladosDoc[ladoActual] = imagem;
  ladosDoc[ladoActual === 'verso' ? 'textoVerso' : 'texto'] = texto;
  const junta = await unirLados(ladosDoc.frente, ladosDoc.verso);
  preencherJuntar(ladosDoc.texto + '\n' + ladosDoc.textoVerso, junta);
  mostrarPassos();
}
const opcoesDe = c => (typeof c.o === 'function' ? c.o() : c.o) || [];
function camposDoTexto(texto, campos) {
  const rot = campos.map(c => ({ c, r: simples(c.r).replace(/\s*\(.*?\)/g, '') })).sort((a, b) => b.r.length - a.r.length);
  const linhas = String(texto).split('\n').map(l => l.trim()).filter(Boolean), achados = {};
  const eRotulo = l => rot.some(x => simples(l).startsWith(x.r));
  linhas.forEach((l, i) => {
    const s = simples(l), x = rot.find(x => s.startsWith(x.r) && !/[a-z0-9]/.test(s[x.r.length] || ''));
    if (!x || achados[x.c.k]) return;
    let v = l.normalize('NFC').slice(x.r.length).replace(/^\s*(\([^)]*\))?[\s:.\-–_]*/, '').trim();
    if (!v && linhas[i + 1] && !eRotulo(linhas[i + 1])) v = linhas[i + 1];
    if (x.c.t === 'date') { const m = v.match(/(\d{1,2})\s*[\/.\-]\s*(\d{1,2})\s*[\/.\-]\s*(\d{4})/); v = m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : ''; }
    else if (x.c.t === 'number') { const n = lerNum(v.replace(/kz/i, '')); v = v && n > 0 ? String(n) : ''; }
    else if (x.c.t === 'select') { const o = opcoesDe(x.c).find(o => o[0] && simples(o[1]) === simples(v)); v = o ? o[0] : ''; }
    if (v && !x.c.valida?.(v)) achados[x.c.k] = v;
  });
  return achados;
}
function preencherJuntar(texto, imagem) {
  const caixa = document.getElementById('lidos'); if (!caixa) return;
  fotoDoc = imagem || '';
  const sel = n => document.querySelector(`[name="${n}"]`), t = simples(texto);
  const tipo = TIPOS_DOC.find(x => x !== 'Outro' && t.includes(simples(x)));
  if (tipo && sel('tipo')) sel('tipo').value = tipo;
  const val = t.match(/(?:validade|valido ate)\D{0,15}(\d{2})[\/.\-](\d{2})[\/.\-](\d{4})/);
  if (val && sel('validade')) sel('validade').value = `${val[3]}-${val[2]}-${val[1]}`;
  const cli = um(sel('cliente_id')?.value) || {};
  const campos = E.clientes.campos.filter(c => !['estado', 'registo'].includes(c.k) && c.t !== 'file');
  const achados = pode('f_clientes') && cli.id ? camposDoTexto(texto, campos) : {};
  const linhas = Object.entries(achados).filter(([k, v]) => String(cli[k] ?? '') !== v).map(([k, v]) =>
    `<label><input type="checkbox" name="lido_${k}" value="${esc(v)}" ${cli[k] ? '' : 'checked'}> ${esc(campos.find(c => c.k === k).r)}: <b>${esc(v)}</b>${cli[k] ? ` <span class="mu">(actual: ${esc(cli[k])})</span>` : ''}</label>`);
  caixa.innerHTML = (imagem ? `<img class="doc" src="${esc(imagem)}">` : '') + (linhas.length ? '<p class="mu">Confirme o que foi lido. Só os campos marcados são gravados na ficha do cliente.</p>' + linhas.join('') : '<p class="mu">Nenhum campo novo reconhecido.</p>');
}
async function aplicarLidos(clienteId, fd) {
  const cli = um(clienteId), novos = {};
  for (const [k, v] of fd.entries()) if (k.startsWith('lido_')) novos[k.slice(5)] = v;
  if (!cli || !Object.keys(novos).length) return;
  const d = { ...cli, ...novos };
  const igual = clienteRepetido(d, cli.id);
  if (igual) throw new Error(`Este BI/NIF já pertence a ${igual.nome}.`);
  if (MORADA_BI.some(k => k in novos)) d.morada = moradaCliente(d) || cli.morada || '';
  await guardar('clientes', d, 'actualizou por fotografia');
}
const aoLerBI = aoLerFoto;
aoLerFoto = (texto, imagem) => alvoLeitura === 'documento' ? receberLado(texto, imagem) : aoLerBI(texto);
