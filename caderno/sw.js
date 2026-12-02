// Service worker do caderno: depois da primeira visita, a página abre e funciona sem internet.
// Ele fica em /caderno/ e só controla o caderno. A página do curso, na raiz do site, não passa por ele.
// Os arquivos do código (js), dos editais e da marca ficam na raiz do site, um nível acima.
// A estratégia é rede primeiro, com a cópia guardada como reserva. Assim a página nova chega assim que há
// sinal, e o aluno sem sinal (biblioteca, transporte) abre o que já tinha. Se a rede demora, vale a cópia.
// Todo arquivo novo da pasta js, da pasta editais ou da marca precisa entrar na lista abaixo (há um teste que confere).

const CACHE = "qr-caderno-v6";
const ESPERA_DA_REDE_MS = 3000;

const ARQUIVOS = [
  "./",
  "index.html",
  "../assets/marca/icone.png",
  "../assets/marca/icone-180.png",
  "../assets/marca/icone-192.png",
  "../assets/marca/icone-notificacao.png",
  "manifest.webmanifest",
  "../editais/indice.json",
  "../editais/pmdf-cfp-2023.json",
  "../js/armazenamento/banco.js",
  "../js/armazenamento/calculo.worker.js",
  "../js/armazenamento/caderno.js",
  "../js/armazenamento/index.js",
  "../js/nucleo/agenda.js",
  "../js/nucleo/colunas.js",
  "../js/nucleo/contexto.js",
  "../js/nucleo/copia.js",
  "../js/nucleo/datas.js",
  "../js/nucleo/edicao.js",
  "../js/nucleo/fila.js",
  "../js/nucleo/fusao.js",
  "../js/nucleo/indicadores.js",
  "../js/nucleo/index.js",
  "../js/nucleo/migracao.js",
  "../js/nucleo/modelo.js",
  "../js/nucleo/parametros.js",
  "../js/nucleo/ponte.js",
  "../js/nucleo/prescricao.js",
  "../js/nucleo/registro.js",
  "../js/nucleo/tudo.js",
  "../js/telas/app.js",
  "../js/telas/base.js",
  "../js/telas/hoje.js",
  "../js/telas/inicio.js",
  "../js/telas/mais.js",
  "../js/telas/pontos.js",
  "../js/telas/registrar.js",
  "../js/telas/semana.js",
  "../js/telas/tour.js",
];

const FONTES = ["fonts.googleapis.com", "fonts.gstatic.com"];

