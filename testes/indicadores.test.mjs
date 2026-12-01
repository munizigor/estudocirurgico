// Indicadores da seção 8, prescrição por causa e leitura da semana (seção 9).
// Os dias são contados a partir de DIA0 (segunda-feira, 05/01/2026): dias 0 a 6 são uma semana, 7 a 13 a seguinte, e assim por diante.

import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  calcularIndicadores, calcularTudo, calcularCausaDominante, criarContexto, prescricaoDaCausa, PRESCRICOES, CAUSAS, migrarV1, referenciaSemanal,
  diarioVazio,
} from "../js/nucleo/index.js";
import { numeroDoDia } from "../js/nucleo/datas.js";
import { Montador, dia } from "./auxiliares.mjs";

const C = { concursoId: "c1" };
const base = (campos) => ({ criadoEm: 1, atualizadoEm: 1, apagadoEm: null, ...campos });
const indicadores = (d, hoje) => calcularIndicadores(d, dia(hoje), C);
const pct = (num, den) => ({ numerador: num, questoes: den, valor: den ? num / den : null });
const recorte = (p) => ({ numerador: p.numerador, questoes: p.questoes, valor: p.valor });

// Um ponto por tentativa, para os indicadores não dependerem da agenda.
function soltas(m, lista, { disciplina = "d1", prefixo = "x" } = {}) {
  lista.forEach(([n, leitura, extra], i) => {
    const id = prefixo + i;
    m.d.pontos.push(base({ id, assuntoId: disciplina + "-a1", nome: id, teoriaRevistaEm: null }));
    m.tentativa(id, n, leitura, { mudanca: "x", ...extra });
  });
  return m;
}

function assunto(m, disciplinaId, n) {
  const id = `${disciplinaId}-a${n}`;
  if (!m.d.assuntos.some((a) => a.id === id)) m.d.assuntos.push(base({ id, disciplinaId, nome: "Assunto " + id, ordem: n }));
  return id;
}

describe("Semana de referência", () => {
  const sem = (hoje) => calcularIndicadores(diarioVazio(), dia(hoje)).semana;

  it("é a última semana fechada, e no domingo é a semana corrente", () => {
    assert.deepEqual(sem(7), { inicio: dia(0), fim: dia(6), anteriorInicio: dia(-7), anteriorFim: dia(-1), fechada: true }); // segunda
    assert.deepEqual(sem(10), { inicio: dia(0), fim: dia(6), anteriorInicio: dia(-7), anteriorFim: dia(-1), fechada: true }); // quinta
    assert.deepEqual(sem(6), { inicio: dia(0), fim: dia(6), anteriorInicio: dia(-7), anteriorFim: dia(-1), fechada: true }); // domingo
    assert.deepEqual(sem(13), { inicio: dia(7), fim: dia(13), anteriorInicio: dia(0), anteriorFim: dia(6), fechada: true }); // domingo seguinte
    assert.deepEqual(sem(3), { inicio: dia(-7), fim: dia(-1), anteriorInicio: dia(-14), anteriorFim: dia(-8), fechada: true }); // quarta
  });

  it("a semana corrente pode ser pedida, e fica marcada como aberta", () => {
    const r = referenciaSemanal(numeroDoDia(dia(3)), "corrente");
    assert.equal(r.inicio, dia(0));
    assert.equal(r.fechada, false);
  });
});

