// Regras da Frente 2 que os cenários da seção 12 não cobrem: listas do dia, reta final, assuntos a testar,
// registro, avisos, edição de pontos e a criação do concurso a partir do edital modelo.

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  calcularPontos, calcularHoje, calcularRetaFinal, resumoSessao, pesosRelativos, validarDiario, validarNovaTentativa, validarNovaSessao,
  avisosDaTentativa, novaTentativa, novaSessao, fundirPontos, moverPonto, moverAssunto, registrarTeoriaRevista, criarConcursoDoModelo,
  fundirDiarios, diarioVazio, pontosAClassificar, migrarV1, calcularTudo,
} from "../js/nucleo/index.js";
import { Montador, dia } from "./auxiliares.mjs";

const CONCURSO = { concursoId: "c1" };
const base = (campos) => ({ criadoEm: 1, atualizadoEm: 1, apagadoEm: null, ...campos });
const ids = (lista) => lista.map((x) => x.pontoId);

// Acrescenta um assunto a uma disciplina do Montador.
function assunto(m, disciplinaId, n) {
  const id = `${disciplinaId}-a${n}`;
  if (!m.d.assuntos.some((a) => a.id === id)) m.d.assuntos.push(base({ id, disciplinaId, nome: "Assunto " + id, ordem: n }));
  return id;
}

function pontoEm(m, id, disciplina, n) {
  m.d.pontos.push(base({ id, assuntoId: assunto(m, disciplina, n), nome: "Ponto " + id, teoriaRevistaEm: null }));
  return m;
}

describe("Peso relativo da disciplina", () => {
  it("é questões vezes peso, dividido pela soma, e campo em branco vale 1", () => {
    const pesos = pesosRelativos([
      { id: "a", questoesNaProva: 10, peso: 2 }, { id: "b", questoesNaProva: 20, peso: 1 }, { id: "c", questoesNaProva: null, peso: null },
    ]);
    assert.ok(Math.abs(pesos.get("a") - 20 / 41) < 1e-12);
    assert.ok(Math.abs(pesos.get("b") - 20 / 41) < 1e-12);
    assert.ok(Math.abs(pesos.get("c") - 1 / 41) < 1e-12);
  });

  it("a disciplina provisória (pontos a classificar) recebe o peso médio", () => {
    const pesos = pesosRelativos([{ id: "a", questoesNaProva: 30, peso: 1 }, { id: "b", questoesNaProva: 10, peso: 1 }, { id: "x", provisorio: true }]);
    assert.equal(pesos.get("x"), 0.5);
    assert.equal(pesosRelativos([{ id: "x", provisorio: true }]).get("x"), 1);
  });
});

describe("Lista de revisão com questão", () => {
  it("as revisões já feitas hoje contam para o teto", () => {
    const m = new Montador({ tetoRevisoesDia: 15 });
    for (let i = 0; i < 20; i++) m.ponto("v" + String(i).padStart(2, "0")).tentativa("v" + String(i).padStart(2, "0"), i, "ed", { mudanca: "x" });
    for (let i = 0; i < 5; i++) m.ponto("r" + i).tentativa("r" + i, 0, "ec", { mudanca: "x" }).tentativa("r" + i, 30, "ac", { origem: "revisao" });
    const hoje = calcularHoje(m.diario, dia(30), CONCURSO).revisar;
    assert.equal(hoje.feitasHoje, 5);
    assert.equal(hoje.itens.length, 10);
    assert.equal(hoje.foraDoTeto, 10);
    assert.equal(hoje.teto, 15);
  });

  it("o teto do concurso vale, e sem teto vale o padrão de 15", () => {
    const m = new Montador({ tetoRevisoesDia: 3 });
    for (let i = 0; i < 6; i++) m.ponto("p" + i).tentativa("p" + i, i, "ed", { mudanca: "x" });
    assert.equal(calcularHoje(m.diario, dia(30), CONCURSO).revisar.itens.length, 3);
    const d = m.diario;
    d.concursos[0].tetoRevisoesDia = null;
    assert.equal(calcularHoje(d, dia(30), CONCURSO).revisar.teto, 15);
  });

  it("um ponto em falta tratar não entra na revisão, só na lista de tratar", () => {
    const d = new Montador().ponto("p1").tentativa("p1", 0, "ed", { mudanca: "" }).diario;
    const h = calcularHoje(d, dia(10), CONCURSO);
    assert.deepEqual(ids(h.tratar.pontos), ["p1"]);
    assert.deepEqual(h.revisar.itens, []);
  });

  it("ordem: última leitura ec, depois reincidências, peso, atraso e antiguidade, e cada critério só desempata o anterior", () => {
    // Reincidência: ed, ac, ed tem uma reincidência. O outro ponto tem a mesma data de revisão e nenhuma.
    let m = new Montador().ponto("sem").tentativa("sem", 10, "ed", { mudanca: "x" })
      .ponto("com").tentativa("com", 0, "ed", { mudanca: "x" }).tentativa("com", 2, "ac").tentativa("com", 10, "ed", { mudanca: "x" });
    assert.deepEqual(ids(calcularHoje(m.diario, dia(20), CONCURSO).revisar.itens), ["com", "sem"]);

    // ec vem na frente mesmo com menos atraso e sem reincidência.
    m = new Montador().ponto("ed-antigo").tentativa("ed-antigo", 0, "ed", { mudanca: "x" }).ponto("ec-novo").tentativa("ec-novo", 9, "ec", { mudanca: "x" });
    assert.deepEqual(ids(calcularHoje(m.diario, dia(20), CONCURSO).revisar.itens), ["ec-novo", "ed-antigo"]);

    // Peso: a disciplina que vale mais vem primeiro, com os demais critérios iguais.
    m = new Montador({ disciplinas: [{ id: "leve", questoesNaProva: 5, peso: 1 }, { id: "pesada", questoesNaProva: 30, peso: 1 }] });
    m.d.pontos.push(base({ id: "pl", assuntoId: "leve-a1", nome: "pl", teoriaRevistaEm: null }), base({ id: "pp", assuntoId: "pesada-a1", nome: "pp", teoriaRevistaEm: null }));
    m.tentativa("pl", 5, "ed", { mudanca: "x" }).tentativa("pp", 5, "ed", { mudanca: "x" });
    assert.deepEqual(ids(calcularHoje(m.diario, dia(20), CONCURSO).revisar.itens), ["pp", "pl"]);

    // Atraso: vence antes, está mais atrasado.
    m = new Montador().ponto("novo").tentativa("novo", 8, "ed", { mudanca: "x" }).ponto("velho").tentativa("velho", 2, "ed", { mudanca: "x" });
    const itens = calcularHoje(m.diario, dia(20), CONCURSO).revisar.itens;
    assert.deepEqual(ids(itens), ["velho", "novo"]);
    assert.ok(itens[0].atrasoDias > itens[1].atrasoDias);
  });

  it("cada ponto traz o motivo da posição, em dados", () => {
    const d = new Montador().ponto("a").tentativa("a", 0, "ec", { mudanca: "x" }).ponto("b").tentativa("b", 0, "ed", { mudanca: "x" }).diario;
    const [a, b] = calcularHoje(d, dia(10), CONCURSO).revisar.itens;
    assert.equal(a.motivo.principal, "erro-com-certeza");
    assert.equal(b.motivo.principal, "atraso");
    assert.equal(a.motivo.atrasoDias, 9);
  });

  it("o ponto que vence hoje entra na lista, e o que vence amanhã não", () => {
    const d = new Montador().ponto("hoje").tentativa("hoje", 4, "ed", { mudanca: "x" }).ponto("amanha").tentativa("amanha", 5, "ed", { mudanca: "x" }).diario;
    assert.deepEqual(ids(calcularHoje(d, dia(5), CONCURSO).revisar.itens), ["hoje"]);
  });
});

