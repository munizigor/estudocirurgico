// Abertura do caderno e navegação entre as telas.
// A primeira tela (Hoje) vem junto com este arquivo. As outras só são carregadas quando o aluno as abre.

import { abrirCaderno } from "../armazenamento/index.js";
import * as nucleo from "../nucleo/index.js";
import { $, $$, hojeISO, catalogo, esc } from "./base.js";
import * as telaHoje from "./hoje.js";

const registrar = () => import("./registrar.js");
const pontos = () => import("./pontos.js");
const inicio = () => import("./inicio.js");
const MODULOS = {
  hoje: () => telaHoje, retafinal: () => telaHoje,
  registrar, sessao: registrar, questao: registrar, revisar: registrar, detalhar: registrar, tratar: registrar, editar: registrar, simulado: registrar,
  semana: () => import("./semana.js"),
  pontos, ponto: pontos,
  mais: () => import("./mais.js"),
  inicio, classificar: inicio,
};
// A aba do pé da tela que fica marcada em cada tela.
const ABAS = {
  hoje: "hoje", retafinal: "hoje", revisar: "hoje", tratar: "hoje",
  registrar: "registrar", sessao: "registrar", questao: "registrar", detalhar: "registrar", simulado: "registrar",
  semana: "semana", pontos: "pontos", ponto: "pontos", editar: "pontos", mais: "mais", classificar: "mais", inicio: "",
};
// Telas sem formulário em andamento, que podem ser redesenhadas quando o diário muda em outra aba.
const REDESENHAVEIS = new Set(["hoje", "retafinal", "pontos"]);
const CHAVE_PREFS = "ec.caderno.prefs";

function lerPrefs() {
  try {
    return JSON.parse(localStorage.getItem(CHAVE_PREFS)) || {};
  } catch (e) {
    return {};
  }
}

// O Chrome e o Edge oferecem a instalação por um evento, que chega a qualquer momento depois da abertura.
// Ele é guardado para o botão "Instalar" usar, e a tela de hoje ou a tela Mais se redesenham para mostrar o convite.
let pedidoDeInstalar = null;
window.addEventListener("beforeinstallprompt", (ev) => {
  ev.preventDefault();
  pedidoDeInstalar = ev;
  if (app.caderno && ["hoje", "mais"].includes(telaAtual)) desenhar({ foco: false });
});

let memoCalc = null;
let memoCat = null;
let telaAtual = "";
let serie = 0;
let relogioDoAviso = 0;

