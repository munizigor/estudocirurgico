// O que o caderno manda fazer hoje (seção 7 do documento de requisitos).
// Quatro listas separadas, e só a de revisar com questão tem teto. A reta final aparece quando a prova está perto.

import { criarContexto, situacaoDaSessao } from "./contexto.js";
import { anotacoesDoPonto } from "./agenda.js";
import { MEMORIA, EXEMPLO, REVISAO } from "./colunas.js";
import { somaDias } from "./datas.js";

function item(p) {
  return {
    pontoId: p.pontoId, nome: p.nome, assuntoId: p.assuntoId, disciplinaId: p.disciplinaId, situacao: p.situacao,
    proxima: p.proxima, atrasoDias: p.atrasoDias, ultimaData: p.ultimaData, ultimaLeitura: p.ultimaLeitura,
    reincidencias: p.reincidencias, pesoRelativo: p.pesoRelativo, voltarTeoria: p.voltarTeoria,
    teoriaRevisoes: p.teoriaRevisoes, intervaloDias: p.intervaloDias, antesDaProva: p.antesDaProva === true,
  };
}

const textoCmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// Ordem da lista de revisão. Cada critério só decide quando o anterior empata:
// 1. última leitura ec, 2. mais reincidências, 3. disciplina de maior peso, 4. mais dias de atraso, 5. ponto mais antigo.
export function compararParaRevisar(a, b) {
  return (b.ultimaLeitura === "ec") - (a.ultimaLeitura === "ec")
    || b.reincidencias - a.reincidencias
    || b.pesoRelativo - a.pesoRelativo
    || b.atrasoDias - a.atrasoDias
    || textoCmp(a.primeiraData, b.primeiraData)
    || textoCmp(a.pontoId, b.pontoId);
}

// O motivo da posição de um ponto na lista, em dados. O texto é da interface.
// "principal" é o primeiro motivo que se aplica, na mesma ordem dos critérios.
function motivoDaPosicao(p) {
  const principal = p.ultimaLeitura === "ec" ? "erro-com-certeza" : p.reincidencias > 0 ? "reincidencia" : p.atrasoDias > 0 ? "atraso" : "vence-hoje";
  return {
    principal,
    ultimaLeitura: p.ultimaLeitura, reincidencias: p.reincidencias, pesoRelativo: p.pesoRelativo,
    atrasoDias: p.atrasoDias, primeiraData: p.primeiraData,
  };
}

function tetoDoConcurso(ctx) {
  const t = ctx.concurso && ctx.concurso.tetoRevisoesDia;
  return Number.isInteger(t) && t >= 0 ? t : ctx.parametros.tetoRevisoesDia;
}

// A lista de assuntos a testar é usada pela fila do dia e pela leitura da semana, então fica guardada no contexto.
export function listaDeTestar(ctx) {
  if (!ctx.listaDeTestar) ctx.listaDeTestar = calcularListaDeTestar(ctx);
  return ctx.listaDeTestar;
}

function calcularListaDeTestar(ctx) {
  const { assuntos, sessoes, pontos, parametros, hojeN, pesos } = ctx;
  const ultima = new Map(); // assunto -> dia da última questão
  const marcar = (assuntoId, n) => {
    if (assuntoId && (!ultima.has(assuntoId) || ultima.get(assuntoId) < n)) ultima.set(assuntoId, n);
  };
  for (const s of sessoes) if (!s.exemplo) marcar(s.assuntoId, s.n);
  // As tentativas de cada ponto estão em ordem de data, então a última questão do ponto é a última que não é de memória nem de exemplo.
  for (const p of pontos) {
    if (p.exemplo) continue;
    const { C, a, b } = p.interno;
    for (let i = b - 1; i >= a; i--) {
      if (!(C.flags[i] & (MEMORIA | EXEMPLO))) {
        marcar(p.assuntoId, C.dn[i]);
        break;
      }
    }
  }
  const saida = [];
  for (const a of assuntos.values()) {
    if (a.provisorio) continue;
    const n = ultima.get(a.id);
    if (n === undefined) saida.push({ assuntoId: a.id, disciplinaId: a.disciplinaId, tipo: "nunca", pesoRelativo: pesos.get(a.disciplinaId) ?? 1, ordem: a.ordem ?? 0, diasSemQuestao: null });
    else if (hojeN - n > parametros.diasAssuntoFrio) saida.push({ assuntoId: a.id, disciplinaId: a.disciplinaId, tipo: "frio", pesoRelativo: pesos.get(a.disciplinaId) ?? 1, ordem: a.ordem ?? 0, diasSemQuestao: hojeN - n });
  }
  // Disciplina de maior peso primeiro, o nunca testado antes do frio, e depois a ordem no edital.
  return saida.sort((a, b) => b.pesoRelativo - a.pesoRelativo || (a.tipo === b.tipo ? 0 : a.tipo === "nunca" ? -1 : 1) || a.ordem - b.ordem || textoCmp(a.assuntoId, b.assuntoId));
}

