// Situação do ponto e agenda de revisão (seção 6 do documento de requisitos).
// Nada aqui é guardado: tudo é recalculado a partir das tentativas.

import { PARAMETROS } from "./parametros.js";
import { numeroDoDia, dataDoNumero } from "./datas.js";
import { vivo, compararTentativas, resolverPonto } from "./modelo.js";
import { montarColunas, colunasDeSequencia, NOME_DO_CODIGO, MUDANCA, CAUSA_VAZIA, SEM_DATA } from "./colunas.js";

// Junta as tentativas vivas por ponto, já seguindo as fusões, e ordena cada sequência.
// Devolve um Map de id do ponto para { ponto, seq }.
export function tentativasPorPonto(diario) {
  const porId = new Map();
  for (const p of diario.pontos) porId.set(p.id, p);
  const brutos = new Map();
  for (const t of diario.tentativas) {
    if (t.apagadoEm) continue;
    let seq = brutos.get(t.pontoId);
    if (!seq) brutos.set(t.pontoId, (seq = []));
    seq.push(t);
  }
  const grupos = new Map();
  for (const [id, seq] of brutos) {
    const ponto = resolverPonto(porId, id);
    if (!ponto || !vivo(ponto)) continue;
    const g = grupos.get(ponto.id);
    if (!g) grupos.set(ponto.id, { ponto, seq });
    else g.seq = g.seq.concat(seq);
  }
  for (const g of grupos.values()) g.seq.sort(compararTentativas);
  return grupos;
}

const iso = (n) => (n === SEM_DATA ? null : dataDoNumero(n));

// Calcula a situação de um ponto a partir das suas tentativas, que ocupam de a até b (sem incluir b) nas colunas, em ordem de data.
// O laço trabalha com o número do dia, e as datas em texto só aparecem no resultado.
// Além dos campos abaixo, o resultado traz em "interno" o que os outros cálculos reaproveitam (as colunas e o intervalo do ponto).
// A linha do tempo de cada tentativa (próxima revisão, situação e marca de dois erros seguidos naquele momento) fica em pProx, pSit e pVt.
// Com a data da prova, a revisão de controle que cairia no dia da prova ou depois dele vira uma revisão antes da prova,
// marcada para um quinto do tempo que faltava (capítulo 8 do livro). Isso acontece uma vez por alta: se a revisão seguinte
// também cair depois da prova, ela fica onde a regra normal a põe, e o ponto só volta antes disso se for revisado ou errado.
export function calcularPontoNasColunas(ponto, C, a, b, hoje, parametros = PARAMETROS, dataProva = null) {
  const intervalos = parametros.intervalosResolvido;
  const diasParaAlta = parametros.diasParaAlta;
  const hojeN = numeroDoDia(hoje);
  const provaN = dataProva ? numeroDoDia(dataProva) : SEM_DATA;
  const { dn, cod, flags, pProx, pSit, pVt } = C;

  let serie = 0; // acertos com certeza seguidos no fim da sequência
  let inicioSerie = SEM_DATA; // dia do primeiro acerto da série
  let pendencia = false; // já houve alguma tentativa diferente de ac
  let resolvido = false;
  let passo = 0; // posição em intervalosResolvido
  let proxima = SEM_DATA;
  let reincidencias = 0;
  let teveEc = false;
  let causaPendente = false;
  const altas = [];
  let erroAnterior = false;
  let ultimoTemMudanca = false;
  let antesDaProva = false; // a revisão marcada é a revisão antes da prova
  let ajustouParaProva = false; // esta alta já teve a sua revisão antes da prova

  // A revisão de controle marcada a partir do dia d: a do intervalo normal ou, se ela cairia na prova ou depois, a revisão antes da prova.
  const controle = (d) => {
    const normal = d + intervalos[passo];
    antesDaProva = false;
    if (provaN === SEM_DATA || ajustouParaProva || d >= provaN || normal < provaN) return normal;
    const ajustada = d + Math.max(1, Math.round((provaN - d) / parametros.fracaoAntesDaProva));
    if (ajustada >= provaN) return normal;
    ajustouParaProva = true;
    antesDaProva = true;
    return ajustada;
  };

  for (let i = a; i < b; i++) {
    const d = dn[i];
    const c = cod[i];
    const f = flags[i];
    ultimoTemMudanca = (f & MUDANCA) !== 0;
    const erro = c >= 2;
    if (c === 0) {
      serie++;
      if (serie === 1) inicioSerie = d;
      if (!pendencia) {
        // Só acertos com certeza até aqui: não há nada a agendar.
      } else if (resolvido) {
        // O intervalo só cresce quando o acerto acontece na data marcada ou depois dela.
        // O acerto antecipado mantém o intervalo, contado a partir da tentativa feita.
        if (d >= proxima) passo = Math.min(passo + 1, intervalos.length - 1);
        proxima = controle(d);
      } else if (serie >= 2 && d - inicioSerie >= diasParaAlta) {
        resolvido = true;
        passo = 0;
        altas.push(d);
        ajustouParaProva = false;
        proxima = controle(d);
      } else if (serie === 1) {
        proxima = d + diasParaAlta;
      } else {
        proxima = Math.max(d + 1, inicioSerie + diasParaAlta);
      }
    } else {
      if (c === 3) teveEc = true;
      if (pendencia && erro) reincidencias++;
      if (f & CAUSA_VAZIA) causaPendente = true;
      pendencia = true;
      serie = 0;
      inicioSerie = SEM_DATA;
      resolvido = false;
      passo = 0;
      antesDaProva = false;
      proxima = d + 1;
    }
    pProx[i] = pendencia ? proxima : SEM_DATA;
    pSit[i] = !pendencia ? 0 : resolvido ? 3 : serie === 0 && !ultimoTemMudanca ? 1 : 2;
    pVt[i] = i > a && erro && erroAnterior ? 1 : 0;
    erroAnterior = erro;
  }

  const total = b - a;
  const primeira = C.obj[a];
  const ultima = C.obj[b - 1];
  const ultimaLeitura = NOME_DO_CODIGO[cod[b - 1]];
  const teoriaRevistaEm = ponto.teoriaRevistaEm || null;

  let situacao;
  if (!pendencia) situacao = "sem";
  else if (resolvido) situacao = "resolvido";
  else if (serie === 0 && !ultimoTemMudanca) situacao = "tratar";
  else situacao = "acomp";

  // Voltar à teoria: as duas tentativas mais recentes são erros e a teoria não foi revista depois do último.
  let voltarTeoria = false;
  if (total >= 2 && pVt[b - 1] === 1) {
    if (teoriaRevistaEm && numeroDoDia(teoriaRevistaEm) >= dn[b - 1]) proxima = numeroDoDia(teoriaRevistaEm) + 1;
    else voltarTeoria = true;
  }
  if (!pendencia) proxima = SEM_DATA;

  return {
    pontoId: ponto.id,
    nome: ponto.nome,
    assuntoId: ponto.assuntoId,
    exemplo: ponto.exemplo === true,
    situacao,
    proxima: iso(proxima),
    atrasoDias: proxima !== SEM_DATA && proxima < hojeN ? hojeN - proxima : 0,
    serie,
    intervaloDias: resolvido ? intervalos[passo] : null,
    antesDaProva: resolvido && antesDaProva,
    resolvidoEm: resolvido ? dataDoNumero(altas[altas.length - 1]) : null,
    altas: altas.map(dataDoNumero),
    reincidencias,
    voltarTeoria,
    teoriaRevistaEm,
    teveEc,
    causaPendente,
    tentativas: total,
    primeiraData: primeira.data,
    ultimaData: ultima.data,
    ultimaLeitura,
    ultimaTentativaId: ultima.id,
    teoriaRevisoes: ponto.teoriaRevisoes || 0,
    interno: { C, a, b, altasN: altas },
  };
}

