// Regras de registro (seção 5 do documento de requisitos): validação do que o aluno informa,
// avisos que não bloqueiam e a situação de uma sessão em lote.

import { dataValida } from "./datas.js";
import { CAUSAS, ORIGENS, vivo, leitura, normalizarNome, resolverPonto, compararTentativas } from "./modelo.js";
import { leiturasPorSessao, situacaoDaSessao } from "./contexto.js";

// Situação de uma sessão: quantas questões faltam detalhar, se está incompleta e se os números fecham.
export function resumoSessao(diario, sessaoId) {
  const sessao = diario.sessoes.find((s) => s.id === sessaoId && vivo(s));
  if (!sessao) return null;
  return situacaoDaSessao(sessao, leiturasPorSessao(diario).get(sessaoId) || []);
}

const texto = (v) => typeof v === "string" && v.trim().length > 0;

// Confere uma tentativa antes de guardar. Devolve a lista de problemas, vazia quando está tudo certo.
// A causa é obrigatória quando a leitura não é ac. A referência da questão e a mudança no material podem ficar em branco.
export function validarNovaTentativa(t) {
  const problemas = [];
  if (!dataValida(t.data)) problemas.push({ campo: "data", motivo: "obrigatorio" });
  if (!texto(t.pontoId)) problemas.push({ campo: "pontoId", motivo: "obrigatorio" });
  if (t.certeza !== "certeza" && t.certeza !== "duvida") problemas.push({ campo: "certeza", motivo: "obrigatorio" });
  if (!ORIGENS.includes(t.origem)) problemas.push({ campo: "origem", motivo: "invalido" });
  if (t.modo === "memoria") {
    if (typeof t.acertou !== "boolean") problemas.push({ campo: "acertou", motivo: "obrigatorio" });
  } else {
    if (!texto(t.marquei)) problemas.push({ campo: "marquei", motivo: "obrigatorio" });
    if (!texto(t.gabarito)) problemas.push({ campo: "gabarito", motivo: "obrigatorio" });
  }
  const resultavaEmAcerto = t.modo === "memoria" ? t.acertou === true : t.marquei === t.gabarito;
  const ehAc = resultavaEmAcerto && t.certeza === "certeza";
  if (!ehAc && t.certeza && !Object.hasOwn(CAUSAS, t.causa)) problemas.push({ campo: "causa", motivo: "obrigatorio" });
  if (t.tempoSegundos != null && !(Number.isFinite(t.tempoSegundos) && t.tempoSegundos >= 0)) problemas.push({ campo: "tempoSegundos", motivo: "invalido" });
  return problemas;
}

// Confere uma sessão em lote: o total é pelo menos 1, e os acertos com certeza ficam entre zero e o total.
export function validarNovaSessao(s) {
  const problemas = [];
  if (!dataValida(s.data)) problemas.push({ campo: "data", motivo: "obrigatorio" });
  if (!texto(s.disciplinaId)) problemas.push({ campo: "disciplinaId", motivo: "obrigatorio" });
  if (!Number.isInteger(s.total) || s.total < 1) problemas.push({ campo: "total", motivo: "invalido" });
  else if (!Number.isInteger(s.acertosCerteza) || s.acertosCerteza < 0 || s.acertosCerteza > s.total) problemas.push({ campo: "acertosCerteza", motivo: "invalido" });
  if (s.tipo !== "estudo" && s.tipo !== "medicao") problemas.push({ campo: "tipo", motivo: "invalido" });
  return problemas;
}

// Avisos que não bloqueiam o registro de uma tentativa de revisão (ou de qualquer tentativa em ponto já conhecido).
// "questao-repetida": a referência já foi usada no mesmo ponto. O método pede uma questão diferente.
// "mesmo-dia": a tentativa tem a mesma data da anterior do ponto. O método pede outro dia.
export function avisosDaTentativa(diario, nova) {
  const avisos = [];
  const porId = new Map(diario.pontos.map((p) => [p.id, p]));
  const alvo = resolverPonto(porId, nova.pontoId);
  if (!alvo || nova.origem !== "revisao") return avisos;
  const anteriores = diario.tentativas
    .filter((t) => vivo(t) && t.id !== nova.id && (resolverPonto(porId, t.pontoId) || {}).id === alvo.id)
    .sort(compararTentativas);
  const ref = normalizarNome(nova.referencia);
  if (nova.modo !== "memoria" && ref && anteriores.some((t) => normalizarNome(t.referencia) === ref)) avisos.push({ tipo: "questao-repetida" });
  const ultima = anteriores.filter((t) => t.data <= nova.data).pop();
  if (ultima && ultima.data === nova.data) avisos.push({ tipo: "mesmo-dia", tentativaAnteriorId: ultima.id });
  return avisos;
}

// Cria uma tentativa com todos os campos do esquema. O id e o momento vêm de fora, porque a lógica não lê o relógio.
export function novaTentativa(dados, { id, agora }) {
  return {
    id, criadoEm: agora, atualizadoEm: agora, apagadoEm: null,
    data: dados.data, pontoId: dados.pontoId, referencia: dados.referencia || "", banca: dados.banca || "",
    modo: dados.modo || "questao",
    marquei: dados.marquei ?? "", gabarito: dados.gabarito ?? "", acertou: dados.acertou,
    certeza: dados.certeza, causa: dados.causa || "", mudanca: dados.mudanca || "",
    tempoSegundos: dados.tempoSegundos ?? null, origem: dados.origem || "estudo",
    sessaoId: dados.sessaoId ?? null, simuladoId: dados.simuladoId ?? null,
  };
}

export function novaSessao(dados, { id, agora }) {
  return {
    id, criadoEm: agora, atualizadoEm: agora, apagadoEm: null,
    data: dados.data, disciplinaId: dados.disciplinaId, assuntoId: dados.assuntoId ?? null,
    total: dados.total, acertosCerteza: dados.acertosCerteza, tempoMinutos: dados.tempoMinutos ?? null, tipo: dados.tipo || "estudo",
  };
}

export { leitura };
