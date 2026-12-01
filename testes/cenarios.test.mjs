// Cenários da seção 12 do documento de requisitos do back-end.
// Os dias são contados a partir da primeira tentativa do ponto, que é o dia 0.
// Rodar com: npm test

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";

// A importação é pelo módulo inteiro para que cada cenário falhe sozinho enquanto a função dele não existir.
import * as nucleo from "../js/nucleo/index.js";

const {
  calcularPontos,
  calcularHoje,
  calcularIndicadores,
  resumoSessao,
  fundirPontos,
  exportarCopia,
  importarCopia,
  migrarV1,
  calcularTudo,
} = nucleo;

import { Montador, dia, logicaV1, aleatorio } from "./auxiliares.mjs";

const CONCURSO = { concursoId: "c1" };

function pontoCalculado(diario, hoje, id) {
  const p = calcularPontos(diario, hoje).find((x) => x.pontoId === id);
  assert.ok(p, "o ponto " + id + " deveria aparecer no cálculo");
  return p;
}

// Cenário 6 é a base dos cenários 7 e 8.
function cenario6() {
  return new Montador()
    .ponto("p1")
    .tentativa("p1", 0, "ec", { mudanca: "Anotei a exceção" })
    .tentativa("p1", 5, "ac")
    .tentativa("p1", 20, "ac");
}

// Cenário 9 é a base dos cenários 10 e 11.
function cenario9({ teoriaRevistaEm = null } = {}) {
  return new Montador()
    .ponto("p1", { teoriaRevistaEm })
    .tentativa("p1", 0, "ed", { mudanca: "Primeira anotação" })
    .tentativa("p1", 1, "ed", { mudanca: "Segunda anotação" });
}

describe("Situação do ponto e agenda de revisão", () => {
  it("Cenário 1: um único ac no ponto, há 40 dias, fica sem pendência e sem próxima revisão", () => {
    const d = new Montador().ponto("p1").tentativa("p1", 0, "ac").diario;
    const p = pontoCalculado(d, dia(40), "p1");
    assert.equal(p.situacao, "sem");
    assert.equal(p.proxima, null);
  });

  it("Cenário 2: um ad sem mudança no material fica como falta tratar e aparece na lista de tratamento", () => {
    const d = new Montador().ponto("p1").tentativa("p1", 0, "ad", { mudanca: "" }).diario;
    assert.equal(pontoCalculado(d, dia(0), "p1").situacao, "tratar");
    const hoje = calcularHoje(d, dia(0), CONCURSO);
    assert.ok(hoje.tratar.pontos.some((x) => x.pontoId === "p1"));
  });

  it("Cenário 3: um ec com mudança preenchida, no dia 0, fica em acompanhamento com revisão no dia 1", () => {
    const d = new Montador().ponto("p1").tentativa("p1", 0, "ec", { mudanca: "Criei um cartão" }).diario;
    const p = pontoCalculado(d, dia(0), "p1");
    assert.equal(p.situacao, "acomp");
    assert.equal(p.proxima, dia(1));
  });

  it("Cenário 4: ec no dia 0 e ac no dia 2 deixam o ponto em acompanhamento com revisão no dia 9", () => {
    const d = new Montador().ponto("p1")
      .tentativa("p1", 0, "ec", { mudanca: "Criei um cartão" })
      .tentativa("p1", 2, "ac").diario;
    const p = pontoCalculado(d, dia(2), "p1");
    assert.equal(p.situacao, "acomp");
    assert.equal(p.proxima, dia(9));
  });

  it("Cenário 5: ec no dia 0, ac no dia 2 e ac no dia 5 deixam o ponto em acompanhamento com revisão no dia 9", () => {
    const d = new Montador().ponto("p1")
      .tentativa("p1", 0, "ec", { mudanca: "Criei um cartão" })
      .tentativa("p1", 2, "ac")
      .tentativa("p1", 5, "ac").diario;
    const p = pontoCalculado(d, dia(5), "p1");
    assert.equal(p.situacao, "acomp");
    assert.equal(p.proxima, dia(9));
  });

  it("Cenário 6: ec no dia 0, ac no dia 5 e ac no dia 20 resolvem o ponto no dia 20, com revisão no dia 50", () => {
    const p = pontoCalculado(cenario6().diario, dia(20), "p1");
    assert.equal(p.situacao, "resolvido");
    assert.equal(p.resolvidoEm, dia(20));
    assert.equal(p.proxima, dia(50));
  });

  it("Cenário 7: depois do cenário 6, ac nos dias 50, 110 e 230 levam as revisões para os dias 110, 230 e 350", () => {
    const m = cenario6();
    m.tentativa("p1", 50, "ac");
    assert.equal(pontoCalculado(m.diario, dia(50), "p1").proxima, dia(110));
    m.tentativa("p1", 110, "ac");
    assert.equal(pontoCalculado(m.diario, dia(110), "p1").proxima, dia(230));
    m.tentativa("p1", 230, "ac");
    const p = pontoCalculado(m.diario, dia(230), "p1");
    assert.equal(p.situacao, "resolvido");
    assert.equal(p.proxima, dia(350));
  });

  it("Cenário 8: depois do cenário 6, um ed sem mudança no dia 50 deixa o ponto em falta tratar, com uma reincidência", () => {
    const m = cenario6().tentativa("p1", 50, "ed", { mudanca: "" });
    const p = pontoCalculado(m.diario, dia(50), "p1");
    assert.equal(p.situacao, "tratar");
    assert.equal(p.reincidencias, 1);
  });

  it("Cenário 8: depois da recaída, o intervalo do ponto resolvido recomeça em 30 dias", () => {
    const m = cenario6()
      .tentativa("p1", 50, "ed", { mudanca: "" })
      .tentativa("p1", 51, "ac")
      .tentativa("p1", 58, "ac");
    const p = pontoCalculado(m.diario, dia(58), "p1");
    assert.equal(p.situacao, "resolvido");
    assert.equal(p.resolvidoEm, dia(58));
    assert.equal(p.proxima, dia(88));
    assert.equal(p.reincidencias, 1);
  });
});

