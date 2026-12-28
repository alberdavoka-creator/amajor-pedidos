/* Regras de validação, listas de Angola e bloqueio por tentativas (carregado antes de app.js) */
const ESTADOS_CLIENTE = [['activo', 'Activo'], ['desactivado', 'Desactivado'], ['suspenso', 'Suspenso'], ['em avaliação', 'Em avaliação'], ['pendente', 'Pendente']];
const MAX_TENT = 3;

/* ---------- Datas ---------- */
const hojeISO = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const dataPt = s => s ? s.slice(0, 10).split('-').reverse().join('/') : '';

/* ---------- Validações (devolvem '' se estiver certo, ou o aviso para o operador) ---------- */
const telLimpo = v => {
  let t = String(v || '').replace(/[\s().-]/g, '');
  if (/^(\+|00)244/.test(t)) t = t.replace(/^(\+|00)244/, '');
  else if (t.length === 12 && t.startsWith('244')) t = t.slice(3);
  return t;
};
const telValido = v => /^[29]\d{8}$/.test(telLimpo(v));
const vTel = v => telValido(v) ? '' : 'Telefone inválido: use 9 dígitos a começar por 9 (ex.: 923 456 789).';
const vEmail = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? '' : 'Email inválido: escreva no formato nome@exemplo.com.';
const vNif = v => /^[A-Za-z0-9]{9,14}$/.test(v) ? '' : 'NIF inválido: 9 a 14 letras ou dígitos, sem espaços (ex.: 5417012345 ou o n.º do BI).';
const vDoc = v => /^[A-Za-z0-9]{6,20}$/.test(v) ? '' : 'N.º do documento inválido: 6 a 20 letras ou dígitos, sem espaços (ex.: 000123456LA041).';
const vIban = v => /^AO\d{23}$/.test(String(v).replace(/\s/g, '').toUpperCase()) ? '' : 'IBAN inválido: AO seguido de 23 dígitos (25 caracteres).';
const vNomeCompleto = v => v.length >= 5 && /\s/.test(v) ? '' : 'Escreva o nome completo (nome e apelido), como consta no BI.';
function vIdade(v) {
  const h = hojeISO();
  if (v > h) return 'A data de nascimento não pode ser futura.';
  const [a, m, d] = v.split('-').map(Number), [ha, hm, hd] = h.split('-').map(Number);
  const idade = ha - a - ((hm < m || (hm === m && hd < d)) ? 1 : 0);
  return idade >= 18 ? '' : `O cliente tem de ter 18 anos ou mais (idade calculada: ${idade}).`;
}
const vFuturo = v => v >= hojeISO() ? '' : `Documento caducado em ${dataPt(v)}. Peça ao cliente um documento válido.`;
const vPct = v => v > 100 ? 'A percentagem não pode ser superior a 100.' : '';
const vInt1 = v => Number.isInteger(v) && v >= 1 ? '' : 'Indique um número inteiro igual ou superior a 1.';
const vDias = v => Number.isInteger(v) && v <= 365 ? '' : 'Indique um número inteiro de dias, entre 0 e 365.';

/* ---------- Angola: 21 províncias (Lei n.º 14/24, de 5 de Setembro) ---------- */
/* País fixo: Angola. Municípios por província. As províncias em PARCIAL ainda não têm a lista completa:
   o formulário tem sempre o campo "Outro município" para esses casos. */
