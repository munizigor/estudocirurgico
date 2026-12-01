// Situação do ponto e agenda de revisão (seção 6 do documento de requisitos).
// Nada aqui é guardado: tudo é recalculado a partir das tentativas.

import { PARAMETROS } from "./parametros.js";
import { somaDias, difDias, maisTarde } from "./datas.js";
import { vivo, leitura, ehErro, compararTentativas, resolverPonto } from "./modelo.js";

// Junta as tentativas vivas por ponto, já seguindo as fusões, e ordena cada sequência.
export function tentativasPorPonto(diario) {
  const porId = new Map(diario.pontos.map((p) => [p.id, p]));
  const grupos = new Map();
  for (const t of diario.tentativas) {
    if (!vivo(t)) continue;
    const ponto = resolverPonto(porId, t.pontoId);
    if (!ponto || !vivo(ponto)) continue;
    let g = grupos.get(ponto.id);
    if (!g) grupos.set(ponto.id, (g = { ponto, seq: [] }));
    g.seq.push(t);
  }
  for (const g of grupos.values()) g.seq.sort(compararTentativas);
  return grupos;
}

// Calcula a situação de um ponto a partir da sequência ordenada de tentativas.
export function calcularPonto(ponto, seq, hoje, parametros = PARAMETROS) {
  const intervalos = parametros.intervalosResolvido;
  let serie = 0; // acertos com certeza seguidos no fim da sequência
  let inicioSerie = null; // data do primeiro acerto da série
  let pendencia = false; // já houve alguma tentativa diferente de ac
  let resolvido = false;
  let passo = 0; // posição em intervalosResolvido
  let proxima = null;
  let reincidencias = 0;
  let teveEc = false;
  let causaPendente = false;
  const altas = [];
  const anotacoes = [];
  const codigos = new Array(seq.length);

  for (let i = 0; i < seq.length; i++) {
    const t = seq[i];
    const cod = (codigos[i] = leitura(t));
    if (t.mudanca && t.mudanca.trim()) anotacoes.push({ data: t.data, texto: t.mudanca });
    if (cod === "ac") {
      serie++;
      if (serie === 1) inicioSerie = t.data;
      if (!pendencia) continue;
      if (resolvido) {
        // O intervalo só cresce quando o acerto acontece na data marcada ou depois dela.
        // O acerto antecipado mantém o intervalo, contado a partir da tentativa feita.
        if (t.data >= proxima) passo = Math.min(passo + 1, intervalos.length - 1);
        proxima = somaDias(t.data, intervalos[passo]);
      } else if (serie >= 2 && difDias(inicioSerie, t.data) >= parametros.diasParaAlta) {
        resolvido = true;
        passo = 0;
        altas.push(t.data);
        proxima = somaDias(t.data, intervalos[0]);
      } else if (serie === 1) {
        proxima = somaDias(t.data, parametros.diasParaAlta);
      } else {
        proxima = maisTarde(somaDias(t.data, 1), somaDias(inicioSerie, parametros.diasParaAlta));
      }
    } else {
      if (cod === "ec") teveEc = true;
      if (pendencia && ehErro(cod)) reincidencias++;
      if (!t.causa) causaPendente = true;
      pendencia = true;
      serie = 0;
      inicioSerie = null;
      resolvido = false;
      passo = 0;
      proxima = somaDias(t.data, 1);
    }
  }

  const n = seq.length;
  const ultima = seq[n - 1];
  const ultimaLeitura = codigos[n - 1];
  const teoriaRevistaEm = ponto.teoriaRevistaEm || null;

  let situacao;
  if (!pendencia) situacao = "sem";
  else if (resolvido) situacao = "resolvido";
  else if (serie === 0 && !(ultima.mudanca && ultima.mudanca.trim())) situacao = "tratar";
  else situacao = "acomp";

  // Voltar à teoria: as duas tentativas mais recentes são erros e a teoria não foi revista depois do último.
  let voltarTeoria = false;
  if (n >= 2 && ehErro(ultimaLeitura) && ehErro(codigos[n - 2])) {
    if (teoriaRevistaEm && teoriaRevistaEm >= ultima.data) proxima = somaDias(teoriaRevistaEm, 1);
    else voltarTeoria = true;
  }

  if (!pendencia) proxima = null;

  return {
    pontoId: ponto.id,
    nome: ponto.nome,
    assuntoId: ponto.assuntoId,
    exemplo: ponto.exemplo === true,
    situacao,
    proxima,
    atrasoDias: proxima && proxima < hoje ? difDias(proxima, hoje) : 0,
    serie,
    intervaloDias: resolvido ? intervalos[passo] : null,
    resolvidoEm: resolvido ? altas[altas.length - 1] : null,
    altas,
    reincidencias,
    voltarTeoria,
    teoriaRevistaEm,
    teveEc,
    causaPendente,
    tentativas: n,
    primeiraData: seq[0].data,
    ultimaData: ultima.data,
    ultimaLeitura,
    ultimaTentativaId: ultima.id,
    anotacoes,
  };
}

// Situação de todos os pontos que têm pelo menos uma tentativa.
export function calcularPontos(diario, hoje, parametros = PARAMETROS) {
  const saida = [];
  for (const { ponto, seq } of tentativasPorPonto(diario).values()) saida.push(calcularPonto(ponto, seq, hoje, parametros));
  return saida;
}
