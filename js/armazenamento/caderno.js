// Fachada que as telas usam para guardar e recuperar o diário.
// Por baixo, o diário fica no IndexedDB, no esquema 2. Se o navegador não oferecer o IndexedDB, o caderno
// volta a guardar no localStorage, como na versão 1, e se também isso falhar, os dados valem só até fechar a página.
//
// Enquanto a página não é refeita, ela continua falando em "registros" da versão 1 (estadoV1 e gravar).
// A ponte do núcleo converte nos dois sentidos. A tela nova usa registrar, atualizar e apagar.
//
// O diário em memória é alterado no lugar, e só as entidades que mudaram são regravadas. Por isso o resultado de
// calcular e de calcularPorDemanda vale para o momento em que foi pedido: depois de qualquer mudança (veja "versao"), peça de novo.

import {
  COLECOES, diarioVazio, migrarV1, registrosDoDiario, aplicarRegistros, apagarEntidade,
  exportarCopia, lerCopia, importarCopia, fundirDiarios, classificarArmazenamento, validarDiario, validarEntidade, validarModelo,
  criarConcursoDoModelo, ESQUEMA, calcularTudo, calcularPorDemanda, copiaAtrasada, escolherConcurso,
} from "../nucleo/index.js";
import { abrirBanco, carregarTudo, gravarAlteracoes, lerMeta } from "./banco.js";

const CHAVE_V1 = "qr.diario.v1";
const NOME_DO_CANAL = "qr-caderno-sync";

function localStorageSeguro() {
  try {
    return globalThis.localStorage || null;
  } catch (e) {
    return null;
  }
}

