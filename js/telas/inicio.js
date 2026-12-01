// Primeira abertura: a escolha da prova (edital modelo ou prova criada à mão) e a classificação dos pontos que vieram da versão 1.

import { $, $$, esc, plural, novoId, mostrarErros } from "./base.js";

const TIPOS = [["certoErrado", "Certo ou errado"], ["multipla5", "Múltipla escolha com cinco alternativas"], ["multipla4", "Múltipla escolha com quatro alternativas"]];

function somaDias(iso, n) {
  const p = iso.split("-");
  return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + n)).toISOString().slice(0, 10);
}

// O ponto de exemplo do primeiro acesso: um erro com certeza já tratado e um acerto, com a revisão vencendo hoje.
// Tudo leva a marca de exemplo, então nunca entra na cópia nem nos indicadores.
async function criarExemplo(app) {
  const cat = app.cat;
  const disciplina = cat.disciplinas.find((x) => /constitucional/i.test(x.nome)) || cat.disciplinas[0];
  const assuntos = disciplina ? cat.assuntosDe(disciplina.id) : [];
  const assunto = assuntos.find((a) => /direitos e (deveres|garantias)/i.test(a.nome)) || assuntos[0];
  if (!assunto) return;
  const base = (id, campos) => ({ id, criadoEm: 1, atualizadoEm: 1, apagadoEm: null, exemplo: true, ...campos });
  const tentativa = (id, dias, campos) => base(id, {
    data: somaDias(app.hoje, dias), pontoId: "exemplo-ponto", banca: "", modo: "questao", tempoSegundos: null, origem: "estudo", sessaoId: null, simuladoId: null, ...campos,
  });
  const d = app.caderno.diario;
  await app.caderno.aplicar({
    ...d,
    pontos: [...d.pontos, base("exemplo-ponto", { assuntoId: assunto.id, nome: "Penas vedadas na Constituição (art. 5º, XLVII)", teoriaRevistaEm: null })],
    tentativas: [...d.tentativas,
      tentativa("exemplo-1", -9, {
        referencia: "Questão de exemplo: pena de morte vedada em qualquer hipótese", marquei: "Certo", gabarito: "Errado", certeza: "certeza", causa: "Esqueci",
        mudanca: "Marquei Certo. O certo: a Constituição admite pena de morte em caso de guerra declarada. Da próxima vez, desconfio de \"em qualquer hipótese\" e procuro a exceção. Criei um cartão de memória.",
      }),
      tentativa("exemplo-2", -7, { referencia: "Outra questão sobre penas vedadas, com outra redação", marquei: "Errado", gabarito: "Errado", certeza: "certeza", causa: "", mudanca: "" }),
    ],
  });
}