describe("Voltar à teoria e teoria revista", () => {
  it("o ponto sai da fila de questões e vai para a lista de voltar à teoria, com a contagem de teorias revistas", () => {
    const m = new Montador().ponto("p1").tentativa("p1", 0, "ed", { mudanca: "x" }).tentativa("p1", 1, "ec", { mudanca: "y" });
    const h = calcularHoje(m.diario, dia(5), CONCURSO);
    assert.deepEqual(ids(h.voltarTeoria), ["p1"]);
    assert.equal(h.voltarTeoria[0].teoriaRevisoes, 0);
    assert.deepEqual(h.revisar.itens, []);

    const revisto = registrarTeoriaRevista(m.diario, { pontoId: "p1", data: dia(2), agora: 9000 });
    const p = calcularPontos(revisto, dia(5))[0];
    assert.equal(p.voltarTeoria, false);
    assert.equal(p.proxima, dia(3));
    assert.equal(p.teoriaRevisoes, 1);
    assert.equal(registrarTeoriaRevista(revisto, { pontoId: "p1", data: dia(2), agora: 9500 }).pontos[0].teoriaRevisoes, 2);
  });

  it("a teoria revista antes do último erro não tira a marca", () => {
    const m = new Montador().ponto("p1").tentativa("p1", 0, "ed", { mudanca: "x" }).tentativa("p1", 4, "ed", { mudanca: "y" });
    const d = registrarTeoriaRevista(m.diario, { pontoId: "p1", data: dia(2), agora: 9000 });
    assert.equal(calcularPontos(d, dia(5))[0].voltarTeoria, true);
  });
});

describe("Assuntos a testar", () => {
  function edital() {
    const m = new Montador({ disciplinas: [{ id: "grande", questoesNaProva: 30, peso: 1 }, { id: "pequena", questoesNaProva: 10, peso: 1 }] });
    ["grande", "pequena"].forEach((d) => [1, 2, 3].forEach((n) => assunto(m, d, n)));
    return m;
  }

  it("nunca testado e frio, pela disciplina de maior peso, o nunca testado antes do frio, e depois a ordem do edital", () => {
    const m = edital();
    pontoEm(m, "pf", "grande", 2).tentativa("pf", 0, "ac");   // frio: última questão há mais de 30 dias
    pontoEm(m, "pq", "grande", 3).tentativa("pq", 90, "ac");  // recente: não aparece
    m.sessao("s1", 0, { total: 10, acertosCerteza: 5, disciplina: "pequena", assunto: "pequena-a1" }); // frio na disciplina pequena
    const lista = calcularHoje(m.diario, dia(100), CONCURSO).testar.itens;
    assert.deepEqual(lista.map((x) => [x.assuntoId, x.tipo]), [
      ["grande-a1", "nunca"], ["grande-a2", "frio"],
      ["pequena-a2", "nunca"], ["pequena-a3", "nunca"], ["pequena-a1", "frio"],
    ]);
    assert.equal(lista.find((x) => x.assuntoId === "grande-a2").diasSemQuestao, 100);
    assert.ok(lista[0].pesoRelativo > lista[2].pesoRelativo);
  });

  it("30 dias exatos ainda não é frio, e 31 é", () => {
    const m = edital();
    pontoEm(m, "p1", "grande", 1).tentativa("p1", 0, "ac");
    const frio = (n) => calcularHoje(m.diario, dia(n), CONCURSO).testar.itens.some((x) => x.assuntoId === "grande-a1");
    assert.equal(frio(30), false);
    assert.equal(frio(31), true);
  });

  it("a tentativa de memória não conta como questão, e a sessão só com disciplina não conta para o assunto", () => {
    const m = edital();
    pontoEm(m, "p1", "grande", 1).tentativa("p1", 0, "ac");
    m.d.tentativas.push({ id: "mem", criadoEm: 9000, atualizadoEm: 9000, apagadoEm: null, data: dia(99), pontoId: "p1", certeza: "certeza", modo: "memoria", acertou: true, causa: "", mudanca: "", origem: "revisao", sessaoId: null, simuladoId: null });
    m.sessao("s", 99, { total: 10, acertosCerteza: 5, disciplina: "grande" }); // sem assunto
    assert.ok(calcularHoje(m.diario, dia(100), CONCURSO).testar.itens.some((x) => x.assuntoId === "grande-a1" && x.tipo === "frio"));
  });

  it("os pontos a classificar não criam assunto a testar", () => {
    const d = migrarV1({ v: 1, registros: [{ id: "a", criado: 1, data: dia(0), questao: "", ponto: "Solto", marquei: "A", gabarito: "B", certeza: "certeza", causa: "Esqueci", mudanca: "x" }] });
    assert.deepEqual(calcularHoje(d, dia(5)).testar.itens, []);
  });
});