function sortear() {
  try {
    if (globalThis.crypto && crypto.randomUUID) return crypto.randomUUID();
  } catch (e) { /* cai no sorteio simples */ }
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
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
  BroadcastChannel: Canal = globalThis.BroadcastChannel,
  Worker: Trabalhador = globalThis.Worker,
  fetch: buscar = globalThis.fetch,
  agora = () => Date.now(),
  chaveV1 = CHAVE_V1,
  raiz = new URL("../../", import.meta.url),
} = {}) {
  let modo = "memoria"; // "idb", "ls" ou "memoria"
  let db = null;
  let diario = diarioVazio();
  let config = { chave: "config", valor: { esquema: ESQUEMA, aparelho: "ap-" + sortear(), ultimaCopia: null, ultimaCopiaEm: null, migradoDeV1: false } };
  let existiaNoBanco = false;
  let estadoInicial = null;
  let persistido = false;
  let versao = 0;
  const idDestaAba = sortear();

  // Escrita no banco. Em geral só as entidades tocadas são regravadas. Depois de trocar o diário inteiro (aplicar, importar,
  // desfazer), "completo" pede a comparação de tudo com o que o banco já tem.
  const sujos = new Map(); // coleção -> Map(id -> entidade, ou null quando a entidade foi removida de vez)
  let completo = false;
  let gravado = {};
  let gravadoConfig = null;
  let fila = Promise.resolve(true);
  let indices = {}; // coleção -> Map(id -> entidade), refeito quando o diário é trocado

  const tocar = (colecao, entidade) => {
    let m = sujos.get(colecao);
    if (!m) sujos.set(colecao, (m = new Map()));
    m.set(entidade.id, entidade);
  };
  const removerDeVez = (colecao, id) => {
    let m = sujos.get(colecao);
    if (!m) sujos.set(colecao, (m = new Map()));
    m.set(id, null);
  };
  const indiceDe = (colecao) => {
    if (!indices[colecao]) {
      const m = new Map();
      for (const e of diario[colecao]) m.set(e.id, e);
      indices[colecao] = m;
    }
    return indices[colecao];
  };
  const trocarDiario = (novo) => {
    diario = novo;
    indices = {};
    completo = true;
    versao++;
  };

  const instantaneo = () => {
    const mapas = {};
    for (const c of COLECOES) mapas[c] = new Map(diario[c].map((e) => [e.id, JSON.stringify(e)]));
    return mapas;
  };

  function estadoV1() {
    const registros = registrosDoDiario(diario);
    return { v: 1, registros, ultimaCopia: config.valor.ultimaCopia, exemplo: registros.some((r) => r.exemplo) };
  }

  // Compara o diário inteiro com o que o banco já tem.
  function diferencaCompleta() {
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
    return { gravar, remover, proximo };
  }

  async function escreverNoBanco() {
    const gravar = {};
    const remover = {};
    let proximo = null;
    if (completo) {
      const d = diferencaCompleta();
      Object.assign(gravar, d.gravar);
      Object.assign(remover, d.remover);
      proximo = d.proximo;
    } else {
      for (const [c, m] of sujos) {
        for (const [id, e] of m) {
          if (e === null) (remover[c] = remover[c] || []).push(id);
          else (gravar[c] = gravar[c] || []).push(e);
        }
      }
    }
    sujos.clear();
    completo = false;
    const jc = JSON.stringify(config);
    if (jc !== gravadoConfig) gravar.meta = [config];
    await gravarAlteracoes(db, { gravar, remover });
    if (proximo) gravado = proximo;
    gravadoConfig = jc;
  }

  function escreverNoLocalStorage() {
    ls.setItem(chaveV1, JSON.stringify(estadoV1()));
  }

  // As gravações andam em fila, uma de cada vez, e cada uma grava o que estiver pendente no momento em que ela roda.
  // Devolve true quando os dados ficaram guardados.
  function persistir() {
    fila = fila.then(async () => {
      if (modo === "idb") {
        try {
          await escreverNoBanco();
          avisarOutrasAbas();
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

  // Várias abas abertas: cada gravação avisa as outras, que juntam o que mudou no banco com o que têm na memória.
  const ouvintes = new Set();
  const avisar = () => {
    versao++;
    for (const f of [...ouvintes]) {
      try {
        f();
      } catch (e) { /* um ouvinte com defeito não derruba os outros */ }
    }
  };
  let canal = null;
  let sincronizando = null;
  function avisarOutrasAbas() {
    if (canal) {
      try {
        canal.postMessage({ aba: idDestaAba });
      } catch (e) { /* canal fechado */ }
    }
  }
  async function juntarComOBanco() {
    if (modo !== "idb") return;
    try {
      await fila; // as gravações desta aba terminam antes
      const tudo = await carregarTudo(db);
      const remoto = { esquema: ESQUEMA };
      for (const c of COLECOES) remoto[c] = tudo[c];
      const { diario: fundido } = fundirDiarios(diario, remoto);
      // O exemplo que outra aba apagou de vez não deixa marca de exclusão, então some aqui também.
      for (const c of COLECOES) {
        const noBanco = new Set(remoto[c].map((e) => e.id));
        fundido[c] = fundido[c].filter((e) => !e.exemplo || noBanco.has(e.id));
      }
      if (tudo.meta.config) config = { chave: "config", valor: { ...config.valor, ...tudo.meta.config } };
      diario = fundido;
      indices = {};
      gravadoConfig = JSON.stringify(config);
      completo = true; // o próximo ciclo de gravação confere tudo com o banco, sem perder o que só esta aba tem
      avisar();
    } catch (e) { /* sem banco: nada a juntar */ }
  }
  function aoReceberAviso(ev) {
    if (ev && ev.data && ev.data.aba === idDestaAba) return;
    if (!sincronizando) {
      sincronizando = new Promise((r) => setTimeout(r, 120)).then(juntarComOBanco).finally(() => { sincronizando = null; });
    }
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
          completo = true;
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

  if (modo === "idb" && Canal) {
    try {
      canal = new Canal(NOME_DO_CANAL);
      canal.onmessage = aoReceberAviso;
    } catch (e) {
      canal = null;
    }
  }

  // 3. Pede ao navegador que não apague os dados sozinho. Isso pode abrir uma pergunta ao aluno, então não se espera por ela.
  const pedirProtecao = async () => {
    try {
      if (!nav || !nav.storage || !nav.storage.persisted) return;
      persistido = await nav.storage.persisted();
      if (!persistido && nav.storage.persist) persistido = await nav.storage.persist();
    } catch (e) { /* sem proteção: o estado continua "comum" */ }
  };
  const protecao = pedirProtecao();

  // Cálculo em segundo plano. O trabalhador lê o banco por conta própria, então o diário não precisa ser copiado da tela.
  let trabalhador = null; // null: ainda não criado, false: indisponível
  let pedido = 0;
  const esperando = new Map();
  function obterTrabalhador() {
    if (trabalhador !== null) return trabalhador || null;
    trabalhador = false;
    if (!Trabalhador) return null;
    try {
      const w = new Trabalhador(new URL("./calculo.worker.js", import.meta.url), { type: "module" });
      w.onmessage = (ev) => {
        const e = esperando.get(ev.data.id);
        if (!e) return;
        esperando.delete(ev.data.id);
        if (ev.data.ok) e.resolver(ev.data.resultado);
        else e.recusar(new Error(ev.data.erro));
      };
      w.onerror = () => {
        trabalhador = false;
        for (const e of esperando.values()) e.recusar(new Error("O trabalhador falhou."));
        esperando.clear();
      };
      trabalhador = w;
    } catch (e) {
      trabalhador = false;
    }
    return trabalhador || null;
  }

  const caderno = {
    // O estado no formato da versão 1, ou null quando o aluno ainda não tem nada guardado.
    estadoV1: estadoInicial,
    protecao,
    get armazenamento() {
      return classificarArmazenamento({ gravavel: modo !== "memoria", persistido });
    },
    // O diário atual, só para leitura. É alterado no lugar a cada mudança.
    get diario() {
      return diario;
    },
    // Aumenta a cada mudança, também as vindas de outra aba. Serve para saber se um cálculo ficou velho.
    get versao() {
      return versao;
    },
    get aparelho() {
      return config.valor.aparelho;
    },

    // Chama f quando o diário mudar por causa de outra aba. Devolve uma função que cancela o aviso.
    aoMudar(f) {
      ouvintes.add(f);
      return () => ouvintes.delete(f);
    },
    // O estado atual no formato da versão 1, para a página atual se redesenhar depois de aoMudar.
    estadoAtual() {
      return estadoV1();
    },

    // Operações por entidade, para a tela nova. Cada uma altera o diário no lugar e regrava só o que mudou.
    // Resolvem com true quando os dados ficaram guardados, e recusam com um erro quando a entidade não passa na validação.
    registrar(colecao, entidade) {
      const problema = validarEntidade(colecao, entidade);
      if (problema) throw new Error("A entidade não passou na validação: " + problema);
      if (indiceDe(colecao).has(entidade.id)) throw new Error(`Já existe ${colecao.slice(0, -1)} com o id ${entidade.id}.`);
      diario[colecao].push(entidade);
      indiceDe(colecao).set(entidade.id, entidade);
      tocar(colecao, entidade);
      versao++;
      return persistir();
    },
    atualizar(colecao, id, mudancas) {
      const e = indiceDe(colecao).get(id);
      if (!e || e.apagadoEm) throw new Error(`Não achei ${colecao.slice(0, -1)} com o id ${id}.`);
      const { id: _i, criadoEm: _c, atualizadoEm: _a, apagadoEm: _x, ...permitidas } = mudancas;
      const candidato = { ...e, ...permitidas, atualizadoEm: agora() };
      const problema = validarEntidade(colecao, candidato);
      if (problema) throw new Error("A entidade não passou na validação: " + problema);
      Object.assign(e, permitidas, { atualizadoEm: candidato.atualizadoEm });
      tocar(colecao, e);
      versao++;
      return persistir();
    },
    // Apaga a entidade (ela fica só com o id e as datas). Não apaga o que está dentro dela.
    apagar(colecao, id) {
      const e = indiceDe(colecao).get(id);
      if (!e || e.apagadoEm) throw new Error(`Não achei ${colecao.slice(0, -1)} com o id ${id}.`);
      const lapide = apagarEntidade(e, agora());
      diario[colecao][diario[colecao].indexOf(e)] = lapide;
      indiceDe(colecao).set(id, lapide);
      tocar(colecao, lapide);
      versao++;
      return persistir();
    },

    // Guarda um diário novo, resultado de uma operação do núcleo (fundirPontos, moverPonto e outras que devolvem um diário).
    // Compara tudo com o banco, então prefira registrar, atualizar e apagar para mudanças pequenas.
    aplicar(novoDiario) {
      const problemas = validarDiario(novoDiario);
      if (problemas.length) throw new Error("O diário não passou na validação: " + problemas[0]);
      trocarDiario(novoDiario);
      return persistir();
    },

    // O concurso em que o aluno está estudando. Sem escolha, vale o primeiro concurso dele.
    get concursoAtivo() {
      const c = escolherConcurso(diario, config.valor.concursoAtivo);
      return c ? c.id : null;
    },
    definirConcursoAtivo(id) {
      config.valor.concursoAtivo = id;
      versao++;
      return persistir();
    },

    // Tudo o que as telas precisam para a data de hoje, num cálculo só (listas do dia, indicadores e leitura da semana).
    calcular(hoje) {
      return calcularTudo(diario, hoje, { concursoId: caderno.concursoAtivo });
    },

    // O mesmo resultado de calcular, mas cada parte só é calculada quando é lida. É o caminho para a abertura do caderno.
    // Leia as partes logo, porque uma mudança no diário depois do pedido deixa o resultado velho.
    calcularPorDemanda(hoje) {
      return calcularPorDemanda(diario, hoje, { concursoId: caderno.concursoAtivo });
    },

    // O cálculo fora da thread principal, para a tela não congelar. Devolve só as partes pedidas
    // (hoje, indicadores, causaDominante, leituraDaSemana, pontos, aClassificar), ou todas. Sem trabalhador ou sem banco,
    // calcula na thread principal e devolve o mesmo resultado.
    async calcularEmSegundoPlano(hoje, { partes = null } = {}) {
      const concursoId = caderno.concursoAtivo;
      const w = modo === "idb" ? obterTrabalhador() : null;
      if (w) {
        await fila; // as gravações pendentes terminam antes, para o trabalhador ler o banco já atualizado
        try {
          return await new Promise((resolver, recusar) => {
            const id = ++pedido;
            esperando.set(id, { resolver, recusar });
            w.postMessage({ id, hoje, concursoId, partes });
          });
        } catch (e) { /* o trabalhador falhou: calcula aqui */ }
      }
      const r = calcularPorDemanda(diario, hoje, { concursoId });
      return Object.fromEntries((partes || ["hoje", "indicadores", "causaDominante", "leituraDaSemana", "pontos", "aClassificar"]).map((p) => [p, r[p]]));
    },

    // Diz se a cópia está atrasada (7 dias desde a última, ou 100 registros novos).
    lembreteDeCopia() {
      return copiaAtrasada(diario, { ultimaCopiaEm: config.valor.ultimaCopiaEm, agora: agora() });
    },

    // Quanto do espaço que o navegador reserva para este site já está em uso: { usado, quota, fracao }, ou null se o navegador não informa.
    async espaco() {
      try {
        const e = await nav.storage.estimate();
        return { usado: e.usage, quota: e.quota, fracao: e.quota ? e.usage / e.quota : null };
      } catch (e) {
        return null;
      }
    },

    // Os editais modelo do site: [{ id, nome, banca, arquivo }]. Funciona sem internet depois da primeira visita.
    async modelosDisponiveis() {
      const r = await buscar(new URL("editais/indice.json", raiz));
      if (!r.ok) throw new Error("Não consegui ler a lista de editais modelo.");
      return (await r.json()).editais;
    },
    // Cria o concurso, as disciplinas e os assuntos de um edital modelo, e o torna o concurso ativo se o aluno ainda não tinha um.
    async criarConcursoDoModelo(id, opcoes = {}) {
      const entrada = (await caderno.modelosDisponiveis()).find((m) => m.id === id);
      if (!entrada) throw new Error(`Não existe o edital modelo ${id}.`);
      const r = await buscar(new URL("editais/" + entrada.arquivo, raiz));
      if (!r.ok) throw new Error("Não consegui ler o edital modelo.");
      const modelo = await r.json();
      const problemas = validarModelo(modelo);
      if (problemas.length) throw new Error("O edital modelo não passou na validação: " + problemas[0]);
      const tinhaConcurso = diario.concursos.some((c) => !c.apagadoEm && !c.provisorio);
      const idDoConcurso = opcoes.idBase || modelo.id;
      await caderno.aplicar(criarConcursoDoModelo(diario, modelo, { agora: agora(), ...opcoes }));
      if (!tinhaConcurso) await caderno.definirConcursoAtivo(idDoConcurso);
      return idDoConcurso;
    },

    // Guarda o estado que a página atual mostra. Resolve com true quando os dados ficaram guardados.
    gravar(estado) {
      aplicarRegistros(estado.registros, diario, agora(), tocar, removerDeVez);
      indices = {};
      versao++;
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
      if (trazidos > 0) aplicarRegistros(registrosDoDiario(novo).filter((x) => !x.exemplo), novo, agora(), () => {}, () => {});
      trocarDiario(novo);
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
      trocarDiario(restaurado);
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