function telaInicio(raiz, rota, app) {
  const d = app.caderno.diario;
  const outra = app.cat.temProva; // o aluno já tem uma prova e está acrescentando outra
  const tentativas = d.tentativas.filter((t) => !t.apagadoEm && !t.exemplo).length;
  const antigos = app.calc.aClassificar.filter((p) => !(app.cat.ponto(p.pontoId) || {}).exemplo).length;

  raiz.innerHTML = `<div class="pilha"><h1 tabindex="-1">${outra ? "Outra prova" : "Escolha a sua prova"}</h1>
</div>
    ${!outra && tentativas ? `<p class="aviso bom" id="veio-da-v1">O seu diário veio inteiro: ${plural(tentativas, "questão", "questões")} em ${plural(antigos, "ponto", "pontos")}. Depois da prova, você classifica os pontos.</p>` : ""}
    <form id="form" class="pilha" novalidate autocomplete="off">
      <fieldset><legend>Prova</legend><div class="pilha" id="modelos"></div>
        <label class="caixa-marcar"><input type="radio" name="prova" value="__manual"><span>Outra prova (informo as disciplinas)</span></label>
      </fieldset>
      <div id="manual" class="pilha oculto">
        <div class="campo"><label for="f-nome">Nome da prova</label><input type="text" id="f-nome" placeholder="Ex.: PCDF, Agente"></div>
        <div class="campo"><label for="f-banca">Banca (opcional)</label><input type="text" id="f-banca"></div>
        <div class="campo"><label for="f-tipo">Tipo de questão</label><select id="f-tipo">${TIPOS.map(([v, t]) => `<option value="${v}">${t}</option>`).join("")}</select></div>
        <label class="caixa-marcar"><input type="checkbox" id="f-anula"><span>Uma errada anula uma certa.</span></label>
        <div class="campo"><label for="f-disciplinas">Disciplinas, uma por linha</label><textarea id="f-disciplinas" placeholder="Língua Portuguesa&#10;Direito Constitucional&#10;Direito Penal"></textarea></div>
      </div>
      <div class="campo"><label for="f-prova">Data da prova (opcional)</label><input type="date" id="f-prova" min="${app.hoje}"></div>
      <div class="campo"><label for="f-teto">Teto de revisões por dia</label><input type="number" inputmode="numeric" min="0" class="curto" id="f-teto" value="15"></div>
      <div id="erros" aria-live="assertive"></div>
      <div class="linha"><button class="pri" type="submit" id="salvar">${outra ? "Acrescentar" : "Começar"}</button>${outra ? `<a href="#mais/concurso">Cancelar</a>` : ""}</div>
    </form>
    ${outra ? "" : `<p class="linha"><a href="#mais/copia">Trazer cópia de outro aparelho</a><a href="#mais/ajuda">Como usar</a></p>`}`;

  const form = $("#form", raiz);
  // A data da prova vem do edital modelo como sugestão. Depois que o aluno mexe nela, ela não muda mais sozinha.
  let modelosPorId = {};
  let dataMexida = false;
  $("#f-prova", raiz).addEventListener("input", () => { dataMexida = true; });
  const alternar = () => {
    const escolha = (form.querySelector('input[name="prova"]:checked') || {}).value;
    $("#manual", raiz).classList.toggle("oculto", escolha !== "__manual");
    if (!dataMexida) $("#f-prova", raiz).value = (modelosPorId[escolha] || {}).dataProva || "";
  };
  form.addEventListener("change", (ev) => { if (ev.target.name === "prova") alternar(); });
  app.caderno.modelosDisponiveis().then((modelos) => {
    if (!raiz.isConnected) return;
    modelosPorId = Object.fromEntries(modelos.map((m) => [m.id, m]));
    $("#modelos", raiz).innerHTML = modelos.map((m, i) => `<label class="caixa-marcar"><input type="radio" name="prova" value="${esc(m.id)}"${i === 0 && modelos.length === 1 ? " checked" : ""}><span><b>${esc(m.nome)}</b></span></label>`).join("");
    alternar();
  }).catch(() => {
    if (raiz.isConnected) $("#modelos", raiz).innerHTML = `<p class="aviso alerta">A lista de editais não carregou. Recarregue a página ou informe as disciplinas.</p>`;
  });

  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const escolha = (form.querySelector('input[name="prova"]:checked') || {}).value;
    const teto = $("#f-teto", raiz).value.trim() === "" ? null : Number($("#f-teto", raiz).value);
    const dataProva = $("#f-prova", raiz).value || null;
    const mensagens = [];
    if (!escolha) mensagens.push("Escolha a prova.");
    if (teto !== null && !(Number.isInteger(teto) && teto >= 0)) mensagens.push("O teto é um número inteiro, a partir de zero.");
    const nomes = [...new Set($("#f-disciplinas", raiz).value.split("\n").map((x) => x.trim()).filter(Boolean))];
    if (escolha === "__manual") {
      if (!$("#f-nome", raiz).value.trim()) mensagens.push("Escreva o nome da prova.");
      if (!nomes.length) mensagens.push("Escreva pelo menos uma disciplina.");
    }
    if (mensagens.length) return mostrarErros(raiz, mensagens);
    $("#salvar", raiz).disabled = true;
    const eraNovo = !d.tentativas.length && !d.sessoes.length && !d.simulados.length;
    try {
      let id;
      if (escolha === "__manual") {
        const agora = Date.now();
        id = novoId();
        await app.caderno.registrar("concursos", app.nucleo.novoConcurso({
          nome: $("#f-nome", raiz).value.trim(), banca: $("#f-banca", raiz).value.trim(), dataProva, tipoQuestao: $("#f-tipo", raiz).value,
          erradaAnulaCerta: $("#f-anula", raiz).checked, tetoRevisoesDia: teto,
        }, { id, agora }));
        for (let i = 0; i < nomes.length; i++) await app.caderno.registrar("disciplinas", app.nucleo.novaDisciplina({ concursoId: id, nome: nomes[i] }, { id: novoId(), agora: agora + i }));
      } else {
        const repetido = d.concursos.some((c) => c.id === escolha);
        id = await app.caderno.criarConcursoDoModelo(escolha, { ...(repetido ? { idBase: escolha + "-" + Date.now().toString(36) } : {}), ...(dataProva ? { dataProva } : {}), tetoRevisoesDia: teto });
      }
      await app.guardar(() => app.caderno.definirConcursoAtivo(id));
      if (eraNovo && !outra) await criarExemplo(app);
    } catch (e) {
      console.error(e);
      $("#salvar", raiz).disabled = false;
      return mostrarErros(raiz, ["Não consegui criar a prova. Confira a internet."]);
    }
    const faltam = app.calc.aClassificar.filter((p) => !(app.cat.ponto(p.pontoId) || {}).exemplo).length;
    app.dizer(faltam ? "Prova criada. Agora diga a disciplina dos assuntos antigos." : "Prova criada.");
    app.ir(faltam ? "#classificar" : "#hoje");
  });
}