describe("Voltar à teoria", () => {
  it("Cenário 9: ed no dia 0 e ed no dia 1, os dois com mudança, marcam voltar à teoria e tiram o ponto da lista de questões", () => {
    const d = cenario9().diario;
    assert.equal(pontoCalculado(d, dia(2), "p1").voltarTeoria, true);
    const hoje = calcularHoje(d, dia(2), CONCURSO);
    assert.ok(!hoje.revisar.itens.some((x) => x.pontoId === "p1"), "não deveria estar na lista de revisão com questão");
    assert.ok(hoje.voltarTeoria.some((x) => x.pontoId === "p1"), "deveria estar na lista de voltar à teoria");
  });

  it("Cenário 10: com a teoria revista no dia 2, a marca sai e a revisão fica para o dia 3", () => {
    const d = cenario9({ teoriaRevistaEm: dia(2) }).diario;
    const p = pontoCalculado(d, dia(2), "p1");
    assert.equal(p.voltarTeoria, false);
    assert.equal(p.proxima, dia(3));
    const hoje = calcularHoje(d, dia(3), CONCURSO);
    assert.ok(hoje.revisar.itens.some((x) => x.pontoId === "p1"), "deveria voltar para a lista de revisão no dia 3");
  });

  it("Cenário 11: depois do cenário 10, um ed no dia 3 faz a marca voltar", () => {
    const d = cenario9({ teoriaRevistaEm: dia(2) })
      .tentativa("p1", 3, "ed", { mudanca: "Terceira anotação" }).diario;
    assert.equal(pontoCalculado(d, dia(3), "p1").voltarTeoria, true);
  });
});

describe("Fusão de pontos", () => {
  it("Cenário 12: dois pontos com nomes parecidos são fundidos numa sequência só, com a situação recalculada", () => {
    const original = new Montador()
      .ponto("p1", { nome: "Constitucional - penas vedadas" })
      .ponto("p2", { nome: "Constitucional, penas vedadas" })
      .tentativa("p1", 0, "ec", { mudanca: "Anotei a exceção" })
      .tentativa("p2", 5, "ac")
      .tentativa("p2", 20, "ac").diario;
    const copia = structuredClone(original);

    assert.equal(pontoCalculado(original, dia(20), "p1").situacao, "acomp");

    const fundido = fundirPontos(original, { origemId: "p2", destinoId: "p1", agora: 9000 });
    assert.deepEqual(original, copia, "a fusão não pode alterar o diário recebido");

    const vivas = fundido.tentativas.filter((t) => !t.apagadoEm);
    assert.equal(vivas.length, 3);
    assert.ok(vivas.every((t) => t.pontoId === "p1"), "todas as tentativas deveriam passar para o ponto de destino");
    assert.ok(fundido.pontos.find((p) => p.id === "p2").apagadoEm, "o ponto de origem deveria ficar apagado");

    const calculados = calcularPontos(fundido, dia(20));
    assert.ok(!calculados.some((p) => p.pontoId === "p2"));
    const p = calculados.find((x) => x.pontoId === "p1");
    assert.equal(p.situacao, "resolvido");
    assert.equal(p.proxima, dia(50));
  });
});

