// Migração dos diários da versão 1 para o esquema 2 (seção 11 do documento de requisitos).
// A migração não usa o relógio nem sorteia ids. O mesmo diário da versão 1 dá sempre o mesmo resultado,
// em qualquer aparelho, e por isso rodar duas vezes ou migrar em dois aparelhos não duplica nada.

import { dataValida } from "./datas.js";
import { PARAMETROS } from "./parametros.js";
import { diarioVazio, normalizarNome, vivo } from "./modelo.js";

export const ID_CONCURSO_V1 = "v1-concurso";
export const ID_DISCIPLINA_A_CLASSIFICAR = "v1-disciplina-a-classificar";
export const ID_ASSUNTO_A_CLASSIFICAR = "v1-assunto-a-classificar";

// Resumo curto e estável do texto, para formar o id do ponto migrado.
function resumo(s) {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 + c, 0x85ebca6b) >>> 0;
  }
  return h1.toString(36) + h2.toString(36) + s.length.toString(36);
}

export function idDoPontoV1(textoDoPonto) {
  return "v1-ponto-" + resumo(normalizarNome(textoDoPonto));
}

function base(id, momento, campos) {
  return { id, criadoEm: momento, atualizadoEm: momento, apagadoEm: null, ...campos };
}

// Diz se o conteúdo tem a forma de um diário ou de uma cópia da versão 1.
export function ehFormatoV1(o) {
  if (Array.isArray(o)) return true;
  return !!o && typeof o === "object" && Array.isArray(o.registros) && o.esquema === undefined;
}

// Converte o estado da versão 1 (ou a lista de registros de uma cópia antiga) num diário do esquema 2.
// Os registros sem id, sem data válida ou sem ponto são deixados de fora, como a versão 1 já fazia ao importar.
export function migrarV1(estadoV1) {
  const registros = (Array.isArray(estadoV1) ? estadoV1 : (estadoV1 && estadoV1.registros) || [])
    .filter((r) => r && typeof r.id === "string" && r.id && dataValida(r.data) && normalizarNome(r.ponto));
  const diario = diarioVazio();
  if (!registros.length) return diario;

  // O nome exibido do ponto é o do primeiro registro, na ordem da versão 1 (data e depois criação).
  const ordenados = registros.slice().sort((a, b) =>
    a.data < b.data ? -1 : a.data > b.data ? 1 : (a.criado || 0) - (b.criado || 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  const pontos = new Map();
  for (const r of ordenados) {
    const chave = normalizarNome(r.ponto);
    const momento = Number(r.criado) || 0;
    let p = pontos.get(chave);
    if (!p) {
      p = base(idDoPontoV1(r.ponto), momento, { assuntoId: ID_ASSUNTO_A_CLASSIFICAR, nome: String(r.ponto).trim(), teoriaRevistaEm: null, exemplo: true });
      pontos.set(chave, p);
    }
    if (momento < p.criadoEm) p.criadoEm = p.atualizadoEm = momento;
    if (!r.exemplo) delete p.exemplo;

    const t = base(r.id, momento, {
      data: r.data,
      pontoId: p.id,
      referencia: String(r.questao || "").trim(),
      banca: "",
      marquei: String(r.marquei || ""),
      gabarito: String(r.gabarito || ""),
      certeza: r.certeza === "certeza" ? "certeza" : "duvida",
      causa: String(r.causa || ""),
      mudanca: String(r.mudanca || ""),
      tempoSegundos: null,
      origem: "estudo",
      modo: "questao",
      sessaoId: null,
      simuladoId: null,
    });
    if (r.exemplo) t.exemplo = true;
    diario.tentativas.push(t);
  }

  const soExemplo = registros.every((r) => r.exemplo);
  const marca = soExemplo ? { exemplo: true } : {};
  diario.concursos.push(base(ID_CONCURSO_V1, 0, {
    nome: "Meu concurso", banca: "", dataProva: null, tipoQuestao: "", erradaAnulaCerta: false,
    metaQuestoesDia: null, tetoRevisoesDia: PARAMETROS.tetoRevisoesDia, provisorio: true, ...marca,
  }));
  diario.disciplinas.push(base(ID_DISCIPLINA_A_CLASSIFICAR, 0, {
    concursoId: ID_CONCURSO_V1, nome: "A classificar", questoesNaProva: null, peso: null, provisorio: true, ...marca,
  }));
  diario.assuntos.push(base(ID_ASSUNTO_A_CLASSIFICAR, 0, {
    disciplinaId: ID_DISCIPLINA_A_CLASSIFICAR, nome: "A classificar", ordem: 0, provisorio: true, ...marca,
  }));
  diario.pontos = [...pontos.values()];
  return diario;
}

// Pontos que ainda estão no assunto provisório, para a interface pedir a classificação ao aluno.
// Cada um vem com a disciplina sugerida, quando o começo do nome do ponto coincide com o nome de uma disciplina.
export function pontosAClassificar(diario) {
  const provisorios = new Set(diario.assuntos.filter((a) => vivo(a) && a.provisorio).map((a) => a.id));
  const disciplinas = diario.disciplinas.filter((d) => vivo(d) && !d.provisorio);
  return diario.pontos
    .filter((p) => vivo(p) && !p.fundidoEm && provisorios.has(p.assuntoId))
    .map((p) => ({ pontoId: p.id, nome: p.nome, disciplinaSugeridaId: sugerirDisciplina(p.nome, disciplinas) }))
    // Por nome, e depois por id, para a lista não mudar de ordem conforme a forma de guardar.
    .sort((x, y) => {
      const a = normalizarNome(x.nome);
      const b = normalizarNome(y.nome);
      return a < b ? -1 : a > b ? 1 : x.pontoId < y.pontoId ? -1 : x.pontoId > y.pontoId ? 1 : 0;
    });
}

// Devolve o id da disciplina cujo nome começa o texto do ponto, ou null. Entre duas, vale a de nome mais longo.
// "Noções de" no começo do nome da disciplina é ignorado, porque o aluno não costuma escrever isso no ponto.
export function sugerirDisciplina(nomeDoPonto, disciplinas) {
  const alvo = normalizarNome(nomeDoPonto);
  let melhor = null;
  let tamanho = 0;
  for (const d of disciplinas) {
    const nome = normalizarNome(d.nome);
    for (const candidato of [nome, nome.replace(/^nocoes de /, ""), nome.replace(/^nocoes de (direito )?/, "")]) {
      if (candidato.length >= 4 && candidato.length > tamanho && alvo.startsWith(candidato)) {
        melhor = d.id;
        tamanho = candidato.length;
      }
    }
  }
  return melhor;
}