describe("Reta final", () => {
  function diarioComProva(dataProva) {
    const m = new Montador({ dataProva, disciplinas: [{ id: "leve", questoesNaProva: 10 }, { id: "pesada", questoesNaProva: 30 }] });
    m.d.pontos.push(base({ id: "lev", assuntoId: "leve-a1", nome: "lev", teoriaRevistaEm: null }), base({ id: "pes", assuntoId: "pesada-a1", nome: "pes", teoriaRevistaEm: null }));
    m.tentativa("lev", 0, "ec", { mudanca: "primeira" }).tentativa("lev", 3, "ac").tentativa("lev", 12, "ac"); // resolvido, mas já teve ec
    m.tentativa("pes", 0, "ed", { mudanca: "a" }).tentativa("pes", 1, "ac"); // em aberto
    m.ponto("limpo", { disciplina: "pesada" }); // ponto sem tentativa nem pendência não aparece
    m.d.pontos.push(base({ id: "ok", assuntoId: "pesada-a1", nome: "ok", teoriaRevistaEm: null }));
    m.tentativa("ok", 0, "ac").tentativa("ok", 3, "ac"); // só acertos com certeza: fora
    return m.diario;
  }

  it("é ativada quando faltam 21 dias ou menos, e antes disso não", () => {
    const d = diarioComProva(dia(100));
    assert.equal(calcularHoje(d, dia(78), CONCURSO).retaFinal.ativa, false);
    assert.equal(calcularHoje(d, dia(79), CONCURSO).retaFinal.ativa, true);
    assert.equal(calcularHoje(d, dia(100), CONCURSO).retaFinal.ativa, true);
    assert.equal(calcularHoje(d, dia(101), CONCURSO).retaFinal.ativa, false);
    assert.equal(calcularHoje(d, dia(78), CONCURSO).retaFinal.itens.length, 0);
  });

  it("reúne pontos que já tiveram ec, com reincidência ou em aberto, pela disciplina de maior peso, com as anotações em ordem", () => {
    const r = calcularHoje(diarioComProva(dia(100)), dia(90), CONCURSO).retaFinal;
    assert.equal(r.diasParaProva, 10);
    assert.deepEqual(ids(r.itens), ["pes", "lev"]);
    assert.deepEqual(r.itens.find((x) => x.pontoId === "lev").motivos, ["erro-com-certeza"]);
    assert.deepEqual(r.itens.find((x) => x.pontoId === "pes").motivos, ["nao-resolvido"]);
    assert.deepEqual(r.itens[1].anotacoes, [{ data: dia(0), texto: "primeira" }]);
    assert.equal("anotacoes" in JSON.parse(JSON.stringify(r.itens[1])), false, "as anotações são lidas sob demanda e não entram no JSON");
  });

  it("sem data de prova ela pode ser pedida a qualquer momento, mas não é ativada sozinha", () => {
    const d = diarioComProva(null);
    assert.equal(calcularHoje(d, dia(90), CONCURSO).retaFinal.ativa, false);
    assert.equal(calcularHoje(d, dia(90), CONCURSO).retaFinal.diasParaProva, null);
    assert.deepEqual(ids(calcularRetaFinal(d, dia(90), CONCURSO).itens), ["pes", "lev"]);
  });
});

describe("Sessão em lote", () => {
  it("a sessão que fecha não está incompleta, e a que tem detalhe a mais avisa que os números não fecham", () => {
    const m = new Montador().sessao("s1", 0, { total: 10, acertosCerteza: 8 });
    ["ec", "ed"].forEach((c, i) => m.ponto("p" + i).tentativa("p" + i, 0, c, { mudanca: "x", sessaoId: "s1" }));
    assert.deepEqual(resumoSessao(m.diario, "s1"), { faltamDetalhar: 0, incompleta: false, inconsistente: false });
    m.ponto("p9").tentativa("p9", 0, "ed", { mudanca: "x", sessaoId: "s1" });
    assert.deepEqual(resumoSessao(m.diario, "s1"), { faltamDetalhar: 0, incompleta: false, inconsistente: true });
    assert.equal(resumoSessao(m.diario, "nao-existe"), null);
  });

  it("a tentativa ligada à sessão que foi ac já está contada nos acertos com certeza", () => {
    const m = new Montador().sessao("s1", 0, { total: 10, acertosCerteza: 8 }).ponto("p1").tentativa("p1", 0, "ac", { sessaoId: "s1" });
    assert.equal(resumoSessao(m.diario, "s1").faltamDetalhar, 2);
  });

  it("o acerto com certeza registrado em lote não cria ponto nem agenda", () => {
    const d = new Montador().sessao("s1", 0, { total: 40, acertosCerteza: 40 }).diario;
    assert.equal(calcularPontos(d, dia(10)).length, 0);
    const h = calcularHoje(d, dia(10), CONCURSO);
    assert.deepEqual([h.tratar.pontos, h.tratar.sessoes, h.revisar.itens], [[], [], []]);
  });
});

