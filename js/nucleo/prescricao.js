// Prescrição por causa do erro e leitura da semana (seção 9 do documento de requisitos).
// A lógica devolve dados estruturados (tipo, números e itens). O texto final é da interface.

import { CAUSAS } from "./modelo.js";
import { listaDeTestar } from "./fila.js";
import { NOMES_DAS_CAUSAS, EXEMPLO } from "./colunas.js";

// O tratamento de cada causa. As descrições são o texto do curso e servem de referência para a interface.
export const PRESCRICOES = Object.freeze({
  "Não sabia": { causa: "Não sabia", familia: "conteudo", tratamento: "voltar-a-fonte", descricao: "Voltar à fonte e estudar o ponto antes de fazer mais questões dele", reverConteudoAdianta: true },
  "Esqueci": { causa: "Esqueci", familia: "memoria", tratamento: "cartao-de-memoria", descricao: "Criar um cartão de memória com a pergunta que errou", reverConteudoAdianta: true },
  "Confundi": { causa: "Confundi", familia: "memoria", tratamento: "dois-conceitos", descricao: "Anotar os dois conceitos lado a lado e dizer a diferença", reverConteudoAdianta: true },
  "Interpretei mal": { causa: "Interpretei mal", familia: "leitura", tratamento: "palavra-do-enunciado", descricao: "Anotar a palavra do enunciado que enganou", reverConteudoAdianta: true },
  "Pegadinha": { causa: "Pegadinha", familia: "leitura", tratamento: "palavra-e-operacao", descricao: "Anotar a palavra que enganou e a operação que a banca fez", reverConteudoAdianta: true },
  "Desatenção": { causa: "Desatenção", familia: "leitura", tratamento: "armadilha", descricao: "Anotar a armadilha. Rever o conteúdo não resolve", reverConteudoAdianta: false },
});

export function prescricaoDaCausa(causa) {
  return PRESCRICOES[causa] || null;
}

function dominante(causas, minimo, fracaoMinima) {
  const total = causas.length;
  if (total < minimo) return null;
  const contagem = {};
  for (const c of causas) contagem[c] = (contagem[c] || 0) + 1;
  // Maior contagem; no empate, a primeira na ordem do curso.
  let melhor = null;
  for (const c of Object.keys(CAUSAS)) if (contagem[c] && (melhor === null || contagem[c] > contagem[melhor])) melhor = c;
  if (!melhor || contagem[melhor] / total < fracaoMinima) return null;
  return { causa: melhor, familia: CAUSAS[melhor], tentativas: contagem[melhor], total, fracao: contagem[melhor] / total, prescricao: PRESCRICOES[melhor] };
}

// Uma causa é dominante quando responde por 40% ou mais das tentativas que não foram ac nas últimas 4 semanas,
// com pelo menos 10 tentativas no período. Vale o geral e cada disciplina.
export function calcularCausaDominante(ctx) {
  const { fracao, dias, minimo } = ctx.parametros.causaDominante;
  const geral = [];
  const porDisc = new Map();
  for (const p of ctx.pontos) {
    if (p.exemplo) continue;
    const { C, a, b } = p.interno;
    for (let i = a; i < b; i++) {
      const idade = ctx.hojeN - C.dn[i];
      if (C.cod[i] === 0 || (C.flags[i] & EXEMPLO) || idade < 0 || idade >= dias || C.causa[i] < 0) continue;
      const causa = NOMES_DAS_CAUSAS[C.causa[i]];
      geral.push(causa);
      let lista = porDisc.get(p.disciplinaId);
      if (!lista) porDisc.set(p.disciplinaId, (lista = []));
      lista.push(causa);
    }
  }
  const porDisciplina = {};
  for (const [id, lista] of porDisc) porDisciplina[id] = dominante(lista, minimo, fracao);
  return { geral: dominante(geral, minimo, fracao), porDisciplina };
}

const ZERO = { valor: null, numerador: 0, questoes: 0, amostraPequena: true, incompleto: false };

// Até três recomendações, geradas por regra e nesta ordem:
// 1. o assunto com mais pendências ponderadas, com os três números da semana para ele;
// 2. a causa dominante e o tratamento correspondente, quando existe uma;
// 3. os assuntos nunca testados da disciplina de maior peso que ainda tem assunto sem teste.
export function calcularLeituraDaSemana(ctx, indicadores, causaDominante = calcularCausaDominante(ctx)) {
  const recomendacoes = [];

  const alvo = indicadores.pendenciasPonderadas.assuntos.find((a) => a.valor > 0 && !(ctx.assuntos.get(a.assuntoId) || {}).provisorio);
  if (alvo) {
    const id = alvo.assuntoId;
    const semana = (o) => (o ? o.semana : { atual: 0, anterior: 0 });
    recomendacoes.push({
      tipo: "assunto-com-mais-pendencias",
      numeros: {
        acertoCerteza: (indicadores.acertoCerteza.porAssunto[id] || { semana: { atual: ZERO, anterior: ZERO } }).semana,
        errosQueVoltam: semana(indicadores.errosQueVoltam.porAssunto[id]),
        pontosResolvidos: semana(indicadores.pontosResolvidosNaSemana.porAssunto[id]),
      },
      itens: { assuntoId: id, disciplinaId: alvo.disciplinaId, pontosEmAberto: alvo.pontos, pendenciaPonderada: alvo.valor },
    });
  }

  if (causaDominante.geral) {
    const g = causaDominante.geral;
    recomendacoes.push({
      tipo: "causa-dominante",
      numeros: { tentativas: g.tentativas, total: g.total, fracao: g.fracao },
      itens: { causa: g.causa, familia: g.familia, tratamento: g.prescricao.tratamento, descricao: g.prescricao.descricao, reverConteudoAdianta: g.prescricao.reverConteudoAdianta },
    });
  }

  const nunca = listaDeTestar(ctx).filter((x) => x.tipo === "nunca");
  if (nunca.length) {
    const disciplinaId = nunca[0].disciplinaId;
    const assuntos = nunca.filter((x) => x.disciplinaId === disciplinaId);
    recomendacoes.push({
      tipo: "assuntos-nunca-testados",
      numeros: { assuntos: assuntos.length, pesoRelativo: nunca[0].pesoRelativo },
      itens: { disciplinaId, assuntoIds: assuntos.map((x) => x.assuntoId) },
    });
  }
  return { semana: indicadores.semana, recomendacoes };
}