function telaClassificar(raiz, rota, app) {
  const cat = app.cat;
  const todos = app.calc.aClassificar.filter((p) => !(cat.ponto(p.pontoId) || {}).exemplo);
  if (!todos.length) {
    raiz.innerHTML = `<h1 tabindex="-1">Tudo classificado</h1><div class="linha"><a class="botao pri" href="#hoje">Ir para Hoje</a></div>`;
    return;
  }
  const contagem = new Map();
  for (const t of app.caderno.diario.tentativas) if (!t.apagadoEm) contagem.set(t.pontoId, (contagem.get(t.pontoId) || 0) + 1);
  const lote = todos.slice(0, 20);
  const opcoesAss = (disciplinaId) => `<option value="">Escolha o assunto</option>${cat.assuntosDe(disciplinaId).map((a) => `<option value="${esc(a.id)}">${esc(cat.nomeDoAssunto(a.id))}</option>`).join("")}${disciplinaId ? `<option value="__novo">Criar assunto novo</option>` : ""}`;

  raiz.innerHTML = `<div class="pilha"><h1 tabindex="-1" id="faltam">Classificar assuntos antigos (${todos.length})</h1></div>
    ${lote.map((p, i) => `<form class="cartao" data-ponto="${esc(p.pontoId)}" novalidate>
      <div class="topo"><b>${esc(p.nome)}</b><span class="data">${plural(contagem.get(p.pontoId) || 0, "tentativa", "tentativas")}</span></div>
      <div class="campo"><label for="c-disc-${i}">Disciplina</label><select id="c-disc-${i}" data-c="disc"><option value="">Escolha a disciplina</option>${cat.disciplinas.map((x) => `<option value="${esc(x.id)}"${x.id === p.disciplinaSugeridaId ? " selected" : ""}>${esc(x.nome)}</option>`).join("")}</select></div>
      <div class="campo"><label for="c-ass-${i}">Assunto</label><select id="c-ass-${i}" data-c="ass">${opcoesAss(p.disciplinaSugeridaId || "")}</select></div>
      <div class="campo oculto" data-c="caixa-novo"><label for="c-novo-${i}">Assunto novo</label><input type="text" id="c-novo-${i}" data-c="novo"></div>
      <p class="erro" data-c="erro" aria-live="assertive"></p>
      <div class="linha"><button type="submit" class="pri">Classificar</button></div>
    </form>`).join("")}
    <p><a href="#hoje">Continuar depois</a></p>`;

  raiz.addEventListener("change", (ev) => {
    const form = ev.target.closest("form[data-ponto]");
    if (!form) return;
    const ass = $('[data-c="ass"]', form);
    if (ev.target.dataset.c === "disc") ass.innerHTML = opcoesAss(ev.target.value);
    $('[data-c="caixa-novo"]', form).classList.toggle("oculto", ass.value !== "__novo");
  });
  raiz.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const form = ev.target.closest("form[data-ponto]");
    const disciplinaId = $('[data-c="disc"]', form).value;
    let assuntoId = $('[data-c="ass"]', form).value;
    const novo = $('[data-c="novo"]', form).value.trim();
    if (!disciplinaId || !assuntoId || (assuntoId === "__novo" && !novo)) {
      $('[data-c="erro"]', form).textContent = "Escolha a disciplina e o assunto.";
      return;
    }
    for (const b of $$("button", raiz)) b.disabled = true;
    if (assuntoId === "__novo") {
      const existentes = cat.assuntosDe(disciplinaId);
      const assunto = app.nucleo.novoAssunto({ disciplinaId, nome: novo, ordem: existentes.reduce((m, a) => Math.max(m, a.ordem || 0), 0) + 1 }, { id: novoId(), agora: Date.now() });
      await app.caderno.registrar("assuntos", assunto);
      assuntoId = assunto.id;
    }
    const diario = app.nucleo.moverPonto(app.caderno.diario, { pontoId: form.dataset.ponto, assuntoId, agora: Date.now() });
    await app.guardar(() => app.caderno.aplicar(diario));
    app.dizer("Classificado.");
    app.ir("#classificar");
  });
}

export function desenhar(raiz, rota, app) {
  if (rota.nome === "classificar") telaClassificar(raiz, rota, app);
  else telaInicio(raiz, rota, app);
}