describe("Registro: validação e avisos", () => {
  const boa = { data: dia(0), pontoId: "p1", marquei: "Certo", gabarito: "Errado", certeza: "duvida", causa: "Esqueci", origem: "estudo", modo: "questao" };

  it("a causa é obrigatória quando a leitura não é ac, e só nesse caso", () => {
    assert.deepEqual(validarNovaTentativa(boa), []);
    assert.deepEqual(validarNovaTentativa({ ...boa, causa: "" }), [{ campo: "causa", motivo: "obrigatorio" }]);
    assert.deepEqual(validarNovaTentativa({ ...boa, causa: "Inventada" }), [{ campo: "causa", motivo: "obrigatorio" }]);
    assert.deepEqual(validarNovaTentativa({ ...boa, certeza: "certeza", causa: "" }), [{ campo: "causa", motivo: "obrigatorio" }]); // errou tendo certeza
    assert.deepEqual(validarNovaTentativa({ ...boa, marquei: "Errado", gabarito: "Errado", certeza: "certeza", causa: "" }), []);
    // Acertar na dúvida também pede a causa, porque conta como pendência.
    assert.deepEqual(validarNovaTentativa({ ...boa, marquei: "Errado", gabarito: "Errado", certeza: "duvida", causa: "" }), [{ campo: "causa", motivo: "obrigatorio" }]);
  });

  it("a referência da questão e a mudança no material podem ficar em branco", () => {
    assert.deepEqual(validarNovaTentativa({ ...boa, referencia: "", mudanca: "" }), []);
  });

  it("pede os campos obrigatórios, na tentativa com questão e na de memória", () => {
    const campos = (t) => validarNovaTentativa(t).map((p) => p.campo).sort();
    assert.deepEqual(campos({ origem: "estudo", modo: "questao" }), ["certeza", "data", "gabarito", "marquei", "pontoId"]);
    assert.deepEqual(campos({ data: dia(0), pontoId: "p1", certeza: "certeza", origem: "revisao", modo: "memoria", causa: "Esqueci" }), ["acertou"]);
    assert.deepEqual(campos({ data: dia(0), pontoId: "p1", certeza: "certeza", origem: "revisao", modo: "memoria", acertou: true }), []);
    assert.deepEqual(campos({ ...boa, data: "2026-02-30" }), ["data"]);
    assert.deepEqual(campos({ ...boa, origem: "outra" }), ["origem"]);
  });

  it("a sessão pede total de pelo menos 1 e acertos entre zero e o total", () => {
    const s = { data: dia(0), disciplinaId: "d1", total: 40, acertosCerteza: 31, tipo: "estudo" };
    assert.deepEqual(validarNovaSessao(s), []);
    assert.deepEqual(validarNovaSessao({ ...s, acertosCerteza: 0 }), []);
    assert.deepEqual(validarNovaSessao({ ...s, acertosCerteza: 40 }), []);
    assert.deepEqual(validarNovaSessao({ ...s, total: 0, acertosCerteza: 0 }), [{ campo: "total", motivo: "invalido" }]);
    assert.deepEqual(validarNovaSessao({ ...s, acertosCerteza: 41 }), [{ campo: "acertosCerteza", motivo: "invalido" }]);
    assert.deepEqual(validarNovaSessao({ ...s, acertosCerteza: -1 }), [{ campo: "acertosCerteza", motivo: "invalido" }]);
    assert.deepEqual(validarNovaSessao({ ...s, tipo: "x" }), [{ campo: "tipo", motivo: "invalido" }]);
  });

  it("avisa de questão repetida e de novo exame no mesmo dia, sem bloquear", () => {
    const m = new Montador().ponto("p1").tentativa("p1", 0, "ed", { mudanca: "x", referencia: "Cebraspe 2021 q12", id: "antiga" });
    const d = m.diario;
    const rev = (extra) => novaTentativa({ data: dia(5), pontoId: "p1", marquei: "Certo", gabarito: "Certo", certeza: "certeza", origem: "revisao", referencia: "Outra", ...extra }, { id: "nova", agora: 9000 });
    assert.deepEqual(avisosDaTentativa(d, rev({})), []);
    assert.deepEqual(avisosDaTentativa(d, rev({ referencia: " CEBRASPE 2021  Q12 " })), [{ tipo: "questao-repetida" }]);
    assert.deepEqual(avisosDaTentativa(d, rev({ data: dia(0) })), [{ tipo: "mesmo-dia", tentativaAnteriorId: "antiga" }]);
    assert.deepEqual(avisosDaTentativa(d, rev({ data: dia(0), referencia: "cebraspe 2021 q12" })).map((a) => a.tipo), ["questao-repetida", "mesmo-dia"]);
    // Só a revisão é avisada, e a tentativa de memória não tem questão para repetir.
    assert.deepEqual(avisosDaTentativa(d, rev({ origem: "estudo", referencia: "Cebraspe 2021 q12" })), []);
    assert.deepEqual(avisosDaTentativa(d, rev({ modo: "memoria", acertou: true, referencia: "Cebraspe 2021 q12" })), []);
    // Sem referência não há como saber se repetiu.
    assert.deepEqual(avisosDaTentativa(d, rev({ referencia: "" })), []);
  });

  it("as fábricas criam entidades que passam na validação do diário", () => {
    const d = new Montador().ponto("p1").diario;
    d.tentativas.push(novaTentativa({ data: dia(0), pontoId: "p1", marquei: "A", gabarito: "B", certeza: "duvida", causa: "Pegadinha" }, { id: "t1", agora: 5 }));
    d.sessoes.push(novaSessao({ data: dia(0), disciplinaId: "d1", total: 10, acertosCerteza: 4 }, { id: "s1", agora: 5 }));
    assert.deepEqual(validarDiario(d), []);
  });
});

describe("Tentativa de memória", () => {
  it("move a agenda e conta para o teto, mas não é questão feita", () => {
    const m = new Montador().ponto("p1").tentativa("p1", 0, "ec", { mudanca: "x" });
    const d = m.diario;
    d.tentativas.push({ id: "mem", criadoEm: 9000, atualizadoEm: 9000, apagadoEm: null, data: dia(10), pontoId: "p1", certeza: "certeza", modo: "memoria", acertou: true, causa: "", mudanca: "", origem: "revisao", sessaoId: null, simuladoId: null });
    assert.deepEqual(validarDiario(d), []);
    const t = calcularTudo(d, dia(10), CONCURSO);
    assert.equal(t.hoje.revisar.feitasHoje, 1);
    assert.equal(t.indicadores.questoesFeitas.total, 1);
    assert.equal(t.pontos[0].ultimaLeitura, "ac");
    assert.equal(t.pontos[0].proxima, dia(17));
  });
});

