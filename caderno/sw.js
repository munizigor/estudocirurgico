// Service worker do caderno: depois da primeira visita, a página abre e funciona sem internet.
// Ele fica em /caderno/ e só controla o caderno. A página do curso, na raiz do site, não passa por ele.
// Os arquivos do código (js), dos editais e da marca ficam na raiz do site, um nível acima.
// A estratégia é rede primeiro, com a cópia guardada como reserva. Assim a página nova chega assim que há
// sinal, e o aluno sem sinal (biblioteca, transporte) abre o que já tinha. Se a rede demora, vale a cópia.
// Todo arquivo novo da pasta js, da pasta editais ou da marca precisa entrar na lista abaixo (há um teste que confere).

const CACHE = "qr-caderno-v4";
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
      .then(() => self.clients.claim()),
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
