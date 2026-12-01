// Teste no navegador (Chromium): guarda dos dados, migração, cópia, uso sem rede e queda para o localStorage.
// Roda separado do npm test, porque precisa do Playwright e de um navegador: npm run teste:navegador

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { chromium } = require("playwright");

const RAIZ = path.resolve(__dirname, "../..");
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".css": "text/css" };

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

async function novaPagina(contexto, base, { semIndexedDB = false } = {}) {
  const pagina = await contexto.newPage();
  const erros = [];
  pagina.on("pageerror", (e) => erros.push("pageerror: " + e.message));
  pagina.on("console", (m) => { if (m.type() === "error" && !/fonts|ERR_FAILED|Failed to load resource/.test(m.text())) erros.push("console: " + m.text()); });
  await pagina.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  if (semIndexedDB) await pagina.addInitScript(() => { Object.defineProperty(window, "indexedDB", { value: undefined, configurable: true }); });
  pagina.erros = erros;
  await pagina.goto(base + "/caderno/");
  await pagina.waitForFunction(() => document.querySelector("#lista-diario") && document.querySelector("#exp").value !== undefined);
  return pagina;
}

const cartoesDoDiario = async (p) => { await p.evaluate(() => { location.hash = "#diario"; }); return p.locator("#lista-diario .cartao").count(); };
const textoDoDiario = async (p) => { await p.evaluate(() => { location.hash = "#diario"; }); return p.locator("#lista-diario").innerText(); };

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

async function registrar(p, { questao, ponto, marquei = "Certo", gabarito = "Certo", certeza = "certeza" }) {
  await p.evaluate(() => { location.hash = "#registrar"; });
  await p.fill("#f-questao", questao);
  await p.fill("#f-ponto", ponto);
  const marcar = (grupo, valor) => p.locator(`#g-${grupo} label.op`, { hasText: new RegExp("^" + valor + "$") }).click();
  await marcar("marquei", marquei);
  await marcar("gabarito", gabarito);
  await marcar("certeza", certeza === "certeza" ? "Certeza" : "Dúvida");
  if (marquei !== gabarito) {
    await p.locator("#g-causa label.op", { hasText: "Esqueci" }).click();
    await p.fill("#f-mudanca", "Anotação do teste");
  }
  await p.click("#salvar");
  await p.waitForFunction(() => /salvo|guardar/.test(document.querySelector("#msg-form").textContent));
}

const resultados = [];
async function caso(nome, fn) {
  try {
    await fn();
    resultados.push([true, nome]);
    console.log("ok   " + nome);
  } catch (e) {
    resultados.push([false, nome]);
    console.log("FALHOU " + nome + "\n     " + String(e.stack || e).split("\n").slice(0, 6).join("\n     "));
  }
}