describe("Edição de pontos", () => {
  it("fundir não altera o diário recebido, soma as revisões de teoria e guarda a teoria mais recente", () => {
    const m = new Montador().ponto("a").ponto("b").tentativa("a", 0, "ed", { mudanca: "x" }).tentativa("b", 1, "ed", { mudanca: "y" });
    m.d.pontos[0].teoriaRevistaEm = dia(2); m.d.pontos[0].teoriaRevisoes = 1;
    m.d.pontos[1].teoriaRevistaEm = dia(5); m.d.pontos[1].teoriaRevisoes = 2;
    const d = m.diario;
    const antes = structuredClone(d);
    const f = fundirPontos(d, { origemId: "b", destinoId: "a", agora: 9000 });
    assert.deepEqual(d, antes);
    const destino = f.pontos.find((p) => p.id === "a");
    assert.equal(destino.teoriaRevistaEm, dia(5));
    assert.equal(destino.teoriaRevisoes, 3);
    assert.deepEqual(f.pontos.find((p) => p.id === "b"), { id: "b", criadoEm: m.d.pontos[1].criadoEm, atualizadoEm: 9000, apagadoEm: 9000, fundidoEm: "a" });
    assert.deepEqual(validarDiario(f), []);
    assert.throws(() => fundirPontos(d, { origemId: "a", destinoId: "a", agora: 1 }), /dois pontos diferentes/);
    assert.throws(() => fundirPontos(d, { origemId: "zzz", destinoId: "a", agora: 1 }), /Não achei/);
  });

  it("a tentativa que chega de outro aparelho apontando para o ponto fundido cai no destino", () => {
    const base0 = new Montador().ponto("a").ponto("b").tentativa("a", 0, "ed", { mudanca: "x", id: "t1" }).diario;
    const aparelhoA = fundirPontos(base0, { origemId: "b", destinoId: "a", agora: 9000 });
    const aparelhoB = structuredClone(base0);
    aparelhoB.tentativas.push(structuredClone({ ...base0.tentativas[0], id: "t2", pontoId: "b", data: dia(4), mudanca: "y" }));
    const { diario } = fundirDiarios(aparelhoA, aparelhoB);
    const pontos = calcularPontos(diario, dia(10));
    assert.equal(pontos.length, 1);
    assert.equal(pontos[0].pontoId, "a");
    assert.equal(pontos[0].tentativas, 2);
    assert.equal(fundirDiarios(aparelhoB, aparelhoA).diario.pontos.find((p) => p.id === "b").fundidoEm, "a");
  });

  it("mover ponto e mover assunto preservam o histórico", () => {
    const m = new Montador({ disciplinas: [{ id: "d1" }, { id: "d2" }] }).ponto("p1").tentativa("p1", 0, "ed", { mudanca: "x" });
    m.sessao("s1", 0, { total: 10, acertosCerteza: 5, disciplina: "d1", assunto: "d1-a1" });
    const movido = moverPonto(m.diario, { pontoId: "p1", assuntoId: "d2-a1", agora: 9000 });
    assert.equal(calcularPontos(movido, dia(5))[0].assuntoId, "d2-a1");
    assert.equal(movido.tentativas.length, 1);
    const assuntoMovido = moverAssunto(m.diario, { assuntoId: "d1-a1", disciplinaId: "d2", agora: 9000 });
    assert.equal(assuntoMovido.assuntos.find((a) => a.id === "d1-a1").disciplinaId, "d2");
    assert.equal(assuntoMovido.sessoes[0].disciplinaId, "d2");
    assert.equal(calcularTudo(assuntoMovido, dia(5), CONCURSO).pontos[0].disciplinaId, "d2");
    // Mover para o mesmo lugar não mexe em nada.
    assert.deepEqual(moverPonto(m.diario, { pontoId: "p1", assuntoId: "d1-a1", agora: 9000 }), m.diario);
  });
});

