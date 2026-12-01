import { calcularTudo } from "/js/nucleo/index.js";

// Mesmo diário do cenário 20: 10 disciplinas, 2 mil pontos, 20 mil tentativas e 3 mil sessões.
function aleatorio(semente) {
  let s = semente >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}
const DIA0 = Date.UTC(2026, 0, 5);
const dia = (n) => new Date(DIA0 + n * 86400000).toISOString().slice(0, 10);

export function montarDiarioDeVolume() {
  const sorte = aleatorio(20261201);
  const esc = (l) => l[Math.floor(sorte() * l.length)];
  const base = (campos) => ({ criadoEm: 1, atualizadoEm: 1, apagadoEm: null, ...campos });
  const d = { esquema: 2, concursos: [base({ id: "c1", nome: "Teste", banca: "Cebraspe", dataProva: dia(420), tipoQuestao: "certoErrado", erradaAnulaCerta: true, metaQuestoesDia: 50, tetoRevisoesDia: 15 })], disciplinas: [], assuntos: [], pontos: [], tentativas: [], sessoes: [], simulados: [] };
  for (let i = 0; i < 10; i++) {
    d.disciplinas.push(base({ id: "d" + i, concursoId: "c1", nome: "D" + i, questoesNaProva: 5 + i, peso: 1 + (i % 2) }));
    for (let j = 1; j <= 20; j++) d.assuntos.push(base({ id: `d${i}-a${j}`, disciplinaId: "d" + i, nome: "A" + j, ordem: j }));
  }
  for (let i = 0; i < 2000; i++) d.pontos.push(base({ id: "p" + i, assuntoId: `d${i % 10}-a${1 + (i % 20)}`, nome: "P" + i, teoriaRevistaEm: null }));
  const causas = ["Não sabia", "Esqueci", "Confundi", "Interpretei mal", "Pegadinha", "Desatenção"];
  for (let i = 0; i < 20000; i++) {
    const r = sorte();
    const leitura = r < 0.5 ? "ac" : r < 0.65 ? "ad" : r < 0.85 ? "ed" : "ec";
    const acertou = leitura === "ac" || leitura === "ad";
    d.tentativas.push(base({
      id: "t" + i, criadoEm: 1000 + i, atualizadoEm: 1000 + i, data: dia(Math.floor(sorte() * 400)), pontoId: "p" + Math.floor(sorte() * 2000), referencia: "",
      marquei: acertou ? "Certo" : "Errado", gabarito: "Certo", certeza: leitura === "ac" || leitura === "ec" ? "certeza" : "duvida",
      causa: acertou && leitura === "ac" ? "" : esc(causas), mudanca: sorte() < 0.8 ? "Anotação" : "", origem: sorte() < 0.3 ? "revisao" : "estudo", modo: "questao", sessaoId: null, simuladoId: null,
    }));
  }
  for (let i = 0; i < 3000; i++) {
    const total = 10 + Math.floor(sorte() * 50);
    const disc = "d" + Math.floor(sorte() * 10);
    d.sessoes.push(base({ id: "s" + i, data: dia(Math.floor(sorte() * 400)), disciplinaId: disc, assuntoId: sorte() < 0.7 ? `${disc}-a${1 + Math.floor(sorte() * 20)}` : null, total, acertosCerteza: Math.floor(sorte() * total), tipo: "estudo" }));
  }
  return d;
}

export function medir(diario) {
  const hoje = dia(400);
  const uma = () => { const a = performance.now(); calcularTudo(diario, hoje, { concursoId: "c1" }); return performance.now() - a; };
  const fria = uma();
  const rodadas = 25;
  const tempos = Array.from({ length: rodadas }, uma).sort((x, y) => x - y);
  return { fria, rodadas, mediana: tempos[Math.floor(rodadas / 2)], pior: tempos[rodadas - 1] };
}