const ANGOLA = {
  'Bengo': ['Ambriz', 'Barra do Dande', 'Bula Atumba', 'Dande', 'Dembos', 'Muxaluando', 'Nambuangongo', 'Pango Aluquém', 'Piri', 'Quibaxe', 'Quicunzo', 'Úcua'],
  'Benguela': ['Babaera', 'Baía Farta', 'Balombo', 'Benguela', 'Biópio', 'Bocoio', 'Bolonguera', 'Caimbambo', 'Canhamela', 'Capupa', 'Catengue', 'Catumbela', 'Chicuma', 'Chila', 'Chindumbo', 'Chongorói', 'Cubal', 'Dombe Grande', 'Egito Praia', 'Ganda', 'Iambala', 'Lobito', 'Navegantes'],
  'Bié': ['Andulo', 'Belo Horizonte', 'Calucinga', 'Camacupa', 'Cambândua', 'Catabola', 'Chicala', 'Chinguar', 'Chipeta', 'Chitembo', 'Cuemba', 'Cuito', 'Cunhinga', 'Luando', 'Lúbia', 'Mumbué', 'Nharêa', 'Ringoma', 'Umpulo'],
  'Cabinda': ['Belize', 'Buco-Zau', 'Cabinda', 'Cacongo', 'Liambo', 'Massabi', 'Miconje', 'Necuto', 'Ngoio', 'Tando Zinze'],
  'Cuando': ['Cuito Cuanavale', 'Dima', 'Dirico', 'Luengue', 'Luiana', 'Mavinga', 'Mucusso', 'Rivungo', 'Xipundo'],
  'Cuanza Norte': ['Aldeia Nova', 'Ambaca', 'Banga', 'Bolongongo', 'Caculo Cabaça', 'Cambambe', 'Cazengo', 'Cêrca', 'Golungo Alto', 'Lucala', 'Luinga', 'Massangano', 'Ngonguembo', 'Quiculungo', 'Samba Cajú', 'Tango', 'Terreiro'],
  'Cuanza Sul': ['Cassongue', 'Calulo', 'Conda', 'Ebo', 'Gabela', 'Libolo', 'Lonhe', 'Mussende', 'Porto Amboim', 'Quibala', 'Quilenda', 'Seles', 'Sumbe', 'Waku Kungo'],
  'Cubango': ['Caiundo', 'Calai', 'Chinguanja', 'Cuangar', 'Cuchi', 'Cutato', 'Longa', 'Mavengue', 'Menongue', 'Nancova', 'Savate'],
  'Cunene': ['Cafima', 'Cahama', 'Chiéde', 'Chissuata', 'Chitado', 'Cuanhama', 'Curoca', 'Cuvelai', 'Humbe', 'Mupa', 'Namacunde', 'Naulila', 'Nehone', 'Ombadja'],
  'Huambo': ['Bailundo', 'Bimbe', 'Cachiungo', 'Caála', 'Chicala Choloanga', 'Chinjenje', 'Cuima', 'Ecunha', 'Galanga', 'Huambo', 'Londuimbali', 'Longonjo', 'Mungo', 'Sambo', 'Ucuma'],
  'Huíla': ['Caconda', 'Cacula', 'Caluquembe', 'Capelongo', 'Capunda Cavilongo', 'Chibia', 'Chicomba', 'Chicungo', 'Chipindo', 'Chituto', 'Cuvango', 'Dongo', 'Galangue', 'Gambos', 'Hoque', 'Humpata', 'Jamba', 'Lubango', 'Matala', 'Palanca', 'Quilengues', 'Quipungo', 'Viti Vivali'],
  'Icolo e Bengo': ['Bom Jesus', 'Cabiri', 'Cabo Ledo', 'Calumbo', 'Catete', 'Quiçama', 'Sequele'],
  'Luanda': ['Belas', 'Cacuaco', 'Camama', 'Cazenga', 'Hoji ya Henda', 'Ingombota', 'Kilamba', 'Kilamba Kiaxi', 'Maianga', 'Mulenvos', 'Mussulo', 'Rangel', 'Samba', 'Sambizanga', 'Talatona', 'Viana'],
  'Lunda Norte': ['Cafunfo', 'Cambulo', 'Camaxilo', 'Canzar', 'Capenda Camulemba', 'Cassanje Calucala', 'Caungula', 'Chitato', 'Cuango', 'Cuilo', 'Dundo', 'Lóvua', 'Lubalo', 'Luangue', 'Lucapa', 'Luremo', 'Mussungue', 'Xá Cassau', 'Xá Muteba'],
  'Lunda Sul': ['Alto Chicapa', 'Cacolo', 'Cassengo', 'Cazage', 'Chiluage', 'Dala', 'Luma Cassai', 'Muangueji', 'Muconda', 'Muriege', 'Saurimo', 'Sombo', 'Xassengue'],
  'Malanje': ['Cacuso', 'Cahombo', 'Calandula', 'Cambundi Catembo', 'Cangandala', 'Capunda', 'Caculama', 'Kiwaba Nzoji', 'Kunda dya Baze', 'Luquembo', 'Malanje', 'Marimba', 'Massango', 'Mbanji ya Ngola', 'Ngola Luiji', 'Quela', 'Quihuhu', 'Quirima', 'Xandel'],
  'Moxico': ['Alto Cuito', 'Camanongue', 'Cangamba', 'Cangumbe', 'Chiúme', 'Léua', 'Lucusse', 'Luena', 'Lumbala Nguimbo', 'Lutembo', 'Lutuai', 'Ninda'],
  'Moxico Leste': ['Caianda', 'Cameia', 'Cazombo', 'Lago Dilolo', 'Lóvua do Zambeze', 'Luacano', 'Luau', 'Macondo', 'Nana Candundo'],
  'Namibe': ['Bibala', 'Cacimbas', 'Camucuio', 'Iona', 'Lucira', 'Moçâmedes', 'Sacomar', 'Tômbwa', 'Virei'],
  'Uíge': ['Alto Zaza', 'Ambuíla', 'Bembe', 'Bungo', 'Cangola', 'Dange Quitexe', 'Damba', 'Maquela do Zombo', 'Massau', 'Milunga', 'Mucaba', 'Negage', 'Nova Esperança', 'Puri', 'Quimbele', 'Quipedro', 'Sacandica', 'Sanza Pombo', 'Songo', 'Uíge', 'Vista Alegre'],
  'Zaire': ['Cuimba', 'Lufico', 'Luvo', 'Mbanza Kongo', 'Nóqui', 'Nzeto', 'Quindeje', 'Quêlo', 'Serra de Canda', 'Soyo', 'Tomboco']
};
/* Número oficial de municípios por província; onde a lista acima tem menos, é parcial */
const MUN_OFICIAIS = { 'Bengo': 12, 'Benguela': 23, 'Bié': 19, 'Cabinda': 10, 'Cuando': 9, 'Cuanza Norte': 17, 'Cuanza Sul': 24, 'Cubango': 11, 'Cunene': 14, 'Huambo': 17, 'Huíla': 23, 'Icolo e Bengo': 7, 'Luanda': 16, 'Lunda Norte': 19, 'Lunda Sul': 14, 'Malanje': 27, 'Moxico': 12, 'Moxico Leste': 9, 'Namibe': 9, 'Uíge': 23, 'Zaire': 11 };
const listaParcial = p => (ANGOLA[p] || []).length < (MUN_OFICIAIS[p] || 0);
const opProv = () => [['', '— escolha —'], ...Object.keys(ANGOLA).sort((a, b) => a.localeCompare(b, 'pt')).map(p => [p, p])];
const opMun = (v, val) => [['', val?.provincia ? '— escolha —' : '— escolha primeiro a província —'], ...(ANGOLA[val?.provincia] || []).map(m => [m, m])];

