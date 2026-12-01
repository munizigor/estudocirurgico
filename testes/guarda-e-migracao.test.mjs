// Testes da primeira frente: migração da versão 1, cópia e fusão entre aparelhos.
// Completam os cenários 16 a 19 com as garantias que o documento descreve em texto.

import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  calcularPontos, migrarV1, exportarCopia, importarCopia, lerCopia, fundirDiarios, validarDiario,
  pontosAClassificar, sugerirDisciplina, inicioDaSemana, difDias, somaDias, dataValida,
} from "../js/nucleo/index.js";
import { Montador, dia, logicaV1, aleatorio } from "./auxiliares.mjs";

const SITUACAO_V1 = { sem: "sem", tratar: "tratar", acomp: "acomp", resolvido: "resolvido" };

// Monta um diário da versão 1 sorteado, com vários pontos e sequências de tamanhos diferentes.
function diarioV1Sorteado(semente, registros = 300) {
  const sorte = aleatorio(semente);
  const nomes = ["Penal, crimes contra a pessoa", "PENAL,  crimes contra a pessoa", "Constitucional, remédios", "Português: crase", "Administrativo - atos", "Lógica, equivalências", "Constitucional, penas vedadas", "Processo penal: inquérito"];
  const lista = [];
  for (let i = 0; i < registros; i++) {
    const acertou = sorte() < 0.6;
    lista.push({
      id: "r" + i, criado: 1000 + i, data: dia(Math.floor(sorte() * 90)),
      questao: "Questão " + i, ponto: nomes[Math.floor(sorte() * nomes.length)],
      marquei: "Certo", gabarito: acertou ? "Certo" : "Errado",
      certeza: sorte() < 0.6 ? "certeza" : "duvida",
      causa: sorte() < 0.5 ? "Esqueci" : "", mudanca: sorte() < 0.6 ? "Anotação" : "",
    });
  }
  return { v: 1, registros: lista, ultimaCopia: null, exemplo: false };
}

describe("Migração da versão 1", () => {
  it("a situação de cada ponto migrado é igual à da versão 1, e a data só muda no ponto resolvido", () => {
    const v1 = logicaV1();
    for (const semente of [1, 2, 3, 4, 5]) {
      // Poucos registros por ponto em algumas sementes, para cobrir sequências curtas.
      const estado = diarioV1Sorteado(semente, semente % 2 ? 300 : 24);
      const esperado = new Map(v1.pontos(estado.registros).map((p) => [p.chave, p]));
      const diario = migrarV1(estado);
      assert.deepEqual(validarDiario(diario), []);
      const calculados = calcularPontos(diario, dia(90));
      assert.equal(calculados.length, esperado.size);
      for (const p of calculados) {
        const chave = p.nome.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
        const e = esperado.get(chave);
        assert.ok(e, "ponto sem par na versão 1: " + p.nome);
        assert.equal(p.situacao, SITUACAO_V1[e.sit], p.nome);
        assert.equal(p.tentativas, e.seq.length);
        // No ponto resolvido a data pode ser outra, pelo intervalo crescente. Com dois erros seguidos, pela marca de voltar à teoria.
        if (p.situacao !== "resolvido") assert.equal(p.proxima, e.proxima, p.nome);
        assert.equal(p.resolvidoEm, e.resolvidoEm, p.nome);
      }
    }
  });

  it("nenhum registro se perde, e os ids são mantidos", () => {
    const estado = diarioV1Sorteado(7);
    const diario = migrarV1(estado);
    assert.deepEqual(diario.tentativas.map((t) => t.id).sort(), estado.registros.map((r) => r.id).sort());
    const r = estado.registros[0];
    const t = diario.tentativas.find((x) => x.id === r.id);
    assert.equal(t.referencia, r.questao);
    assert.equal(t.criadoEm, r.criado);
    assert.equal(t.atualizadoEm, r.criado);
    assert.equal(t.origem, "estudo");
    assert.equal(t.causa, r.causa);
  });

  it("textos de ponto que só diferem em maiúsculas e espaços viram um ponto só, com o nome do primeiro registro", () => {
    const diario = migrarV1({ v: 1, registros: [
      { id: "a", criado: 2, data: dia(1), questao: "", ponto: "PENAL,  crimes", marquei: "A", gabarito: "B", certeza: "certeza" },
      { id: "b", criado: 1, data: dia(0), questao: "", ponto: "Penal, crimes", marquei: "A", gabarito: "B", certeza: "duvida" },
    ] });
    assert.equal(diario.pontos.length, 1);
    assert.equal(diario.pontos[0].nome, "Penal, crimes");
  });

  it("rodar a migração duas vezes dá o mesmo resultado, e fundir as duas não muda nada", () => {
    const estado = diarioV1Sorteado(11);
    const um = migrarV1(structuredClone(estado));
    const dois = migrarV1(structuredClone(estado));
    assert.deepEqual(um, dois);
    const { relatorio } = fundirDiarios(um, dois);
    assert.equal(relatorio.acrescentados + relatorio.atualizados + relatorio.apagados, 0);
  });

  it("os pontos migrados ficam a classificar, com a disciplina sugerida pelo começo do nome", () => {
    const diario = migrarV1({ v: 1, registros: [
      { id: "a", criado: 1, data: dia(0), questao: "", ponto: "Direito Penal, crimes contra a pessoa", marquei: "A", gabarito: "B", certeza: "certeza" },
      { id: "b", criado: 2, data: dia(0), questao: "", ponto: "Crase antes de pronome", marquei: "A", gabarito: "B", certeza: "certeza" },
    ] });
    diario.disciplinas.push(
      { id: "dp", concursoId: "v1-concurso", nome: "Noções de Direito Penal", criadoEm: 1, atualizadoEm: 1, apagadoEm: null },
      { id: "dpm", concursoId: "v1-concurso", nome: "Noções de Direito Penal Militar", criadoEm: 1, atualizadoEm: 1, apagadoEm: null },
    );
    const lista = pontosAClassificar(diario);
    assert.equal(lista.length, 2);
    assert.equal(lista.find((x) => x.nome.startsWith("Direito Penal")).disciplinaSugeridaId, "dp");
    assert.equal(lista.find((x) => x.nome.startsWith("Crase")).disciplinaSugeridaId, null);
    assert.equal(sugerirDisciplina("Penal Militar: deserção", diario.disciplinas.slice(1)), "dpm");
  });

  it("a tentativa antiga sem causa continua válida e fica marcada como causa pendente", () => {
    const diario = migrarV1({ v: 1, registros: [
      { id: "a", criado: 1, data: dia(0), questao: "", ponto: "Ponto", marquei: "A", gabarito: "B", certeza: "certeza", causa: "", mudanca: "x" },
    ] });
    assert.deepEqual(validarDiario(diario), []);
    assert.equal(calcularPontos(diario, dia(0))[0].causaPendente, true);
  });
});

