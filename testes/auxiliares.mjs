// Auxiliares dos testes: montam diários no formato do esquema 2 sem depender da lógica.
// Os dias são contados a partir de DIA0, que é o dia 0 dos cenários da seção 12.

import { readFileSync } from "node:fs";

export const DIA0 = "2026-01-05"; // uma segunda-feira

export function dia(n) {
  const [a, m, d] = DIA0.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10);
}

const RESPOSTAS = {
  ac: { marquei: "Certo", gabarito: "Certo", certeza: "certeza" },
  ad: { marquei: "Certo", gabarito: "Certo", certeza: "duvida" },
  ed: { marquei: "Errado", gabarito: "Certo", certeza: "duvida" },
  ec: { marquei: "Errado", gabarito: "Certo", certeza: "certeza" },
};

// Monta um diário com um concurso "c1". Cada disciplina ganha um assunto "<disciplina>-a1".
export class Montador {
  constructor({ tetoRevisoesDia = 15, dataProva = null, disciplinas = [{ id: "d1", questoesNaProva: 10, peso: 1 }] } = {}) {
    this.relogio = 1000;
    this.d = {
      esquema: 2,
      concursos: [this.#base({
        id: "c1", nome: "Concurso de teste", banca: "Cebraspe", dataProva,
        tipoQuestao: "certoErrado", erradaAnulaCerta: true, metaQuestoesDia: 50, tetoRevisoesDia,
      })],
      disciplinas: [], assuntos: [], pontos: [], tentativas: [], sessoes: [], simulados: [],
    };
    disciplinas.forEach((x) => this.disciplina(x.id, x));
  }

  #base(campos) {
    const t = this.relogio++;
    return { criadoEm: t, atualizadoEm: t, apagadoEm: null, ...campos };
  }

  disciplina(id, { questoesNaProva = 10, peso = 1 } = {}) {
    this.d.disciplinas.push(this.#base({ id, concursoId: "c1", nome: "Disciplina " + id, questoesNaProva, peso }));
    this.d.assuntos.push(this.#base({ id: id + "-a1", disciplinaId: id, nome: "Assunto de " + id, ordem: 1 }));
    return this;
  }

  ponto(id, { nome = "Ponto " + id, disciplina = "d1", teoriaRevistaEm = null } = {}) {
    this.d.pontos.push(this.#base({ id, assuntoId: disciplina + "-a1", nome, teoriaRevistaEm }));
    return this;
  }

  tentativa(pontoId, n, leitura, { mudanca = "", causa, origem = "estudo", sessaoId = null, referencia = "", id } = {}) {
    this.d.tentativas.push(this.#base({
      id: id || "t" + this.relogio,
      data: dia(n), pontoId, referencia, ...RESPOSTAS[leitura],
      causa: leitura === "ac" ? "" : (causa ?? "Esqueci"),
      mudanca, tempoSegundos: null, origem, modo: "questao", sessaoId, simuladoId: null,
    }));
    return this;
  }

  sessao(id, n, { total, acertosCerteza, disciplina = "d1", assunto = null, tipo = "estudo" }) {
    this.d.sessoes.push(this.#base({
      id, data: dia(n), disciplinaId: disciplina, assuntoId: assunto, total, acertosCerteza, tempoMinutos: null, tipo,
    }));
    return this;
  }

  get diario() {
    return structuredClone(this.d);
  }
}

// Carrega a lógica da versão 1 de testes/referencia-v1.js, entre os marcadores LOGICA-INICIO e LOGICA-FIM.
export function logicaV1() {
  const html = readFileSync(new URL("./referencia-v1.js", import.meta.url), "utf8");
  const ini = html.indexOf("/*LOGICA-INICIO*/");
  const fim = html.indexOf("/*LOGICA-FIM*/");
  if (ini < 0 || fim < 0) throw new Error("Marcadores da lógica da versão 1 não encontrados em testes/referencia-v1.js");
  return new Function(html.slice(ini, fim) + "\nreturn { pontos, leitura, somaDias };")();
}

// Gerador pseudoaleatório com semente, para o cenário de volume ser sempre o mesmo.
export function aleatorio(semente) {
  let s = semente >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