// Item da reta final. As anotações de mudança no material só são montadas quando alguém as lê (item.anotacoes),
// porque a lista pode ter milhares de pontos e quase ninguém abre as anotações de todos. Elas não aparecem no JSON.
class ItemDaRetaFinal {
  #ponto;
  constructor(campos, ponto) {
    Object.assign(this, campos);
    this.#ponto = ponto;
  }
  get anotacoes() {
    return anotacoesDoPonto(this.#ponto);
  }
}

// Revisão geral antes da prova: os pontos que já tiveram erro com certeza, os de reincidência e os ainda não resolvidos,
// pela disciplina de maior peso, com todas as anotações de mudança no material em ordem de data.
export function retaFinalDoContexto(ctx, { sempre = false } = {}) {
  const { concurso, hojeN, n, parametros } = ctx;
  const diasParaProva = concurso && concurso.dataProva ? n(concurso.dataProva) - hojeN : null;
  const ativa = diasParaProva !== null && diasParaProva >= 0 && diasParaProva <= parametros.diasRetaFinal;
  if (!ativa && !sempre) return { ativa, diasParaProva, itens: [] };
  const itens = [];
  for (const p of ctx.pontos) {
    const motivos = [];
    if (p.teveEc) motivos.push("erro-com-certeza");
    if (p.reincidencias > 0) motivos.push("reincidencia");
    if (p.situacao === "tratar" || p.situacao === "acomp") motivos.push("nao-resolvido");
    if (motivos.length) itens.push(new ItemDaRetaFinal({ ...item(p), motivos }, p));
  }
  itens.sort((a, b) => b.pesoRelativo - a.pesoRelativo || b.reincidencias - a.reincidencias || textoCmp(a.pontoId, b.pontoId));
  return { ativa, diasParaProva, itens };
}

export function calcularRetaFinal(diario, hoje, opcoes = {}) {
  const ctx = opcoes.ctx || criarContexto(diario, hoje, opcoes);
  return retaFinalDoContexto(ctx, { sempre: true });
}

// Quantos itens a tela de hoje terá em cada um dos próximos dias, supondo que o aluno não faça nada até lá.
// Serve ao número no ícone do app e ao lembrete, que o service worker lê do banco sem repetir a lógica do método.
// O primeiro dia é a conta exata da tela de hoje. Nos seguintes, tratar, voltar à teoria e as sessões incompletas continuam
// iguais (só mudam com um registro), e entram as revisões vencidas até aquele dia, limitadas pelo teto, já que nenhuma foi feita.
export const DIAS_DE_PREVISAO = 14;

export function contarPendentes(h) {
  return h.tratar.pontos.length + h.tratar.sessoes.length + h.voltarTeoria.length + h.revisar.itens.length;
}

export function calcularPrevisao(diario, hoje, opcoes = {}) {
  const ctx = opcoes.ctx || criarContexto(diario, hoje, opcoes);
  const h = opcoes.calculoDeHoje || calcularHoje(diario, hoje, { ...opcoes, ctx });
  const fixos = h.tratar.pontos.length + h.tratar.sessoes.length + h.voltarTeoria.length;
  const teto = tetoDoConcurso(ctx);
  // A data da próxima revisão de cada ponto que pode entrar na lista, em ordem, para contar as vencidas de cada dia.
  const datas = ctx.pontos
    .filter((p) => !p.voltarTeoria && p.situacao !== "sem" && p.situacao !== "tratar" && p.proxima)
    .map((p) => p.proxima)
    .sort();
  const contas = [contarPendentes(h)];
  let i = 0;
  for (let n = 1; n < DIAS_DE_PREVISAO; n++) {
    const dia = somaDias(hoje, n);
    while (i < datas.length && datas[i] <= dia) i++;
    contas.push(fixos + Math.min(i, teto));
  }
  return { de: hoje, contas };
}

export function calcularHoje(diario, hoje, opcoes = {}) {
  const ctx = opcoes.ctx || criarContexto(diario, hoje, opcoes);
  const { pontos, hoje: dia } = ctx;
  const teto = tetoDoConcurso(ctx);

  const tratar = pontos.filter((p) => p.situacao === "tratar").sort(compararParaRevisar).map(item);
  const sessoesIncompletas = [];
  for (const { s, disciplinaId, assuntoId } of ctx.sessoes) {
    const r = situacaoDaSessao(s, (ctx.detalhadas.get(s.id) || { total: 0 }).total);
    if (r.incompleta) sessoesIncompletas.push({ sessaoId: s.id, data: s.data, disciplinaId, assuntoId, total: s.total, faltamDetalhar: r.faltamDetalhar, inconsistente: r.inconsistente });
  }
  sessoesIncompletas.sort((a, b) => textoCmp(a.data, b.data) || textoCmp(a.sessaoId, b.sessaoId));

  const voltarTeoria = pontos.filter((p) => p.voltarTeoria).sort(compararParaRevisar).map(item);

  const vencidos = pontos
    .filter((p) => !p.voltarTeoria && p.situacao !== "sem" && p.situacao !== "tratar" && p.proxima && p.proxima <= dia)
    .sort(compararParaRevisar);
  // As revisões já feitas hoje contam para o teto.
  let feitasHoje = 0;
  for (const p of pontos) {
    if (p.exemplo) continue;
    const { C, a, b } = p.interno;
    for (let i = b - 1; i >= a && C.dn[i] >= ctx.hojeN; i--) if (C.dn[i] === ctx.hojeN && (C.flags[i] & REVISAO) && !(C.flags[i] & EXEMPLO)) feitasHoje++;
  }
  const vagas = Math.max(0, teto - feitasHoje);
  const itens = vencidos.slice(0, vagas).map((p) => ({ ...item(p), motivo: motivoDaPosicao(p) }));

  return {
    hoje: dia,
    concursoId: ctx.concurso ? ctx.concurso.id : null,
    tratar: { pontos: tratar, sessoes: sessoesIncompletas },
    voltarTeoria,
    revisar: { itens, foraDoTeto: vencidos.length - itens.length, teto, feitasHoje },
    testar: { itens: listaDeTestar(ctx) },
    retaFinal: retaFinalDoContexto(ctx),
  };
}