describe("Concurso a partir do edital modelo", () => {
  const modelo = JSON.parse(readFileSync(new URL("../editais/pmdf-cfp-2023.json", import.meta.url), "utf8"));

  it("cria o concurso, as 12 disciplinas e os 236 assuntos, e o diário continua válido", () => {
    const d = criarConcursoDoModelo(diarioVazio(), modelo, { agora: 5000, dataProva: "2027-05-23" });
    assert.deepEqual(validarDiario(d), []);
    assert.equal(d.concursos.length, 1);
    assert.equal(d.disciplinas.length, 12);
    assert.equal(d.assuntos.length, 236);
    assert.equal(d.concursos[0].banca, "Instituto AOCP");
    assert.equal(d.concursos[0].erradaAnulaCerta, false);
    assert.equal(d.concursos[0].dataProva, "2027-05-23");
    assert.equal(d.concursos[0].modeloId, "pmdf-cfp-2023");
    assert.ok(d.assuntos.find((a) => a.nome === "Consumação e tentativa"));
  });

  it("os pesos relativos seguem a distribuição da prova e somam 1", () => {
    const d = criarConcursoDoModelo(diarioVazio(), modelo, { agora: 5000 });
    const pesos = pesosRelativos(d.disciplinas);
    assert.ok(Math.abs([...pesos.values()].reduce((s, v) => s + v, 0) - 1) < 1e-12);
    const peso = (nome) => pesos.get(d.disciplinas.find((x) => x.nome === nome).id);
    assert.ok(Math.abs(peso("Língua Portuguesa") - 10 / 80) < 1e-12);
    assert.ok(Math.abs(peso("Criminologia") - 4 / 80) < 1e-12);
  });

  it("o mesmo modelo criado em dois aparelhos se funde no mesmo concurso, e criar de novo no mesmo aparelho exige outro idBase", () => {
    const a = criarConcursoDoModelo(diarioVazio(), modelo, { agora: 5000 });
    const b = criarConcursoDoModelo(diarioVazio(), modelo, { agora: 5000 });
    const { diario, relatorio } = fundirDiarios(a, b);
    assert.equal(relatorio.acrescentados, 0);
    assert.equal(diario.assuntos.length, 236);
    assert.throws(() => criarConcursoDoModelo(a, modelo, { agora: 6000 }), /Já existe um concurso/);
    const segundo = criarConcursoDoModelo(a, modelo, { agora: 6000, idBase: "pmdf-2027" });
    assert.equal(segundo.concursos.length, 2);
    assert.deepEqual(validarDiario(segundo), []);
  });

  it("dá para estudar nele: o ponto classificado entra nas contas, e a sugestão de disciplina usa o nome da disciplina", () => {
    let d = criarConcursoDoModelo(diarioVazio(), modelo, { agora: 5000 });
    const v1 = migrarV1({ v: 1, registros: [
      { id: "a", criado: 1, data: dia(0), questao: "", ponto: "Penal militar: deserção", marquei: "A", gabarito: "B", certeza: "certeza", causa: "Esqueci", mudanca: "x" },
      { id: "b", criado: 2, data: dia(0), questao: "", ponto: "Língua Portuguesa, crase", marquei: "A", gabarito: "B", certeza: "certeza", causa: "Esqueci", mudanca: "x" },
      { id: "c", criado: 3, data: dia(0), questao: "", ponto: "Assunto sem disciplina", marquei: "A", gabarito: "B", certeza: "certeza", causa: "Esqueci", mudanca: "x" },
    ] });
    d = fundirDiarios(d, v1).diario;
    const nomeDe = (id) => (d.disciplinas.find((x) => x.id === id) || {}).nome ?? null;
    const sugestoes = Object.fromEntries(pontosAClassificar(d).map((x) => [x.nome, nomeDe(x.disciplinaSugeridaId)]));
    assert.equal(sugestoes["Penal militar: deserção"], "Noções de Direito Penal Militar");
    assert.equal(sugestoes["Língua Portuguesa, crase"], "Língua Portuguesa");
    assert.equal(sugestoes["Assunto sem disciplina"], null);

    // Classificado o ponto, ele passa a pesar pela disciplina escolhida.
    const alvo = d.assuntos.find((a) => a.nome === "Crimes propriamente militares");
    const pontoDeserção = d.pontos.find((p) => p.nome === "Penal militar: deserção");
    d = moverPonto(d, { pontoId: pontoDeserção.id, assuntoId: alvo.id, agora: 9000 });
    const t = calcularTudo(d, dia(5), { concursoId: "pmdf-cfp-2023" });
    const p = t.pontos.find((x) => x.nome === "Penal militar: deserção");
    assert.ok(Math.abs(p.pesoRelativo - 6 / 80) < 1e-12);
    const aindaSoltos = t.pontos.filter((x) => x.pesoRelativo === 1 / 12).map((x) => x.nome).sort();
    assert.deepEqual(aindaSoltos, ["Assunto sem disciplina", "Língua Portuguesa, crase"]);
  });
});