// A mesma conta, para uma sequência de tentativas de um ponto que já vem em ordem de data.
export function calcularPonto(ponto, seq, hoje, parametros = PARAMETROS, dataProva = null) {
  return calcularPontoNasColunas(ponto, colunasDeSequencia(seq), 0, seq.length, hoje, parametros, dataProva);
}

// As anotações de mudança no material de um ponto, em ordem de data.
export function anotacoesDoPonto(p) {
  const { C, a, b } = p.interno;
  const saida = [];
  for (let i = a; i < b; i++) {
    const t = C.obj[i];
    if (t.mudanca && t.mudanca.trim()) saida.push({ data: t.data, texto: t.mudanca });
  }
  return saida;
}

// O resultado sem os dados internos. As anotações só entram quando pedidas, porque ninguém precisa delas para todos os pontos.
export function publico(p, { anotacoes = false } = {}) {
  const { interno, ...resto } = p;
  return anotacoes ? { ...resto, anotacoes: anotacoesDoPonto(p) } : resto;
}

// Situação de todos os pontos que têm pelo menos uma tentativa.
export function calcularPontos(diario, hoje, parametros = PARAMETROS) {
  const { pontos, inicio, C } = montarColunas(diario);
  const saida = [];
  for (let k = 0; k < pontos.length; k++) {
    if (inicio[k] === inicio[k + 1]) continue;
    saida.push(publico(calcularPontoNasColunas(pontos[k], C, inicio[k], inicio[k + 1], hoje, parametros), { anotacoes: true }));
  }
  return saida.sort((x, y) => (x.pontoId < y.pontoId ? -1 : x.pontoId > y.pontoId ? 1 : 0));
}