self.addEventListener("install", (evento) => {
  evento.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    caches.keys()
      .then((nomes) => Promise.all(nomes.filter((n) => n !== CACHE && n.startsWith("qr-caderno-")).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
      .then(atualizarSelo),
  );
});

async function guardar(requisicao, resposta) {
  if (resposta && (resposta.ok || resposta.type === "opaque")) {
    const cache = await caches.open(CACHE);
    await cache.put(requisicao, resposta.clone());
  }
  return resposta;
}

async function daReserva(requisicao) {
  const cache = await caches.open(CACHE);
  const achada = await cache.match(requisicao, { ignoreSearch: true });
  if (achada) return achada;
  if (requisicao.mode === "navigate") return cache.match("index.html");
  return undefined;
}

function redePrimeiro(requisicao) {
  return new Promise((resolve) => {
    let respondeu = false;
    const responder = (r) => {
      if (!respondeu && r) {
        respondeu = true;
        resolve(r);
      }
    };
    const rede = fetch(requisicao).then((r) => guardar(requisicao, r));
    rede.then(responder, () => daReserva(requisicao).then((r) => responder(r || Response.error())));
    setTimeout(() => daReserva(requisicao).then(responder), ESPERA_DA_REDE_MS);
  });
}

async function reservaPrimeiro(requisicao) {
  const cache = await caches.open(CACHE);
  const achada = await cache.match(requisicao);
  const rede = fetch(requisicao).then((r) => guardar(requisicao, r)).catch(() => undefined);
  return achada || (await rede) || Response.error();
}

self.addEventListener("fetch", (evento) => {
  const requisicao = evento.request;
  if (requisicao.method !== "GET") return;
  const url = new URL(requisicao.url);
  if (url.origin === self.location.origin) evento.respondWith(redePrimeiro(requisicao));
  else if (FONTES.includes(url.hostname)) evento.respondWith(reservaPrimeiro(requisicao));
});

// Número no ícone e lembrete do dia, com o caderno fechado.
// A página guarda no banco a previsão dos próximos dias (quantos itens a tela de hoje terá em cada um), e aqui só se lê a linha do dia.
// O service worker nunca cria o banco: se ele ainda não existe, a abertura é cancelada e nada muda.
// Ele só mexe no ícone depois que a página anotou no banco que o caderno já abriu instalado. Assim não há chamada à toa
// para quem usa o caderno só no navegador (e o Chromium sem tela dos testes, que cai com essa chamada, fica de fora).
//
// O Chrome acorda o app instalado mais ou menos uma vez por dia (evento periodicsync), no horário que ele escolher.
// Nesse momento o número do ícone é refeito e, se for o caso, sai o lembrete. As regras do lembrete estão em decidirLembrete.
const NOME_DO_BANCO = "qr-caderno";
const ETIQUETA_DO_DESPERTAR = "lembrete-do-dia";
const ETIQUETA_DO_LEMBRETE = "lembrete-do-dia";
// O lembrete só sai entre 8h e 21h59. Fora disso, o despertar só acerta o número do ícone.
const PRIMEIRA_HORA = 8;
const ULTIMA_HORA = 21;

function abrirSemCriar() {
  return new Promise((resolve) => {
    let pedido;
    try {
      pedido = indexedDB.open(NOME_DO_BANCO);
    } catch (e) {
      resolve(null);
      return;
    }
    pedido.onupgradeneeded = () => pedido.transaction.abort();
    pedido.onerror = () => resolve(null);
    pedido.onblocked = () => resolve(null);
    pedido.onsuccess = () => {
      const db = pedido.result;
      db.onversionchange = () => db.close();
      if (!db.objectStoreNames.contains("meta")) {
        db.close();
        resolve(null);
        return;
      }
      resolve(db);
    };
  });
}

// Lê várias chaves do armazém meta. Devolve { chave: valor }, ou null quando o banco não existe.
async function lerMetas(chaves) {
  const db = await abrirSemCriar();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction("meta", "readonly");
      const pedidos = chaves.map((c) => [c, tx.objectStore("meta").get(c)]);
      tx.oncomplete = () => {
        db.close();
        const saida = {};
        for (const [c, q] of pedidos) saida[c] = q.result ? q.result.valor : null;
        resolve(saida);
      };
      tx.onerror = tx.onabort = () => { db.close(); resolve(null); };
    } catch (e) {
      db.close();
      resolve(null);
    }
  });
}

async function guardarMetaAqui(chave, valor) {
  const db = await abrirSemCriar();
  if (!db) return;
  await new Promise((resolve) => {
    try {
      const tx = db.transaction("meta", "readwrite");
      tx.objectStore("meta").put({ chave, valor });
      tx.oncomplete = tx.onerror = tx.onabort = () => resolve();
    } catch (e) {
      resolve();
    }
  });
  db.close();
}

