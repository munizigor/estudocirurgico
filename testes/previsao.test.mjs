// Previsão dos próximos dias, usada pelo número no ícone do app e pelo lembrete.
// A conta de cada dia precisa ser a mesma que a tela de hoje mostraria naquele dia, se o aluno não fizesse nada até lá.
// Rodar com: npm test

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { calcularHoje, calcularPrevisao, calcularPorDemanda, contarPendentes, DIAS_DE_PREVISAO } from "../js/nucleo/index.js";
import { Montador, dia, aleatorio } from "./auxiliares.mjs";

const CONCURSO = { concursoId: "c1" };

// Conta exata: refaz o cálculo inteiro para cada dia.
function contasExatas(diario, de) {
  return Array.from({ length: DIAS_DE_PREVISAO }, (_, n) => contarPendentes(calcularHoje(diario, dia(de + n), CONCURSO)));
}

function diarioMisto(semente, { teto = 15 } = {}) {
  const sorte = aleatorio(semente);
  const m = new Montador({ tetoRevisoesDia: teto, disciplinas: [{ id: "d1" }, { id: "d2", peso: 2 }] });
  const leituras = ["ac", "ad", "ed", "ec"];
  for (let i = 0; i < 120; i++) {
    const id = "p" + i;
    m.ponto(id, { disciplina: i % 2 ? "d2" : "d1" });
    const vezes = 1 + Math.floor(sorte() * 4);
    for (let k = 0; k < vezes; k++) {
      // Sem anotação, o ponto fica em "falta tratar", que também entra na conta.
      m.tentativa(id, Math.floor(sorte() * 60), leituras[Math.floor(sorte() * 4)], { mudanca: sorte() < 0.85 ? "Anotação" : "" });
    }
  }
  m.sessao("s1", 50, { total: 20, acertosCerteza: 12 });
  return m.diario;
}

describe("Previsão das pendências", () => {
  it(`tem ${DIAS_DE_PREVISAO} dias, a partir de hoje, e o primeiro é a conta da tela de hoje`, () => {
    const diario = diarioMisto(7);
    const p = calcularPrevisao(diario, dia(60), CONCURSO);
    assert.equal(p.de, dia(60));
    assert.equal(p.contas.length, DIAS_DE_PREVISAO);
    assert.equal(p.contas[0], contarPendentes(calcularHoje(diario, dia(60), CONCURSO)));
  });

  for (const [semente, teto] of [[1, 15], [2, 5], [3, 40], [4, 0]]) {
    it(`bate com o cálculo completo de cada dia (semente ${semente}, teto ${teto})`, () => {
      const m = diarioMisto(semente, { teto });
      for (const de of [0, 30, 61, 90]) {
        assert.deepEqual(calcularPrevisao(m, dia(de), CONCURSO).contas, contasExatas(m, de), "a partir do dia " + de);
      }
    });
  }

  it("as revisões já feitas hoje ocupam o teto só hoje", () => {
    const m = new Montador({ tetoRevisoesDia: 3 });
    for (let i = 0; i < 6; i++) m.ponto("p" + i).tentativa("p" + i, 0, "ed", { mudanca: "Anotação" });
    m.ponto("r").tentativa("r", 0, "ed", { mudanca: "Anotação" }).tentativa("r", 10, "ac", { origem: "revisao" });
    m.ponto("s").tentativa("s", 0, "ed", { mudanca: "Anotação" }).tentativa("s", 10, "ac", { origem: "revisao" });
    const d = m.diario;
    assert.deepEqual(calcularPrevisao(d, dia(10), CONCURSO).contas, contasExatas(d, 10));
  });

  it("sai do cálculo por demanda sem refazer a lista de hoje", () => {
    const diario = diarioMisto(9);
    const r = calcularPorDemanda(diario, dia(60), CONCURSO);
    assert.deepEqual(r.previsao, calcularPrevisao(diario, dia(60), CONCURSO));
    assert.ok(r.calculadas().includes("hoje"));
  });

  it("um caderno vazio prevê zero em todos os dias", () => {
    const p = calcularPrevisao(new Montador().diario, dia(0), CONCURSO);
    assert.deepEqual(p.contas, Array(DIAS_DE_PREVISAO).fill(0));
  });
});