export const app = {
  caderno: null,
  nucleo,
  hoje: hojeISO(),
  prefs: lerPrefs(),
  decisao: null,
  // Sem IndexedDB, a fachada guarda só as questões avulsas (formato da versão 1).
  semBanco: !globalThis.indexedDB,

  // O cálculo do dia. Cada parte só é calculada quando é lida, e o resultado é refeito depois de qualquer mudança.
  get calc() {
    const c = app.caderno;
    if (!memoCalc || memoCalc.versao !== c.versao || memoCalc.hoje !== app.hoje) memoCalc = { versao: c.versao, hoje: app.hoje, valor: c.calcularPorDemanda(app.hoje) };
    return memoCalc.valor;
  },
  get cat() {
    const c = app.caderno;
    if (!memoCat || memoCat.versao !== c.versao) memoCat = { versao: c.versao, valor: catalogo(c) };
    return memoCat.valor;
  },

  ir(destino) {
    if (location.hash === destino) desenhar();
    else location.hash = destino;
  },
  redesenhar() {
    return desenhar({ foco: false });
  },
  // Mensagem curta, lida também pelo leitor de tela.
  dizer(texto) {
    const caixa = $("#vivo");
    // Sem lugar para guardar, toda confirmação lembra que o registro vale só com a página aberta.
    caixa.textContent = app.caderno && app.caderno.armazenamento === "indisponivel" ? texto + " Vale só enquanto esta página estiver aberta." : texto;
    clearTimeout(relogioDoAviso);
    relogioDoAviso = setTimeout(() => { caixa.textContent = ""; }, 8000);
  },
  salvarPref(chave, valor) {
    app.prefs[chave] = valor;
    try {
      localStorage.setItem(CHAVE_PREFS, JSON.stringify(app.prefs));
    } catch (e) { /* a preferência vale só nesta visita */ }
  },

  // Guarda uma mudança e atualiza a moldura. Devolve false quando o navegador não deixou guardar (o aviso sai junto da confirmação).
  async guardar(operacao) {
    const ok = await operacao();
    atualizarMoldura();
    return ok !== false;
  },
  temExemplo() {
    const d = app.caderno.diario;
    return nucleo.COLECOES.some((c) => d[c].some((e) => e.exemplo && !e.apagadoEm));
  },
  // O exemplo some de vez, sem deixar marca de exclusão. É chamado no primeiro registro do aluno e pelo botão do aviso.
  async removerExemplo() {
    const d = app.caderno.diario;
    if (!nucleo.COLECOES.some((c) => d[c].some((e) => e.exemplo))) return;
    const novo = { ...d };
    for (const c of nucleo.COLECOES) novo[c] = d[c].filter((e) => !e.exemplo);
    await app.caderno.aplicar(novo);
  },
  // A fachada ainda não tem uma operação própria para marcar a cópia como feita, então a marca vai pelo caminho da versão 1.
  async marcarCopia() {
    const estado = app.caderno.estadoAtual();
    estado.ultimaCopia = new Date().toISOString();
    await app.caderno.gravar(estado);
    atualizarMoldura();
  },
  // Instalação. No iPhone não há botão: o caderno mostra o passo a passo do Safari.
  ehIphone: () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1),
  podeInstalarDireto: () => Boolean(pedidoDeInstalar),
  // Devolve "instalado", "recusado" ou "indisponivel".
  async instalar() {
    if (!pedidoDeInstalar) return "indisponivel";
    const pedido = pedidoDeInstalar;
    pedidoDeInstalar = null;
    try {
      await pedido.prompt();
      const escolha = await pedido.userChoice;
      return escolha && escolha.outcome === "accepted" ? "instalado" : "recusado";
    } catch (e) {
      return "indisponivel";
    }
  },
  // Lembrete do dia (e, no iPhone, o número no ícone, que lá depende da mesma autorização).
  abertoInstalado: () => abertoInstalado(),
  temDespertar: () => typeof ServiceWorkerRegistration !== "undefined" && "periodicSync" in ServiceWorkerRegistration.prototype,
  permissaoDeNotificar() {
    try {
      return globalThis.Notification ? Notification.permission : "indisponivel";
    } catch (e) {
      return "indisponivel";
    }
  },
  // Chamado pelo toque do aluno, porque o navegador só mostra o pedido de autorização depois de um toque.
  // Devolve true quando o lembrete ficou ligado.
  async ativarLembrete() {
    let resposta = app.permissaoDeNotificar();
    if (resposta === "default") {
      try {
        resposta = await Notification.requestPermission();
      } catch (e) {
        resposta = "denied";
      }
    }
    if (resposta !== "granted") return false;
    await app.caderno.guardarMeta("lembrete", true);
    pedirDespertar();
    atualizarMoldura();
    return true;
  },
  async desligarLembrete() {
    await app.caderno.guardarMeta("lembrete", false);
  },
  async lembreteLigado() {
    if (app.permissaoDeNotificar() !== "granted") return false;
    return (await app.caderno.lerMeta("lembrete")) !== false;
  },
  async salvarDecisao(decisao) {
    app.decisao = decisao;
    await app.caderno.guardarMeta("decisaoDaSemana", decisao);
  },
};

function lerRota() {
  const bruto = location.hash.slice(1) || "hoje";
  const corte = bruto.indexOf("?");
  const caminho = corte < 0 ? bruto : bruto.slice(0, corte);
  const partes = caminho.split("/").map((p) => {
    try {
      return decodeURIComponent(p);
    } catch (e) {
      return p;
    }
  });
  return { nome: partes[0], args: partes.slice(1), q: new URLSearchParams(corte < 0 ? "" : bruto.slice(corte + 1)) };
}

