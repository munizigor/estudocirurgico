// Cópia do diário e fusão entre aparelhos (seção 10 do documento de requisitos).
// A fusão é registro por registro e dá o mesmo resultado em qualquer ordem de importação.

import { ESQUEMA, COLECOES, diarioVazio, validarDiario } from "./modelo.js";
import { ehFormatoV1, migrarV1 } from "./migracao.js";

export const FORMATO_COPIA = "questao-resolvida";

// Texto estável de um registro, com as chaves em ordem, para desempatar duas versões.
function canonico(v) {
  if (v === null || typeof v !== "object") return JSON.stringify(v === undefined ? null : v);
  if (Array.isArray(v)) return "[" + v.map(canonico).join(",") + "]";
  return "{" + Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => JSON.stringify(k) + ":" + canonico(v[k])).join(",") + "}";
}

// Entre duas versões do mesmo registro vale a de atualizadoEm mais recente.
// No empate vale a exclusão e, se ainda empatar, uma comparação fixa do conteúdo.
// Devolve um número positivo quando b vence a.
function comparar(a, b) {
  if (a.atualizadoEm !== b.atualizadoEm) return b.atualizadoEm - a.atualizadoEm;
  const apagadoA = a.apagadoEm != null;
  const apagadoB = b.apagadoEm != null;
  if (apagadoA !== apagadoB) return apagadoB ? 1 : -1;
  const ca = canonico(a);
  const cb = canonico(b);
  return ca === cb ? 0 : cb > ca ? 1 : -1;
}

function porId(a, b) {
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

// Funde dois diários já validados. Não altera nenhum dos dois.
export function fundirDiarios(local, remoto) {
  const diario = { ...local, esquema: ESQUEMA };
  const relatorio = { acrescentados: 0, atualizados: 0, apagados: 0, ignorados: 0 };
  for (const c of COLECOES) {
    const mapa = new Map((local[c] || []).map((e) => [e.id, e]));
    for (const r of remoto[c] || []) {
      const l = mapa.get(r.id);
      if (!l) {
        mapa.set(r.id, r);
        // O registro que já chega apagado é guardado, para a exclusão valer em todos os aparelhos, mas não conta como novo.
        if (r.apagadoEm != null) relatorio.ignorados++;
        else relatorio.acrescentados++;
      } else if (comparar(l, r) > 0) {
        mapa.set(r.id, r);
        if (r.apagadoEm != null && l.apagadoEm == null) relatorio.apagados++;
        else relatorio.atualizados++;
      } else {
        relatorio.ignorados++;
      }
    }
    diario[c] = structuredClone([...mapa.values()].sort(porId));
  }
  return { diario, relatorio };
}

// Tira do diário tudo o que é dado de exemplo. O exemplo nunca entra na cópia.
export function semExemplo(diario) {
  const limpo = { ...diario };
  for (const c of COLECOES) limpo[c] = (diario[c] || []).filter((e) => !e.exemplo);
  return limpo;
}

// Gera o texto da cópia: um único arquivo com a versão do esquema, o momento, o aparelho e todas as entidades.
export function exportarCopia(diario, { aparelho = "", agora }) {
  const limpo = semExemplo(diario);
  const dados = {};
  for (const c of COLECOES) dados[c] = limpo[c];
  return JSON.stringify({ formato: FORMATO_COPIA, esquema: ESQUEMA, exportadoEm: agora, aparelho, dados }, null, 1);
}

// Lê e valida o texto de uma cópia, no formato novo ou no da versão 1. Não altera nada.
export function lerCopia(texto) {
  let o;
  try {
    o = JSON.parse(texto);
  } catch (e) {
    return { ok: false, codigo: "ilegivel", erro: "O arquivo não pôde ser lido. Ele pode estar cortado ou não ser uma cópia do diário." };
  }
  if (ehFormatoV1(o)) {
    const diario = migrarV1(o);
    const lidos = Array.isArray(o) ? o.length : o.registros.length;
    if (lidos > 0 && diario.tentativas.length === 0) return { ok: false, codigo: "sem-registros", erro: "A cópia não tem nenhum registro que possa ser lido." };
    return { ok: true, diario, origem: "v1", aparelho: "", exportadoEm: null };
  }
  if (!o || typeof o !== "object" || o.formato !== FORMATO_COPIA || !o.dados) {
    return { ok: false, codigo: "formato", erro: "O arquivo não é uma cópia do diário do caderno." };
  }
  if (!Number.isInteger(o.esquema) || o.esquema > ESQUEMA) {
    return { ok: false, codigo: "versao-nova", erro: "A cópia foi feita por uma versão mais nova do caderno. Atualize esta página antes de importar." };
  }
  const diario = { ...diarioVazio(), ...o.dados, esquema: ESQUEMA };
  const problemas = validarDiario(diario);
  if (problemas.length) return { ok: false, codigo: "incompleta", erro: "A cópia está incompleta ou corrompida: " + problemas[0] + ".", problemas };
  return { ok: true, diario, origem: "v2", aparelho: o.aparelho || "", exportadoEm: o.exportadoEm ?? null };
}

// Importa o texto de uma cópia para o diário local.
// A cópia é validada inteira antes de qualquer mudança. Quando ela tem problema, o diário devolvido é o próprio local.
export function importarCopia(local, texto) {
  const lida = lerCopia(texto);
  if (!lida.ok) return { ok: false, codigo: lida.codigo, erro: lida.erro, diario: local, relatorio: null };
  const { diario, relatorio } = fundirDiarios(local, semExemplo(lida.diario));
  return { ok: true, diario, relatorio, origem: lida.origem };
}
