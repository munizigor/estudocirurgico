// Situação do ponto e agenda de revisão (seção 6 do documento de requisitos).
// Nada aqui é guardado: tudo é recalculado a partir das tentativas.

import { PARAMETROS } from "./parametros.js";
import { numeroDoDia, dataDoNumero } from "./datas.js";
import { vivo, leitura, compararTentativas, resolverPonto } from "./modelo.js";

// Junta as tentativas vivas por ponto, já seguindo as fusões, e ordena cada sequência.
export function tentativasPorPonto(diario) {
  const porId = new Map();
  for (const p of diario.pontos) porId.set(p.id, p);
  // Primeiro junta pelo id que a tentativa traz, com uma consulta só por tentativa.
  const brutos = new Map();
  for (const t of diario.tentativas) {
    if (t.apagadoEm) continue;
    let seq = brutos.get(t.pontoId);
    if (!seq) brutos.set(t.pontoId, (seq = []));
    seq.push(t);
  }
  // Depois resolve cada ponto uma vez. Os pontos fundidos levam as suas tentativas para o destino.
  const grupos = new Map();
  for (const [id, seq] of brutos) {
    const ponto = resolverPonto(porId, id);
    if (!ponto || !vivo(ponto)) continue;
    const g = grupos.get(ponto.id);
    if (!g) grupos.set(ponto.id, { ponto, seq });
    else g.seq = g.seq.concat(seq);
  }
  // As tentativas costumam já estar em ordem de data, e então não há o que ordenar.
  for (const g of grupos.values()) {
    const seq = g.seq;
    let ordenada = true;
    for (let i = 1; i < seq.length; i++) {
      if (compararTentativas(seq[i - 1], seq[i]) > 0) {
        ordenada = false;
        break;
      }
    }
    if (!ordenada) seq.sort(compararTentativas);
  }
  return grupos;
}

const SEM_DATA = -2147483648;
const SITUACAO_DO_PASSO = { sem: 0, tratar: 1, acomp: 2, resolvido: 3 };
export const NOME_DA_SITUACAO = ["sem", "tratar", "acomp", "resolvido"];

const iso = (n) => (n === SEM_DATA ? null : dataDoNumero(n));