describe("Acerto tendo certeza e demais percentuais", () => {
  function diario() {
    const m = new Montador();
    // Semana A (dias 0 a 6): 8 ac e 2 ec. Semana B (dias 7 a 13): 3 ac e 1 ed.
    soltas(m, [...Array(8).fill([1, "ac"]), [2, "ec"], [3, "ec"], [8, "ac"], [9, "ac"], [10, "ac"], [11, "ed"]]);
    return m.diario;
  }

  it("traz o geral e a semana atual e a anterior, com o número de questões e o aviso de amostra pequena", () => {
    const ind = indicadores(diario(), 15); // terça da semana C: a referência é a semana B
    assert.deepEqual(recorte(ind.acertoCerteza.geral), pct(11, 14));
    assert.deepEqual(recorte(ind.acertoCerteza.semana.atual), pct(3, 4));
    assert.equal(ind.acertoCerteza.semana.atual.amostraPequena, true);
    assert.deepEqual(recorte(ind.acertoCerteza.semana.anterior), pct(8, 10));
    assert.equal(ind.acertoCerteza.semana.anterior.amostraPequena, false);
    assert.equal(ind.acertoCerteza.geral.amostraPequena, false);
    assert.equal(ind.acertoCerteza.geral.incompleto, false);
  });

  it("traz o recorte por disciplina e por assunto, e o percentual é null quando não há questão", () => {
    const ind = indicadores(diario(), 15);
    assert.deepEqual(recorte(ind.acertoCerteza.porDisciplina.d1.geral), pct(11, 14));
    assert.deepEqual(recorte(ind.acertoCerteza.porAssunto["d1-a1"].semana.atual), pct(3, 4));
    const vazio = indicadores(diario(), 30);
    assert.equal(vazio.acertoCerteza.semana.atual.valor, null);
    assert.equal(vazio.acertoCerteza.semana.atual.questoes, 0);
    assert.equal(vazio.acertoCerteza.semana.atual.amostraPequena, true);
  });

  it("acerto total, calibração da certeza e aproveitamento na dúvida", () => {
    const m = soltas(new Montador(), [...Array(4).fill([1, "ac"]), ...Array(2).fill([1, "ad"]), ...Array(2).fill([1, "ed"]), ...Array(2).fill([1, "ec"])]);
    const ind = indicadores(m.diario, 15);
    assert.deepEqual(recorte(ind.acertoCerteza.geral), pct(4, 10));
    assert.deepEqual(recorte(ind.acertoTotal.geral), pct(6, 10)); // ac e ad sobre as questões feitas
    assert.deepEqual(recorte(ind.calibracaoDaCerteza.geral), pct(4, 6)); // ac sobre ac mais ec
    assert.deepEqual(recorte(ind.aproveitamentoNaDuvida.geral), pct(2, 4)); // ad sobre ad mais ed
    assert.deepEqual(recorte(ind.calibracaoDaCerteza.porDisciplina.d1.geral), pct(4, 6));
  });

  it("a sessão incompleta conta as questões sem detalhe como não acertadas e marca o indicador como incompleto", () => {
    const m = new Montador().sessao("s1", 1, { total: 10, acertosCerteza: 6 }).ponto("p0").tentativa("p0", 1, "ec", { mudanca: "x", sessaoId: "s1" }).ponto("p1").tentativa("p1", 1, "ed", { mudanca: "x", sessaoId: "s1" });
    const ind = indicadores(m.diario, 15);
    assert.deepEqual(recorte(ind.acertoCerteza.geral), pct(6, 10));
    assert.equal(ind.acertoCerteza.geral.incompleto, true);
    m.ponto("p2").tentativa("p2", 1, "ed", { mudanca: "x", sessaoId: "s1" }).ponto("p3").tentativa("p3", 1, "ed", { mudanca: "x", sessaoId: "s1" });
    assert.equal(indicadores(m.diario, 15).acertoCerteza.geral.incompleto, false);
  });
});

describe("Questões feitas", () => {
  it("somam as sessões e as tentativas sem sessão, sem contar duas vezes as ligadas, as de memória e as de simulado", () => {
    const m = new Montador().sessao("s1", 1, { total: 40, acertosCerteza: 34 });
    ["ec", "ed", "ad"].forEach((c, i) => m.ponto("l" + i).tentativa("l" + i, 1, c, { mudanca: "x", sessaoId: "s1" }));
    soltas(m, [[1, "ac"], [1, "ed"], [15, "ec"]]);
    m.ponto("sim").tentativa("sim", 1, "ed", { mudanca: "x" });
    m.d.tentativas[m.d.tentativas.length - 1].simuladoId = "sm1";
    m.ponto("mem").tentativa("mem", 1, "ac");
    Object.assign(m.d.tentativas[m.d.tentativas.length - 1], { modo: "memoria", acertou: true });
    const ind = indicadores(m.diario, 15);
    assert.equal(ind.questoesFeitas.total, 43); // 40 da sessão e 3 individuais
    assert.equal(ind.questoesFeitas.hoje, 1); // o dia 15 só tem uma questão individual
    assert.equal(ind.questoesFeitas.semana.atual.total, 0); // a semana de referência é a dos dias 7 a 13
    assert.equal(ind.questoesFeitas.semana.anterior.total, 42); // dias 0 a 6
    assert.equal(ind.questoesFeitas.porDisciplina.d1.total, 43);
  });
});