/* ---------- Bloqueio por tentativas de palavra-passe (neste telefone) ---------- */
const lerTent = () => { try { return JSON.parse(localStorage.getItem('tentativas') || '{}'); } catch { return {}; } };
const gravarTent = t => { try { localStorage.setItem('tentativas', JSON.stringify(t)); } catch { /* sem armazenamento */ } };
/* u = utilizador (se existir). Se a palavra-passe do utilizador mudou depois do bloqueio, o bloqueio cai. */
function tentBloqueado(login, u) {
  const t = lerTent(), r = t[login];
  if (!r || r.n < MAX_TENT) return false;
  if (r.h && u && u.hash !== r.h) { delete t[login]; gravarTent(t); return false; }
  return true;
}
function tentFalhou(login, u) {
  const t = lerTent(), r = t[login] || { n: 0 };
  r.n += 1; if (r.n >= MAX_TENT) r.h = u?.hash || '';
  t[login] = r; gravarTent(t); return r.n;
}
function tentLimpar(login) { const t = lerTent(); if (t[login]) { delete t[login]; gravarTent(t); } }
const tentNum = login => lerTent()[login]?.n || 0;

/* ---------- Tipos de documento (alinhados com os requisitos da empresa) ---------- */
const DOC_BI = 'BI / Passaporte', DOC_REQUERIMENTO = 'Requerimento (reconhecido no Cartório Notarial)', DOC_RENDIMENTO = 'Comprovativo de rendimento',
  DOC_MULTICAIXA = 'Cartão Multicaixa e código', DOC_EXTRACTO = 'Extracto bancário (4 meses)', DOC_GARANTIA = 'Garantia (terreno ou artigo)',
  DOC_TESTEMUNHA = 'Testemunha (BI e contacto)', DOC_CONJUGE = 'Documento do cônjuge/parceiro(a)',
  DOC_TERMO = 'Termo de Responsabilidade e Compromisso de Confissão da dívida', DOC_DECLARACAO = 'Declaração de Confissão da dívida';
const TIPOS_DOC = [DOC_BI, 'NIF', DOC_REQUERIMENTO, DOC_RENDIMENTO, DOC_MULTICAIXA, DOC_EXTRACTO, 'Comprovativo de morada', DOC_GARANTIA, DOC_TESTEMUNHA, DOC_CONJUGE, DOC_TERMO, DOC_DECLARACAO, 'Contrato assinado', 'Garantia', 'Outro'];

