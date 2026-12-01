// Fachada que a página usa para guardar e recuperar o diário.
// Por baixo, o diário fica no IndexedDB, no esquema 2. Se o navegador não oferecer o IndexedDB, o caderno
// volta a guardar no localStorage, como na versão 1, e se também isso falhar, os dados valem só até fechar a página.
//
// Enquanto a página não é refeita, ela continua falando em "registros" da versão 1 (estadoV1).
// A ponte do núcleo converte nos dois sentidos.

import {
  COLECOES, diarioVazio, migrarV1, registrosDoDiario, diarioDosRegistros,
  exportarCopia, lerCopia, importarCopia, classificarArmazenamento, validarDiario, ESQUEMA,
  calcularTudo, calcularPorDemanda, copiaAtrasada, escolherConcurso,
} from "../nucleo/index.js";
import { abrirBanco, carregarTudo, gravarAlteracoes, lerMeta } from "./banco.js";

const CHAVE_V1 = "qr.diario.v1";

function localStorageSeguro() {
  try {
    return globalThis.localStorage || null;
  } catch (e) {
    return null;
  }
}

function novoIdDeAparelho() {
  try {
    if (globalThis.crypto && crypto.randomUUID) return crypto.randomUUID();
  } catch (e) { /* cai no sorteio simples */ }
  return "ap-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

function lerV1DoLocalStorage(ls, chave) {
  if (!ls) return null;
  let texto;
  try {
    texto = ls.getItem(chave);
  } catch (e) {
    return null;
  }
  if (!texto) return null;
  try {
    const o = JSON.parse(texto);
    return o && Array.isArray(o.registros) ? { texto, estado: o } : null;
  } catch (e) {
    return null;
  }
}

export async function abrirCaderno({
  indexedDB: idb = globalThis.indexedDB,
  localStorage: ls = localStorageSeguro(),
  navigator: nav = globalThis.navigator,
  agora = () => Date.now(),
  chaveV1 = CHAVE_V1,
} = {}) {
  let modo = "memoria"; // "idb", "ls" ou "memoria"
  let db = null;
  let diario = diarioVazio();
  let config = { chave: "config", valor: { esquema: ESQUEMA, aparelho: novoIdDeAparelho(), ultimaCopia: null, ultimaCopiaEm: null, migradoDeV1: false } };
  let existiaNoBanco = false;
  let estadoInicial = null;
  let persistido = false;
  // O que já está no banco, para regravar só o que mudou.
  let gravado = {};
  let gravadoConfig = null;
  let fila = Promise.resolve(true);

  const instantaneo = () => {
    const mapas = {};
    for (const c of COLECOES) mapas[c] = new Map(diario[c].map((e) => [e.id, JSON.stringify(e)]));
    return mapas;
  };

  function estadoV1() {
    const registros = registrosDoDiario(diario);
    return { v: 1, registros, ultimaCopia: config.valor.ultimaCopia, exemplo: registros.some((r) => r.exemplo) };
  }

  // Calcula o que mudou desde a última gravação no banco.
  function diferenca() {
    const gravar = {};
    const remover = {};
    const proximo = {};
    for (const c of COLECOES) {
      const antes = gravado[c] || new Map();
      const agoraMapa = new Map();
      for (const e of diario[c]) {
        const j = JSON.stringify(e);
        agoraMapa.set(e.id, j);
        if (antes.get(e.id) !== j) (gravar[c] = gravar[c] || []).push(e);
      }
      for (const id of antes.keys()) if (!agoraMapa.has(id)) (remover[c] = remover[c] || []).push(id);
      proximo[c] = agoraMapa;
    }
    const jc = JSON.stringify(config);
    if (jc !== gravadoConfig) gravar.meta = [config];
    return { gravar, remover, proximo, jc };
  }

  async function escreverNoBanco() {
    const { gravar, remover, proximo, jc } = diferenca();
    await gravarAlteracoes(db, { gravar, remover });
    gravado = proximo;
    gravadoConfig = jc;
  }

  function escreverNoLocalStorage() {
    ls.setItem(chaveV1, JSON.stringify(estadoV1()));
  }

  // As gravações andam em fila, uma de cada vez, e cada uma grava o diário como está no momento em que ela roda.
  // Devolve true quando os dados ficaram guardados.
  function persistir() {
    fila = fila.then(async () => {
      if (modo === "idb") {
        try {
          await escreverNoBanco();
          return true;
        } catch (e) {
          // O banco recusou a gravação (por exemplo, sem espaço). Tenta o localStorage antes de desistir.
          modo = ls ? "ls" : "memoria";
        }
      }
      if (modo === "ls") {
        try {
          escreverNoLocalStorage();
          return true;
        } catch (e) {
          modo = "memoria";
        }
      }
      return false;
    });
    return fila;
  }

  // 1. Abre o banco e lê o que já existe.
  let v1 = null;
  try {
    if (!idb) throw new Error("sem IndexedDB");
    db = await abrirBanco(idb);
    const tudo = await carregarTudo(db);
    modo = "idb";
    if (tudo.meta.config) {
      existiaNoBanco = true;
      config = { chave: "config", valor: { ...config.valor, ...tudo.meta.config } };
      for (const c of COLECOES) diario[c] = tudo[c];
      gravado = instantaneo();
      gravadoConfig = JSON.stringify(config);
    }
  } catch (e) {
    db = null;
    modo = ls ? "ls" : "memoria";
  }

  // 2. Sem nada no banco, procura o diário da versão 1 no localStorage e migra. O localStorage não é alterado.
  if (!existiaNoBanco) {
    v1 = lerV1DoLocalStorage(ls, chaveV1);
    if (v1) {
      diario = migrarV1(v1.estado);
      config.valor.ultimaCopia = v1.estado.ultimaCopia || null;
      config.valor.migradoDeV1 = true;
      if (modo === "idb") {
        try {
          await gravarAlteracoes(db, { gravar: { meta: [{ chave: "v1-original", valor: v1.texto }] } });
          await escreverNoBanco();
        } catch (e) {
          modo = ls ? "ls" : "memoria";
          gravado = {};
          gravadoConfig = null;
        }
      }
    }
  }
  estadoInicial = v1 || existiaNoBanco ? estadoV1() : null;

  // 3. Pede ao navegador que não apague os dados sozinho. Isso pode abrir uma pergunta ao aluno, então não se espera por ela.
  const pedirProtecao = async () => {
    try {
      if (!nav || !nav.storage || !nav.storage.persisted) return;
      persistido = await nav.storage.persisted();
      if (!persistido && nav.storage.persist) persistido = await nav.storage.persist();
    } catch (e) { /* sem proteção: o estado continua "comum" */ }
  };
  const protecao = pedirProtecao();

  const caderno = {
    // O estado no formato da versão 1, ou null quando o aluno ainda não tem nada guardado.
    estadoV1: estadoInicial,
    protecao,
    get armazenamento() {
      return classificarArmazenamento({ gravavel: modo !== "memoria", persistido });
    },
    get diario() {
      return diario;
    },
    get aparelho() {
      return config.valor.aparelho;
    },

    // Guarda um diário novo, resultado de uma operação do núcleo (fundirPontos, moverPonto, criarConcursoDoModelo e outras).
    // Resolve com true quando os dados ficaram guardados.
    aplicar(novoDiario) {
      const problemas = validarDiario(novoDiario);
      if (problemas.length) throw new Error("O diário não passou na validação: " + problemas[0]);
      diario = novoDiario;
      return persistir();
    },

    // O concurso em que o aluno está estudando. Sem escolha, vale o primeiro concurso dele.
    get concursoAtivo() {
      const c = escolherConcurso(diario, config.valor.concursoAtivo);
      return c ? c.id : null;
    },
    definirConcursoAtivo(id) {
      config.valor.concursoAtivo = id;
      return persistir();
    },

    // Tudo o que as telas precisam para a data de hoje, num cálculo só (listas do dia, indicadores e leitura da semana).
    calcular(hoje) {
      return calcularTudo(diario, hoje, { concursoId: caderno.concursoAtivo });
    },

    // O mesmo resultado de calcular, mas cada parte só é calculada quando é lida. É o caminho para a abertura do caderno.
    calcularPorDemanda(hoje) {
      return calcularPorDemanda(diario, hoje, { concursoId: caderno.concursoAtivo });
    },

    // Diz se a cópia está atrasada (7 dias desde a última, ou 100 registros novos).
    lembreteDeCopia() {
      return copiaAtrasada(diario, { ultimaCopiaEm: config.valor.ultimaCopiaEm, agora: agora() });
    },

    // Guarda o estado que a página mostra. Resolve com true quando os dados ficaram guardados.
    gravar(estado) {
      diario = diarioDosRegistros(estado.registros, diario, agora());
      if ((estado.ultimaCopia || null) !== config.valor.ultimaCopia) {
        config.valor.ultimaCopia = estado.ultimaCopia || null;
        config.valor.ultimaCopiaEm = agora();
      }
      return persistir();
    },

    // O texto da cópia, no formato novo, sem os dados de exemplo.
    texto() {
      return exportarCopia(diario, { aparelho: config.valor.aparelho, agora: agora() });
    },

    // Importa uma cópia no formato novo ou no da versão 1. Antes de mudar qualquer coisa, guarda o estado anterior,
    // para a última importação poder ser desfeita.
    async importar(texto) {
      const lida = lerCopia(texto);
      if (!lida.ok) return { ok: false, codigo: lida.codigo, erro: lida.erro };
      const antes = new Set(registrosDoDiario(diario).map((r) => r.id));
      const r = importarCopia(diario, texto);
      if (!r.ok) return { ok: false, codigo: r.codigo, erro: r.erro };
      const trazidos = registrosDoDiario(r.diario).filter((x) => !antes.has(x.id)).length;
      const anterior = JSON.stringify(diario);
      let novo = r.diario;
      // Quem traz registros de verdade deixa o exemplo para trás, como na versão 1.
      if (trazidos > 0) novo = diarioDosRegistros(registrosDoDiario(novo).filter((x) => !x.exemplo), novo, agora());
      diario = novo;
      await caderno.guardarMeta("anteriorImportacao", { em: agora(), diario: anterior });
      await persistir();
      return { ok: true, trazidos, relatorio: r.relatorio, origem: r.origem, estadoV1: estadoV1() };
    },

    // Volta ao diário de antes da última importação. Devolve o estado, ou null quando não há o que desfazer.
    async desfazerImportacao() {
      const meta = await caderno.lerMeta("anteriorImportacao");
      if (!meta) return null;
      const restaurado = JSON.parse(meta.diario);
      if (validarDiario(restaurado).length) return null;
      diario = restaurado;
      await caderno.guardarMeta("anteriorImportacao", null);
      await persistir();
      return estadoV1();
    },

    async guardarMeta(chave, valor) {
      if (modo !== "idb") {
        caderno._meta = caderno._meta || {};
        caderno._meta[chave] = valor;
        return;
      }
      try {
        await gravarAlteracoes(db, valor === null ? { remover: { meta: [chave] } } : { gravar: { meta: [{ chave, valor }] } });
      } catch (e) {
        caderno._meta = caderno._meta || {};
        caderno._meta[chave] = valor;
      }
    },
    async lerMeta(chave) {
      if (caderno._meta && chave in caderno._meta) return caderno._meta[chave];
      if (modo !== "idb") return null;
      try {
        return await lerMeta(db, chave);
      } catch (e) {
        return null;
      }
    },
  };
  return caderno;
}
