// Testes da ponte entre os registros da versão 1 (que a página ainda usa) e o diário do esquema 2,
// do lembrete de cópia, do estado do armazenamento e do service worker.

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, posix } from "node:path";

import {
  migrarV1, registrosDoDiario, diarioDosRegistros, validarDiario, calcularPontos, copiaAtrasada, classificarArmazenamento,
  diarioVazio, fundirDiarios,
} from "../js/nucleo/index.js";
import { dia } from "./auxiliares.mjs";

const reg = (id, n, ponto, extra = {}) => ({
  id, criado: 1000 + n, data: dia(n), questao: "Questão " + id, ponto, marquei: "Certo", gabarito: "Errado",
  certeza: "certeza", causa: "Esqueci", mudanca: "Anotação", ...extra,
});
const semMarcas = (rs) => rs.map(({ exemplo, ...r }) => r);

describe("Ponte entre a página e o esquema 2", () => {
  it("os registros fazem a ida e a volta sem mudar nada", () => {
    const registros = [reg("a", 0, "Penal, penas"), reg("b", 3, "PENAL,  penas"), reg("c", 5, "Crase")];
    const diario = diarioDosRegistros(registros, diarioVazio(), 9000);
    assert.deepEqual(validarDiario(diario), []);
    assert.equal(diario.pontos.length, 2);
    const volta = registrosDoDiario(diario);
    assert.deepEqual(volta.map((r) => r.id), ["a", "b", "c"]);
    assert.equal(volta[1].ponto, "Penal, penas");
    for (const r of volta) {
      const original = registros.find((x) => x.id === r.id);
      assert.deepEqual({ ...r, ponto: null }, { ...original, ponto: null });
    }
  });

  it("gravar de novo o mesmo estado não mexe em nenhum registro", () => {
    const registros = [reg("a", 0, "Ponto A"), reg("b", 2, "Ponto B")];
    const um = diarioDosRegistros(registros, diarioVazio(), 9000);
    const dois = diarioDosRegistros(registrosDoDiario(um), um, 99999);
    assert.deepEqual(dois, um);
  });

  it("editar um registro atualiza só ele, e os outros mantêm o atualizadoEm", () => {
    const um = diarioDosRegistros([reg("a", 0, "Ponto A"), reg("b", 2, "Ponto B")], diarioVazio(), 9000);
    const editado = registrosDoDiario(um).map((r) => (r.id === "a" ? { ...r, mudanca: "Nova anotação" } : r));
    const dois = diarioDosRegistros(editado, um, 12000);
    assert.equal(dois.tentativas.find((t) => t.id === "a").atualizadoEm, 12000);
    assert.equal(dois.tentativas.find((t) => t.id === "a").mudanca, "Nova anotação");
    assert.equal(dois.tentativas.find((t) => t.id === "b").atualizadoEm, 9000);
    assert.equal(dois.pontos.every((p) => p.atualizadoEm === 9000), true);
  });

  it("apagar um registro deixa só a marca de exclusão, sem o texto", () => {
    const um = diarioDosRegistros([reg("a", 0, "Ponto A"), reg("b", 2, "Ponto B")], diarioVazio(), 9000);
    const dois = diarioDosRegistros(registrosDoDiario(um).filter((r) => r.id !== "a"), um, 12000);
    assert.deepEqual(dois.tentativas.find((t) => t.id === "a"), { id: "a", criadoEm: 1000, atualizadoEm: 12000, apagadoEm: 12000 });
    assert.deepEqual(validarDiario(dois), []);
    assert.deepEqual(registrosDoDiario(dois).map((r) => r.id), ["b"]);
    // A exclusão vale em outro aparelho que ainda tem o registro, em qualquer ordem de importação.
    assert.equal(fundirDiarios(um, dois).diario.tentativas.find((t) => t.id === "a").apagadoEm, 12000);
    assert.equal(fundirDiarios(dois, um).diario.tentativas.find((t) => t.id === "a").apagadoEm, 12000);
  });

  it("trocar o ponto de um registro o move para o outro ponto, e o ponto fundido é seguido até o destino", () => {
    const um = diarioDosRegistros([reg("a", 0, "Ponto A"), reg("b", 2, "Ponto B")], diarioVazio(), 9000);
    const movido = diarioDosRegistros(registrosDoDiario(um).map((r) => (r.id === "a" ? { ...r, ponto: "ponto b" } : r)), um, 12000);
    assert.equal(calcularPontos(movido, dia(5)).length, 1);

    // Funde B em A por baixo da página: os registros passam a mostrar o nome do destino e não são tratados como editados.
    const fundido = structuredClone(um);
    const [pa, pb] = [fundido.pontos.find((p) => p.nome === "Ponto A"), fundido.pontos.find((p) => p.nome === "Ponto B")];
    Object.assign(pb, { fundidoEm: pa.id, atualizadoEm: 13000 });
    const regs = registrosDoDiario(fundido);
    assert.deepEqual(regs.map((r) => r.ponto), ["Ponto A", "Ponto A"]);
    const regravado = diarioDosRegistros(regs, fundido, 20000);
    assert.equal(regravado.tentativas.every((t) => t.atualizadoEm === 9000), true);
  });

  it("o exemplo some de vez ao ser apagado, sem marca de exclusão e sem deixar pontos órfãos", () => {
    const ex = [reg("ex1", 0, "Exemplo", { exemplo: true }), reg("ex2", 2, "Exemplo", { exemplo: true })];
    const um = diarioDosRegistros(ex, diarioVazio(), 9000);
    assert.ok(um.pontos[0].exemplo && um.concursos[0].exemplo);
    const dois = diarioDosRegistros([], um, 12000);
    for (const c of ["concursos", "disciplinas", "assuntos", "pontos", "tentativas"]) assert.deepEqual(dois[c], [], c);
  });

  it("quando o aluno registra algo com o exemplo na tela, o ponto de exemplo continua e o trio provisório deixa de ser de exemplo", () => {
    const ex = [reg("ex1", 0, "Exemplo", { exemplo: true })];
    const um = diarioDosRegistros(ex, diarioVazio(), 9000);
    const dois = diarioDosRegistros([...ex, reg("meu", 3, "Meu ponto")], um, 12000);
    assert.equal(dois.concursos[0].exemplo, undefined);
    assert.equal(dois.pontos.find((p) => p.nome === "Exemplo").exemplo, true);
    assert.equal(dois.pontos.find((p) => p.nome === "Meu ponto").exemplo, undefined);
  });

  it("a ponte não mexe nas tentativas que a página não enxerga", () => {
    const um = diarioDosRegistros([reg("a", 0, "Ponto A")], diarioVazio(), 9000);
    const pontoId = um.pontos[0].id;
    um.tentativas.push({ id: "mem", criadoEm: 9500, atualizadoEm: 9500, apagadoEm: null, data: dia(2), pontoId, certeza: "certeza", modo: "memoria", acertou: true, causa: "", mudanca: "", origem: "revisao" });
    const dois = diarioDosRegistros(registrosDoDiario(um), um, 12000);
    assert.deepEqual(dois.tentativas.find((t) => t.id === "mem"), um.tentativas.find((t) => t.id === "mem"));
    assert.deepEqual(registrosDoDiario(dois).map((r) => r.id), ["a"]);
  });

  it("depois da migração, a página enxerga os mesmos registros da versão 1", () => {
    const estado = { v: 1, registros: [reg("a", 0, "Penal"), reg("b", 4, "penal"), reg("c", 6, "Crase", { marquei: "A", gabarito: "A", causa: "", mudanca: "" })] };
    assert.deepEqual(semMarcas(registrosDoDiario(migrarV1(estado))).map((r) => r.id), ["a", "b", "c"]);
    const volta = registrosDoDiario(migrarV1(estado));
    assert.deepEqual(volta.map((r) => [r.id, r.data, r.marquei, r.gabarito, r.certeza, r.causa, r.mudanca]),
      estado.registros.map((r) => [r.id, r.data, r.marquei, r.gabarito, r.certeza, r.causa, r.mudanca]));
  });
});