/* ---------- Género (Masculino/Feminino) nos documentos ---------- */
/* g(pessoa, masculino, feminino, semSexoIndicado) */
const g = (p, m, f, n) => p?.sexo === 'Masculino' ? m : p?.sexo === 'Feminino' ? f : n;
const sr = p => g(p, 'Sr.', 'Sra.', 'Sr.(a)');
const tratado = p => p?.nome ? `${sr(p)} ${p.nome}` : '';
const oCliente = p => g(p, 'O Cliente', 'A Cliente', 'O/A Cliente');
const oOperador = p => g(p, 'O Operador', 'A Operadora', 'O/A Operador(a)');
const oGerente = p => g(p, 'O Gerente', 'A Gerente', 'O/A Gerente');
const estadoCivil = p => !p?.estado_civil ? '' : p.estado_civil.replace(/^(.+)o\(a\)$/, (_, r) => g(p, r + 'o', r + 'a', r + 'o(a)'));
/* Função do funcionário (Gerente/Operador) com a concordância de género */
const PCA_NOME = 'Amáuro Jorge';
const nomePCA = () => (typeof empresa === 'function' && String(empresa().pca || '').trim()) || PCA_NOME;
const chaveNome = n => { const p = String(n || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim().split(/\s+/); return p[0] + ' ' + p[p.length - 1]; };
const oEmissor = u => g(u, 'O Emissor', 'A Emissora', 'O Emissor');
/* só o PCA de nome assina como PCA; outra conta com perfil PCA ou Gerente assina apenas como emissor */
const funcao = u => u?.perfil === 'pca' || u?.perfil === 'gerente' ? (chaveNome(u.nome) === chaveNome(nomePCA()) ? 'O PCA' : oEmissor(u)) : u?.perfil === 'subgerente' ? g(u, 'O Subgerente', 'A Subgerente', 'Subgerente') : g(u, 'O Operador', 'A Operadora', 'Operador(a)');
/* Nome nunca cortado: se for comprido, abrevia os nomes do meio a partir do segundo (António -> A.) */
function abreviar(nome, max = 24) {
  const p = String(nome || '').trim().split(/\s+/).filter(Boolean);
  const len = () => p.join(' ').length;
  if (len() <= max || p.length < 3) return p.join(' ');
  for (let i = 1; i < p.length - 1 && len() > max; i++) if (!/^(d[aeo]s?|e)$/i.test(p[i])) p[i] = p[i][0].toUpperCase() + '.';
  return p.join(' ');
}
const nomeSobrenome = n => { const l = String(n || '').trim().split(/\s+/); return l.length > 1 ? `${l[0]} ${l[l.length - 1]}` : l[0]; };

/* ---------- Números por extenso ---------- */
function extenso(n, fem) {
  n = Math.round(n);
  if (n === 0) return 'zero';
  const U = ['', fem ? 'uma' : 'um', fem ? 'duas' : 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'catorze', 'quinze', 'dezasseis', 'dezassete', 'dezoito', 'dezanove'];
  const D = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
  const C = ['', 'cento', 'duzent', 'trezent', 'quatrocent', 'quinhent', 'seiscent', 'setecent', 'oitocent', 'novecent'];
  const ate999 = v => {
    if (v === 100) return 'cem';
    const p = [], c = Math.floor(v / 100), r = v % 100;
    if (c) p.push(c === 1 ? C[1] : C[c] + (fem ? 'as' : 'os'));
    if (r >= 20) { p.push(D[Math.floor(r / 10)]); if (r % 10) p.push(U[r % 10]); } else if (r) p.push(U[r]);
    return p.join(' e ');
  };
  const partes = [];
  for (const [valor, um1, varios] of [[1e9, 'mil milhões', 'mil milhões'], [1e6, 'um milhão', 'milhões'], [1e3, 'mil', 'mil']]) {
    const q = Math.floor(n / valor); n %= valor;
    if (!q) continue;
    partes.push({ v: q * valor, t: q === 1 ? um1 : (valor === 1e3 ? ate999(q) : extenso(q)) + ' ' + varios });
  }
  if (n) partes.push({ v: n, t: ate999(n) });
  return partes.map((p, i) => (i ? (i === partes.length - 1 && (p.v < 100 || (p.v < 1000 && p.v % 100 === 0) || (p.v >= 1000 && (p.v / 1000 < 100 || p.v % 100000 === 0))) ? ' e ' : ' ') : '') + p.t).join('');
}
function extensoKz(v) {
  const cent = Math.round(v * 100), k = Math.floor(cent / 100), c = cent % 100;
  const de = k >= 1e6 && k % 1e6 === 0 ? ' de' : '';
  return `${extenso(k)}${de} ${k === 1 ? 'kwanza' : 'kwanzas'}${c ? ` e ${extenso(c)} ${c === 1 ? 'cêntimo' : 'cêntimos'}` : ''}`;
}
