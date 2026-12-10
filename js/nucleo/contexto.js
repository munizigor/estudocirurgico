// Contexto de cálculo: tudo o que a fila, os indicadores e a leitura da semana precisam saber do diário,
// montado uma vez só. Ele não é guardado em lugar nenhum e é refeito a cada cálculo.

import { PARAMETROS } from "./parametros.js";
import { numeroDoDia } from "./datas.js";
import { vivo, leitura } from "./modelo.js";
import { calcularPontoNasColunas } from "./agenda.js";
import { montarColunas, NOME_DO_CODIGO, SESSAO } from "./colunas.js";

const porCriacao = (a, b) => a.criadoEm - b.criadoEm || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

// O concurso do cálculo: o pedido, se existir, senão o primeiro concurso do aluno, senão o provisório da migração.
export function escolherConcurso(diario, concursoId) {
  const vivos = diario.concursos.filter(vivo);
  return vivos.find((c) => c.id === concursoId)
    || vivos.filter((c) => !c.provisorio).sort(porCriacao)[0]
    || vivos.sort(porCriacao)[0]
    || null;
}

const positivo = (v) => (Number(v) > 0 ? Number(v) : 1);

// Peso relativo da disciplina: questões na prova vezes peso, dividido pela soma desse produto no concurso.
// Campo em branco vale 1. A disciplina provisória (pontos a classificar) usa o peso médio das disciplinas do concurso.
export function pesosRelativos(disciplinas) {
  const reais = disciplinas.filter((d) => !d.provisorio);
  const bruto = (d) => positivo(d.questoesNaProva) * positivo(d.peso);
  const soma = reais.reduce((s, d) => s + bruto(d), 0);
  const pesos = new Map();
  for (const d of reais) pesos.set(d.id, soma ? bruto(d) / soma : 1 / reais.length);
  const medio = reais.length ? 1 / reais.length : 1;
  for (const d of disciplinas) if (d.provisorio) pesos.set(d.id, medio);
  return pesos;
}

export function criarContexto(diario, hoje, { concursoId = null, parametros = PARAMETROS } = {}) {
  const concurso = escolherConcurso(diario, concursoId);
  const pertence = (d) => !concurso || d.concursoId === concurso.id || d.provisorio === true;

  const disciplinas = new Map();
  for (const d of diario.disciplinas) if (vivo(d) && pertence(d)) disciplinas.set(d.id, d);
  const pesos = pesosRelativos([...disciplinas.values()]);
  const assuntos = new Map();
  for (const a of diario.assuntos) if (vivo(a) && disciplinas.has(a.disciplinaId)) assuntos.set(a.id, a);

  // Contas de dia com cache, porque a mesma data aparece em milhares de registros.
  const cacheDias = new Map();
  const n = (iso) => {
    let v = cacheDias.get(iso);
    if (v === undefined) {
      v = numeroDoDia(iso);
      cacheDias.set(iso, v);
    }
    return v;
  };
  const hojeN = n(hoje);

  // Para cada sessão em lote, quantas das tentativas ligadas a ela não foram ac e de que tipo.
  const detalhadas = new Map();
  const pontos = [];
  const { pontos: destinos, inicio, C } = montarColunas(diario);
  for (let k = 0; k < destinos.length; k++) {
    const a = inicio[k];
    const b = inicio[k + 1];
    if (a === b) continue;
    const ponto = destinos[k];
    const assunto = assuntos.get(ponto.assuntoId);
    if (!assunto) continue; // ponto de outro concurso
    const calculado = calcularPontoNasColunas(ponto, C, a, b, hoje, parametros, concurso ? concurso.dataProva : null);
    calculado.disciplinaId = assunto.disciplinaId;
    calculado.pesoRelativo = pesos.get(assunto.disciplinaId) ?? 1;
    pontos.push(calculado);
    for (let i = a; i < b; i++) {
      if (!(C.flags[i] & SESSAO) || C.cod[i] === 0) continue;
      const sid = C.obj[i].sessaoId;
      let l = detalhadas.get(sid);
      if (!l) detalhadas.set(sid, (l = { ad: 0, ec: 0, ed: 0, total: 0 }));
      l[NOME_DO_CODIGO[C.cod[i]]]++;
      l.total++;
    }
  }

  // A ordem dos pontos não depende de como estão guardados: é pelo id.
  pontos.sort((x, y) => (x.pontoId < y.pontoId ? -1 : x.pontoId > y.pontoId ? 1 : 0));

  const sessoes = [];
  for (const s of diario.sessoes) {
    if (!vivo(s) || !disciplinas.has(s.disciplinaId)) continue;
    sessoes.push({ s, n: n(s.data), disciplinaId: s.disciplinaId, assuntoId: s.assuntoId && assuntos.has(s.assuntoId) ? s.assuntoId : null, exemplo: s.exemplo === true });
  }
  const simulados = diario.simulados.filter((x) => vivo(x) && (!concurso || !x.concursoId || x.concursoId === concurso.id));

  return { diario, hoje, hojeN, n, parametros, concurso, disciplinas, assuntos, pesos, pontos, colunas: C, detalhadas, sessoes, simulados };
}

// Quantas questões de uma sessão ainda faltam detalhar, e se os números fecham.
// Faltam detalhar: (total - acertos com certeza) menos as tentativas ligadas à sessão que não foram ac.
export function situacaoDaSessao(sessao, ligadas) {
  const aDetalhar = sessao.total - sessao.acertosCerteza;
  const detalhadas = typeof ligadas === "number" ? ligadas : ligadas.filter((c) => c !== "ac").length;
  return {
    faltamDetalhar: Math.max(0, aDetalhar - detalhadas),
    incompleta: aDetalhar - detalhadas > 0,
    // Mais tentativas detalhadas do que a diferença entre o total e os acertos com certeza: os números da sessão não fecham.
    inconsistente: detalhadas > aDetalhar,
  };
}

// Mapa sessaoId -> leituras das tentativas vivas ligadas a ela.
export function leiturasPorSessao(diario) {
  const mapa = new Map();
  for (const t of diario.tentativas) {
    if (!vivo(t) || !t.sessaoId) continue;
    let lista = mapa.get(t.sessaoId);
    if (!lista) mapa.set(t.sessaoId, (lista = []));
    lista.push(leitura(t));
  }
  return mapa;
}