// A data local do aparelho, no mesmo formato da página (hojeISO, em js/telas/base.js).
function hojeLocal(d = new Date()) {
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

function diasEntre(a, b) {
  const [ya, ma, da] = a.split("-").map(Number);
  const [yb, mb, db] = b.split("-").map(Number);
  return Math.round((Date.UTC(yb, mb - 1, db) - Date.UTC(ya, ma - 1, da)) / 86400000);
}

// Pendências do dia segundo a previsão. Depois do último dia previsto vale o último número, que é o mínimo que haverá.
function pendentesDoDia(previsao, hoje) {
  if (!previsao || typeof previsao.de !== "string" || !Array.isArray(previsao.contas) || !previsao.contas.length) return 0;
  const n = diasEntre(previsao.de, hoje);
  if (n < 0) return 0;
  const conta = previsao.contas[Math.min(n, previsao.contas.length - 1)];
  return Number.isInteger(conta) && conta > 0 ? conta : 0;
}

// Decide se o lembrete sai agora. Devolve o texto do lembrete, ou null.
// Ele sai quando o aluno autorizou as notificações e não desligou o lembrete, há pendências, ele ainda não abriu o caderno hoje,
// ainda não houve lembrete hoje e a hora está entre PRIMEIRA_HORA e ULTIMA_HORA.
function decidirLembrete({ pendentes, hoje, hora, aberturaEm, ultimoLembrete, ligado, permitido }) {
  if (!permitido || ligado === false) return null;
  if (!pendentes) return null;
  if (aberturaEm === hoje || ultimoLembrete === hoje) return null;
  if (hora < PRIMEIRA_HORA || hora > ULTIMA_HORA) return null;
  return pendentes === 1 ? "Você tem 1 item no caderno hoje." : `Você tem ${pendentes} itens no caderno hoje.`;
}

function permissaoDeNotificar() {
  try {
    return self.Notification && self.Notification.permission === "granted";
  } catch (e) {
    return false;
  }
}

async function porNoIcone(n) {
  const nav = self.navigator;
  if (!nav || !nav.setAppBadge) return;
  try {
    await (n ? nav.setAppBadge(n) : nav.clearAppBadge());
  } catch (e) { /* o navegador não mostrou o número */ }
}

async function atualizarSelo() {
  const lido = await lerMetas(["previsao", "instalado"]);
  if (!lido || !lido.instalado) return;
  await porNoIcone(pendentesDoDia(lido.previsao, hojeLocal()));
}

// O que o service worker faz quando o Chrome o acorda. Devolve o texto do lembrete mostrado, ou null.
async function aoDespertar(agora = new Date()) {
  const lido = await lerMetas(["previsao", "instalado", "aberturaEm", "ultimoLembrete", "lembrete"]);
  if (!lido || !lido.instalado) return null;
  const hoje = hojeLocal(agora);
  const pendentes = pendentesDoDia(lido.previsao, hoje);
  await porNoIcone(pendentes);
  const texto = decidirLembrete({
    pendentes, hoje, hora: agora.getHours(), aberturaEm: lido.aberturaEm, ultimoLembrete: lido.ultimoLembrete,
    ligado: lido.lembrete, permitido: permissaoDeNotificar(),
  });
  if (!texto) return null;
  try {
    await self.registration.showNotification("Caderno do Estudo Cirúrgico", {
      body: texto, tag: ETIQUETA_DO_LEMBRETE, icon: "../assets/marca/icone-192.png", badge: "../assets/marca/icone-notificacao.png", lang: "pt-BR",
      data: { destino: "./#hoje" },
    });
  } catch (e) {
    return null;
  }
  await guardarMetaAqui("ultimoLembrete", hoje);
  return texto;
}

self.addEventListener("periodicsync", (evento) => {
  if (evento.tag === ETIQUETA_DO_DESPERTAR) evento.waitUntil(aoDespertar());
});

// O toque no lembrete abre a tela de hoje, numa janela do caderno que já esteja aberta ou numa nova.
self.addEventListener("notificationclick", (evento) => {
  evento.notification.close();
  const destino = new URL((evento.notification.data && evento.notification.data.destino) || "./#hoje", self.registration.scope).href;
  evento.waitUntil((async () => {
    const janelas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const aberta = janelas.find((j) => j.url.startsWith(self.registration.scope));
    if (aberta) {
      await aberta.focus();
      if ("navigate" in aberta) await aberta.navigate(destino).catch(() => {});
      return;
    }
    await self.clients.openWindow(destino);
  })());
});

self.addEventListener("message", (evento) => {
  if (evento.data && evento.data.tipo === "atualizarSelo") evento.waitUntil(atualizarSelo());
});
