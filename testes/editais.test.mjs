// Confere os editais modelo da pasta editais: o formato de cada arquivo e os números do edital da PMDF.

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const ler = (nome) => JSON.parse(readFileSync(new URL("../editais/" + nome, import.meta.url), "utf8"));
const indice = ler("indice.json");

describe("Editais modelo", () => {
  for (const entrada of indice.editais) {
    it(`${entrada.id} tem o formato esperado`, () => {
      const e = ler(entrada.arquivo);
      assert.equal(e.formato, 1);
      assert.equal(e.id, entrada.id);
      assert.ok(e.nome && e.banca);
      assert.ok(["certoErrado", "multipla4", "multipla5"].includes(e.tipoQuestao));
      assert.equal(typeof e.erradaAnulaCerta, "boolean");
      assert.ok(e.disciplinas.length > 0);
      const nomes = new Set();
      for (const d of e.disciplinas) {
        assert.ok(d.nome && !nomes.has(d.nome), "disciplina repetida ou sem nome: " + d.nome);
        nomes.add(d.nome);
        assert.ok(d.questoesNaProva > 0 && d.peso > 0, d.nome);
        assert.ok(d.assuntos.length > 0, d.nome);
        const itens = new Set();
        for (const a of d.assuntos) {
          assert.ok(a.item && a.nome, d.nome);
          assert.ok(!itens.has(a.item), `item repetido em ${d.nome}: ${a.item}`);
          itens.add(a.item);
        }
      }
    });
  }

  it("o edital da PMDF soma 80 questões, com 40 gerais e 40 específicas", () => {
    const e = ler("pmdf-cfp-2023.json");
    const soma = (grupo) => e.disciplinas.filter((d) => !grupo || d.grupo === grupo).reduce((s, d) => s + d.questoesNaProva, 0);
    assert.ok(Math.abs(soma() - 80) < 1e-9);
    assert.ok(Math.abs(soma("Conhecimentos Gerais") - 40) < 1e-9);
    assert.ok(Math.abs(soma("Conhecimentos Específicos") - 40) < 1e-9);
    assert.equal(e.disciplinas.length, 12);
    assert.deepEqual(
      e.disciplinas.filter((d) => !d.questoesEstimadas).map((d) => [d.nome, d.questoesNaProva]),
      [["Língua Portuguesa", 10], ["Língua Inglesa", 4], ["Matemática e Raciocínio Lógico", 9], ["Atualidades", 7], ["Legislação aplicável à PMDF", 10]],
    );
  });
});
