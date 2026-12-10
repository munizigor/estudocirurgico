// A revisão antes da prova e a revisão geral, com o caso de exemplo do capítulo 8 do livro.
// Os três pontos são errados ou acertados na dúvida no dia 1 e recebem alta nos dias 9 e 10. A prova é no dia 60.

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { calcularHoje, calcularTudo } from "../js/nucleo/index.js";
import { Montador, dia } from "./auxiliares.mjs";

const CONCURSO = { concursoId: "c1" };

// O caso do livro até o dia n. Cada tentativa só entra se já aconteceu.
function casoDoLivro(dataProva, ate = 999, extras = []) {
  const m = new Montador({ dataProva });
  m.ponto("caput").ponto("reuniao").ponto("associacoes");
  const passos = [
    ["caput", 1, "ec", { mudanca: "Os dois conceitos lado a lado", causa: "Confundi" }],
    ["reuniao", 1, "ed", { mudanca: "A palavra e a operação", causa: "Pegadinha" }],
    ["associacoes", 1, "ad", { mudanca: "Cartão de memória", causa: "Esqueci" }],
    ["caput", 2, "ac"], ["reuniao", 2, "ad", { mudanca: "Revi o texto", causa: "Esqueci" }], ["associacoes", 2, "ac"],
    ["reuniao", 3, "ac"],
    ["caput", 9, "ac"], ["associacoes", 9, "ac"],
    ["reuniao", 10, "ac"],
    ["caput", 39, "ac"], ["associacoes", 39, "ac"],
    ["reuniao", 40, "ac"],
    ...extras,
  ];
  for (const [p, n, l, o] of passos) if (n <= ate) m.tentativa(p, n, l, o);
  return m.diario;
}

const ponto = (h, id) => h.pontos.find((p) => p.pontoId === id);

describe("Revisão antes da prova (capítulo 8)", () => {
  it("sem prova marcada, as revisões seguem os intervalos de 30, 60 e 120 dias", () => {
    const h = calcularTudo(casoDoLivro(null), dia(41), CONCURSO);
    assert.equal(ponto(h, "caput").proxima, dia(99));
    assert.equal(ponto(h, "reuniao").proxima, dia(100));
  });

  it("a revisão que cairia depois da prova vem para um quinto do tempo que faltava: dias 43 e 44", () => {
    const h = calcularTudo(casoDoLivro(dia(60)), dia(41), CONCURSO);
    assert.equal(ponto(h, "caput").proxima, dia(43));
    assert.equal(ponto(h, "associacoes").proxima, dia(43));
    assert.equal(ponto(h, "reuniao").proxima, dia(44));
    assert.equal(ponto(h, "caput").antesDaProva, true);
    // As revisões de controle dos dias 39 e 40 aconteceram normalmente.
    assert.equal(calcularTudo(casoDoLivro(dia(60), 38), dia(38), CONCURSO).pontos.find((p) => p.pontoId === "caput").proxima, dia(39));
  });

  it("a revisão antes da prova aparece na tela de hoje no dia marcado", () => {
    const h43 = calcularHoje(casoDoLivro(dia(60)), dia(43), CONCURSO);
    assert.deepEqual(h43.revisar.itens.map((x) => x.pontoId).sort(), ["associacoes", "caput"]);
    assert.equal(h43.revisar.itens[0].antesDaProva, true);
    const h44 = calcularHoje(casoDoLivro(dia(60)), dia(44), CONCURSO);
    assert.ok(h44.revisar.itens.some((x) => x.pontoId === "reuniao"));
  });

  it("depois da revisão antes da prova, o ponto não ganha outra antes dela", () => {
    const h = calcularTudo(casoDoLivro(dia(60), 999, [["caput", 43, "ac"]]), dia(45), CONCURSO);
    assert.equal(ponto(h, "caput").proxima, dia(163));
    assert.equal(ponto(h, "caput").antesDaProva, false);
  });

  it("um erro na revisão antes da prova traz o ponto de volta no dia seguinte, e a nova alta ganha outra revisão antes da prova", () => {
    let h = calcularTudo(casoDoLivro(dia(60), 999, [["caput", 43, "ed", { mudanca: "Revi", causa: "Esqueci" }]]), dia(43), CONCURSO);
    assert.equal(ponto(h, "caput").proxima, dia(44));
    const extras = [["caput", 43, "ed", { mudanca: "Revi", causa: "Esqueci" }], ["caput", 44, "ac"], ["caput", 51, "ac"]];
    h = calcularTudo(casoDoLivro(dia(60), 999, extras), dia(52), CONCURSO);
    assert.equal(ponto(h, "caput").situacao, "resolvido");
    // Alta no dia 51, faltavam 9 dias: um quinto dá cerca de 2.
    assert.equal(ponto(h, "caput").proxima, dia(53));
  });

  it("com a prova passada, nada muda", () => {
    const h = calcularTudo(casoDoLivro(dia(20)), dia(41), CONCURSO);
    assert.equal(ponto(h, "caput").proxima, dia(99));
  });
});

describe("Revisão geral (capítulo 8)", () => {
  it("começa no dia 39, quando faltam 21 dias, e só o caput entra", () => {
    const d = casoDoLivro(dia(60));
    assert.equal(calcularHoje(d, dia(38), CONCURSO).retaFinal.ativa, false);
    const r = calcularHoje(d, dia(39), CONCURSO).retaFinal;
    assert.equal(r.ativa, true);
    assert.deepEqual(r.itens.map((x) => x.pontoId), ["caput"]);
    assert.deepEqual(r.itens[0].motivos, ["erro-com-certeza"]);
  });
});