describe("Sessão em lote", () => {
  function sessao13() {
    const m = new Montador().sessao("s1", 0, { total: 40, acertosCerteza: 31 });
    ["ec", "ec", "ed", "ed", "ad", "ad"].forEach((leitura, i) => {
      m.ponto("p" + i).tentativa("p" + i, 0, leitura, { mudanca: "Anotação", sessaoId: "s1" });
    });
    return m;
  }

  it("Cenário 13: sessão com 40 questões, 31 acertos com certeza e 6 tentativas ligadas que não foram ac", () => {
    const d = sessao13().diario;
    assert.deepEqual(resumoSessao(d, "s1"), { faltamDetalhar: 3, incompleta: true, inconsistente: false });
    assert.equal(calcularIndicadores(d, dia(0), CONCURSO).questoesFeitas.total, 40);
    const hoje = calcularHoje(d, dia(0), CONCURSO);
    assert.ok(hoje.tratar.sessoes.some((s) => s.sessaoId === "s1" && s.faltamDetalhar === 3));
  });

  it("Cenário 13: uma tentativa fora da sessão soma ao total, sem contar duas vezes as ligadas", () => {
    const d = sessao13().ponto("px").tentativa("px", 0, "ec", { mudanca: "Anotação" }).diario;
    assert.equal(calcularIndicadores(d, dia(0), CONCURSO).questoesFeitas.total, 41);
  });
});

describe("Lista de revisão do dia", () => {
  it("Cenário 14: com 22 pontos vencidos e teto de 15, a lista tem 15 pontos, 7 ficam fora, e os de última leitura ec vêm na frente", () => {
    const m = new Montador({ tetoRevisoesDia: 15 });
    const ec = [];
    for (let i = 0; i < 22; i++) {
      const id = "p" + String(i).padStart(2, "0");
      // Os pontos ec são os mais recentes, com menos atraso, para que só o critério da última leitura os coloque na frente.
      const leitura = i >= 18 ? "ec" : "ed";
      if (leitura === "ec") ec.push(id);
      m.ponto(id).tentativa(id, i, leitura, { mudanca: "Anotação" });
    }
    const hoje = calcularHoje(m.diario, dia(30), CONCURSO);
    assert.equal(hoje.revisar.itens.length, 15);
    assert.equal(hoje.revisar.foraDoTeto, 7);
    assert.deepEqual(new Set(hoje.revisar.itens.slice(0, 4).map((x) => x.pontoId)), new Set(ec));
    assert.ok(hoje.revisar.itens.every((x) => x.motivo), "cada ponto deveria trazer o motivo da posição");
  });
});

describe("Pendências ponderadas", () => {
  it("Cenário 15: disciplina A (0,25 e 8 pontos) fica com 2,0 e disciplina B (0,10 e 12 pontos) com 1,2, com A na frente", () => {
    const m = new Montador({
      disciplinas: [
        { id: "dA", questoesNaProva: 25, peso: 1 },
        { id: "dB", questoesNaProva: 10, peso: 1 },
        { id: "dC", questoesNaProva: 65, peso: 1 },
      ],
    });
    for (let i = 0; i < 8; i++) m.ponto("a" + i, { disciplina: "dA" }).tentativa("a" + i, 0, "ec", { mudanca: "Anotação" });
    for (let i = 0; i < 12; i++) m.ponto("b" + i, { disciplina: "dB" }).tentativa("b" + i, 0, "ec", { mudanca: "Anotação" });
    // Um ponto sem pendência em A não pode entrar na conta.
    m.ponto("a-ok", { disciplina: "dA" }).tentativa("a-ok", 0, "ac");

    const lista = calcularIndicadores(m.diario, dia(1), CONCURSO).pendenciasPonderadas.disciplinas;
    const a = lista.findIndex((x) => x.disciplinaId === "dA");
    const b = lista.findIndex((x) => x.disciplinaId === "dB");
    assert.ok(Math.abs(lista[a].valor - 2.0) < 1e-9, "A deveria valer 2,0 e vale " + lista[a].valor);
    assert.ok(Math.abs(lista[b].valor - 1.2) < 1e-9, "B deveria valer 1,2 e vale " + lista[b].valor);
    assert.ok(a < b, "A deveria vir antes de B");
  });
});