describe("Cópia", () => {
  it("a cópia da versão 1 é importada pelo mesmo caminho da migração, como objeto ou como lista", () => {
    const estado = diarioV1Sorteado(13, 20);
    const copiaV1 = JSON.stringify({ v: 1, exportadoEm: dia(0), registros: estado.registros });
    const vazio = migrarV1({ v: 1, registros: [] });
    const r = importarCopia(vazio, copiaV1);
    assert.equal(r.ok, true);
    assert.equal(r.origem, "v1");
    assert.equal(r.relatorio.acrescentados, 20 + r.diario.pontos.length + 3);
    const lista = importarCopia(vazio, JSON.stringify(estado.registros));
    assert.deepEqual(lista.diario, r.diario);
    // Importar a cópia antiga num aparelho que já migrou o mesmo diário não duplica nada.
    const repetida = importarCopia(migrarV1(estado), copiaV1);
    assert.equal(repetida.relatorio.acrescentados, 0);
    assert.equal(repetida.diario.tentativas.length, 20);
  });

  it("os dados de exemplo nunca entram na cópia", () => {
    const diario = migrarV1({ v: 1, registros: [
      { id: "ex1", criado: 1, exemplo: true, data: dia(0), questao: "", ponto: "Exemplo", marquei: "A", gabarito: "B", certeza: "certeza" },
    ] });
    const copia = lerCopia(exportarCopia(diario, { aparelho: "a", agora: 1 }));
    assert.equal(copia.ok, true);
    assert.equal(copia.diario.tentativas.length + copia.diario.pontos.length + copia.diario.concursos.length, 0);
  });

  it("o texto que não é uma cópia do caderno é recusado, e a cópia de uma versão mais nova também", () => {
    const local = new Montador().ponto("p1").tentativa("p1", 0, "ec").diario;
    for (const texto of ["", "olá", "{}", '{"formato":"outro","dados":{}}', '{"formato":"questao-resolvida","esquema":99,"dados":{}}']) {
      const r = importarCopia(local, texto);
      assert.equal(r.ok, false, texto);
      assert.deepEqual(r.diario, local);
    }
  });

  it("a fusão de três aparelhos dá o mesmo diário em qualquer ordem", () => {
    const base = new Montador().ponto("p1").tentativa("p1", 0, "ec", { id: "t1" }).tentativa("p1", 1, "ac", { id: "t2" }).diario;
    const a = structuredClone(base);
    const b = structuredClone(base);
    const c = structuredClone(base);
    Object.assign(a.tentativas[0], { mudanca: "de A", atualizadoEm: 5000 });
    Object.assign(b.tentativas[0], { mudanca: "de B", atualizadoEm: 5000 }); // empate de horário
    Object.assign(c.tentativas[1], { apagadoEm: 6000, atualizadoEm: 6000 });
    c.tentativas.push({ ...structuredClone(base.tentativas[0]), id: "t3", data: dia(4) });
    const juntar = (...ds) => ds.reduce((x, y) => fundirDiarios(x, y).diario);
    const abc = juntar(a, b, c);
    assert.deepEqual(juntar(c, b, a), abc);
    assert.deepEqual(juntar(b, c, a), abc);
    assert.equal(abc.tentativas.length, 3);
    assert.equal(abc.tentativas.find((t) => t.id === "t2").apagadoEm, 6000);
  });

  it("a edição feita depois da exclusão desfaz a exclusão", () => {
    const base = new Montador().ponto("p1").tentativa("p1", 0, "ec", { id: "t1" }).diario;
    const a = structuredClone(base);
    const b = structuredClone(base);
    Object.assign(a.tentativas[0], { apagadoEm: 3000, atualizadoEm: 3000 });
    Object.assign(b.tentativas[0], { mudanca: "editado depois", atualizadoEm: 4000 });
    assert.equal(fundirDiarios(a, b).diario.tentativas[0].apagadoEm, null);
    assert.equal(fundirDiarios(b, a).diario.tentativas[0].apagadoEm, null);
  });
});