function atualizarMoldura() {
  const cat = app.cat;
  $("#prova").textContent = cat.temProva ? cat.concurso.nome : "";
  let pendentes = 0;
  if (cat.temProva) {
    pendentes = nucleo.contarPendentes(app.calc.hoje);
  }
  $("#conta-hoje").textContent = pendentes ? String(pendentes) : "";
  atualizarSelo(cat.temProva, pendentes);
  const lembrete = app.caderno.lembreteDeCopia();
  $("#conta-mais").textContent = lembrete.atrasada ? "cópia" : "";
  for (const a of $$("nav.pe a")) {
    if (a.dataset.t === ABAS[telaAtual]) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  }
}

function abertoInstalado() {
  try {
    return matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  } catch (e) {
    return false;
  }
}

// O dia em que o aluno abriu o caderno pela última vez. Com o caderno aberto no dia, o lembrete não sai.
// Abrir o caderno também fecha o lembrete que ainda estiver na tela.
let aberturaAnotada = "";
function anotarAbertura() {
  const dia = hojeISO();
  if (dia !== aberturaAnotada) {
    aberturaAnotada = dia;
    app.caderno.guardarMeta("aberturaEm", dia).catch(() => {});
  }
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.getRegistration()
    .then((r) => (r && r.getNotifications ? r.getNotifications({ tag: "lembrete-do-dia" }) : []))
    .then((lista) => { for (const n of lista) n.close(); })
    .catch(() => {});
}

// Pede ao navegador que acorde o caderno instalado uma vez por dia (só o Chrome e o Edge oferecem isso).
// O navegador decide o horário e pode acordar menos vezes, conforme o uso do app.
const DOZE_HORAS = 12 * 60 * 60 * 1000;
async function pedirDespertar() {
  try {
    if (!("serviceWorker" in navigator)) return;
    const r = await navigator.serviceWorker.ready;
    if (!r.periodicSync) return;
    if (navigator.permissions) {
      const estado = await navigator.permissions.query({ name: "periodic-background-sync" });
      if (estado.state !== "granted") return;
    }
    await r.periodicSync.register("lembrete-do-dia", { minInterval: DOZE_HORAS });
  } catch (e) { /* sem despertar: o número do ícone só muda quando o caderno é aberto */ }
}

// O número no ícone do app instalado. Com o caderno aberto, ele acompanha a lista de hoje.
// A previsão dos próximos dias fica guardada no banco, para o service worker acertar o número com o caderno fechado.
let ultimaPrevisao = "";
let relogioDaPrevisao = 0;

function atualizarSelo(temProva, pendentes) {
  const nav = globalThis.navigator;
  try {
    if (nav && nav.setAppBadge) (pendentes ? nav.setAppBadge(pendentes) : nav.clearAppBadge()).catch(() => {});
  } catch (e) { /* o navegador não mostra número no ícone */ }
  // A previsão é calculada fora do caminho da tela, um instante depois, e só é regravada quando muda.
  clearTimeout(relogioDaPrevisao);
  relogioDaPrevisao = setTimeout(() => {
    let previsao = null;
    try {
      previsao = temProva ? app.calc.previsao : null;
    } catch (e) {
      return;
    }
    const texto = JSON.stringify(previsao);
    if (texto === ultimaPrevisao) return;
    ultimaPrevisao = texto;
    app.caderno.guardarMeta("previsao", previsao).catch(() => {});
  }, 300);
}

