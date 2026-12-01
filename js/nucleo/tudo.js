// Cálculo completo para uma data: situação dos pontos, listas do dia, indicadores e leitura da semana.
// O contexto é montado uma vez e usado por todas as partes, e por isso este é o caminho mais barato para a interface.

import { criarContexto } from "./contexto.js";
import { calcularHoje } from "./fila.js";
import { prepararBase, calcularIndicadores } from "./indicadores.js";
import { calcularCausaDominante, calcularLeituraDaSemana } from "./prescricao.js";
import { pontosAClassificar } from "./migracao.js";
import { publico } from "./agenda.js";

export function calcularTudo(diario, hoje, opcoes = {}) {
  const ctx = criarContexto(diario, hoje, opcoes);
  const base = prepararBase(ctx, opcoes);
  const indicadores = calcularIndicadores(diario, hoje, { ...opcoes, ctx, base });
  const causaDominante = calcularCausaDominante(ctx);
  return {
    hoje: calcularHoje(diario, hoje, { ...opcoes, ctx }),
    indicadores,
    causaDominante,
    leituraDaSemana: calcularLeituraDaSemana(ctx, indicadores, causaDominante),
    pontos: ctx.pontos.map((p) => publico(p)),
    aClassificar: pontosAClassificar(diario),
  };
}