describe("Agenda: respostas do especialista", () => {
  it("o acerto antecipado num ponto resolvido mantém o intervalo, contado da tentativa feita", () => {
    const m = new Montador().ponto("p1")
      .tentativa("p1", 0, "ec", { mudanca: "x" }).tentativa("p1", 5, "ac").tentativa("p1", 20, "ac")
      .tentativa("p1", 22, "ac");
    let p = calcularPontos(m.diario, dia(22))[0];
    assert.equal(p.proxima, dia(52));
    assert.equal(p.intervaloDias, 30);
    m.tentativa("p1", 60, "ac"); // atrasado: a regra não muda, e o intervalo dobra a partir da tentativa feita
    p = calcularPontos(m.diario, dia(60))[0];
    assert.equal(p.proxima, dia(120));
  });

  it("a tentativa de memória move a agenda como as demais", () => {
    const m = new Montador().ponto("p1").tentativa("p1", 0, "ec", { mudanca: "x" });
    const d = m.diario;
    d.tentativas.push({ id: "mem", criadoEm: 9000, atualizadoEm: 9000, apagadoEm: null, data: dia(1), pontoId: "p1", certeza: "certeza", modo: "memoria", acertou: true, causa: "", mudanca: "", origem: "revisao" });
    assert.deepEqual(validarDiario(d), []);
    const p = calcularPontos(d, dia(1))[0];
    assert.equal(p.ultimaLeitura, "ac");
    assert.equal(p.proxima, dia(8));
  });
});

describe("Datas", () => {
  it("a conta de dias não muda na virada do horário de verão nem em ano bissexto", () => {
    assert.equal(difDias("2028-02-28", "2028-03-01"), 2);
    assert.equal(somaDias("2026-12-31", 1), "2027-01-01");
    assert.equal(difDias("2018-11-03", "2018-11-05"), 2); // começo do horário de verão de 2018 no Brasil
    assert.equal(dataValida("2026-02-30"), false);
    assert.equal(dataValida("2026-2-3"), false);
  });

  it("a semana começa na segunda-feira", () => {
    assert.equal(inicioDaSemana("2026-12-01"), "2026-11-30"); // terça-feira
    assert.equal(inicioDaSemana("2026-11-30"), "2026-11-30");
    assert.equal(inicioDaSemana("2026-12-06"), "2026-11-30"); // domingo
    assert.equal(inicioDaSemana("1969-12-31"), "1969-12-29");
  });
});