async function desenhar({ foco = true } = {}) {
  const rota = lerRota();
  if (!MODULOS[rota.nome]) rota.nome = "hoje";
  // Sem prova escolhida, o caderno ainda não sabe as disciplinas. Só a cópia e a ajuda abrem antes disso.
  const livre = rota.nome === "inicio" || (rota.nome === "mais" && ["copia", "ajuda"].includes(rota.args[0]));
  if (!app.cat.temProva && !livre) {
    rota.nome = "inicio";
    rota.args = [];
  }
  const passo = ++serie;
  let modulo;
  try {
    modulo = await MODULOS[rota.nome]();
  } catch (e) {
    if (passo === serie) $("#tela").innerHTML = `<h1 tabindex="-1">A tela não abriu</h1><p>Confira a internet e tente de novo.</p><p><a href="#hoje">Voltar</a></p>`;
    return;
  }
  if (passo !== serie) return;
  // A tela é trocada por um elemento novo, e assim os ouvintes da tela anterior vão embora com ela.
  const antiga = $("#tela");
  const tela = antiga.cloneNode(false);
  antiga.replaceWith(tela);
  telaAtual = rota.nome;
  try {
    modulo.desenhar(tela, rota, app);
  } catch (e) {
    console.error(e);
    tela.innerHTML = `<h1 tabindex="-1">A tela teve um problema</h1><p>O diário continua guardado. Recarregue a página.</p><p class="apoio">${esc(e && e.message)}</p>`;
  }
  atualizarMoldura();
  // Na primeira vez que o aluno chega à tela de hoje com a prova escolhida, o tour abre sozinho.
  if (rota.nome === "hoje" && app.cat.temProva && !app.prefs.tourVisto) {
    import("./tour.js").then((m) => { if (telaAtual === "hoje") m.iniciar(app); }).catch(() => {});
    foco = false;
  }
  const titulo = $("h1", tela);
  document.title = (titulo ? titulo.textContent + " · " : "") + "Caderno do Estudo Cirúrgico";
  if (foco) {
    window.scrollTo(0, 0);
    const alvo = $("[data-foco]", tela) || titulo;
    if (alvo) alvo.focus({ preventScroll: true });
  }
}

async function abrir() {
  try {
    app.caderno = await abrirCaderno();
  } catch (e) {
    $("#tela").innerHTML = `<h1>O caderno não abriu</h1><p>Recarregue a página.</p>`;
    return;
  }
  performance.mark("caderno-aberto");
  // O ouvinte entra antes do primeiro desenho, para o toque na navegação durante a abertura não se perder.
  window.addEventListener("hashchange", () => desenhar());
  await desenhar();
  performance.mark("caderno-primeiro-desenho");

  // O caderno pode estar aberto em duas abas. A tela com formulário em andamento não é redesenhada, para o aluno não perder o que digitou.
  app.caderno.aoMudar(() => {
    if (REDESENHAVEIS.has(telaAtual)) desenhar({ foco: false });
    else atualizarMoldura();
  });
  // O pedido de proteção dos dados pode mudar o estado do armazenamento depois da abertura.
  app.caderno.protecao.then(() => { if (telaAtual === "hoje") desenhar({ foco: false }); });
  // Quem deixa o caderno aberto de um dia para o outro vê a lista do dia novo ao voltar.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") anotarAbertura();
    if (document.visibilityState !== "visible" || hojeISO() === app.hoje) return;
    app.hoje = hojeISO();
    if (REDESENHAVEIS.has(telaAtual)) desenhar({ foco: false });
    else atualizarMoldura();
  });
  app.caderno.lerMeta("decisaoDaSemana").then((d) => {
    if (!d) return;
    app.decisao = d;
    if (telaAtual === "hoje") desenhar({ foco: false });
  });
  $("#vivo").addEventListener("click", () => { $("#vivo").textContent = ""; });
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  // Aberto como app instalado, o caderno anota isso no banco. É o sinal para o service worker cuidar do número no ícone.
  if (abertoInstalado()) app.caderno.guardarMeta("instalado", true).then(pedirDespertar).catch(() => {});
  window.addEventListener("appinstalled", () => {
    pedidoDeInstalar = null;
    app.salvarPref("instalouEm", Date.now());
    app.caderno.guardarMeta("instalado", true).then(pedirDespertar).catch(() => {});
    if (["hoje", "mais"].includes(telaAtual)) desenhar({ foco: false });
  });
  anotarAbertura();
}

globalThis.cadernoApp = app; // para os testes de navegador e para depuração
abrir();