describe("Cópia e fusão entre aparelhos", () => {
  function diarioBase() {
    return new Montador().ponto("p1").tentativa("p1", 0, "ec", { id: "t1", mudanca: "Versão original" }).diario;
  }

  function importar(destino, origem) {
    const r = importarCopia(destino, exportarCopia(origem, { aparelho: "outro", agora: 5000 }));
    assert.equal(r.ok, true, r.erro);
    return r;
  }

  it("Cenário 16: o registro editado no aparelho A depois da cópia feita no B vale nos dois sentidos de importação", () => {
    const b = diarioBase();
    const a = structuredClone(b);
    const t = a.tentativas.find((x) => x.id === "t1");
    t.mudanca = "Versão editada em A";
    t.atualizadoEm = 3000;

    const emB = importar(b, a);
    const emA = importar(a, b);
    assert.equal(emB.diario.tentativas.find((x) => x.id === "t1").mudanca, "Versão editada em A");
    assert.equal(emA.diario.tentativas.find((x) => x.id === "t1").mudanca, "Versão editada em A");
    assert.deepEqual(emA.diario, emB.diario, "a ordem da importação não pode mudar o resultado");
    assert.equal(emB.relatorio.atualizados, 1);

    const deNovo = importar(emB.diario, a);
    assert.deepEqual(deNovo.diario, emB.diario, "importar a mesma cópia duas vezes não pode mudar nada");
    assert.equal(deNovo.relatorio.acrescentados + deNovo.relatorio.atualizados + deNovo.relatorio.apagados, 0);
  });

  it("Cenário 17: o registro apagado em A e sem alteração em B fica apagado nos dois depois da fusão", () => {
    const b = diarioBase();
    const a = structuredClone(b);
    const t = a.tentativas.find((x) => x.id === "t1");
    t.apagadoEm = 3000;
    t.atualizadoEm = 3000;

    const emB = importar(b, a);
    const emA = importar(a, b);
    assert.equal(emB.diario.tentativas.find((x) => x.id === "t1").apagadoEm, 3000);
    assert.equal(emA.diario.tentativas.find((x) => x.id === "t1").apagadoEm, 3000);
    assert.equal(emB.relatorio.apagados, 1);
  });

  it("Cenário 18: um arquivo de cópia cortado pela metade não altera nada, e a importação informa o erro", () => {
    const local = diarioBase();
    const antes = structuredClone(local);
    const texto = exportarCopia(new Montador().ponto("p9").tentativa("p9", 3, "ad", { mudanca: "x" }).diario, { aparelho: "outro", agora: 5000 });
    const r = importarCopia(local, texto.slice(0, Math.floor(texto.length / 2)));
    assert.equal(r.ok, false);
    assert.ok(typeof r.erro === "string" && r.erro.length > 0);
    assert.deepEqual(r.diario, antes);
    assert.deepEqual(local, antes);
  });

  it("Cenário 18: uma cópia legível mas incompleta também é recusada inteira", () => {
    const local = diarioBase();
    const antes = structuredClone(local);
    const outra = new Montador().ponto("p9")
      .tentativa("p9", 3, "ad", { mudanca: "x" })
      .tentativa("p9", 4, "ac").diario;
    delete outra.tentativas[1].data;
    const r = importarCopia(local, exportarCopia(outra, { aparelho: "outro", agora: 5000 }));
    assert.equal(r.ok, false);
    assert.deepEqual(r.diario, antes);
  });
});