describe("Criar, alterar e apagar entidades", () => {
  const ctx = (id) => ({ id, agora: 5000 });

  it("monta um concurso do zero, com disciplinas, assuntos e pontos, e o diário continua válido e calculável", async () => {
    const { novoConcurso, novaDisciplina, novoAssunto, novoPonto, criarEntidade } = await import("../js/nucleo/index.js");
    let d = diarioVazio();
    d = criarEntidade(d, "concursos", novoConcurso({ nome: "Meu concurso", banca: "FGV", tetoRevisoesDia: 10 }, ctx("c")));
    d = criarEntidade(d, "disciplinas", novaDisciplina({ concursoId: "c", nome: "Português", questoesNaProva: 20, peso: 2 }, ctx("d")));
    d = criarEntidade(d, "assuntos", novoAssunto({ disciplinaId: "d", nome: "Crase", ordem: 1 }, ctx("a")));
    d = criarEntidade(d, "pontos", novoPonto({ assuntoId: "a", nome: "  Crase antes de pronome  " }, ctx("p")));
    d = criarEntidade(d, "tentativas", novaTentativa({ data: dia(0), pontoId: "p", marquei: "A", gabarito: "B", certeza: "certeza", causa: "Esqueci" }, ctx("t")));
    assert.deepEqual(validarDiario(d), []);
    assert.equal(d.pontos[0].nome, "Crase antes de pronome");
    assert.equal(calcularTudo(d, dia(5)).hoje.tratar.pontos.length, 1);
    assert.equal(d.concursos[0].tipoQuestao, "certoErrado");
  });

  it("recusa o id repetido e a lista que não existe, e não altera o diário recebido", async () => {
    const { criarEntidade, novoConcurso } = await import("../js/nucleo/index.js");
    const d = criarEntidade(diarioVazio(), "concursos", novoConcurso({ nome: "A" }, ctx("c")));
    const antes = structuredClone(d);
    assert.throws(() => criarEntidade(d, "concursos", novoConcurso({ nome: "B" }, ctx("c"))), /Já existe/);
    assert.throws(() => criarEntidade(d, "outra", { id: "x" }), /Não existe a lista/);
    assert.deepEqual(d, antes);
  });

  it("atualizar muda só os campos pedidos, marca o momento e protege o id e as datas", async () => {
    const { atualizarEntidade } = await import("../js/nucleo/index.js");
    const m = new Montador({ disciplinas: [{ id: "d1", questoesNaProva: 10, peso: 1 }] });
    const d = atualizarEntidade(m.diario, "disciplinas", "d1", { peso: 3, id: "outro", criadoEm: 0, apagadoEm: 9 }, 9000);
    const nova = d.disciplinas[0];
    assert.deepEqual([nova.peso, nova.id, nova.atualizadoEm, nova.apagadoEm], [3, "d1", 9000, null]);
    assert.equal(nova.criadoEm, m.diario.disciplinas[0].criadoEm);
    assert.equal(m.diario.disciplinas[0].peso, 1);
    assert.throws(() => atualizarEntidade(m.diario, "disciplinas", "nada", { peso: 1 }, 1), /Não achei/);
  });

  it("apagar deixa só o id e as datas, vale em outro aparelho, e a entidade some dos cálculos", async () => {
    const { apagarNoDiario } = await import("../js/nucleo/index.js");
    const m = new Montador().ponto("p1").tentativa("p1", 0, "ed", { mudanca: "x" });
    const d = apagarNoDiario(m.diario, "pontos", "p1", 9000);
    assert.deepEqual(d.pontos[0], { id: "p1", criadoEm: m.diario.pontos[0].criadoEm, atualizadoEm: 9000, apagadoEm: 9000 });
    assert.deepEqual(validarDiario(d), []);
    assert.equal(calcularPontos(d, dia(5)).length, 0);
    assert.equal(fundirDiarios(m.diario, d).diario.pontos[0].apagadoEm, 9000);
    assert.throws(() => apagarNoDiario(d, "pontos", "p1", 9500), /Não achei/);
  });

  it("acha o ponto pelo nome sem acento, maiúsculas nem espaços repetidos, e ignora o apagado e o fundido", async () => {
    const { acharPontoPorNome, apagarNoDiario } = await import("../js/nucleo/index.js");
    const m = new Montador().ponto("a", { nome: "Constitucional, penas vedadas" }).ponto("b", { nome: "Outro" });
    assert.equal(acharPontoPorNome(m.diario, "  CONSTITUCIONAL,   penas VEDADAS ").id, "a");
    assert.equal(acharPontoPorNome(m.diario, "constitucional penas"), null);
    assert.equal(acharPontoPorNome(m.diario, ""), null);
    assert.equal(acharPontoPorNome(apagarNoDiario(m.diario, "pontos", "a", 9), "Constitucional, penas vedadas"), null);
    assert.equal(acharPontoPorNome(fundirPontos(m.diario, { origemId: "b", destinoId: "a", agora: 9 }), "Outro"), null);
  });

  it("o simulado pede que acertos, erros e brancos somem o total em cada disciplina", async () => {
    const { validarNovoSimulado, novoSimulado } = await import("../js/nucleo/index.js");
    const ok = { data: dia(0), disciplinas: [{ disciplinaId: "d1", total: 20, acertos: 12, erros: 6, brancos: 2 }] };
    assert.deepEqual(validarNovoSimulado(ok), []);
    assert.deepEqual(validarNovoSimulado({ ...ok, disciplinas: [{ ...ok.disciplinas[0], brancos: 1 }] }), [{ campo: "disciplinas.0", motivo: "nao-fecha" }]);
    assert.deepEqual(validarNovoSimulado({ data: "x", disciplinas: [] }).map((p) => p.campo), ["data", "disciplinas"]);
    assert.equal(novoSimulado({ ...ok, disciplinas: [{ disciplinaId: "d1", total: 2, acertos: 1, erros: 1 }] }, ctx("s")).disciplinas[0].brancos, 0);
  });
});

describe("Cálculo por demanda", () => {
  it("devolve o mesmo que o cálculo completo, calculando cada parte só quando é lida e uma vez só", async () => {
    const { calcularPorDemanda } = await import("../js/nucleo/index.js");
    const m = new Montador({ dataProva: dia(60) }).ponto("p1").tentativa("p1", 0, "ec", { mudanca: "x" }).sessao("s1", 1, { total: 10, acertosCerteza: 5 });
    const completo = calcularTudo(m.diario, dia(50), CONCURSO);
    const lazy = calcularPorDemanda(m.diario, dia(50), CONCURSO);
    assert.deepEqual(lazy.calculadas(), []);
    assert.deepEqual(lazy.hoje, completo.hoje);
    assert.deepEqual(lazy.calculadas(), ["hoje"]);
    assert.equal(lazy.hoje, lazy.hoje, "a segunda leitura devolve o mesmo objeto");
    assert.deepEqual(lazy.leituraDaSemana, completo.leituraDaSemana);
    assert.deepEqual(lazy.calculadas().sort(), ["causaDominante", "hoje", "indicadores", "leituraDaSemana"]);
    assert.deepEqual(JSON.parse(JSON.stringify(lazy)), JSON.parse(JSON.stringify(completo)));
    assert.deepEqual(Object.keys(lazy), Object.keys(completo));
  });
});

