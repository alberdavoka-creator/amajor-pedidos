/* Documentos oficiais da empresa, prontos a imprimir (transcritos dos originais) */

/* TABELA DE VALORES E SUAS TAXAS. Cada linha: [n.º, quantia a receber, quantia global, q. a reembolsar, prestação ou salário, taxa] */
const DOC_VALORES = {
  titulo: 'Tabela de Valores e suas Taxas',
  grupos: [
    { nome: 'Crédito à Curto Prazo', col5: 'Prestação', linhas: [
      ['01', 50000, 75000, 75000, '1 prestação', ''],
      ['02', 100000, 150000, 75000, '2 prestações', ''],
      ['03', 200000, 300000, 100000, '3 prestações', '']] },
    { nome: 'Crédito à Médio Prazo', col5: 'Prestação', linhas: [
      ['04', 300000, 450000, 150000, '3 prestações', '10%'],
      ['05', 400000, 600000, 150000, '4 prestações', '10%'],
      ['06', 500000, 750000, 187500, '4 prestações', '10%']] },
    { nome: 'Casos Isolados', sub: 'Crédito à Longo Prazo', col5: 'Prestação', linhas: [
      ['04', 800000, 1200000, 240000, '5 prestações', '10%'],
      ['05', 1000000, 1500000, 250000, '6 prestações', '10%'],
      ['06', 1500000, 2250000, 281250, '8 prestações', '10%']] },
    { nome: 'Crédito Habitacional', col5: 'Salário', salario: true, linhas: [
      ['04', 2000000, 3000000, 375000, 500000, '10%'],
      ['05', 3000000, 4500000, 450000, 550000, '10%'],
      ['06', 4000000, 6000000, 500000, 600000, '10%']] }
  ]
};

/* TABELA COMISSÃO DE SERVIÇO (Departamento de Finanças). Cada linha: [n.º, valor a solicitar, comissão de serviço, observações] */
const DOC_COMISSOES = {
  departamento: 'Departamento de Finanças',
  titulo: 'Tabela Comissão de Serviço',
  grupos: [
    { nome: 'Valores Físicos', linhas: [
      ['01', 10000, 500, ''], ['02', 20000, 800, ''], ['03', 30000, 1000, ''], ['04', 40000, 1300, ''],
      ['05', 50000, 1500, ''], ['06', 60000, 2000, ''], ['07', 100000, 4500, '']] },
    { nome: 'Valores por Transferências', linhas: [
      ['01', 10000, 300, ''], ['02', 20000, 400, ''], ['03', 30000, 800, ''], ['04', 40000, 1000, ''],
      ['05', 50000, 1200, ''], ['06', 60000, 1300, ''], ['07', 100000, 1500, '']] },
    { nome: 'Valores de Créditos', linhas: [
      ['01', 500000, 10000, ''], ['02', 1000000, 20000, ''], ['03', 2000000, 40000, '']] }
  ],
  fecho: 'Cumpra e faça cumprir!',
  local: 'Cuito-Piloto, aos 29 de Julho de 2026',
  assina: ['O Director Executivo', 'Lic. Amáuro Jorge']
};

/* REQUISITOS NECESSÁRIOS DA EMPRESA */
const DOC_REQUISITOS = {
  titulo: 'Comunicado',
  subtitulo: 'Requisitos de Admissão e Acesso aos Serviços de Crédito',
  chamada: 'Os clientes que pretendam aderir aos nossos serviços pela primeira vez devem apresentar os seguintes requisitos:',
  seccoes: ['Requisitos de Elegibilidade', 'Documentação Necessária', 'Formalização e Responsabilidade', 'Condições Relativas à Testemunha', 'Nota Informativa']
};
