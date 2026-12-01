// Indicadores da seção 8 do documento de requisitos. A interface só exibe.
//
// Convenções:
// - Todo percentual vem como { valor, numerador, questoes, amostraPequena, incompleto }. O valor é null quando não há questões.
// - A semana vai de segunda a domingo. Todo indicador semanal traz "atual" e "anterior". A semana de referência é a última
//   fechada, e no domingo é a semana corrente.
// - Registros de exemplo nunca entram.
// - Questão feita é a soma dos totais das sessões com as tentativas individuais sem sessão e sem simulado. A tentativa de memória
//   não conta. O simulado entra no acerto total e na tendência, pelas questões respondidas (acertos mais erros), e não no resto.
//
// Para caber no tempo de um celular, nada aqui cria um objeto por tentativa: os totais são acumulados direto, numa varredura só.

import { dataDoNumero } from "./datas.js";
import { CAUSAS } from "./modelo.js";
import { criarContexto, situacaoDaSessao } from "./contexto.js";

const semanaDe = (n) => Math.floor((n + 3) / 7); // a semana começa na segunda-feira
const inicioDaSemanaN = (w) => w * 7 - 3;
const NOMES_DAS_CAUSAS = Object.keys(CAUSAS);
const INDICE_DA_CAUSA = Object.fromEntries(NOMES_DAS_CAUSAS.map((c, i) => [c, i]));

export function referenciaSemanal(hojeN, modo = "auto") {
  const diaDaSemana = (((hojeN + 3) % 7) + 7) % 7; // 0 segunda ... 6 domingo
  const corrente = semanaDe(hojeN);
  const atual = modo === "corrente" || (modo === "auto" && diaDaSemana === 6) ? corrente : corrente - 1;
  return {
    atual, anterior: atual - 1, corrente, diaDaSemana,
    inicio: dataDoNumero(inicioDaSemanaN(atual)), fim: dataDoNumero(inicioDaSemanaN(atual) + 6),
    anteriorInicio: dataDoNumero(inicioDaSemanaN(atual - 1)), anteriorFim: dataDoNumero(inicioDaSemanaN(atual - 1) + 6),
    fechada: atual < corrente || diaDaSemana === 6,
  };
}

function pct(numerador, questoes, incompleto = false, minimo = 10) {
  return { valor: questoes > 0 ? numerador / questoes : null, numerador, questoes, amostraPequena: questoes < minimo, incompleto };
}

const acumulador = () => ({ total: 0, ac: 0, ad: 0, ec: 0, ed: 0, sim: 0, simAc: 0, incompleto: false });
function somar(a, total, ac, ad, ec, ed, sim, simAc, incompleto) {
  a.total += total; a.ac += ac; a.ad += ad; a.ec += ec; a.ed += ed; a.sim += sim; a.simAc += simAc;
  if (incompleto) a.incompleto = true;
}
function pegar(mapa, chave) {
  let v = mapa.get(chave);
  if (!v) mapa.set(chave, (v = acumulador()));
  return v;
}
// Um grupo é o total de uma disciplina ou de um assunto, com o total de cada semana.
function grupoDe(mapa, id) {
  let g = mapa.get(id);
  if (!g) mapa.set(id, (g = { acc: acumulador(), sem: new Map() }));
  return g;
}

// Soma uma unidade de contagem (uma sessão, uma tentativa individual ou uma linha de simulado) em todos os recortes.
// O total geral e o de cada semana não são somados aqui: saem da soma das disciplinas, em fecharBase.
function registrar(b, dn, d, a, total, ac, ad, ec, ed, sim, simAc, incompleto) {
  const w = semanaDe(dn);
  const g = grupoDe(b.porDisc, d);
  somar(g.acc, total, ac, ad, ec, ed, sim, simAc, incompleto);
  somar(pegar(g.sem, w), total, ac, ad, ec, ed, sim, simAc, incompleto);
  if (a) {
    const h = grupoDe(b.porAss, a);
    somar(h.acc, total, ac, ad, ec, ed, sim, simAc, incompleto);
    somar(pegar(h.sem, w), total, ac, ad, ec, ed, sim, simAc, incompleto);
  }
  if (total) b.porDia.set(dn, (b.porDia.get(dn) || 0) + total);
}

