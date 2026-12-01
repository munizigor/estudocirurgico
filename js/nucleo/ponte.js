// Ponte entre o formato de registros da versão 1, que a página atual ainda usa, e o diário do esquema 2.
// Ela existe só enquanto a página não é refeita na etapa de experiência do usuário.
// A página continua lendo e gravando "registros"; por baixo, tudo é guardado como tentativas, pontos e assuntos.

import { normalizarNome, vivo, resolverPonto, apagarEntidade } from "./modelo.js";
import { idDoPontoV1, ID_CONCURSO_V1, ID_DISCIPLINA_A_CLASSIFICAR, ID_ASSUNTO_A_CLASSIFICAR } from "./migracao.js";
import { PARAMETROS } from "./parametros.js";

// A página só enxerga a tentativa individual feita com questão e fora de sessão ou simulado.
export function ehRegistroDaPagina(t) {
  return t.modo !== "memoria" && !t.sessaoId && !t.simuladoId;
}

export function registrosDoDiario(diario) {
  const porId = new Map(diario.pontos.map((p) => [p.id, p]));
  const saida = [];
  for (const t of diario.tentativas) {
    if (!vivo(t) || !ehRegistroDaPagina(t)) continue;
    const ponto = resolverPonto(porId, t.pontoId);
    if (!ponto || !vivo(ponto)) continue;
    const r = {
      id: t.id, criado: t.criadoEm, data: t.data, questao: t.referencia || "", ponto: ponto.nome,
      marquei: t.marquei, gabarito: t.gabarito, certeza: t.certeza, causa: t.causa || "", mudanca: t.mudanca || "",
    };
    if (t.exemplo) r.exemplo = true;
    saida.push(r);
  }
  return saida.sort((a, b) => a.criado - b.criado || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

const porCriacao = (a, b) => a.criadoEm - b.criadoEm || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

// Aplica ao diário anterior o que a página mostra agora. Devolve um diário novo, sem alterar o anterior.
// Só mexe no que mudou: o registro igual ao que já estava guardado mantém o seu atualizadoEm.
export function diarioDosRegistros(registros, anterior, agora) {
  const d = structuredClone(anterior);
  const visiveis = new Set(registrosDoDiario(anterior).map((r) => r.id));
  const naPagina = new Set(registros.map((r) => r.id));
  const soExemplo = registros.length > 0 && registros.every((r) => r.exemplo);

  const pontosPorId = new Map(d.pontos.map((p) => [p.id, p]));
  const pontosPorNome = new Map();
  for (const p of d.pontos.filter((x) => vivo(x) && !x.fundidoEm).sort(porCriacao)) {
    const k = normalizarNome(p.nome);
    if (!pontosPorNome.has(k)) pontosPorNome.set(k, p);
  }
  const tentativasPorId = new Map(d.tentativas.map((t) => [t.id, t]));

  const garantir = (colecao, id, campos) => {
    const existente = d[colecao].find((e) => e.id === id);
    if (existente) return;
    d[colecao].push({ id, criadoEm: 0, atualizadoEm: 0, apagadoEm: null, ...campos });
  };
  const garantirTrio = () => {
    garantir("concursos", ID_CONCURSO_V1, {
      nome: "Meu concurso", banca: "", dataProva: null, tipoQuestao: "", erradaAnulaCerta: false,
      metaQuestoesDia: null, tetoRevisoesDia: PARAMETROS.tetoRevisoesDia, provisorio: true,
    });
    garantir("disciplinas", ID_DISCIPLINA_A_CLASSIFICAR, { concursoId: ID_CONCURSO_V1, nome: "A classificar", questoesNaProva: null, peso: null, provisorio: true });
    garantir("assuntos", ID_ASSUNTO_A_CLASSIFICAR, { disciplinaId: ID_DISCIPLINA_A_CLASSIFICAR, nome: "A classificar", ordem: 0, provisorio: true });
  };

  for (const r of registros) {
    const chave = normalizarNome(r.ponto);
    if (!chave) continue;
    let ponto = pontosPorNome.get(chave);
    if (!ponto) {
      garantirTrio();
      let id = idDoPontoV1(r.ponto);
      if (pontosPorId.has(id)) id += "-" + agora.toString(36);
      ponto = { id, criadoEm: Number(r.criado) || agora, atualizadoEm: agora, apagadoEm: null, assuntoId: ID_ASSUNTO_A_CLASSIFICAR, nome: String(r.ponto).trim(), teoriaRevistaEm: null };
      d.pontos.push(ponto);
      pontosPorId.set(id, ponto);
      pontosPorNome.set(chave, ponto);
    }

    const campos = {
      data: r.data, referencia: String(r.questao || "").trim(), pontoId: ponto.id,
      marquei: String(r.marquei || ""), gabarito: String(r.gabarito || ""),
      certeza: r.certeza === "certeza" ? "certeza" : "duvida", causa: r.causa || "", mudanca: r.mudanca || "",
    };
    const existente = tentativasPorId.get(r.id);
    if (!existente || !vivo(existente)) {
      const t = {
        id: r.id, criadoEm: Number(r.criado) || agora, atualizadoEm: agora, apagadoEm: null, ...campos,
        banca: "", tempoSegundos: null, origem: "estudo", modo: "questao", sessaoId: null, simuladoId: null,
      };
      if (r.exemplo) t.exemplo = true;
      if (existente) d.tentativas[d.tentativas.indexOf(existente)] = t;
      else d.tentativas.push(t);
      tentativasPorId.set(t.id, t);
      continue;
    }
    // Compara com o ponto de destino da fusão, para a tentativa de um ponto fundido não parecer editada.
    const atual = resolverPonto(pontosPorId, existente.pontoId);
    const mudou = Object.keys(campos).some((k) => (k === "pontoId" ? (atual ? atual.id : existente.pontoId) : existente[k]) !== campos[k])
      || (existente.exemplo === true) !== (r.exemplo === true);
    if (mudou) {
      Object.assign(existente, campos, { atualizadoEm: agora });
      if (r.exemplo) existente.exemplo = true;
      else delete existente.exemplo;
    }
  }

  // O que sumiu da página foi apagado. O exemplo nunca foi do aluno e some de vez, sem deixar marca de exclusão.
  d.tentativas = d.tentativas.flatMap((t) => {
    if (!vivo(t) || !visiveis.has(t.id) || naPagina.has(t.id)) return [t];
    return t.exemplo ? [] : [apagarEntidade(t, agora)];
  });

  // Sem nenhum registro de exemplo na página, nada de exemplo sobra: some de vez, sem marca de exclusão.
  if (!registros.some((r) => r.exemplo)) {
    for (const c of Object.keys(d)) if (Array.isArray(d[c])) d[c] = d[c].filter((e) => !e.exemplo);
  }

  // O ponto é de exemplo quando todas as suas tentativas são de exemplo. O ponto de exemplo sem tentativa some.
  const vivas = new Map();
  for (const t of d.tentativas) {
    if (!vivo(t)) continue;
    const item = vivas.get(t.pontoId) || { total: 0, exemplos: 0 };
    item.total++;
    if (t.exemplo) item.exemplos++;
    vivas.set(t.pontoId, item);
  }
  d.pontos = d.pontos.filter((p) => !(p.exemplo && !vivas.has(p.id)));
  for (const p of d.pontos) {
    if (!vivo(p)) continue;
    const item = vivas.get(p.id);
    const deveSer = !!item && item.exemplos === item.total;
    if ((p.exemplo === true) !== deveSer && item) {
      if (deveSer) p.exemplo = true;
      else delete p.exemplo;
      p.atualizadoEm = agora;
    }
  }

  // O concurso, a disciplina e o assunto provisórios acompanham: de exemplo só enquanto não há registro do aluno.
  for (const c of ["concursos", "disciplinas", "assuntos"]) {
    for (const e of d[c]) {
      if (!vivo(e) || !e.provisorio) continue;
      if ((e.exemplo === true) !== soExemplo) {
        if (soExemplo) e.exemplo = true;
        else delete e.exemplo;
        e.atualizadoEm = agora;
      }
    }
  }
  return d;
}
