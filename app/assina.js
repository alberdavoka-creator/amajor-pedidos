/* Nos documentos assina "O PCA"; o Gerente tem as mesmas permissões, mas não assina */
const imprimirSemGerente = imprimir;
imprimir = function (html, nome) {
  const t = document.createElement('template');
  t.innerHTML = html.replace(/(O\/A|O|A) Gerente( da Empresa)?(?![\p{L}])/gu, 'O PCA');
  const gerentes = todos('utilizadores').filter(u => u.perfil === 'gerente').map(u => u.nome).concat(user?.perfil === 'gerente' ? user.nome : []);
  t.content.querySelectorAll('.assin > div, .assinT > *').forEach(b => {
    if (!/PCA|Emissor|Testemunha|Devedor|Cliente/.test(b.textContent) && gerentes.some(n => n && b.textContent.includes(n.split(' ')[0]) && b.textContent.includes(n.split(' ').pop()))) b.remove();
  });
  return imprimirSemGerente(t.innerHTML, nome);
};