describe("Simulados", () => {
  function comSimulado(erradaAnulaCerta) {
    const m = soltas(new Montador(), [...Array(5).fill([1, "ac"])]);
    m.d.concursos[0].erradaAnulaCerta = erradaAnulaCerta;
    m.d.simulados.push(base({
      id: "sm1", data: dia(3), nome: "Simulado 1", tempoUsadoMinutos: 150, tempoLimiteMinutos: 180,
      disciplinas: [{ disciplinaId: "d1", total: 20, acertos: 12, erros: 6, brancos: 2 }],
    }));
    return m.diario;
  }

  it("a nota líquida desconta o erro quando uma errada anula uma certa, e nos demais é igual à bruta", () => {
    const anula = indicadores(comSimulado(true), 15).simulados.lista[0];
    assert.deepEqual([anula.notaBruta, anula.notaLiquida, anula.erros, anula.brancos, anula.total], [12, 6, 6, 2, 20]);
    assert.equal(anula.tempo.razao, 150 / 180);
    assert.equal(anula.porDisciplina[0].notaLiquida, 6);
    const nao = indicadores(comSimulado(false), 15).simulados.lista[0];
    assert.deepEqual([nao.notaBruta, nao.notaLiquida], [12, 12]);
  });

  it("entra no acerto total e na tendência pelas questões respondidas, e não no acerto tendo certeza nem nas questões feitas", () => {
    const ind = indicadores(comSimulado(true), 15);
    assert.deepEqual(recorte(ind.acertoTotal.geral), pct(5 + 12, 5 + 18)); // os brancos não contam
    assert.deepEqual(recorte(ind.acertoCerteza.geral), pct(5, 5));
    assert.equal(ind.questoesFeitas.total, 5);
    assert.equal(ind.tendencia.geral[9].questoes, 5 + 18); // a semana dos dias 0 a 6 é a antepenúltima das 12
    assert.deepEqual(ind.simulados.evolucao, [{ simuladoId: "sm1", data: dia(3), notaBruta: 12, notaLiquida: 6 }]);
  });
});

describe("Erros que voltam e pontos resolvidos", () => {
  it("contam o erro depois de uma tentativa que não foi ac, por semana, e a alta dentro da semana", () => {
    const m = new Montador()
      .ponto("a").tentativa("a", 0, "ed", { mudanca: "x" }).tentativa("a", 2, "ac").tentativa("a", 8, "ed", { mudanca: "x" }) // erro que volta na semana B
      .ponto("b").tentativa("b", 1, "ec", { mudanca: "x" }) // primeiro erro não é erro que volta
      .ponto("c").tentativa("c", 0, "ec", { mudanca: "x" }).tentativa("c", 3, "ac").tentativa("c", 12, "ac") // alta no dia 12
      .ponto("d").tentativa("d", 9, "ac").tentativa("d", 10, "ec", { mudanca: "x" }); // ac e depois erro: não houve pendência antes, então o erro é o primeiro
    const ind = indicadores(m.diario, 15);
    assert.deepEqual(ind.errosQueVoltam.total, 1);
    assert.deepEqual(ind.errosQueVoltam.semana, { atual: 1, anterior: 0 });
    assert.deepEqual(ind.errosQueVoltam.porDisciplina.d1.semana, { atual: 1, anterior: 0 });
    assert.equal(ind.pontosResolvidosNaSemana.total, 1);
    assert.deepEqual(ind.pontosResolvidosNaSemana.semana, { atual: 1, anterior: 0 });
    assert.deepEqual(ind.pontosResolvidosNaSemana.porAssunto["d1-a1"].semana, { atual: 1, anterior: 0 });
  });
});

