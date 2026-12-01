// Operações que mudam a estrutura do diário: fusão e movimentação de pontos, teoria revista e criação do concurso
// a partir de um edital modelo. Todas devolvem um diário novo e não alteram o que receberam.
// O momento (agora) vem de fora, porque a lógica não lê o relógio.

import { vivo, apagarEntidade } from "./modelo.js";

function achar(d, colecao, id) {
  const e = d[colecao].find((x) => x.id === id);
  if (!e || !vivo(e)) throw new Error(`Não achei ${colecao.slice(0, -1)} com o id ${id}.`);
  return e;
}

// Junta dois pontos que eram o mesmo. As tentativas do ponto de origem passam para o destino, o ponto de origem
// fica apagado e aponta para o destino, e a situação é recalculada com a sequência completa.
// A data da teoria revista do destino passa a ser a mais recente das duas.
export function fundirPontos(diario, { origemId, destinoId, agora }) {
  if (origemId === destinoId) throw new Error("Escolha dois pontos diferentes para juntar.");
  const d = structuredClone(diario);
  const origem = achar(d, "pontos", origemId);
  const destino = achar(d, "pontos", destinoId);
  for (const t of d.tentativas) {
    if (vivo(t) && t.pontoId === origemId) {
      t.pontoId = destinoId;
      t.atualizadoEm = agora;
    }
  }
  const teoria = [origem.teoriaRevistaEm, destino.teoriaRevistaEm].filter(Boolean).sort().pop() || null;
  const revisoes = (origem.teoriaRevisoes || 0) + (destino.teoriaRevisoes || 0);
  if (teoria !== (destino.teoriaRevistaEm || null) || revisoes !== (destino.teoriaRevisoes || 0)) {
    destino.teoriaRevistaEm = teoria;
    if (revisoes) destino.teoriaRevisoes = revisoes;
    destino.atualizadoEm = agora;
  }
  // O ponto fundido guarda só o destino, para que tentativas que chegarem de outro aparelho ainda apontem para o lugar certo.
  d.pontos[d.pontos.indexOf(origem)] = { id: origem.id, criadoEm: origem.criadoEm, atualizadoEm: agora, apagadoEm: agora, fundidoEm: destinoId };
  return d;
}

// Muda um ponto de assunto, sem perder histórico.
export function moverPonto(diario, { pontoId, assuntoId, agora }) {
  const d = structuredClone(diario);
  const ponto = achar(d, "pontos", pontoId);
  achar(d, "assuntos", assuntoId);
  if (ponto.assuntoId !== assuntoId) {
    ponto.assuntoId = assuntoId;
    ponto.atualizadoEm = agora;
  }
  return d;
}

// Muda um assunto de disciplina. Os pontos vão junto, e as sessões ligadas ao assunto passam para a nova disciplina.
export function moverAssunto(diario, { assuntoId, disciplinaId, agora }) {
  const d = structuredClone(diario);
  const assunto = achar(d, "assuntos", assuntoId);
  achar(d, "disciplinas", disciplinaId);
  if (assunto.disciplinaId !== disciplinaId) {
    assunto.disciplinaId = disciplinaId;
    assunto.atualizadoEm = agora;
    for (const s of d.sessoes) {
      if (vivo(s) && s.assuntoId === assuntoId && s.disciplinaId !== disciplinaId) {
        s.disciplinaId = disciplinaId;
        s.atualizadoEm = agora;
      }
    }
  }
  return d;
}

// O aluno revisou a teoria do ponto. A data tira a marca "voltar à teoria" se for igual ou posterior à do último erro.
// A contagem de revisões de teoria serve para a interface sugerir um novo diagnóstico quando o erro volta mesmo depois de estudar.
export function registrarTeoriaRevista(diario, { pontoId, data, agora }) {
  const d = structuredClone(diario);
  const ponto = achar(d, "pontos", pontoId);
  ponto.teoriaRevistaEm = data;
  ponto.teoriaRevisoes = (ponto.teoriaRevisoes || 0) + 1;
  ponto.atualizadoEm = agora;
  return d;
}