describe("Ponte no lugar e validações avulsas", () => {
  const reg = (id, n, ponto, extra = {}) => ({ id, criado: 1000 + n, data: dia(n), questao: "Q" + id, ponto, marquei: "Certo", gabarito: "Errado", certeza: "certeza", causa: "Esqueci", mudanca: "x", ...extra });

  it("aplicarRegistros dá o mesmo diário que diarioDosRegistros e avisa exatamente o que mudou", async () => {
    const { aplicarRegistros, diarioDosRegistros } = await import("../js/nucleo/index.js");
    const um = diarioDosRegistros([reg("a", 0, "Ponto A"), reg("b", 2, "Ponto B"), reg("ex", 3, "Exemplo", { exemplo: true })], diarioVazio(), 9000);
    const novos = [reg("a", 0, "Ponto A", { mudanca: "editada" }), reg("c", 5, "Ponto C"), reg("ex", 3, "Exemplo", { exemplo: true })]; // b sumiu, a mudou, c é nova
    const esperado = diarioDosRegistros(novos, um, 12000);
    const noLugar = structuredClone(um);
    const tocados = [];
    const removidos = [];
    aplicarRegistros(novos, noLugar, 12000, (c, e) => tocados.push(c + ":" + e.id), (c, id) => removidos.push(c + ":" + id));
    assert.deepEqual(noLugar, esperado);
    assert.deepEqual(tocados.sort(), ["pontos:" + esperado.pontos.find((p) => p.nome === "Ponto C").id, "tentativas:a", "tentativas:b", "tentativas:c"].sort());
    assert.deepEqual(removidos, []);
    // Sem nada que mudar, nada é avisado.
    const quieto = [];
    aplicarRegistros(registrosDoDiarioPara(noLugar), noLugar, 99999, (c, e) => quieto.push(c + ":" + e.id), (c, id) => quieto.push("r" + c + ":" + id));
    assert.deepEqual(quieto, []);
  });

  it("apagar o exemplo avisa as remoções de vez, sem lápides", async () => {
    const { aplicarRegistros, diarioDosRegistros } = await import("../js/nucleo/index.js");
    const d = diarioDosRegistros([reg("ex1", 0, "Exemplo", { exemplo: true }), reg("ex2", 2, "Exemplo", { exemplo: true })], diarioVazio(), 9000);
    const removidos = [];
    const tocados = [];
    aplicarRegistros([], d, 12000, (c, e) => tocados.push(c + ":" + e.id), (c, id) => removidos.push(c + ":" + id));
    assert.deepEqual(tocados, []);
    assert.deepEqual(removidos.filter((x) => x.startsWith("tentativas")).sort(), ["tentativas:ex1", "tentativas:ex2"]);
    assert.ok(removidos.some((x) => x.startsWith("pontos:")) && removidos.some((x) => x.startsWith("concursos:")));
    for (const c of ["concursos", "disciplinas", "assuntos", "pontos", "tentativas"]) assert.deepEqual(d[c], [], c);
  });

  it("validarEntidade confere uma entidade avulsa", async () => {
    const { validarEntidade } = await import("../js/nucleo/index.js");
    assert.equal(validarEntidade("pontos", base({ id: "p", assuntoId: "a", nome: "x" })), null);
    assert.match(validarEntidade("pontos", base({ id: "p", nome: "x" })), /ponto sem assunto/);
    assert.match(validarEntidade("tentativas", base({ id: "t", data: "2026-02-30", pontoId: "p", certeza: "certeza", marquei: "A", gabarito: "A" })), /data válida/);
    assert.match(validarEntidade("sessoes", base({ id: "s", data: dia(0), disciplinaId: "d", total: 5, acertosCerteza: 6 })), /fora do total/);
    assert.equal(validarEntidade("pontos", { id: "p", criadoEm: 1, atualizadoEm: 2, apagadoEm: 3 }), null, "a lápide só pede id e datas");
    assert.match(validarEntidade("outra", base({ id: "x" })), /lista desconhecida/);
  });

  it("validarModelo aceita o edital da PMDF e recusa os defeitos mais comuns", async () => {
    const { validarModelo } = await import("../js/nucleo/index.js");
    const modelo = JSON.parse(readFileSync(new URL("../editais/pmdf-cfp-2023.json", import.meta.url), "utf8"));
    assert.deepEqual(validarModelo(modelo), []);
    const mexe = (f) => { const m = structuredClone(modelo); f(m); return validarModelo(m); };
    assert.match(mexe((m) => { m.formato = 2; })[0], /formato/);
    assert.match(mexe((m) => { m.tipoQuestao = "x"; })[0], /tipo de questão/);
    assert.match(mexe((m) => { m.disciplinas[0].peso = 0; })[0], /questões ou peso/);
    assert.match(mexe((m) => { m.disciplinas[1].nome = m.disciplinas[0].nome; })[0], /repetida/);
    assert.match(mexe((m) => { m.disciplinas[0].assuntos[1].item = m.disciplinas[0].assuntos[0].item; })[0], /item repetido/);
    assert.match(mexe((m) => { m.disciplinas = []; })[0], /sem disciplinas/);
    assert.match(validarModelo(null)[0], /não é um objeto/);
    assert.throws(() => criarConcursoDoModelo(diarioVazio(), { ...modelo, disciplinas: [] }, { agora: 1 }), /não passou na validação/);
  });

  it("a ordem das listas não depende da ordem em que as entidades estão guardadas", async () => {
    const m = new Montador();
    for (let i = 0; i < 12; i++) m.ponto("p" + String(i).padStart(2, "0")).tentativa("p" + String(i).padStart(2, "0"), i % 5, "ed", { mudanca: "x" });
    const normal = m.diario;
    const embaralhado = structuredClone(normal);
    embaralhado.tentativas.reverse();
    embaralhado.pontos.reverse();
    const a = calcularTudo(normal, dia(30), CONCURSO);
    const b = calcularTudo(embaralhado, dia(30), CONCURSO);
    assert.deepEqual(a.pontos.map((p) => p.pontoId), b.pontos.map((p) => p.pontoId));
    assert.deepEqual(a.pontos.map((p) => p.pontoId), [...a.pontos.map((p) => p.pontoId)].sort());
    assert.deepEqual(a.hoje, b.hoje);
    assert.deepEqual(calcularPontos(normal, dia(30)).map((p) => p.pontoId), calcularPontos(embaralhado, dia(30)).map((p) => p.pontoId));
    const solto = migrarV1({ v: 1, registros: ["Zebra", "abelha", "Cachorro"].map((n, i) => ({ id: "r" + i, criado: i, data: dia(0), questao: "", ponto: n, marquei: "A", gabarito: "B", certeza: "certeza", causa: "Esqueci", mudanca: "x" })) });
    assert.deepEqual(pontosAClassificar(solto).map((x) => x.nome), ["abelha", "Cachorro", "Zebra"]);
  });
});

function registrosDoDiarioPara(d) {
  return d.tentativas.filter((t) => !t.apagadoEm).map((t) => {
    const ponto = d.pontos.find((p) => p.id === t.pontoId);
    return { id: t.id, criado: t.criadoEm, data: t.data, questao: t.referencia, ponto: ponto.nome, marquei: t.marquei, gabarito: t.gabarito, certeza: t.certeza, causa: t.causa, mudanca: t.mudanca, ...(t.exemplo ? { exemplo: true } : {}) };
  });
}