describe("Pendências ponderadas, situação dos pontos e revisões atrasadas", () => {
  it("contam só os pontos não resolvidos, e o voltar à teoria também é pendência", () => {
    const m = new Montador({ disciplinas: [{ id: "d1", questoesNaProva: 30 }, { id: "d2", questoesNaProva: 10 }] });
    for (let i = 0; i < 3; i++) m.ponto("a" + i, { disciplina: "d1" }).tentativa("a" + i, 5, "ed", { mudanca: "x" });
    m.ponto("t", { disciplina: "d1" }).tentativa("t", 5, "ed", { mudanca: "" }); // falta tratar
    m.ponto("v", { disciplina: "d2" }).tentativa("v", 5, "ed", { mudanca: "x" }).tentativa("v", 6, "ed", { mudanca: "y" }); // voltar à teoria
    m.ponto("r", { disciplina: "d2" }).tentativa("r", 0, "ec", { mudanca: "x" }).tentativa("r", 3, "ac").tentativa("r", 20, "ac"); // resolvido
    m.ponto("s", { disciplina: "d2" }).tentativa("s", 0, "ac"); // sem pendência
    const ind = indicadores(m.diario, 30);
    const [primeiro, segundo] = ind.pendenciasPonderadas.disciplinas;
    assert.deepEqual([primeiro.disciplinaId, primeiro.pontos, primeiro.valor], ["d1", 4, 4 * 0.75]);
    assert.deepEqual([segundo.disciplinaId, segundo.pontos, segundo.valor], ["d2", 1, 0.25]);
    assert.deepEqual(ind.situacaoDosPontos.concurso, { sem: 1, tratar: 1, acomp: 4, resolvido: 1, voltarTeoria: 1 });
    assert.deepEqual(ind.situacaoDosPontos.porDisciplina.d2, { sem: 1, tratar: 0, acomp: 1, resolvido: 1, voltarTeoria: 1 });
    assert.equal(ind.pendenciasPonderadas.assuntos[0].assuntoId, "d1-a1");
  });

  it("as revisões atrasadas são as vencidas antes de hoje, com a data da mais antiga", () => {
    const m = new Montador().ponto("a").tentativa("a", 0, "ed", { mudanca: "x" }).ponto("b").tentativa("b", 9, "ed", { mudanca: "x" }).ponto("c").tentativa("c", 4, "ed", { mudanca: "x" });
    const ind = indicadores(m.diario, 10); // a vence no dia 1, c no dia 5, b hoje (não é atrasada)
    assert.deepEqual(ind.revisoesAtrasadas, { total: 2, maisAntiga: dia(1) });
  });
});

describe("Cobertura do edital", () => {
  it("conta os assuntos que já tiveram questão, e a sessão só com disciplina ou a tentativa de memória não contam", () => {
    const m = new Montador({ disciplinas: [{ id: "d1" }, { id: "d2" }] });
    [2, 3, 4].forEach((n) => assunto(m, "d1", n));
    assunto(m, "d2", 2);
    m.ponto("p1", { disciplina: "d1" }).tentativa("p1", 0, "ac");
    m.sessao("s1", 0, { total: 10, acertosCerteza: 5, disciplina: "d1", assunto: "d1-a2" });
    m.sessao("s2", 0, { total: 10, acertosCerteza: 5, disciplina: "d1" }); // sem assunto
    m.ponto("p2", { disciplina: "d2" }).tentativa("p2", 0, "ac");
    Object.assign(m.d.tentativas[m.d.tentativas.length - 1], { modo: "memoria", acertou: true });
    const c = indicadores(m.diario, 10).coberturaDoEdital;
    assert.deepEqual(c.concurso, { testados: 2, total: 6, valor: 2 / 6 });
    assert.deepEqual(c.porDisciplina.d1, { testados: 2, total: 4, valor: 0.5 });
    assert.deepEqual(c.porDisciplina.d2, { testados: 0, total: 2, valor: 0 });
  });
});