describe("Lembrete de cópia", () => {
  const DIA = 86400000;
  const base = (n) => {
    const d = diarioVazio();
    for (let i = 0; i < n; i++) d.tentativas.push({ id: "t" + i, criadoEm: 1_000_000 + i, atualizadoEm: 1_000_000 + i, apagadoEm: null });
    return d;
  };

  it("sem registros do aluno nunca está atrasada", () => {
    assert.equal(copiaAtrasada(diarioVazio(), { agora: 5 * DIA }).atrasada, false);
    const exemplo = base(2);
    exemplo.tentativas.forEach((t) => { t.exemplo = true; });
    assert.equal(copiaAtrasada(exemplo, { agora: 99 * DIA }).atrasada, false);
  });

  it("quem nunca guardou cópia está atrasado assim que tem um registro", () => {
    assert.deepEqual(copiaAtrasada(base(1), { agora: 2_000_000 }), { atrasada: true, motivo: "nunca", diasDesdeCopia: null, registrosNovos: 1 });
  });

  it("atrasa com 7 dias desde a última cópia", () => {
    const d = base(3);
    const ultima = 1_000_100;
    assert.equal(copiaAtrasada(d, { ultimaCopiaEm: ultima, agora: ultima + 6 * DIA + DIA - 1 }).atrasada, false);
    const r = copiaAtrasada(d, { ultimaCopiaEm: ultima, agora: ultima + 7 * DIA });
    assert.equal(r.atrasada, true);
    assert.equal(r.motivo, "dias");
  });

  it("atrasa com 100 registros novos, e os apagados não contam", () => {
    const d = base(150);
    const ultima = 1_000_049; // 50 registros anteriores à cópia, 100 depois
    assert.equal(copiaAtrasada(d, { ultimaCopiaEm: ultima, agora: ultima + DIA }).registrosNovos, 100);
    assert.equal(copiaAtrasada(d, { ultimaCopiaEm: ultima, agora: ultima + DIA }).motivo, "registros");
    d.tentativas[149].apagadoEm = 1;
    assert.equal(copiaAtrasada(d, { ultimaCopiaEm: ultima, agora: ultima + DIA }).atrasada, false);
  });
});