// Soma os registros em todos os recortes, uma vez só. É a base de todos os indicadores de percentual.
export function prepararBase(ctx, { semana = "auto" } = {}) {
  const { n, hojeN, parametros } = ctx;
  const b = {
    ctx, ref: referenciaSemanal(hojeN, semana), minimo: parametros.amostraPequena,
    geral: acumulador(), porDisc: new Map(), porAss: new Map(), porSem: new Map(), porDia: new Map(), porSessao: new Map(),
  };

  for (const { s, n: dn, disciplinaId, assuntoId, exemplo } of ctx.sessoes) {
    if (exemplo) continue;
    const l = ctx.detalhadas.get(s.id) || { ad: 0, ec: 0, ed: 0, total: 0 };
    // As questões que ainda faltam detalhar contam como não acertadas, e o indicador vem marcado como incompleto.
    const incompleto = s.total - s.acertosCerteza - l.total > 0;
    registrar(b, dn, disciplinaId, assuntoId, s.total, s.acertosCerteza, l.ad, l.ec, l.ed, 0, 0, incompleto);
    b.porSessao.set(s.id, { total: s.total, ac: s.acertosCerteza, incompleto });
  }
  for (const p of ctx.pontos) {
    if (p.exemplo) continue;
    const { seq, codigos, dias } = p.interno;
    for (let i = 0; i < seq.length; i++) {
      const t = seq[i];
      if (t.modo === "memoria" || t.sessaoId || t.simuladoId || t.exemplo === true) continue;
      const c = codigos[i];
      registrar(b, dias[i], p.disciplinaId, p.assuntoId, 1, c === "ac" ? 1 : 0, c === "ad" ? 1 : 0, c === "ec" ? 1 : 0, c === "ed" ? 1 : 0, 0, 0, false);
    }
  }
  for (const sim of ctx.simulados) {
    if (sim.exemplo) continue;
    for (const linha of sim.disciplinas || []) {
      if (!ctx.disciplinas.has(linha.disciplinaId)) continue;
      registrar(b, n(sim.data), linha.disciplinaId, null, 0, 0, 0, 0, 0, linha.acertos + linha.erros, linha.acertos, false);
    }
  }
  // Geral e semanas: a soma das disciplinas.
  for (const g of b.porDisc.values()) {
    somar(b.geral, g.acc.total, g.acc.ac, g.acc.ad, g.acc.ec, g.acc.ed, g.acc.sim, g.acc.simAc, g.acc.incompleto);
    for (const [w, acc] of g.sem) somar(pegar(b.porSem, w), acc.total, acc.ac, acc.ad, acc.ec, acc.ed, acc.sim, acc.simAc, acc.incompleto);
  }
  return b;
}

const VAZIO = acumulador();

// Monta o bloco { geral, semana: {atual, anterior}, porDisciplina, porAssunto } para um percentual.
function blocoDePct(b, f) {
  const sem = (mapa) => ({
    atual: f(mapa.get(b.ref.atual) || VAZIO),
    anterior: f(mapa.get(b.ref.anterior) || VAZIO),
  });
  const porDisciplina = {};
  for (const [id, g] of b.porDisc) porDisciplina[id] = { geral: f(g.acc), semana: sem(g.sem) };
  const porAssunto = {};
  for (const [id, g] of b.porAss) porAssunto[id] = { geral: f(g.acc), semana: sem(g.sem) };
  return { geral: f(b.geral), semana: sem(b.porSem), porDisciplina, porAssunto };
}

// Contador de eventos (erros que voltam, pontos resolvidos) por geral, disciplina e assunto, com a semana.
function novoContador(ref) {
  return { ref, geral: { total: 0, semana: { atual: 0, anterior: 0 } }, porDisciplina: {}, porAssunto: {} };
}
function bump(o, w, ref) {
  o.total++;
  if (w === ref.atual) o.semana.atual++;
  else if (w === ref.anterior) o.semana.anterior++;
}
function contarEvento(c, dn, d, a) {
  const w = semanaDe(dn);
  bump(c.geral, w, c.ref);
  bump(c.porDisciplina[d] || (c.porDisciplina[d] = { total: 0, semana: { atual: 0, anterior: 0 } }), w, c.ref);
  if (a) bump(c.porAssunto[a] || (c.porAssunto[a] = { total: 0, semana: { atual: 0, anterior: 0 } }), w, c.ref);
}
function fecharContador(c) {
  return { ...c.geral, porDisciplina: c.porDisciplina, porAssunto: c.porAssunto };
}

