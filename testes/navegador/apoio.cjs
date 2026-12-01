// Apoio dos testes de navegador: o servidor de arquivos, a abertura da página e os atalhos de uso do caderno.

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const RAIZ = path.resolve(__dirname, "../..");
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".png": "image/png", ".css": "text/css", ".webmanifest": "application/manifest+json" };

function servir() {
  return new Promise((resolve) => {
    const servidor = http.createServer((req, res) => {
      const url = decodeURIComponent(new URL(req.url, "http://x").pathname);
      let arquivo = path.join(RAIZ, url);
      if (fs.existsSync(arquivo) && fs.statSync(arquivo).isDirectory()) arquivo = path.join(arquivo, "index.html");
      if (!arquivo.startsWith(RAIZ) || !fs.existsSync(arquivo) || fs.statSync(arquivo).isDirectory()) {
        res.writeHead(404);
        res.end("não achei");
        return;
      }
      res.writeHead(200, { "Content-Type": TIPOS[path.extname(arquivo)] || "application/octet-stream", "Cache-Control": "no-store" });
      fs.createReadStream(arquivo).pipe(res);
    });
    servidor.listen(0, "127.0.0.1", () => resolve(servidor));
  });
}

const hoje = new Date();
const iso = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const diaIso = (n) => iso(new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + n));

const REGISTROS_V1 = [
  { id: "r1", criado: 1000, data: diaIso(-10), questao: "Q1", ponto: "Penal: penas", marquei: "Certo", gabarito: "Errado", certeza: "certeza", causa: "Esqueci", mudanca: "Anotei a exceção" },
  { id: "r2", criado: 2000, data: diaIso(-6), questao: "Q2", ponto: "penal:  PENAS", marquei: "Errado", gabarito: "Errado", certeza: "certeza", causa: "", mudanca: "" },
  { id: "r3", criado: 3000, data: diaIso(-2), questao: "Q3", ponto: "Crase", marquei: "A", gabarito: "B", certeza: "duvida", causa: "Confundi", mudanca: "" },
];

// O caderno está pronto quando a primeira tela foi desenhada.
const pronto = (p) => p.waitForFunction(() => window.cadernoApp && window.cadernoApp.caderno && document.querySelector("#tela h1"));
const vivas = (p) => p.evaluate(() => window.cadernoApp.caderno.diario.tentativas.filter((t) => !t.apagadoEm && !t.exemplo).length);
const esperarVivas = (p, n, opcoes) => p.waitForFunction((q) => window.cadernoApp && window.cadernoApp.caderno && window.cadernoApp.caderno.diario.tentativas.filter((t) => !t.apagadoEm && !t.exemplo).length === q, n, opcoes);

async function novaPagina(contexto, base, { semIndexedDB = false, semLocalStorage = false, comTour = false } = {}) {
  const pagina = await contexto.newPage();
  const erros = [];
  pagina.on("pageerror", (e) => erros.push("pageerror: " + e.message));
  pagina.on("console", (m) => { if (m.type() === "error" && !/fonts|ERR_FAILED|Failed to load resource/.test(m.text())) erros.push("console: " + m.text()); });
  await pagina.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  // O tour abre sozinho na primeira visita à tela de hoje. Os testes que não tratam dele começam com o tour já visto.
  if (!comTour) {
    await pagina.addInitScript(() => {
      try {
        const prefs = JSON.parse(localStorage.getItem("ec.caderno.prefs") || "{}");
        prefs.tourVisto = true;
        localStorage.setItem("ec.caderno.prefs", JSON.stringify(prefs));
      } catch (e) { /* sem localStorage: o tour é fechado em escolherProva */ }
    });
  }
  if (semIndexedDB) await pagina.addInitScript(() => { Object.defineProperty(window, "indexedDB", { value: undefined, configurable: true }); });
  if (semLocalStorage) await pagina.addInitScript(() => { Object.defineProperty(window, "localStorage", { get() { throw new Error("bloqueado"); }, configurable: true }); });
  pagina.erros = erros;
  await pagina.goto(base + "/caderno/");
  await pronto(pagina);
  return pagina;
}

// Vai para uma tela e espera ela ser desenhada.
async function ir(p, destino) {
  await p.evaluate((d) => { window.cadernoApp.ir(d); }, destino);
  await p.waitForFunction((d) => location.hash === d && document.querySelector("#tela h1"), destino);
  await p.waitForTimeout(50);
}

// Coloca o diário da versão 1 no localStorage e recarrega, como o aluno que já usava o caderno.
async function comDiarioV1(p, registros = REGISTROS_V1) {
  await p.evaluate((t) => localStorage.setItem("qr.diario.v1", t), JSON.stringify({ v: 1, registros }));
  await p.reload();
  await pronto(p);
  await esperarVivas(p, registros.length);
}