describe("Estado do armazenamento", () => {
  it("distingue protegido, comum e indisponível", () => {
    assert.equal(classificarArmazenamento({ gravavel: true, persistido: true }), "protegido");
    assert.equal(classificarArmazenamento({ gravavel: true, persistido: false }), "comum");
    assert.equal(classificarArmazenamento({ gravavel: false, persistido: true }), "indisponivel");
  });
});

describe("Uso sem rede", () => {
  const raiz = new URL("..", import.meta.url).pathname;
  const arquivos = (pasta) => readdirSync(join(raiz, pasta)).flatMap((n) => {
    const caminho = join(pasta, n);
    return statSync(join(raiz, caminho)).isDirectory() ? arquivos(caminho) : [caminho];
  });

  it("o service worker guarda todo arquivo de js, de editais, os ícones e o manifesto", () => {
    // O service worker fica em caderno/, e os nomes da lista são relativos a essa pasta.
    const texto = readFileSync(join(raiz, "caderno", "sw.js"), "utf8");
    const lista = texto.slice(texto.indexOf("const ARQUIVOS = ["), texto.indexOf("];", texto.indexOf("const ARQUIVOS = [")));
    const guardados = new Set([...lista.matchAll(/"([^"]+)"/g)].map((m) => (m[1] === "./" ? "./" : posix.normalize("caderno/" + m[1]))));
    const esperados = [...arquivos("js"), ...arquivos("editais"), ...arquivos("assets/marca").filter((n) => /\/icone[^/]*\.png$/.test(n)), "caderno/index.html", "caderno/manifest.webmanifest"];
    for (const e of esperados) assert.ok(guardados.has(e), "falta no service worker: " + e);
    for (const g of guardados) if (g !== "./") assert.ok(esperados.includes(g), "o service worker guarda um arquivo que não existe: " + g);
  });
});
