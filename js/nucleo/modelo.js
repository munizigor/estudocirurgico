// Modelo de dados do esquema 2 (seção 4 do documento de requisitos).
// O diário é um objeto com uma lista por entidade. Toda entidade tem id, criadoEm, atualizadoEm e apagadoEm.

import { dataValida } from "./datas.js";

export const ESQUEMA = 2;

export const COLECOES = Object.freeze(["concursos", "disciplinas", "assuntos", "pontos", "tentativas", "sessoes", "simulados"]);

export const FAMILIAS = Object.freeze({
  conteudo: "Faltou conteúdo",
  memoria: "A memória falhou",
  leitura: "A leitura falhou",
});

// As seis causas do curso, com a família de cada uma (seção 9).
export const CAUSAS = Object.freeze({
  "Não sabia": "conteudo",
  "Esqueci": "memoria",
  "Confundi": "memoria",
  "Interpretei mal": "leitura",
  "Pegadinha": "leitura",
  "Desatenção": "leitura",
});

export const ORIGENS = Object.freeze(["estudo", "revisao", "simulado"]);
export const MODOS = Object.freeze(["questao", "memoria"]);

export function diarioVazio() {
  const d = { esquema: ESQUEMA };
  for (const c of COLECOES) d[c] = [];
  return d;
}

// Tira acentos, maiúsculas e espaços repetidos. É a mesma normalização da versão 1.
export function normalizarNome(s) {
  return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

export function vivo(e) {
  return !e.apagadoEm;
}

// Classifica a tentativa: ac, ad, ed ou ec.
// A tentativa de memória não tem alternativa marcada nem gabarito, só o resultado declarado pelo aluno.
export function leitura(t) {
  const acertou = t.modo === "memoria" ? t.acertou === true : t.marquei === t.gabarito;
  const certeza = t.certeza === "certeza";
  return acertou ? (certeza ? "ac" : "ad") : (certeza ? "ec" : "ed");
}

export function ehErro(codigo) {
  return codigo === "ec" || codigo === "ed";
}

// Ordem das tentativas dentro de um ponto: pela data, depois pelo momento do registro.
export function compararTentativas(a, b) {
  if (a.data !== b.data) return a.data < b.data ? -1 : 1;
  if (a.criadoEm !== b.criadoEm) return a.criadoEm - b.criadoEm;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

const texto = (v) => typeof v === "string" && v.length > 0;
const numero = (v) => typeof v === "number" && Number.isFinite(v);
const inteiroNaoNegativo = (v) => Number.isInteger(v) && v >= 0;

// O que cada entidade precisa ter para ser aceita numa cópia. Devolve o problema encontrado ou null.
const REGRAS = {
  concursos: (e) => (texto(e.nome) ? null : "concurso sem nome"),
  disciplinas: (e) => (texto(e.concursoId) && texto(e.nome) ? null : "disciplina sem concurso ou sem nome"),
  assuntos: (e) => (texto(e.disciplinaId) && texto(e.nome) ? null : "assunto sem disciplina ou sem nome"),
  pontos: (e) => (texto(e.assuntoId) && texto(e.nome) ? null : "ponto sem assunto ou sem nome"),
  tentativas: (e) => {
    if (!dataValida(e.data)) return "tentativa sem data válida";
    if (!texto(e.pontoId)) return "tentativa sem ponto";
    if (e.certeza !== "certeza" && e.certeza !== "duvida") return "tentativa sem certeza declarada";
    if (e.modo === "memoria") return typeof e.acertou === "boolean" ? null : "tentativa de memória sem resultado";
    return texto(e.marquei) && texto(e.gabarito) ? null : "tentativa sem resposta ou sem gabarito";
  },
  sessoes: (e) => {
    if (!dataValida(e.data)) return "sessão sem data válida";
    if (!texto(e.disciplinaId)) return "sessão sem disciplina";
    if (!Number.isInteger(e.total) || e.total < 1) return "sessão com total inválido";
    return inteiroNaoNegativo(e.acertosCerteza) && e.acertosCerteza <= e.total ? null : "sessão com acertos fora do total";
  },
  simulados: (e) => (dataValida(e.data) ? null : "simulado sem data válida"),
};

// Confere uma entidade avulsa antes de guardá-la. Devolve o problema encontrado em texto, ou null.
// Um registro apagado guarda só o id e as datas, e por isso não passa pelas regras de conteúdo.
export function validarEntidade(colecao, e) {
  if (!Object.hasOwn(REGRAS, colecao)) return `lista desconhecida (${colecao})`;
  return problemaDaEntidade(colecao, e);
}

function problemaDaEntidade(colecao, e) {
  if (!e || typeof e !== "object") return "registro que não é um objeto";
  if (!texto(e.id)) return "registro sem id";
  if (!numero(e.criadoEm) || !numero(e.atualizadoEm)) return "registro sem as datas de criação e de atualização";
  if (e.apagadoEm != null) return numero(e.apagadoEm) ? null : "registro com data de exclusão inválida";
  return REGRAS[colecao](e);
}

// Confere o diário inteiro. Devolve a lista de problemas, que fica vazia quando está tudo certo.
export function validarDiario(d) {
  const problemas = [];
  if (!d || typeof d !== "object") return ["o conteúdo não é um diário"];
  for (const c of COLECOES) {
    if (!Array.isArray(d[c])) {
      problemas.push(`falta a lista de ${c}`);
      continue;
    }
    const ids = new Set();
    for (const e of d[c]) {
      const p = problemaDaEntidade(c, e);
      if (p) problemas.push(`${c}: ${p}`);
      else if (ids.has(e.id)) problemas.push(`${c}: id repetido (${e.id})`);
      else ids.add(e.id);
      if (problemas.length >= 20) return problemas;
    }
  }
  return problemas;
}

// Registro apagado: guarda só o id e as datas, porque quem apaga espera que o texto suma.
export function apagarEntidade(e, agora) {
  return { id: e.id, criadoEm: e.criadoEm, atualizadoEm: agora, apagadoEm: agora };
}

// Segue as fusões de pontos até o ponto de destino. Um ponto fundido guarda o destino em fundidoEm.
export function resolverPonto(porId, id) {
  let atual = porId.get(id);
  for (let i = 0; atual && atual.fundidoEm && i < 50; i++) atual = porId.get(atual.fundidoEm);
  return atual || null;
}
