// Service worker do caderno: depois da primeira visita, a página abre e funciona sem internet.
// Ele fica em /caderno/ e só controla o caderno. A página do curso, na raiz do site, não passa por ele.
// Os arquivos do código (js), dos editais e da marca ficam na raiz do site, um nível acima.
// A estratégia é rede primeiro, com a cópia guardada como reserva. Assim a página nova chega assim que há
// sinal, e o aluno sem sinal (biblioteca, transporte) abre o que já tinha. Se a rede demora, vale a cópia.
// Todo arquivo novo da pasta js, da pasta editais ou da marca precisa entrar na lista abaixo (há um teste que confere).

const CACHE = "qr-caderno-v5";
const ESPERA_DA_REDE_MS = 3000;

const ARQUIVOS = [
  "./",
  "index.html",
  "../assets/marca/icone.png",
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

// Número no ícone do app instalado, com o caderno fechado.
// A página guarda no banco a previsão dos próximos dias (quantos itens a tela de hoje terá em cada um), e aqui só se lê a linha do dia.
// O service worker nunca cria o banco: se ele ainda não existe, a abertura é cancelada e nada muda.
// Ele só mexe no ícone depois que a página anotou no banco que o caderno já abriu instalado. Assim não há chamada à toa
// para quem usa o caderno só no navegador (e o Chromium sem tela dos testes, que cai com essa chamada, fica de fora).
const NOME_DO_BANCO = "qr-caderno";

function lerDoBanco() {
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
      try {
        const meta = db.transaction("meta", "readonly").objectStore("meta");
        const previsao = meta.get("previsao");
        const instalado = meta.get("instalado");
        previsao.transaction.oncomplete = () => {
          db.close();
          resolve({ previsao: previsao.result ? previsao.result.valor : null, instalado: Boolean(instalado.result && instalado.result.valor) });
        };
        previsao.transaction.onerror = () => { db.close(); resolve(null); };
      } catch (e) {
        db.close();
        resolve(null);
      }
    };
  });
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

async function atualizarSelo() {
  const nav = self.navigator;
  if (!nav || !nav.setAppBadge) return;
  try {
    const lido = await lerDoBanco();
    if (!lido || !lido.instalado) return;
    const n = pendentesDoDia(lido.previsao, hojeLocal());
    await (n ? nav.setAppBadge(n) : nav.clearAppBadge());
  } catch (e) { /* o navegador não mostrou o número */ }
}

self.addEventListener("message", (evento) => {
  if (evento.data && evento.data.tipo === "atualizarSelo") evento.waitUntil(atualizarSelo());
});
