// As tentativas do diário em colunas.
//
// Cada cálculo do caderno varre todas as tentativas várias vezes. Em vez de reler os objetos a cada varredura,
// uma passada só extrai os campos que importam para vetores numéricos, já agrupados por ponto e em ordem de data.
// As varreduras seguintes leem só os vetores. A ordenação é por contagem (a data e depois o ponto), sem comparar objetos.

import { numeroDoDia } from "./datas.js";
import { CAUSAS, resolverPonto } from "./modelo.js";

// Códigos da leitura, em número. Erro é código 2 ou mais.
export const NOME_DO_CODIGO = ["ac", "ad", "ed", "ec"];

export const NOMES_DAS_CAUSAS = Object.keys(CAUSAS);
const INDICE_DA_CAUSA = new Map(NOMES_DAS_CAUSAS.map((c, i) => [c, i]));

// Bits do vetor "flags".
export const MEMORIA = 1; // tentativa de memória: não é questão
export const SESSAO = 2; // ligada a uma sessão em lote
export const SIMULADO = 4; // ligada a um simulado
export const EXEMPLO = 8; // dado de exemplo
export const REVISAO = 16; // origem em revisão
export const MUDANCA = 32; // a mudança no material está preenchida
export const CAUSA_VAZIA = 64; // sem causa informada

export const SEM_DATA = -2147483648;

function criarColunas(m) {
  return {
    m,
    obj: new Array(m),
    dn: new Int32Array(m),
    cod: new Uint8Array(m),
    flags: new Uint8Array(m),
    causa: new Int8Array(m).fill(-1),
    // A linha do tempo de cada tentativa (preenchida pela agenda): próxima revisão, situação e marca de dois erros seguidos.
    pProx: new Int32Array(m),
    pSit: new Uint8Array(m),
    pVt: new Uint8Array(m),
  };
}

function preencher(C, i, t, dn) {
  C.obj[i] = t;
  C.dn[i] = dn;
  // O mesmo que leitura(t), direto em número (ac 0, ad 1, ed 2, ec 3), sem passar por texto.
  const acertou = t.modo === "memoria" ? t.acertou === true : t.marquei === t.gabarito;
  const certo = t.certeza === "certeza";
  C.cod[i] = acertou ? (certo ? 0 : 1) : certo ? 3 : 2;
  let f = 0;
  if (t.modo === "memoria") f |= MEMORIA;
  if (t.sessaoId) f |= SESSAO;
  if (t.simuladoId) f |= SIMULADO;
  if (t.exemplo === true) f |= EXEMPLO;
  if (t.origem === "revisao") f |= REVISAO;
  if (t.mudanca && t.mudanca.trim()) f |= MUDANCA;
  if (!t.causa) f |= CAUSA_VAZIA;
  C.flags[i] = f;
  const ic = INDICE_DA_CAUSA.get(t.causa);
  C.causa[i] = ic === undefined ? -1 : ic;
}

// Para uma sequência de um ponto só, já em ordem de data (usado pelas funções públicas que recebem as tentativas prontas).
export function colunasDeSequencia(seq) {
  const C = criarColunas(seq.length);
  for (let i = 0; i < seq.length; i++) preencher(C, i, seq[i], numeroDoDia(seq[i].data));
  return C;
}

const porMomentoEId = (a, b) => a.criadoEm - b.criadoEm || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

// Extrai as tentativas vivas do diário, segue as fusões de pontos e ordena por ponto e data.
// Devolve { pontos, inicio, C }: pontos[k] é o ponto de destino k, e as suas tentativas ocupam de inicio[k] a inicio[k + 1] nas colunas.
// A tentativa de um ponto apagado, ou de uma data que não existe, fica de fora.
export function montarColunas(diario) {
  const porId = new Map();
  for (const p of diario.pontos) porId.set(p.id, p);

  const destinos = [];
  const indiceDoDestino = new Map(); // id do ponto de destino -> posição em destinos
  const resolvidos = new Map(); // id que a tentativa traz -> posição do destino, ou -1
  const todas = diario.tentativas;
  const vivas = [];
  const pi = new Int32Array(todas.length);
  const dnBruto = new Int32Array(todas.length);
  let minimo = Infinity;
  let maximo = -Infinity;

  for (let j = 0; j < todas.length; j++) {
    const t = todas[j];
    if (t.apagadoEm) continue;
    let k = resolvidos.get(t.pontoId);
    if (k === undefined) {
      const p = resolverPonto(porId, t.pontoId);
      if (!p || p.apagadoEm) k = -1;
      else {
        k = indiceDoDestino.get(p.id);
        if (k === undefined) {
          k = destinos.length;
          destinos.push(p);
          indiceDoDestino.set(p.id, k);
        }
      }
      resolvidos.set(t.pontoId, k);
    }
    if (k < 0) continue;
    const d = numeroDoDia(t.data);
    if (Number.isNaN(d)) continue;
    const i = vivas.length;
    vivas.push(t);
    pi[i] = k;
    dnBruto[i] = d;
    if (d < minimo) minimo = d;
    if (d > maximo) maximo = d;
  }

  const m = vivas.length;
  const nPontos = destinos.length;
  const inicio = new Int32Array(nPontos + 1);
  for (let i = 0; i < m; i++) inicio[pi[i] + 1]++;
  for (let k = 0; k < nPontos; k++) inicio[k + 1] += inicio[k];

  // Ordem final: por ponto e, dentro do ponto, por data. Duas contagens estáveis seguidas (primeiro a data, depois o ponto).
  const ordem = new Int32Array(m);
  const faixa = m ? maximo - minimo + 1 : 0;
  if (faixa > 0 && faixa <= 4000000) {
    const porData = new Int32Array(faixa + 1);
    for (let i = 0; i < m; i++) porData[dnBruto[i] - minimo + 1]++;
    for (let d = 0; d < faixa; d++) porData[d + 1] += porData[d];
    const ordemData = new Int32Array(m);
    for (let i = 0; i < m; i++) ordemData[porData[dnBruto[i] - minimo]++] = i;
    const posicao = inicio.slice(0, nPontos);
    for (let j = 0; j < m; j++) {
      const i = ordemData[j];
      ordem[posicao[pi[i]]++] = i;
    }
  } else {
    // Datas muito espalhadas: ordena comparando.
    const indices = Array.from({ length: m }, (_, i) => i).sort((a, b) => pi[a] - pi[b] || dnBruto[a] - dnBruto[b]);
    for (let j = 0; j < m; j++) ordem[j] = indices[j];
  }

  // No mesmo ponto e no mesmo dia, vale o momento do registro e depois o id.
  for (let j = 0; j < m;) {
    let fim = j + 1;
    const a = ordem[j];
    while (fim < m && pi[ordem[fim]] === pi[a] && dnBruto[ordem[fim]] === dnBruto[a]) fim++;
    if (fim - j > 1) {
      const trecho = Array.from(ordem.subarray(j, fim)).sort((x, y) => porMomentoEId(vivas[x], vivas[y]));
      for (let q = 0; q < trecho.length; q++) ordem[j + q] = trecho[q];
    }
    j = fim;
  }

  const C = criarColunas(m);
  for (let j = 0; j < m; j++) preencher(C, j, vivas[ordem[j]], dnBruto[ordem[j]]);
  return { pontos: destinos, inicio, C };
}