describe("Constância", () => {
  it("conta os dias com estudo, a sequência atual (que só quebra quando o dia termina sem estudo) e a meta do dia", () => {
    const m = soltas(new Montador(), [[0, "ac"], [1, "ac"], [2, "ac"], [4, "ac"]]);
    m.sessao("s", 5, { total: 30, acertosCerteza: 20 });
    const c = (hoje) => indicadores(m.diario, hoje).constancia;
    assert.equal(c(5).sequenciaAtual, 2); // dias 4 e 5
    assert.equal(c(6).sequenciaAtual, 2); // hoje ainda sem estudo: a sequência vem de ontem
    assert.equal(c(7).sequenciaAtual, 0); // ontem sem estudo
    assert.equal(c(5).diasComEstudo7, 5);
    assert.equal(c(10).diasComEstudo7, 2); // a janela de 7 dias vai do dia 4 ao 10
    assert.equal(c(12).diasComEstudo7, 0);
    assert.equal(c(10).diasComEstudo30, 5);
    assert.deepEqual(c(5).questoesPorDia, { hoje: 30, meta: 50, mediaUltimos7: 34 / 7, atingiuMeta: false });
    const d = m.diario;
    d.concursos[0].metaQuestoesDia = null;
    assert.equal(indicadores(d, 5).constancia.questoesPorDia.atingiuMeta, null);
  });

  it("os dias com a revisão em dia contam o dia sem nada vencido e o dia em que se fez o que cabia no teto", () => {
    const m = new Montador().ponto("p").tentativa("p", 0, "ed", { mudanca: "x" });
    assert.deepEqual(indicadores(m.diario, 4).constancia.diasComRevisaoEmDia, { dias: 1, de: 5 }); // só o dia 0
    m.tentativa("p", 1, "ac", { origem: "revisao" }); // revisou no dia em que venceu
    assert.deepEqual(indicadores(m.diario, 4).constancia.diasComRevisaoEmDia, { dias: 5, de: 5 });
  });
});

describe("Medição", () => {
  function diario(segunda) {
    const m = new Montador({ disciplinas: [{ id: "d1" }, { id: "d2" }] });
    m.sessao("m1a", 0, { total: 30, acertosCerteza: 15, disciplina: "d1", tipo: "medicao" });
    m.sessao("m1b", 0, { total: 10, acertosCerteza: 2, disciplina: "d2", tipo: "medicao" });
    if (segunda) m.sessao("m2", 60, { total: 30, acertosCerteza: 24, disciplina: "d1", tipo: "medicao" });
    return m.diario;
  }

  it("compara a primeira medição com a mais recente, e só nas disciplinas que aparecem nas duas", () => {
    const med = indicadores(diario(true), 100).medicao;
    assert.equal(med.comparavel, true);
    assert.deepEqual(recorte(med.primeira.geral), pct(17, 40));
    assert.deepEqual(recorte(med.maisRecente.geral), pct(24, 30));
    assert.deepEqual(med.porDisciplina.map((x) => x.disciplinaId), ["d1"]);
    assert.deepEqual(recorte(med.porDisciplina[0].primeira), pct(15, 30));
    assert.deepEqual(recorte(med.porDisciplina[0].maisRecente), pct(24, 30));
  });

  it("com uma medição só não há comparação, e a sessão de estudo comum não é medição", () => {
    const med = indicadores(diario(false), 100).medicao;
    assert.equal(med.comparavel, false);
    assert.equal(med.maisRecente, null);
    assert.equal(med.medicoes.length, 1);
    assert.equal(med.primeira.data, dia(0));
  });
});

describe("Tendência", () => {
  it("traz as últimas 12 semanas, com a semana de hoje marcada como parcial quando não é domingo", () => {
    const m = soltas(new Montador(), [...Array(10).fill([1, "ac"]), ...Array(10).fill([8, "ac"]), [8, "ec"]]);
    const t = indicadores(m.diario, 10).tendencia; // quinta da semana B
    assert.equal(t.geral.length, 12);
    assert.equal(t.geral[11].inicio, dia(7));
    assert.equal(t.geral[11].parcial, true);
    assert.equal(t.geral[10].inicio, dia(0));
    assert.equal(t.geral[10].parcial, false);
    assert.deepEqual([t.geral[10].questoes, t.geral[11].questoes], [10, 11]);
    assert.deepEqual(recorte(t.geral[11].acertoCerteza), pct(10, 11));
    assert.equal(t.porDisciplina.d1.length, 12);
    assert.equal(indicadores(m.diario, 13).tendencia.geral[11].parcial, false); // domingo
  });
});

