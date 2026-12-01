// Trabalhador do cálculo. Roda fora da thread principal, lê o diário direto do banco (sem receber uma cópia da tela)
// e devolve só as partes pedidas.

import { calcularPorDemanda, COLECOES, ESQUEMA } from "../nucleo/index.js";
import { abrirBanco, carregarTudo } from "./banco.js";

const TODAS = ["hoje", "indicadores", "causaDominante", "leituraDaSemana", "pontos", "aClassificar"];

self.onmessage = async (ev) => {
  const { id, hoje, concursoId, partes } = ev.data;
  try {
    const db = await abrirBanco(self.indexedDB);
    const tudo = await carregarTudo(db);
    db.close();
    const diario = { esquema: ESQUEMA };
    for (const c of COLECOES) diario[c] = tudo[c];
    const resultado = calcularPorDemanda(diario, hoje, { concursoId });
    const saida = {};
    for (const p of partes || TODAS) saida[p] = resultado[p];
    self.postMessage({ id, ok: true, resultado: saida });
  } catch (e) {
    self.postMessage({ id, ok: false, erro: String((e && e.message) || e) });
  }
};