(async () => {
  const servidor = await servir();
  const base = "http://127.0.0.1:" + servidor.address().port;
  const navegador = await chromium.launch();

  await caso("primeira visita: mostra o exemplo e não grava nada no banco", async () => {
    const ctx = await navegador.newContext();
    const p = await novaPagina(ctx, base);
    assert.equal(await cartoesDoDiario(p), 2);
    assert.equal(await p.locator("#aviso-exemplo").isVisible(), true);
    const banco = await lerBanco(p);
    assert.equal(banco.tentativas.length, 0);
    assert.deepEqual(p.erros, []);
    await ctx.close();
  });

  await caso("migra o diário da versão 1 sem alterar o localStorage e sem perder registro", async () => {
    const ctx = await navegador.newContext();
    const p = await novaPagina(ctx, base);
    const texto = JSON.stringify({ v: 1, registros: REGISTROS_V1, ultimaCopia: null, exemplo: false });
    await p.evaluate((t) => localStorage.setItem("qr.diario.v1", t), texto);
    await p.reload();
    await p.waitForFunction(() => document.querySelectorAll("#lista-diario .cartao").length > 0);
    assert.equal(await cartoesDoDiario(p), 3);
    assert.equal(await p.evaluate(() => localStorage.getItem("qr.diario.v1")), texto, "o localStorage da versão 1 foi alterado");
    const banco = await lerBanco(p);
    assert.deepEqual(banco.tentativas.map((t) => t.id).sort(), ["r1", "r2", "r3"]);
    assert.equal(banco.pontos.length, 2);
    const meta = Object.fromEntries(banco.meta.map((m) => [m.chave, m.valor]));
    assert.equal(meta["v1-original"], texto);
    assert.equal(meta.config.migradoDeV1, true);
    // A lista de hoje continua com o mesmo conteúdo da versão 1: os dois pontos têm pendência.
    await p.evaluate(() => { location.hash = "#hoje"; });
    assert.ok((await p.locator("#lista-hoje .cartao").count()) >= 1);
    assert.deepEqual(p.erros, []);
    await ctx.close();
  });

  await caso("registrar, editar e apagar valem depois de recarregar", async () => {
    const ctx = await navegador.newContext();
    const p = await novaPagina(ctx, base);
    await p.evaluate((t) => localStorage.setItem("qr.diario.v1", t), JSON.stringify({ v: 1, registros: REGISTROS_V1 }));
    await p.reload();
    await p.waitForFunction(() => document.querySelectorAll("#lista-diario .cartao").length === 3);

    await registrar(p, { questao: "Questão nova", ponto: "Administrativo: atos" });
    await p.reload();
    await p.waitForFunction(() => document.querySelectorAll("#lista-diario .cartao").length === 4);
    assert.match(await textoDoDiario(p), /Administrativo: atos/);

    await p.evaluate(() => { location.hash = "#diario"; });
    await p.locator('#lista-diario button[data-editar="r3"]').click();
    await p.fill("#f-mudanca", "Agora com anotação");
    await p.click("#salvar");
    await p.waitForFunction(() => /salvo/.test(document.querySelector("#msg-form").textContent));
    await p.evaluate(() => { location.hash = "#diario"; });
    await p.locator('#lista-diario button[data-apagar="r1"]').click();
    await p.locator('#lista-diario button[data-apagar="r1"]').click();
    await p.waitForFunction(() => document.querySelectorAll("#lista-diario .cartao").length === 3);
    for (let i = 0; i < 50; i++) { // a gravação é assíncrona: espera a marca de exclusão chegar ao banco
      const t = (await lerBanco(p)).tentativas.find((x) => x.id === "r1");
      if (t && t.apagadoEm) break;
      await p.waitForTimeout(100);
    }
    await p.reload();
    await p.waitForFunction(() => document.querySelectorAll("#lista-diario .cartao").length === 3);
    const texto = await textoDoDiario(p);
    assert.match(texto, /Agora com anotação/);
    const banco = await lerBanco(p);
    const apagada = banco.tentativas.find((t) => t.id === "r1");
    assert.equal(typeof apagada.apagadoEm, "number");
    assert.equal(apagada.mudanca, undefined, "o texto do registro apagado deveria ter sumido");
    assert.deepEqual(p.erros, []);
    await ctx.close();
  });

  await caso("a cópia sai no formato novo e entra em outro aparelho, sem duplicar ao importar de novo", async () => {
    const a = await navegador.newContext();
    const pa = await novaPagina(a, base);
    await pa.evaluate((t) => localStorage.setItem("qr.diario.v1", t), JSON.stringify({ v: 1, registros: REGISTROS_V1 }));
    await pa.reload();
    await pa.waitForFunction(() => document.querySelectorAll("#lista-diario .cartao").length === 3);
    await pa.evaluate(() => { location.hash = "#copia"; });
    const copia = await pa.inputValue("#exp");
    const o = JSON.parse(copia);
    assert.equal(o.formato, "questao-resolvida");
    assert.equal(o.esquema, 2);
    assert.equal(o.dados.tentativas.length, 3);

    const b = await navegador.newContext();
    const pb = await novaPagina(b, base);
    await pb.evaluate(() => { location.hash = "#copia"; });
    await pb.fill("#imp", copia);
    await pb.click("#importar");
    await pb.waitForFunction(() => /trazidos/.test(document.querySelector("#msg-imp").textContent));
    assert.match(await pb.innerText("#msg-imp"), /^3 registros foram trazidos/);
    assert.equal(await cartoesDoDiario(pb), 3);
    await pb.evaluate(() => { location.hash = "#copia"; });
    await pb.fill("#imp", copia);
    await pb.evaluate(() => { document.querySelector("#msg-imp").textContent = ""; });
    await pb.click("#importar");
    await pb.waitForFunction(() => /^0 registros/.test(document.querySelector("#msg-imp").textContent));
    assert.equal(await cartoesDoDiario(pb), 3);

    // Uma edição no aparelho A chega no B pela cópia seguinte.
    await pa.evaluate(() => { location.hash = "#diario"; });
    await pa.locator('#lista-diario button[data-editar="r3"]').click();
    await pa.fill("#f-mudanca", "Editado no A");
    await pa.click("#salvar");
    await pa.waitForFunction(() => /salvo/.test(document.querySelector("#msg-form").textContent));
    await pa.evaluate(() => { location.hash = "#copia"; });
    const copia2 = await pa.inputValue("#exp");
    await pb.evaluate(() => { location.hash = "#copia"; });
    await pb.fill("#imp", copia2);
    await pb.evaluate(() => { document.querySelector("#msg-imp").textContent = ""; });
    await pb.click("#importar");
    await pb.waitForFunction(() => /trazido/.test(document.querySelector("#msg-imp").textContent));
    assert.match(await textoDoDiario(pb), /Editado no A/);
    assert.deepEqual([...pa.erros, ...pb.erros], []);
    await a.close();
    await b.close();
  });

  await caso("a cópia cortada ou estranha não altera nada", async () => {
    const ctx = await navegador.newContext();
    const p = await novaPagina(ctx, base);
    await p.evaluate((t) => localStorage.setItem("qr.diario.v1", t), JSON.stringify({ v: 1, registros: REGISTROS_V1 }));
    await p.reload();
    await p.waitForFunction(() => document.querySelectorAll("#lista-diario .cartao").length === 3);
    await p.evaluate(() => { location.hash = "#copia"; });
    const copia = await p.inputValue("#exp");
    for (const [texto, esperado] of [[copia.slice(0, copia.length / 2), /não é uma cópia do diário/], ["{}", /Não encontrei nenhum registro/]]) {
      await p.fill("#imp", texto);
      await p.click("#importar");
      await p.waitForFunction((r) => new RegExp(r).test(document.querySelector("#msg-imp").textContent), esperado.source);
    }
    assert.equal(await cartoesDoDiario(p), 3);
    await ctx.close();
  });

  await caso("a cópia da versão 1 continua entrando pelo mesmo caminho", async () => {
    const ctx = await navegador.newContext();
    const p = await novaPagina(ctx, base);
    await p.evaluate(() => { location.hash = "#copia"; });
    await p.fill("#imp", JSON.stringify({ v: 1, exportadoEm: iso(hoje), registros: REGISTROS_V1 }));
    await p.click("#importar");
    await p.waitForFunction(() => /trazidos/.test(document.querySelector("#msg-imp").textContent));
    assert.equal(await cartoesDoDiario(p), 3);
    assert.equal(await p.locator("#aviso-exemplo").isVisible(), false);
    await ctx.close();
  });

  await caso("o service worker guarda o caderno, e ele abre e registra sem internet", async () => {
    const ctx = await navegador.newContext();
    const p = await novaPagina(ctx, base);
    await p.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await p.reload(); // a segunda visita já passa pelo service worker
    await p.waitForFunction(() => navigator.serviceWorker.controller !== null);
    const guardados = await p.evaluate(async () => (await (await caches.open((await caches.keys())[0])).keys()).map((r) => new URL(r.url).pathname));
    for (const f of ["/caderno/index.html", "/js/nucleo/index.js", "/js/armazenamento/caderno.js", "/editais/pmdf-cfp-2023.json"]) assert.ok(guardados.includes(f), "não guardou " + f);
    await ctx.setOffline(true);
    await p.reload();
    await p.waitForFunction(() => document.querySelectorAll("#lista-diario .cartao").length > 0);
    await registrar(p, { questao: "Sem rede", ponto: "Offline: ponto" });
    await p.reload();
    await p.waitForFunction(() => document.querySelectorAll("#lista-diario .cartao").length > 0);
    assert.match(await textoDoDiario(p), /Offline: ponto/);
    assert.deepEqual(p.erros.filter((e) => !/net::|Failed to fetch/.test(e)), []);
    await ctx.close();
  });

  await caso("sem IndexedDB o caderno guarda no localStorage, como na versão 1", async () => {
    const ctx = await navegador.newContext();
    const p = await novaPagina(ctx, base, { semIndexedDB: true });
    await registrar(p, { questao: "Sem banco", ponto: "Fallback: ponto" });
    const guardado = await p.evaluate(() => JSON.parse(localStorage.getItem("qr.diario.v1")));
    assert.equal(guardado.registros.some((r) => r.ponto === "Fallback: ponto"), true);
    await p.reload();
    await p.waitForFunction(() => document.querySelectorAll("#lista-diario .cartao").length > 0);
    assert.match(await textoDoDiario(p), /Fallback: ponto/);
    assert.deepEqual(p.erros, []);
    await ctx.close();
  });

  await caso("sem IndexedDB nem localStorage o caderno avisa que só vale com a página aberta", async () => {
    const ctx = await navegador.newContext();
    const p = await ctx.newPage();
    await p.route(/fonts\./, (r) => r.abort());
    await p.addInitScript(() => {
      Object.defineProperty(window, "indexedDB", { value: undefined, configurable: true });
      Object.defineProperty(window, "localStorage", { get() { throw new Error("bloqueado"); }, configurable: true });
    });
    await p.goto(base + "/caderno/");
    await p.waitForFunction(() => document.querySelector("#exp").value !== undefined);
    await registrar(p, { questao: "Memória", ponto: "Só memória", marquei: "Certo", gabarito: "Certo" }).catch(() => {});
    await p.waitForFunction(() => /só vale enquanto a página estiver aberta/.test(document.querySelector("#msg-form").textContent));
    await ctx.close();
  });

  await caso("o concurso criado a partir do edital modelo, o concurso ativo e a classificação de pontos sobrevivem a recarregar", async () => {
    const ctx = await navegador.newContext();
    const p = await novaPagina(ctx, base);
    await p.evaluate((t) => localStorage.setItem("qr.diario.v1", t), JSON.stringify({ v: 1, registros: REGISTROS_V1 }));
    await p.reload();
    await p.waitForFunction(() => document.querySelectorAll("#lista-diario .cartao").length === 3);
    const antes = await p.evaluate(async () => {
      const { abrirCaderno } = await import("/js/armazenamento/index.js");
      const nucleo = await import("/js/nucleo/index.js");
      const caderno = await abrirCaderno();
      const modelo = await (await fetch("/editais/pmdf-cfp-2023.json")).json();
      const ok1 = await caderno.aplicar(nucleo.criarConcursoDoModelo(caderno.diario, modelo, { agora: Date.now(), dataProva: "2099-05-23" }));
      await caderno.definirConcursoAtivo("pmdf-cfp-2023");
      const ponto = caderno.diario.pontos.find((x) => x.nome === "Crase");
      const assunto = caderno.diario.assuntos.find((x) => x.nome === "Emprego do sinal indicativo de crase");
      const ok2 = await caderno.aplicar(nucleo.moverPonto(caderno.diario, { pontoId: ponto.id, assuntoId: assunto.id, agora: Date.now() }));
      return { ok1, ok2, disciplinas: caderno.diario.disciplinas.length };
    });
    assert.deepEqual([antes.ok1, antes.ok2], [true, true]);
    await p.reload();
    await p.waitForFunction(() => document.querySelectorAll("#lista-diario .cartao").length === 3);
    const depois = await p.evaluate(async () => {
      const { abrirCaderno } = await import("/js/armazenamento/index.js");
      const caderno = await abrirCaderno();
      const t = caderno.calcular("2099-05-05");
      const crase = t.pontos.find((x) => x.nome === "Crase");
      return {
        concursos: caderno.diario.concursos.filter((c) => !c.provisorio).map((c) => c.id), ativo: caderno.concursoAtivo,
        disciplinas: caderno.diario.disciplinas.filter((d) => !d.provisorio).length, assuntos: caderno.diario.assuntos.filter((a) => !a.provisorio).length,
        peso: crase.pesoRelativo, retaFinal: t.hoje.retaFinal.ativa, aClassificar: t.aClassificar.map((x) => x.nome).sort(), lembrete: caderno.lembreteDeCopia().motivo,
        registrosDaPagina: caderno.estadoV1 ? caderno.estadoV1.registros.length : -1,
      };
    });
    assert.deepEqual(depois.concursos, ["pmdf-cfp-2023"]);
    assert.equal(depois.ativo, "pmdf-cfp-2023");
    assert.deepEqual([depois.disciplinas, depois.assuntos], [12, 236]);
    assert.ok(Math.abs(depois.peso - 10 / 80) < 1e-12);
    assert.equal(depois.retaFinal, true);
    assert.deepEqual(depois.aClassificar, ["Penal: penas"]);
    assert.equal(depois.lembrete, "nunca");
    assert.equal(depois.registrosDaPagina, 3); // a página antiga continua vendo os três registros
    assert.equal(await cartoesDoDiario(p), 3);
    assert.deepEqual(p.erros, []);
    await ctx.close();
  });

  await caso("registrar, atualizar e apagar por entidade regravam só o que mudou, recusam o inválido e sobrevivem a recarregar", async () => {
    const ctx = await navegador.newContext();
    const p = await novaPagina(ctx, base);
    await p.evaluate((t) => localStorage.setItem("qr.diario.v1", t), JSON.stringify({ v: 1, registros: REGISTROS_V1 }));
    await p.reload();
    await p.waitForFunction(() => document.querySelectorAll("#lista-diario .cartao").length === 3);
    const r = await p.evaluate(async () => {
      const { abrirCaderno } = await import("/js/armazenamento/index.js");
      const n = await import("/js/nucleo/index.js");
      const c = await abrirCaderno();
      const escritas = [];
      const put = IDBObjectStore.prototype.put, del = IDBObjectStore.prototype.delete;
      IDBObjectStore.prototype.put = function (v) { escritas.push("put " + this.name + ":" + (v.id || v.chave)); return put.apply(this, arguments); };
      IDBObjectStore.prototype.delete = function (k) { escritas.push("delete " + this.name + ":" + k); return del.apply(this, arguments); };
      const ponto = c.diario.pontos.find((x) => x.nome === "Crase");
      const t = n.novaTentativa({ data: "2026-03-01", pontoId: ponto.id, marquei: "A", gabarito: "B", certeza: "duvida", causa: "Pegadinha", mudanca: "x" }, { id: "nova1", agora: Date.now() });
      const etapas = {};
      const marca = () => { const x = escritas.splice(0); return x; };
      etapas.registrar = [await c.registrar("tentativas", t), marca()];
      etapas.atualizar = [await c.atualizar("tentativas", "nova1", { mudanca: "y", id: "outro" }), marca()];
      etapas.apagar = [await c.apagar("tentativas", "nova1"), marca()];
      const erros = [];
      for (const f of [() => c.registrar("tentativas", { id: "ruim" }), () => c.registrar("tentativas", t), () => c.atualizar("tentativas", "nova1", { mudanca: "z" }), () => c.atualizar("tentativas", "r1", { certeza: "talvez" }), () => c.apagar("pontos", "nao-existe")]) {
        try { await f(); erros.push("não recusou"); } catch (e) { erros.push(e.message.slice(0, 40)); }
      }
      IDBObjectStore.prototype.put = put; IDBObjectStore.prototype.delete = del;
      return { etapas, erros, versao: c.versao };
    });
    assert.deepEqual(r.etapas.registrar, [true, ["put tentativas:nova1"]]);
    assert.deepEqual(r.etapas.atualizar, [true, ["put tentativas:nova1"]]);
    assert.deepEqual(r.etapas.apagar, [true, ["put tentativas:nova1"]]);
    assert.equal(r.erros.length, 5);
    assert.ok(r.erros.every((e) => e !== "não recusou"), JSON.stringify(r.erros));
    assert.ok(r.versao >= 3);
    await p.reload();
    const banco = await lerBanco(p);
    const t = banco.tentativas.find((x) => x.id === "nova1");
    assert.deepEqual(Object.keys(t).sort(), ["apagadoEm", "atualizadoEm", "criadoEm", "id"], "o registro apagado guarda só o id e as datas");
    assert.equal(banco.tentativas.filter((x) => !x.apagadoEm).length, 3);
    assert.deepEqual(p.erros, []);
    await ctx.close();
  });

  await caso("duas abas: o que uma registra aparece na outra sem recarregar", async () => {
    const ctx = await navegador.newContext();
    const a = await novaPagina(ctx, base);
    await a.evaluate((t) => localStorage.setItem("qr.diario.v1", t), JSON.stringify({ v: 1, registros: REGISTROS_V1 }));
    await a.reload();
    await a.waitForFunction(() => document.querySelectorAll("#lista-diario .cartao").length === 3);
    const b = await novaPagina(ctx, base);
    await b.waitForFunction(() => document.querySelectorAll("#lista-diario .cartao").length === 3);
    await registrar(a, { questao: "Da aba A", ponto: "Ponto da aba A" });
    await b.waitForFunction(() => document.querySelectorAll("#lista-diario .cartao").length === 4, null, { timeout: 8000 });
    assert.match(await textoDoDiario(b), /Ponto da aba A/);
    // E de volta: o que a B registra chega na A.
    await registrar(b, { questao: "Da aba B", ponto: "Ponto da aba B" });
    await a.waitForFunction(() => document.querySelectorAll("#lista-diario .cartao").length === 5, null, { timeout: 8000 });
    // Apagar numa aba apaga na outra.
    await a.evaluate(() => { location.hash = "#diario"; });
    await a.locator('#lista-diario button[data-apagar="r1"]').click();
    await a.locator('#lista-diario button[data-apagar="r1"]').click();
    await b.waitForFunction(() => document.querySelectorAll("#lista-diario .cartao").length === 4, null, { timeout: 8000 });
    const banco = await lerBanco(a);
    assert.equal(banco.tentativas.filter((x) => !x.apagadoEm).length, 4);
    assert.deepEqual([...a.erros, ...b.erros], []);
    await ctx.close();
  });

  await caso("o cálculo em segundo plano devolve o mesmo que o da thread principal, e sem trabalhador cai para ela", async () => {
    const ctx = await navegador.newContext();
    const p = await novaPagina(ctx, base);
    await p.evaluate((t) => localStorage.setItem("qr.diario.v1", t), JSON.stringify({ v: 1, registros: REGISTROS_V1 }));
    await p.reload();
    await p.waitForFunction(() => document.querySelectorAll("#lista-diario .cartao").length === 3);
    const r = await p.evaluate(async () => {
      let criados = 0;
      const W = window.Worker;
      window.Worker = class extends W { constructor(...a) { criados++; super(...a); } };
      const { abrirCaderno } = await import("/js/armazenamento/index.js");
      const c = await abrirCaderno();
      await c.criarConcursoDoModelo("pmdf-cfp-2023", { dataProva: "2099-05-23" });
      const hoje = "2099-05-10";
      const principal = JSON.stringify(c.calcular(hoje));
      const segundoPlano = await c.calcularEmSegundoPlano(hoje);
      const parcial = await c.calcularEmSegundoPlano(hoje, { partes: ["hoje"] });
      const semTrabalhador = await (await abrirCaderno({ Worker: null })).calcularEmSegundoPlano(hoje);
      const ordem = ["hoje", "indicadores", "causaDominante", "leituraDaSemana", "pontos", "aClassificar"];
      // Compara sem depender da ordem das chaves dos objetos. A ordem das listas tem de ser a mesma.
      const canon = (o) => (Array.isArray(o) ? o.map(canon) : o && typeof o === "object" ? Object.fromEntries(Object.keys(o).sort().map((k) => [k, canon(o[k])])) : o);
      const texto = (o) => JSON.stringify(canon(Object.fromEntries(ordem.map((k) => [k, JSON.parse(JSON.stringify(o[k]))]))));
      return {
        igual: texto(segundoPlano) === texto(JSON.parse(principal)),
        igualSemTrabalhador: texto(semTrabalhador) === texto(segundoPlano),
        partesPedidas: Object.keys(parcial), criados, retaFinalAtiva: segundoPlano.hoje.retaFinal.ativa, pontos: segundoPlano.pontos.length,
      };
    });
    assert.equal(r.igual, true, "o cálculo em segundo plano difere do da thread principal");
    assert.equal(r.igualSemTrabalhador, true);
    assert.deepEqual(r.partesPedidas, ["hoje"]);
    assert.ok(r.criados >= 1, "o trabalhador deveria ter sido criado");
    assert.equal(r.retaFinalAtiva, true);
    assert.equal(r.pontos, 2);
    assert.deepEqual(p.erros, []);
    await ctx.close();
  });

  await caso("espaço usado, lista de editais modelo e criação do concurso por nome", async () => {
    const ctx = await navegador.newContext();
    const p = await novaPagina(ctx, base);
    const r = await p.evaluate(async () => {
      const { abrirCaderno } = await import("/js/armazenamento/index.js");
      const c = await abrirCaderno();
      const espaco = await c.espaco();
      const modelos = await c.modelosDisponiveis();
      const id = await c.criarConcursoDoModelo("pmdf-cfp-2023");
      let erro = "";
      try { await c.criarConcursoDoModelo("nao-existe"); } catch (e) { erro = e.message; }
      let repetido = "";
      try { await c.criarConcursoDoModelo("pmdf-cfp-2023"); } catch (e) { repetido = e.message; }
      return { espaco, modelos, id, ativo: c.concursoAtivo, erro, repetido, assuntos: c.diario.assuntos.length };
    });
    assert.ok(typeof r.espaco.usado === "number" && r.espaco.quota > 0 && r.espaco.fracao >= 0);
    assert.deepEqual(r.modelos.map((m) => m.id), ["pmdf-cfp-2023"]);
    assert.deepEqual([r.id, r.ativo, r.assuntos], ["pmdf-cfp-2023", "pmdf-cfp-2023", 236]);
    assert.match(r.erro, /Não existe o edital modelo/);
    assert.match(r.repetido, /Já existe um concurso/);
    assert.deepEqual(p.erros, []);
    await ctx.close();
  });

  await caso("o caderno pede ao navegador que não apague os dados, uma vez, e só se ainda não estiverem protegidos", async () => {
    for (const jaProtegido of [false, true]) {
      const ctx = await navegador.newContext();
      const p = await ctx.newPage();
      await p.route(/fonts\./, (r) => r.abort());
      await p.addInitScript((protegido) => {
        window.__pedidos = 0;
        navigator.storage.persisted = async () => protegido;
        navigator.storage.persist = async () => { window.__pedidos++; return true; };
      }, jaProtegido);
      await p.goto(base + "/caderno/");
      await p.waitForFunction(() => document.querySelector("#exp").value !== undefined);
      await p.waitForTimeout(300);
      assert.equal(await p.evaluate(() => window.__pedidos), jaProtegido ? 0 : 1);
      await ctx.close();
    }
  });

  await navegador.close();
  servidor.close();
  const falhas = resultados.filter(([ok]) => !ok).length;
  console.log(`\n${resultados.length - falhas} de ${resultados.length} passaram`);
  process.exit(falhas ? 1 : 0);
})();