describe("Causas, famílias e causa dominante", () => {
  function comCausas(causas, { hoje = 40 } = {}) {
    const m = new Montador();
    causas.forEach((c, i) => {
      m.d.pontos.push(base({ id: "x" + i, assuntoId: "d1-a1", nome: "x" + i, teoriaRevistaEm: null }));
      m.tentativa("x" + i, typeof c === "string" ? hoje - 3 : c[1], "ed", { mudanca: "x", causa: typeof c === "string" ? c : c[0] });
    });
    return m.diario;
  }
  const dez = ["Não sabia", "Não sabia", "Esqueci", "Esqueci", "Esqueci", "Esqueci", "Confundi", "Pegadinha", "Pegadinha", "Pegadinha"];

  it("conta por causa e por família, no total, nas últimas 4 semanas, por disciplina, assunto e banca", () => {
    const d = comCausas([...dez, ["Desatenção", 1]]); // a última tem mais de 28 dias
    const c = indicadores(d, 40).causas;
    assert.equal(c.total.total, 11);
    assert.equal(c.ultimas4Semanas.total, 10);
    assert.deepEqual(c.ultimas4Semanas.familias, { conteudo: 2, memoria: 5, leitura: 3 });
    assert.equal(c.total.causas["Desatenção"], 1);
    assert.equal(c.ultimas4Semanas.causas["Desatenção"], 0);
    assert.equal(c.porDisciplina.d1.total, 11);
    assert.equal(c.porAssunto["d1-a1"].total, 11);
    assert.equal(c.porBanca.Cebraspe.total, 11);
  });

  it("uma causa é dominante com 40% ou mais e pelo menos 10 tentativas no período, e traz o tratamento", () => {
    const ctx = (d) => criarContexto(d, dia(40), C);
    const g = calcularCausaDominante(ctx(comCausas(dez))).geral;
    assert.deepEqual([g.causa, g.familia, g.tentativas, g.total, g.fracao], ["Esqueci", "memoria", 4, 10, 0.4]);
    assert.equal(g.prescricao.tratamento, "cartao-de-memoria");
    assert.equal(calcularCausaDominante(ctx(comCausas(dez.slice(0, 9)))).geral, null, "com 9 tentativas não há dominante");
    const diluido = ["Não sabia", "Não sabia", "Não sabia", "Esqueci", "Esqueci", "Esqueci", "Confundi", "Confundi", "Pegadinha", "Pegadinha"];
    assert.equal(calcularCausaDominante(ctx(comCausas(diluido))).geral, null, "30% não é dominante");
    assert.equal(calcularCausaDominante(ctx(comCausas(dez))).porDisciplina.d1.causa, "Esqueci");
  });

  it("no empate vale a primeira causa na ordem do curso", () => {
    const empate = ["Não sabia", "Não sabia", "Não sabia", "Não sabia", "Esqueci", "Esqueci", "Esqueci", "Esqueci", "Pegadinha", "Pegadinha"];
    assert.equal(calcularCausaDominante(criarContexto(comCausas(empate), dia(40), C)).geral.causa, "Não sabia");
  });

  it("cada causa tem uma família e um tratamento, e desatenção não se resolve revendo o conteúdo", () => {
    assert.deepEqual(Object.keys(CAUSAS), ["Não sabia", "Esqueci", "Confundi", "Interpretei mal", "Pegadinha", "Desatenção"]);
    assert.deepEqual(Object.values(CAUSAS), ["conteudo", "memoria", "memoria", "leitura", "leitura", "leitura"]);
    assert.deepEqual(Object.keys(PRESCRICOES), Object.keys(CAUSAS));
    assert.equal(prescricaoDaCausa("Não sabia").tratamento, "voltar-a-fonte");
    assert.equal(prescricaoDaCausa("Confundi").tratamento, "dois-conceitos");
    assert.equal(prescricaoDaCausa("Pegadinha").tratamento, "palavra-e-operacao");
    assert.equal(prescricaoDaCausa("Desatenção").reverConteudoAdianta, false);
    assert.equal(prescricaoDaCausa("Esqueci").reverConteudoAdianta, true);
    assert.equal(prescricaoDaCausa("Inventada"), null);
    for (const [causa, p] of Object.entries(PRESCRICOES)) assert.equal(p.familia, CAUSAS[causa]);
  });

  it("a causa pendente das tentativas migradas não entra nas contagens, e é informada à parte", () => {
    const d = migrarV1({ v: 1, registros: [
      { id: "a", criado: 1, data: dia(38), questao: "", ponto: "P", marquei: "A", gabarito: "B", certeza: "certeza", causa: "", mudanca: "x" },
      { id: "b", criado: 2, data: dia(38), questao: "", ponto: "Q", marquei: "A", gabarito: "B", certeza: "certeza", causa: "Esqueci", mudanca: "x" },
    ] });
    const c = calcularIndicadores(d, dia(40)).causas;
    assert.equal(c.total.total, 1);
    assert.equal(c.semCausa, 1);
  });
});