// Escolhe o edital da PMDF na tela de primeira abertura.
async function escolherProva(p, { teto = null, fecharTour = true } = {}) {
  await p.waitForSelector('input[name="prova"][value="pmdf-cfp-2023"]');
  await p.check('input[name="prova"][value="pmdf-cfp-2023"]');
  if (teto !== null) await p.fill("#f-teto", String(teto));
  await p.click("#salvar");
  await p.waitForFunction(() => location.hash === "#hoje" || location.hash === "#classificar");
  await p.waitForSelector("#tela h1");
  if (fecharTour) {
    await p.waitForTimeout(200);
    if (await p.locator(".tour").count()) await p.click('.tour [data-tour="pular"]');
  }
}

const marcar = (p, grupo, valor) => p.locator(`#g-${grupo} label.op`, { hasText: new RegExp("^" + valor + "$") }).click();

// Preenche o formulário de uma questão que já está na tela. Sem "ponto", a tela é de revisão e o ponto já vem definido.
async function preencherQuestao(p, { ponto, assunto = 1, marquei = "A", gabarito = "B", certeza = "Certeza", causa = "Esqueci", mudanca = "Anotação do teste", referencia } = {}) {
  if (ponto) {
    if (await p.locator("select#f-disc").count()) {
      if (!(await p.inputValue("#f-disc"))) await p.selectOption("#f-disc", { index: 1 });
    }
    await p.fill("#f-ponto", ponto);
    if (await p.locator("#c-assunto").isVisible()) await p.selectOption("#f-assunto", { index: assunto });
  }
  await marcar(p, "marquei", marquei);
  await marcar(p, "certeza", certeza);
  await marcar(p, "gabarito", gabarito);
  if (!(marquei === gabarito && certeza === "Certeza")) {
    await marcar(p, "causa", causa);
    if (mudanca) await p.fill("#f-mudanca", mudanca);
  }
  if (referencia) await p.fill("#f-ref", referencia);
}

// Preenche o bloco i da tela de registrar questões.
async function preencherBloco(p, i, { questao, ponto, assunto = 1, marquei = "A", gabarito = "B", certeza = "Certeza", causa = "Esqueci", mudanca = "Anotação do teste" } = {}) {
  if (!(await p.inputValue(`#q-disc-${i}`))) await p.selectOption(`#q-disc-${i}`, { index: 1 });
  if (questao) await p.fill(`#q-texto-${i}`, questao);
  await p.fill(`#q-ponto-${i}`, ponto);
  if (await p.locator(`#q-ass-${i}`).isVisible()) await p.selectOption(`#q-ass-${i}`, { index: assunto });
  const op = (grupo, valor) => p.locator(`#q-${grupo}-${i} label.op`, { hasText: new RegExp("^" + valor + "$") }).click();
  await op("marquei", marquei);
  await op("certeza", certeza);
  await op("gabarito", gabarito);
  if (!(marquei === gabarito && certeza === "Certeza")) {
    await op("causa", causa);
    if (mudanca) await p.fill(`#q-mudanca-${i}`, mudanca);
  }
}

async function registrarQuestao(p, dados, { esperar = true } = {}) {
  await ir(p, "#registrar");
  const antes = await vivas(p);
  await preencherBloco(p, 1, dados);
  await p.click("#salvar");
  if (esperar) await esperarVivas(p, antes + 1);
}

async function lerBanco(pagina) {
  return pagina.evaluate(() => new Promise((resolve, reject) => {
    const req = indexedDB.open("qr-caderno");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      const nomes = [...db.objectStoreNames];
      const tx = db.transaction(nomes, "readonly");
      const saida = {};
      for (const n of nomes) { const r = tx.objectStore(n).getAll(); r.onsuccess = () => { saida[n] = r.result; }; }
      tx.oncomplete = () => { db.close(); resolve(saida); };
    };
  }));
}

function corredor() {
  const resultados = [];
  return {
    async caso(nome, fn) {
      try {
        await fn();
        resultados.push([true, nome]);
        console.log("ok   " + nome);
      } catch (e) {
        resultados.push([false, nome]);
        console.log("FALHOU " + nome + "\n     " + String(e.stack || e).split("\n").slice(0, 6).join("\n     "));
      }
    },
    fechar() {
      const falhas = resultados.filter((r) => !r[0]).length;
      console.log(`\n${resultados.length - falhas} de ${resultados.length} casos passaram.`);
      return falhas;
    },
  };
}

module.exports = { servir, hoje, iso, diaIso, REGISTROS_V1, pronto, vivas, esperarVivas, novaPagina, ir, comDiarioV1, escolherProva, marcar, preencherQuestao, preencherBloco, registrarQuestao, lerBanco, corredor };