describe("Migração da versão 1", () => {
  it("Cenário 19: o diário de exemplo da versão 1 vira um ponto em acompanhamento, com a mesma data de revisão da versão 1", () => {
    const v1 = logicaV1();
    const hoje = "2026-12-01";
    // Mesmo diário de exemplo que o index.html da versão 1 cria no primeiro acesso.
    const estadoV1 = {
      v: 1, ultimaCopia: null, exemplo: true, registros: [
        { id: "ex1", criado: 1, exemplo: true, data: v1.somaDias(hoje, -9), questao: "Cebraspe, PCDF 2021, Escrivão: pena de morte vedada em qualquer hipótese", ponto: "Constitucional, penas vedadas (art. 5º, XLVII)", marquei: "Certo", gabarito: "Errado", certeza: "certeza", causa: "Esqueci", mudanca: "Marquei Certo. O certo: a Constituição admite pena de morte em caso de guerra declarada." },
        { id: "ex2", criado: 2, exemplo: true, data: v1.somaDias(hoje, -7), questao: "Outra questão sobre penas vedadas, com outra redação", ponto: "Constitucional, penas vedadas (art. 5º, XLVII)", marquei: "Errado", gabarito: "Errado", certeza: "certeza", causa: "", mudanca: "" },
      ],
    };
    const esperadoV1 = v1.pontos(estadoV1.registros);
    assert.equal(esperadoV1.length, 1);

    const diario = migrarV1(structuredClone(estadoV1), { agora: 5000 });
    const pontos = calcularPontos(diario, hoje);
    assert.equal(pontos.length, 1);
    assert.equal(pontos[0].situacao, "acomp");
    assert.equal(pontos[0].proxima, esperadoV1[0].proxima);
    assert.deepEqual(diario.tentativas.map((t) => t.id).sort(), ["ex1", "ex2"]);
  });
});

describe("Volume", () => {
  it("Cenário 20: 20 mil tentativas e 3 mil sessões são recalculadas em menos de 200 milissegundos", () => {
    const sorte = aleatorio(20261201);
    const escolher = (lista) => lista[Math.floor(sorte() * lista.length)];
    const disciplinas = Array.from({ length: 10 }, (_, i) => ({ id: "d" + i, questoesNaProva: 5 + i, peso: 1 + (i % 2) }));
    const m = new Montador({ disciplinas, dataProva: dia(420) });
    for (let i = 0; i < 10; i++) {
      for (let j = 2; j <= 20; j++) {
        m.d.assuntos.push({ id: `d${i}-a${j}`, disciplinaId: "d" + i, nome: `Assunto ${j}`, ordem: j, criadoEm: 1, atualizadoEm: 1, apagadoEm: null });
      }
    }
    const pontos = [];
    for (let i = 0; i < 2000; i++) {
      const id = "p" + i;
      pontos.push(id);
      m.d.pontos.push({ id, assuntoId: `d${i % 10}-a${1 + (i % 20)}`, nome: "Ponto " + i, teoriaRevistaEm: null, criadoEm: 1, atualizadoEm: 1, apagadoEm: null });
    }
    for (let i = 0; i < 20000; i++) {
      const r = sorte();
      const leitura = r < 0.5 ? "ac" : r < 0.65 ? "ad" : r < 0.85 ? "ed" : "ec";
      m.tentativa(escolher(pontos), Math.floor(sorte() * 400), leitura, {
        mudanca: sorte() < 0.8 ? "Anotação" : "",
        causa: escolher(["Não sabia", "Esqueci", "Confundi", "Interpretei mal", "Pegadinha", "Desatenção"]),
      });
    }
    for (let i = 0; i < 3000; i++) {
      const total = 10 + Math.floor(sorte() * 50);
      const disc = "d" + Math.floor(sorte() * 10);
      m.sessao("s" + i, Math.floor(sorte() * 400), {
        total, acertosCerteza: Math.floor(sorte() * total), disciplina: disc, assunto: sorte() < 0.7 ? `${disc}-a${1 + Math.floor(sorte() * 20)}` : null,
      });
    }
    const diario = m.diario;
    const hoje = dia(400);

    calcularTudo(diario, hoje, CONCURSO); // aquecimento
    const inicio = performance.now();
    calcularTudo(diario, hoje, CONCURSO);
    const ms = performance.now() - inicio;
    const limite = Number(process.env.QR_LIMITE_MS || 200);
    assert.ok(ms < limite, `o recálculo levou ${ms.toFixed(1)} ms, acima do limite de ${limite} ms`);
  });
});
