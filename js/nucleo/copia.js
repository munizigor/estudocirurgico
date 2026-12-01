// Lembrete de cópia e estado do armazenamento (seção 10 do documento de requisitos).

import { PARAMETROS } from "./parametros.js";
import { vivo } from "./modelo.js";

const MS_DIA = 86400000;

// A cópia está atrasada quando passaram 7 dias desde a última ou quando há 100 registros novos desde então.
// ultimaCopiaEm e agora são momentos em milissegundos. O dado de exemplo não conta.
export function copiaAtrasada(diario, { ultimaCopiaEm = null, agora, parametros = PARAMETROS.copia }) {
  const reais = [...diario.tentativas, ...diario.sessoes, ...diario.simulados].filter((e) => vivo(e) && !e.exemplo);
  if (!reais.length) return { atrasada: false, motivo: null, diasDesdeCopia: null, registrosNovos: 0 };
  if (!ultimaCopiaEm) return { atrasada: true, motivo: "nunca", diasDesdeCopia: null, registrosNovos: reais.length };
  const diasDesdeCopia = Math.floor((agora - ultimaCopiaEm) / MS_DIA);
  const registrosNovos = reais.filter((e) => e.criadoEm > ultimaCopiaEm).length;
  const motivo = diasDesdeCopia >= parametros.dias ? "dias" : registrosNovos >= parametros.registros ? "registros" : null;
  return { atrasada: motivo !== null, motivo, diasDesdeCopia, registrosNovos };
}

// Protegido: o navegador confirmou que não apaga sozinho. Comum: guardado, mas pode ser apagado depois de um período sem uso.
// Indisponível: o navegador não deixou guardar, e os dados só valem enquanto a página estiver aberta.
export function classificarArmazenamento({ gravavel, persistido }) {
  if (!gravavel) return "indisponivel";
  return persistido ? "protegido" : "comum";
}
