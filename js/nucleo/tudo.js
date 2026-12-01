// Cálculo completo para uma data: situação dos pontos, listas do dia, indicadores e leitura da semana.
// O contexto é montado uma vez e usado por todas as partes, e por isso este é o caminho mais barato para a interface.

import { criarContexto } from "./contexto.js";
import { calcularHoje, calcularPrevisao } from "./fila.js";
import { prepararBase, calcularIndicadores } from "./indicadores.js";
import { calcularCausaDominante, calcularLeituraDaSemana } from "./prescricao.js";
import { pontosAClassificar } from "./migracao.js";
import { publico } from "./agenda.js";

export function calcularTudo(diario, hoje, opcoes = {}) {
  const ctx = criarContexto(diario, hoje, opcoes);
  const base = prepararBase(ctx, opcoes);
  const indicadores = calcularIndicadores(diario, hoje, { ...opcoes, ctx, base });
  const causaDominante = calcularCausaDominante(ctx);
  const calculoDeHoje = calcularHoje(diario, hoje, { ...opcoes, ctx });
  return {
    hoje: calculoDeHoje,
    indicadores,
    causaDominante,
    leituraDaSemana: calcularLeituraDaSemana(ctx, indicadores, causaDominante),
    pontos: ctx.pontos.map((p) => publico(p)),
    aClassificar: pontosAClassificar(diario),
    previsao: calcularPrevisao(diario, hoje, { ...opcoes, ctx, calculoDeHoje }),
  };
}

// O mesmo resultado de calcularTudo, mas cada parte só é calculada quando é lida, e uma vez só.
// A abertura paga o contexto e a parte que a primeira tela lê, e não o cálculo completo.
// calculadas() diz quais partes já foram calculadas.
export function calcularPorDemanda(diario, hoje, opcoes = {}) {
  let ctx = null;
  let base = null;
  const feitas = new Set();
  const contexto = () => ctx || (ctx = criarContexto(diario, hoje, opcoes));
  const memo = (nome, f) => {
    let valor;
    let pronto = false;
    return () => {
      if (!pronto) {
        valor = f();
        pronto = true;
        feitas.add(nome);
      }
      return valor;
    };
  };
  const partes = {
    hoje: memo("hoje", () => calcularHoje(diario, hoje, { ...opcoes, ctx: contexto() })),
    indicadores: memo("indicadores", () => {
      base = prepararBase(contexto(), opcoes);
      return calcularIndicadores(diario, hoje, { ...opcoes, ctx: contexto(), base });
    }),
    causaDominante: memo("causaDominante", () => calcularCausaDominante(contexto())),
    leituraDaSemana: memo("leituraDaSemana", () => calcularLeituraDaSemana(contexto(), partes.indicadores(), partes.causaDominante())),
    pontos: memo("pontos", () => contexto().pontos.map((p) => publico(p))),
    aClassificar: memo("aClassificar", () => pontosAClassificar(diario)),
    previsao: memo("previsao", () => calcularPrevisao(diario, hoje, { ...opcoes, ctx: contexto(), calculoDeHoje: partes.hoje() })),
  };
  const resultado = {};
  for (const nome of Object.keys(partes)) Object.defineProperty(resultado, nome, { enumerable: true, get: partes[nome] });
  Object.defineProperty(resultado, "calculadas", { value: () => [...feitas] });
  return resultado;
}