// O service worker lê a previsão sem importar o núcleo. As funções dele rodam aqui num escopo de mentira.
function funcoesDoServiceWorker() {
  const texto = readFileSync(new URL("../caderno/sw.js", import.meta.url), "utf8");
  const self = { addEventListener() {}, navigator: {} };
  return new Function("self", "caches", "indexedDB", "fetch", texto + "\nreturn { pendentesDoDia, hojeLocal, diasEntre, decidirLembrete };")(self, {}, {}, () => {});
}

describe("Número no ícone, lido pelo service worker", () => {
  const sw = funcoesDoServiceWorker();
  const previsao = { de: "2026-12-30", contas: [4, 5, 7] };

  it("usa a linha do dia, inclusive na virada do ano", () => {
    assert.equal(sw.pendentesDoDia(previsao, "2026-12-30"), 4);
    assert.equal(sw.pendentesDoDia(previsao, "2026-12-31"), 5);
    assert.equal(sw.pendentesDoDia(previsao, "2027-01-01"), 7);
  });

  it("depois do último dia previsto, fica no último número", () => {
    assert.equal(sw.pendentesDoDia(previsao, "2027-02-10"), 7);
  });

  it("sem previsão, com previsão estragada ou com o relógio voltando, não mostra número", () => {
    assert.equal(sw.pendentesDoDia(null, "2026-12-30"), 0);
    assert.equal(sw.pendentesDoDia({ de: "2026-12-30", contas: [] }, "2026-12-30"), 0);
    assert.equal(sw.pendentesDoDia({ de: "2026-12-30", contas: ["x"] }, "2026-12-30"), 0);
    assert.equal(sw.pendentesDoDia(previsao, "2026-12-29"), 0);
  });

  it("conta a data local do mesmo jeito que a página", () => {
    assert.equal(sw.hojeLocal(new Date(2027, 0, 9, 23, 59)), "2027-01-09");
    assert.equal(sw.diasEntre("2027-03-27", "2027-03-29"), 2);
  });
});

describe("Lembrete do dia, decidido pelo service worker", () => {
  const sw = funcoesDoServiceWorker();
  const base = { pendentes: 6, hoje: "2026-12-02", hora: 10, aberturaEm: "2026-12-01", ultimoLembrete: "2026-12-01", ligado: null, permitido: true };

  it("sai quando há pendências e o aluno ainda não abriu o caderno no dia", () => {
    assert.equal(sw.decidirLembrete(base), "Você tem 6 itens no caderno hoje.");
    assert.equal(sw.decidirLembrete({ ...base, pendentes: 1 }), "Você tem 1 item no caderno hoje.");
    assert.equal(sw.decidirLembrete({ ...base, aberturaEm: null, ultimoLembrete: null }), "Você tem 6 itens no caderno hoje.");
  });

  it("não sai sem pendências, com o caderno já aberto no dia ou com um lembrete já mostrado no dia", () => {
    assert.equal(sw.decidirLembrete({ ...base, pendentes: 0 }), null);
    assert.equal(sw.decidirLembrete({ ...base, aberturaEm: "2026-12-02" }), null);
    assert.equal(sw.decidirLembrete({ ...base, ultimoLembrete: "2026-12-02" }), null);
  });

  it("não sai sem permissão nem com o lembrete desligado", () => {
    assert.equal(sw.decidirLembrete({ ...base, permitido: false }), null);
    assert.equal(sw.decidirLembrete({ ...base, ligado: false }), null);
    assert.ok(sw.decidirLembrete({ ...base, ligado: true }));
  });

  it("só sai entre 8h e 21h59", () => {
    assert.equal(sw.decidirLembrete({ ...base, hora: 7 }), null);
    assert.ok(sw.decidirLembrete({ ...base, hora: 8 }));
    assert.ok(sw.decidirLembrete({ ...base, hora: 21 }));
    assert.equal(sw.decidirLembrete({ ...base, hora: 22 }), null);
  });
});