// Calcula a situação de um ponto a partir da sequência ordenada de tentativas.
// O laço trabalha com o número do dia, e as datas em texto só aparecem no resultado.
// Além dos campos abaixo, o resultado traz, sem enumerar, dados para os outros cálculos:
// seq (as tentativas em ordem), codigos (a leitura de cada uma), dias (o número do dia de cada uma),
// passos (a linha do tempo, em colunas) e anotacoes (as mudanças no material, em ordem de data).
export function calcularPonto(ponto, seq, hoje, parametros = PARAMETROS) {
  const intervalos = parametros.intervalosResolvido;
  const diasParaAlta = parametros.diasParaAlta;
  const total = seq.length;
  const hojeN = numeroDoDia(hoje);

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
  const dias = new Int32Array(total);
  const codigos = new Array(total);
  // Linha do tempo: depois de cada tentativa, a próxima revisão e a situação naquele momento.
  // Serve para saber, em dias passados, o que estava vencido. A marca de voltar à teoria aqui ignora a data da teoria.
  const passos = { n: dias, prox: new Int32Array(total), sit: new Uint8Array(total), vt: new Uint8Array(total) };

  let erroAnterior = false;
  let ultimoTemMudanca = false;
  for (let i = 0; i < total; i++) {
    const t = seq[i];
    const d = (dias[i] = numeroDoDia(t.data));
    const cod = (codigos[i] = leitura(t));
    const temMudanca = !!t.mudanca && t.mudanca.trim().length > 0;
    ultimoTemMudanca = temMudanca;
    const erro = cod === "ec" || cod === "ed";
    if (cod === "ac") {
      serie++;
      if (serie === 1) inicioSerie = d;
      if (!pendencia) {
        // Só acertos com certeza até aqui: não há nada a agendar.
      } else if (resolvido) {
        // O intervalo só cresce quando o acerto acontece na data marcada ou depois dela.
        // O acerto antecipado mantém o intervalo, contado a partir da tentativa feita.
        if (d >= proxima) passo = Math.min(passo + 1, intervalos.length - 1);
        proxima = d + intervalos[passo];
      } else if (serie >= 2 && d - inicioSerie >= diasParaAlta) {
        resolvido = true;
        passo = 0;
        altas.push(d);
        proxima = d + intervalos[0];
      } else if (serie === 1) {
        proxima = d + diasParaAlta;
      } else {
        proxima = Math.max(d + 1, inicioSerie + diasParaAlta);
      }
    } else {
      if (cod === "ec") teveEc = true;
      if (pendencia && erro) reincidencias++;
      if (!t.causa) causaPendente = true;
      pendencia = true;
      serie = 0;
      inicioSerie = SEM_DATA;
      resolvido = false;
      passo = 0;
      proxima = d + 1;
    }
    passos.prox[i] = pendencia ? proxima : SEM_DATA;
    passos.sit[i] = !pendencia ? 0 : resolvido ? 3 : serie === 0 && !temMudanca ? 1 : 2;
    passos.vt[i] = i >= 1 && erro && erroAnterior ? 1 : 0;
    erroAnterior = erro;
  }

  const ultima = seq[total - 1];
  const ultimaLeitura = codigos[total - 1];
  const teoriaRevistaEm = ponto.teoriaRevistaEm || null;

  let situacao;
  if (!pendencia) situacao = "sem";
  else if (resolvido) situacao = "resolvido";
  else if (serie === 0 && !ultimoTemMudanca) situacao = "tratar";
  else situacao = "acomp";

  // Voltar à teoria: as duas tentativas mais recentes são erros e a teoria não foi revista depois do último.
  let voltarTeoria = false;
  if (total >= 2 && passos.vt[total - 1] === 1) {
    if (teoriaRevistaEm && numeroDoDia(teoriaRevistaEm) >= dias[total - 1]) proxima = numeroDoDia(teoriaRevistaEm) + 1;
    else voltarTeoria = true;
  }
  if (!pendencia) proxima = SEM_DATA;

  const resultado = {
    pontoId: ponto.id,
    nome: ponto.nome,
    assuntoId: ponto.assuntoId,
    exemplo: ponto.exemplo === true,
    situacao,
    proxima: iso(proxima),
    atrasoDias: proxima !== SEM_DATA && proxima < hojeN ? hojeN - proxima : 0,
    serie,
    intervaloDias: resolvido ? intervalos[passo] : null,
    resolvidoEm: resolvido ? dataDoNumero(altas[altas.length - 1]) : null,
    altas: altas.map(dataDoNumero),
    reincidencias,
    voltarTeoria,
    teoriaRevistaEm,
    teveEc,
    causaPendente,
    tentativas: total,
    primeiraData: seq[0].data,
    ultimaData: ultima.data,
    ultimaLeitura,
    ultimaTentativaId: ultima.id,
    teoriaRevisoes: ponto.teoriaRevisoes || 0,
  };
  // Dados para os outros cálculos. Ficam num campo só para a versão pública do resultado poder deixá-los de fora.
  resultado.interno = { seq, codigos, dias, passos, altasN: altas };
  return resultado;
}

// As anotações de mudança no material de um ponto, em ordem de data.
export function anotacoesDoPonto(p) {
  return p.interno.seq.filter((t) => t.mudanca && t.mudanca.trim()).map((t) => ({ data: t.data, texto: t.mudanca }));
}

// O resultado sem os dados internos. As anotações só entram quando pedidas, porque ninguém precisa delas para todos os pontos.
export function publico(p, { anotacoes = false } = {}) {
  const { interno, ...resto } = p;
  return anotacoes ? { ...resto, anotacoes: anotacoesDoPonto(p) } : resto;
}

// Situação de todos os pontos que têm pelo menos uma tentativa.
export function calcularPontos(diario, hoje, parametros = PARAMETROS) {
  const saida = [];
  for (const { ponto, seq } of tentativasPorPonto(diario).values()) saida.push(publico(calcularPonto(ponto, seq, hoje, parametros), { anotacoes: true }));
  return saida;
}