// Confere um edital modelo (arquivo da pasta editais). Devolve a lista de problemas, vazia quando está certo.
export function validarModelo(modelo) {
  const problemas = [];
  if (!modelo || typeof modelo !== "object") return ["o modelo não é um objeto"];
  if (modelo.formato !== 1) problemas.push("formato de modelo desconhecido");
  if (typeof modelo.id !== "string" || !modelo.id) problemas.push("modelo sem id");
  if (typeof modelo.nome !== "string" || !modelo.nome) problemas.push("modelo sem nome");
  if (!["certoErrado", "multipla4", "multipla5"].includes(modelo.tipoQuestao)) problemas.push("tipo de questão inválido");
  if (typeof modelo.erradaAnulaCerta !== "boolean") problemas.push("erradaAnulaCerta deve ser verdadeiro ou falso");
  if (!Array.isArray(modelo.disciplinas) || !modelo.disciplinas.length) return [...problemas, "modelo sem disciplinas"];
  const nomes = new Set();
  for (const d of modelo.disciplinas) {
    if (typeof d.nome !== "string" || !d.nome || nomes.has(d.nome)) problemas.push(`disciplina sem nome ou repetida (${d.nome})`);
    nomes.add(d.nome);
    if (!(d.questoesNaProva > 0) || !(d.peso > 0)) problemas.push(`disciplina com questões ou peso inválidos (${d.nome})`);
    if (!Array.isArray(d.assuntos) || !d.assuntos.length) problemas.push(`disciplina sem assuntos (${d.nome})`);
    const itens = new Set();
    for (const a of d.assuntos || []) {
      if (typeof a.item !== "string" || !a.item || typeof a.nome !== "string" || !a.nome) problemas.push(`assunto sem item ou sem nome em ${d.nome}`);
      else if (itens.has(a.item)) problemas.push(`item repetido em ${d.nome} (${a.item})`);
      itens.add(a.item);
    }
  }
  return problemas;
}

// Cria o concurso, as disciplinas e os assuntos a partir de um edital modelo (arquivo da pasta editais).
// Os ids são estáveis a partir do id do modelo (ou de idBase, para criar o mesmo modelo mais de uma vez),
// então o mesmo modelo criado em dois aparelhos se funde no mesmo concurso em vez de duplicar.
export function criarConcursoDoModelo(diario, modelo, { agora, idBase = modelo.id, dataProva = modelo.dataProva ?? null, tetoRevisoesDia = null, metaQuestoesDia = null }) {
  const invalidos = validarModelo(modelo);
  if (invalidos.length) throw new Error("O edital modelo não passou na validação: " + invalidos[0]);
  const d = structuredClone(diario);
  if (d.concursos.some((c) => c.id === idBase)) throw new Error("Já existe um concurso com este id. Use outro idBase para criar de novo.");
  const base = (id, campos) => ({ id, criadoEm: agora, atualizadoEm: agora, apagadoEm: null, ...campos });
  d.concursos.push(base(idBase, {
    nome: modelo.nome, banca: modelo.banca, dataProva, tipoQuestao: modelo.tipoQuestao,
    erradaAnulaCerta: modelo.erradaAnulaCerta, metaQuestoesDia, tetoRevisoesDia, modeloId: modelo.id,
  }));
  modelo.disciplinas.forEach((disc, i) => {
    const did = `${idBase}/d${i + 1}`;
    d.disciplinas.push(base(did, {
      concursoId: idBase, nome: disc.nome, grupo: disc.grupo || "", questoesNaProva: disc.questoesNaProva, peso: disc.peso ?? 1,
      ...(disc.questoesEstimadas ? { questoesEstimadas: true } : {}),
    }));
    disc.assuntos.forEach((a, j) => {
      d.assuntos.push(base(`${did}/${a.item}`, { disciplinaId: did, nome: a.nome, item: a.item, grupo: a.grupo || "", ordem: j + 1 }));
    });
  });
  return d;
}

const COLECOES_EDITAVEIS = ["concursos", "disciplinas", "assuntos", "pontos", "tentativas", "sessoes", "simulados"];

// Acrescenta uma entidade nova ao diário.
export function criarEntidade(diario, colecao, nova) {
  if (!COLECOES_EDITAVEIS.includes(colecao)) throw new Error(`Não existe a lista ${colecao}.`);
  if (diario[colecao].some((e) => e.id === nova.id)) throw new Error(`Já existe ${colecao.slice(0, -1)} com o id ${nova.id}.`);
  const d = structuredClone(diario);
  d[colecao].push(structuredClone(nova));
  return d;
}

// Muda campos de uma entidade viva e marca o momento da mudança, que é o que decide a fusão entre aparelhos.
// O id e as datas de criação e exclusão não mudam por aqui.
export function atualizarEntidade(diario, colecao, id, mudancas, agora) {
  const d = structuredClone(diario);
  const e = achar(d, colecao, id);
  const { id: _id, criadoEm: _c, atualizadoEm: _a, apagadoEm: _x, ...permitidas } = mudancas;
  Object.assign(e, permitidas, { atualizadoEm: agora });
  return d;
}

// Apaga uma entidade. Ela fica só com o id e as datas, e a exclusão vale em todos os aparelhos.
// Apagar um assunto ou um ponto não apaga o que está dentro dele: a interface decide o que fazer com as tentativas.
export function apagarNoDiario(diario, colecao, id, agora) {
  const d = structuredClone(diario);
  const e = achar(d, colecao, id);
  d[colecao][d[colecao].indexOf(e)] = apagarEntidade(e, agora);
  return d;
}