// Contagem de causas por posição na ordem do curso. Cada chave guarda um vetor de seis posições.
function contarCausa(mapa, chave, i) {
  let v = mapa.get(chave);
  if (!v) mapa.set(chave, (v = new Int32Array(NOMES_DAS_CAUSAS.length)));
  v[i]++;
}
function resumoDeCausas(v) {
  const causas = {};
  const familias = { conteudo: 0, memoria: 0, leitura: 0 };
  let total = 0;
  NOMES_DAS_CAUSAS.forEach((nome, i) => {
    causas[nome] = v ? v[i] : 0;
    if (v) {
      familias[CAUSAS[nome]] += v[i];
      total += v[i];
    }
  });
  return { total, causas, familias };
}
const resumoDeMapa = (mapa) => Object.fromEntries([...mapa].map(([k, v]) => [k, resumoDeCausas(v)]));

export function calcularIndicadores(diario, hoje, opcoes = {}) {
  const ctx = opcoes.ctx || criarContexto(diario, hoje, opcoes);
  const b = opcoes.base || prepararBase(ctx, opcoes);
  const { ref } = b;
  const { n, hojeN, pesos, parametros } = ctx;
  const reais = ctx.pontos.filter((p) => !p.exemplo);

  // Uma varredura só das tentativas reúne tudo o que os indicadores precisam delas:
  // os erros que voltam (erro, ec ou ed, num ponto que já tinha uma tentativa anterior diferente de ac),
  // as causas, os dias com estudo, as revisões de cada dia e os assuntos que já tiveram questão.
  const voltas = novoContador(ref);
  const altas = novoContador(ref);
  const dias = new Set();
  const revisoesNoDia = new Map();
  const testados = new Set();
  const causaTotal = new Map(), causaJanela = new Map(), causaDisc = new Map(), causaAss = new Map(), causaBanca = new Map();
  let semCausa = 0;
  const bancaDoConcurso = (ctx.concurso && ctx.concurso.banca) || "";
  const janelaDias = parametros.causaDominante.dias;

  for (const p of reais) {
    for (const dn of p.interno.altasN) contarEvento(altas, dn, p.disciplinaId, p.assuntoId);
    const { seq, codigos, dias: dd } = p.interno;
    let pendencia = false;
    for (let i = 0; i < seq.length; i++) {
      const t = seq[i];
      if (t.exemplo === true) continue;
      const dn = dd[i];
      const cod = codigos[i];
      dias.add(dn);
      if (t.origem === "revisao") revisoesNoDia.set(dn, (revisoesNoDia.get(dn) || 0) + 1);
      if (t.modo !== "memoria") testados.add(p.assuntoId);
      if (cod !== "ac") {
        if (pendencia && (cod === "ec" || cod === "ed")) contarEvento(voltas, dn, p.disciplinaId, p.assuntoId);
        pendencia = true;
        const ic = INDICE_DA_CAUSA[t.causa];
        if (ic === undefined) semCausa++;
        else {
          contarCausa(causaTotal, "total", ic);
          if (hojeN - dn >= 0 && hojeN - dn < janelaDias) contarCausa(causaJanela, "janela", ic);
          contarCausa(causaDisc, p.disciplinaId, ic);
          contarCausa(causaAss, p.assuntoId, ic);
          contarCausa(causaBanca, t.banca || bancaDoConcurso, ic);
        }
      }
    }
  }
  for (const s of ctx.sessoes) {
    if (s.exemplo) continue;
    dias.add(s.n);
    if (s.assuntoId) testados.add(s.assuntoId);
  }
  for (const s of ctx.simulados) if (!s.exemplo) dias.add(n(s.data));

  // Questões feitas por dia, semana, disciplina e assunto.
  const feitas = blocoDePct(b, (acc) => ({ total: acc.total }));
  const questoesFeitas = {
    total: b.geral.total, hoje: b.porDia.get(hojeN) || 0, semana: feitas.semana,
    porDisciplina: Object.fromEntries(Object.entries(feitas.porDisciplina).map(([k, v]) => [k, { total: v.geral.total, semana: v.semana }])),
    porAssunto: Object.fromEntries(Object.entries(feitas.porAssunto).map(([k, v]) => [k, { total: v.geral.total, semana: v.semana }])),
  };

  // Pendências ponderadas: pontos não resolvidos vezes o peso relativo da disciplina.
  const porDisc = new Map(), porAss = new Map();
  for (const p of reais) {
    if (p.situacao !== "tratar" && p.situacao !== "acomp") continue;
    const d = porDisc.get(p.disciplinaId) || { disciplinaId: p.disciplinaId, pontos: 0, pesoRelativo: p.pesoRelativo, valor: 0 };
    d.pontos++;
    porDisc.set(p.disciplinaId, d);
    const a = porAss.get(p.assuntoId) || { assuntoId: p.assuntoId, disciplinaId: p.disciplinaId, pontos: 0, pesoRelativo: p.pesoRelativo, valor: 0 };
    a.pontos++;
    porAss.set(p.assuntoId, a);
  }
  const ordenar = (m, chave) => [...m.values()].map((x) => ({ ...x, valor: x.pontos * x.pesoRelativo })).sort((x, y) => y.valor - x.valor || (x[chave] < y[chave] ? -1 : 1));
  const pendenciasPonderadas = { disciplinas: ordenar(porDisc, "disciplinaId"), assuntos: ordenar(porAss, "assuntoId") };

  // Cobertura do edital: assuntos com pelo menos uma questão sobre o total de assuntos.
  const cobertura = { concurso: { testados: 0, total: 0, valor: null }, porDisciplina: {} };
  for (const a of ctx.assuntos.values()) {
    if (a.provisorio) continue;
    const d = cobertura.porDisciplina[a.disciplinaId] || (cobertura.porDisciplina[a.disciplinaId] = { testados: 0, total: 0, valor: null });
    d.total++;
    cobertura.concurso.total++;
    if (testados.has(a.id)) {
      d.testados++;
      cobertura.concurso.testados++;
    }
  }
  for (const o of [cobertura.concurso, ...Object.values(cobertura.porDisciplina)]) o.valor = o.total ? o.testados / o.total : null;

  // Tendência: questões feitas e acerto tendo certeza por semana, nas últimas 12 semanas (a semana de hoje é a última).
  const semanas = [];
  const fimTendencia = semanaDe(hojeN);
  for (let w = fimTendencia - 11; w <= fimTendencia; w++) semanas.push(w);
  const parcial = ref.diaDaSemana !== 6;
  const ponto = (acc, w) => ({ inicio: dataDoNumero(inicioDaSemanaN(w)), questoes: acc.total + acc.sim, acertoCerteza: pct(acc.ac, acc.total, acc.incompleto, parametros.amostraPequena), parcial: w === fimTendencia && parcial });
  const tendencia = {
    geral: semanas.map((w) => ponto(b.porSem.get(w) || VAZIO, w)),
    porDisciplina: Object.fromEntries([...b.porDisc].map(([id, g]) => [id, semanas.map((w) => ponto(g.sem.get(w) || VAZIO, w))])),
  };

  const causas = {
    total: resumoDeCausas(causaTotal.get("total")),
    ultimas4Semanas: resumoDeCausas(causaJanela.get("janela")),
    porDisciplina: resumoDeMapa(causaDisc),
    porAssunto: resumoDeMapa(causaAss),
    porBanca: resumoDeMapa(causaBanca),
    semCausa,
  };

  // Situação dos pontos, no concurso e por disciplina.
  const novaContagem = () => ({ sem: 0, tratar: 0, acomp: 0, resolvido: 0, voltarTeoria: 0 });
  const situacaoPontos = { concurso: novaContagem(), porDisciplina: {} };
  for (const p of reais) {
    const o = situacaoPontos.porDisciplina[p.disciplinaId] || (situacaoPontos.porDisciplina[p.disciplinaId] = novaContagem());
    for (const alvo of [situacaoPontos.concurso, o]) {
      alvo[p.situacao]++;
      if (p.voltarTeoria) alvo.voltarTeoria++;
    }
  }

  // Constância.
  const diasNaJanela = (k) => {
    let c = 0;
    for (let d = hojeN - k + 1; d <= hojeN; d++) if (dias.has(d)) c++;
    return c;
  };
  let sequencia = 0;
  for (let d = dias.has(hojeN) ? hojeN : hojeN - 1; dias.has(d); d--) sequencia++;
  let somaSete = 0;
  for (let d = hojeN - 6; d <= hojeN; d++) somaSete += b.porDia.get(d) || 0;
  const meta = ctx.concurso && Number.isFinite(ctx.concurso.metaQuestoesDia) ? ctx.concurso.metaQuestoesDia : null;
  const teto = ctx.concurso && Number.isInteger(ctx.concurso.tetoRevisoesDia) && ctx.concurso.tetoRevisoesDia >= 0 ? ctx.concurso.tetoRevisoesDia : parametros.tetoRevisoesDia;

  // Dias com a revisão em dia nos últimos 30: vale o dia em que nada estava vencido ou em que se fez o que cabia no teto.
  let primeiro = hojeN + 1;
  for (const d of dias) if (d < primeiro) primeiro = d;
  const inicioJanela = Math.max(hojeN - 29, primeiro);
  const tamanho = Math.max(0, hojeN - inicioJanela + 1);
  const vencidosNoDia = new Int32Array(tamanho);
  for (const p of reais) {
    const { n: diasDosPassos, prox, sit, vt } = p.interno.passos;
    const total = diasDosPassos.length;
    const proximaFinal = p.proxima ? n(p.proxima) : null;
    let j = -1;
    for (let d = inicioJanela; d <= hojeN; d++) {
      while (j + 1 < total && diasDosPassos[j + 1] < d) j++;
      if (j < 0) continue;
      const ultimo = j === total - 1;
      if (sit[j] < 2) continue; // sem pendência ou falta tratar
      if (ultimo ? p.voltarTeoria : vt[j] === 1) continue;
      const dia = ultimo ? proximaFinal : prox[j];
      if (dia !== null && dia <= d) vencidosNoDia[d - inicioJanela]++;
    }
  }
  let diasEmDia = 0;
  for (let i = 0; i < tamanho; i++) {
    const v = vencidosNoDia[i];
    if (v === 0 || (revisoesNoDia.get(inicioJanela + i) || 0) >= Math.min(teto, v)) diasEmDia++;
  }
  const constancia = {
    diasComEstudo7: diasNaJanela(7), diasComEstudo30: diasNaJanela(30), sequenciaAtual: sequencia,
    questoesPorDia: { hoje: b.porDia.get(hojeN) || 0, meta, mediaUltimos7: somaSete / 7, atingiuMeta: meta === null ? null : (b.porDia.get(hojeN) || 0) >= meta },
    diasComRevisaoEmDia: { dias: diasEmDia, de: tamanho },
  };

  // Revisões atrasadas: vencidas antes de hoje, entre as que entram na lista de revisão com questão.
  let totalAtrasadas = 0;
  let maisAntiga = null;
  for (const p of reais) {
    if (p.voltarTeoria || (p.situacao !== "acomp" && p.situacao !== "resolvido") || !p.proxima || p.proxima >= ctx.hoje) continue;
    totalAtrasadas++;
    if (maisAntiga === null || p.proxima < maisAntiga) maisAntiga = p.proxima;
  }
  const revisoesAtrasadas = { total: totalAtrasadas, maisAntiga };

  // Medição: o ponto de partida do curso e as medições seguintes. A comparação geral é pelo acerto tendo certeza.
  const medicoes = new Map();
  for (const { s, disciplinaId, exemplo } of ctx.sessoes) {
    if (exemplo || s.tipo !== "medicao") continue;
    const m = medicoes.get(s.data) || { data: s.data, geral: acumulador(), porDisciplina: new Map() };
    const u = b.porSessao.get(s.id);
    somar(m.geral, u.total, u.ac, 0, 0, 0, 0, 0, u.incompleto);
    somar(pegar(m.porDisciplina, disciplinaId), u.total, u.ac, 0, 0, 0, 0, 0, u.incompleto);
    medicoes.set(s.data, m);
  }
  const listaMedicoes = [...medicoes.values()].sort((x, y) => (x.data < y.data ? -1 : 1)).map((m) => ({
    data: m.data, geral: pct(m.geral.ac, m.geral.total, m.geral.incompleto, parametros.amostraPequena),
    porDisciplina: Object.fromEntries([...m.porDisciplina].map(([id, acc]) => [id, pct(acc.ac, acc.total, acc.incompleto, parametros.amostraPequena)])),
  }));
  const primeira = listaMedicoes[0] || null;
  const recente = listaMedicoes.length > 1 ? listaMedicoes[listaMedicoes.length - 1] : null;
  const medicao = {
    medicoes: listaMedicoes, primeira, maisRecente: recente, comparavel: recente !== null,
    // Só as disciplinas que aparecem nas duas medições são comparadas.
    porDisciplina: recente ? Object.keys(primeira.porDisciplina).filter((id) => id in recente.porDisciplina).map((id) => ({ disciplinaId: id, primeira: primeira.porDisciplina[id], maisRecente: recente.porDisciplina[id] })) : [],
  };

  // Simulados: nota bruta e líquida, e tempo usado sobre o limite.
  const liquida = (acertos, erros) => (ctx.concurso && ctx.concurso.erradaAnulaCerta ? acertos - erros : acertos);
  const listaSimulados = ctx.simulados.filter((x) => !x.exemplo).sort((x, y) => (x.data < y.data ? -1 : x.data > y.data ? 1 : x.id < y.id ? -1 : 1)).map((sim) => {
    const linhas = (sim.disciplinas || []).map((l) => ({ ...l, notaBruta: l.acertos, notaLiquida: liquida(l.acertos, l.erros) }));
    const acertos = linhas.reduce((s, l) => s + l.acertos, 0);
    const erros = linhas.reduce((s, l) => s + l.erros, 0);
    return {
      simuladoId: sim.id, nome: sim.nome || "", data: sim.data, total: linhas.reduce((s, l) => s + l.total, 0), acertos, erros,
      brancos: linhas.reduce((s, l) => s + (l.brancos || 0), 0), notaBruta: acertos, notaLiquida: liquida(acertos, erros),
      tempo: { usadoMinutos: sim.tempoUsadoMinutos ?? null, limiteMinutos: sim.tempoLimiteMinutos ?? null, razao: sim.tempoUsadoMinutos != null && sim.tempoLimiteMinutos ? sim.tempoUsadoMinutos / sim.tempoLimiteMinutos : null },
      porDisciplina: linhas,
    };
  });
  const simulados = { lista: listaSimulados, evolucao: listaSimulados.map((s) => ({ simuladoId: s.simuladoId, data: s.data, notaBruta: s.notaBruta, notaLiquida: s.notaLiquida })) };

  return {
    hoje: ctx.hoje,
    concursoId: ctx.concurso ? ctx.concurso.id : null,
    semana: { inicio: ref.inicio, fim: ref.fim, anteriorInicio: ref.anteriorInicio, anteriorFim: ref.anteriorFim, fechada: ref.fechada },
    acertoCerteza: blocoDePct(b, (a) => pct(a.ac, a.total, a.incompleto, b.minimo)),
    errosQueVoltam: fecharContador(voltas),
    pontosResolvidosNaSemana: fecharContador(altas),
    questoesFeitas,
    acertoTotal: blocoDePct(b, (a) => pct(a.ac + a.ad + a.simAc, a.total + a.sim, a.incompleto, b.minimo)),
    calibracaoDaCerteza: blocoDePct(b, (a) => pct(a.ac, a.ac + a.ec, a.incompleto, b.minimo)),
    aproveitamentoNaDuvida: blocoDePct(b, (a) => pct(a.ad, a.ad + a.ed, a.incompleto, b.minimo)),
    pendenciasPonderadas,
    coberturaDoEdital: cobertura,
    tendencia,
    causas,
    situacaoDosPontos: situacaoPontos,
    constancia,
    revisoesAtrasadas,
    medicao,
    simulados,
    pesos: Object.fromEntries(pesos),
  };
}

export { situacaoDaSessao };