describe("Leitura da semana", () => {
  function diario() {
    const m = new Montador({ disciplinas: [{ id: "d1", questoesNaProva: 30 }, { id: "d2", questoesNaProva: 10 }] });
    assunto(m, "d1", 2);
    assunto(m, "d2", 2);
    for (let i = 0; i < 6; i++) m.ponto("a" + i, { disciplina: "d1" }).tentativa("a" + i, 30 + (i % 3), "ec", { mudanca: "x", causa: "Esqueci" });
    for (let i = 0; i < 4; i++) m.ponto("b" + i, { disciplina: "d2" }).tentativa("b" + i, 30 + (i % 3), "ec", { mudanca: "x", causa: "Esqueci" });
    return m.diario;
  }

  it("gera até três recomendações, por regra e nesta ordem, com dados e não com texto", () => {
    const t = calcularTudo(diario(), dia(40), C);
    const recs = t.leituraDaSemana.recomendacoes;
    assert.deepEqual(recs.map((r) => r.tipo), ["assunto-com-mais-pendencias", "causa-dominante", "assuntos-nunca-testados"]);
    assert.equal(t.leituraDaSemana.semana.inicio, dia(28));

    const [assuntoRec, causaRec, nuncaRec] = recs;
    assert.equal(assuntoRec.itens.assuntoId, "d1-a1");
    assert.equal(assuntoRec.itens.pontosEmAberto, 6);
    assert.equal(assuntoRec.itens.pendenciaPonderada, 6 * 0.75);
    assert.deepEqual(Object.keys(assuntoRec.numeros), ["acertoCerteza", "errosQueVoltam", "pontosResolvidos"]);
    assert.deepEqual(assuntoRec.numeros.errosQueVoltam, { atual: 0, anterior: 0 });
    assert.equal(assuntoRec.numeros.acertoCerteza.atual.questoes, 6); // os dias 30 a 32 estão na semana de referência (dias 28 a 34)

    assert.deepEqual([causaRec.itens.causa, causaRec.itens.tratamento, causaRec.numeros.fracao], ["Esqueci", "cartao-de-memoria", 1]);
    assert.deepEqual(nuncaRec.itens, { disciplinaId: "d1", assuntoIds: ["d1-a2"] }); // d1 pesa mais e ainda tem assunto sem teste
  });

  it("só traz o que existe: sem causa dominante e sem assunto nunca testado, a lista encolhe", () => {
    const m = new Montador();
    m.ponto("a").tentativa("a", 30, "ec", { mudanca: "x" });
    const recs = calcularTudo(m.diario, dia(40), C).leituraDaSemana.recomendacoes;
    assert.deepEqual(recs.map((r) => r.tipo), ["assunto-com-mais-pendencias"]);
    assert.deepEqual(calcularTudo(diarioVazio(), dia(40)).leituraDaSemana.recomendacoes, []);
  });
});

describe("Dados de exemplo", () => {
  it("nunca entram nos indicadores, mas aparecem nas listas do dia para o aluno ver o caderno funcionando", () => {
    const d = migrarV1({ v: 1, registros: [
      { id: "ex1", criado: 1, exemplo: true, data: dia(0), questao: "", ponto: "Exemplo", marquei: "A", gabarito: "B", certeza: "certeza", causa: "Esqueci", mudanca: "x" },
      { id: "ex2", criado: 2, exemplo: true, data: dia(2), questao: "", ponto: "Exemplo", marquei: "A", gabarito: "A", certeza: "certeza", causa: "", mudanca: "" },
    ] });
    const t = calcularTudo(d, dia(20));
    assert.equal(t.indicadores.questoesFeitas.total, 0);
    assert.equal(t.indicadores.situacaoDosPontos.concurso.acomp, 0);
    assert.equal(t.indicadores.causas.total.total, 0);
    assert.equal(t.indicadores.constancia.diasComEstudo30, 0);
    assert.equal(t.hoje.revisar.itens.length + t.hoje.tratar.pontos.length, 1);
  });
});
