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

  raiz.innerHTML = `<div class="pilha"><h1 tabindex="-1">${outra ? "Acrescente outra prova ao caderno" : "Comece escolhendo a sua prova"}</h1>
      <p class="apoio">O caderno organiza o estudo pelas disciplinas e pelos assuntos do edital. É isso que permite mostrar onde colocar mais tempo. O diário fica só neste aparelho, sem conta e sem servidor.</p></div>
    ${!outra && tentativas ? `<p class="aviso bom" id="veio-da-v1">O seu diário veio inteiro para a versão nova: ${plural(tentativas, "questão", "questões")} em ${plural(antigos, "ponto", "pontos")}. Depois de escolher a prova, você diz em qual assunto cada ponto fica.</p>` : ""}
    <form id="form" class="pilha" novalidate autocomplete="off">
      <fieldset><legend>Para qual prova você estuda?</legend><div class="pilha" id="modelos"><p class="apoio">Carregando os editais prontos.</p></div>
        <label class="caixa-marcar"><input type="radio" name="prova" value="__manual"><span>A minha prova não está na lista. Vou informar as disciplinas.</span></label>
      </fieldset>
      <div id="manual" class="pilha oculto">
        <div class="campo"><label for="f-nome">Qual é o nome da prova?</label><input type="text" id="f-nome" placeholder="Por exemplo, PCDF, Agente."></div>
        <div class="campo"><label for="f-banca">Qual é a banca? (opcional)</label><input type="text" id="f-banca"></div>
        <div class="campo"><label for="f-tipo">Como são as questões?</label><select id="f-tipo">${TIPOS.map(([v, t]) => `<option value="${v}">${t}</option>`).join("")}</select></div>
        <label class="caixa-marcar"><input type="checkbox" id="f-anula"><span>Nesta prova, uma questão errada anula uma certa.</span></label>
        <div class="campo"><label for="f-disciplinas">Quais são as disciplinas? Escreva uma por linha.</label><textarea id="f-disciplinas" placeholder="Língua Portuguesa&#10;Direito Constitucional&#10;Direito Penal"></textarea>
          <p class="apoio">Os assuntos entram depois, conforme você registra. O número de questões e o peso de cada disciplina ficam em Mais, Edital.</p></div>
      </div>
      <div class="campo"><label for="f-prova">Quando é a prova? (opcional)</label><input type="date" id="f-prova" min="${app.hoje}">
        <p class="apoio">Com a data, o caderno abre a revisão geral 21 dias antes da prova.</p></div>
      <div class="campo"><label for="f-teto">Quantas revisões com questão cabem no seu dia?</label><input type="number" inputmode="numeric" min="0" class="curto" id="f-teto" value="15">
        <p class="apoio">É o teto da lista de revisão. O padrão é 15, e você muda quando quiser.</p></div>
      <div id="erros" aria-live="assertive"></div>
      <div class="linha"><button class="pri" type="submit" id="salvar">${outra ? "Acrescentar a prova" : "Começar a usar o caderno"}</button>${outra ? `<a href="#mais/concurso">Cancelar</a>` : ""}</div>
    </form>
    ${outra ? "" : `<p class="apoio">Já usa o caderno em outro aparelho? <a href="#mais/copia">Traga a sua cópia para este.</a> Quer entender o método antes? <a href="#mais/ajuda">Veja como o caderno funciona.</a></p>`}`;

  const form = $("#form", raiz);
  const alternar = () => $("#manual", raiz).classList.toggle("oculto", (form.querySelector('input[name="prova"]:checked') || {}).value !== "__manual");
  form.addEventListener("change", alternar);
  app.caderno.modelosDisponiveis().then((modelos) => {
    if (!raiz.isConnected) return;
    $("#modelos", raiz).innerHTML = modelos.map((m, i) => `<label class="caixa-marcar"><input type="radio" name="prova" value="${esc(m.id)}"${i === 0 && modelos.length === 1 ? " checked" : ""}><span><b>${esc(m.nome)}</b><br><span class="apoio">Edital pronto, com as disciplinas e os assuntos. Banca: ${esc(m.banca)}.</span></span></label>`).join("");
    alternar();
  }).catch(() => {
    if (raiz.isConnected) $("#modelos", raiz).innerHTML = `<p class="aviso alerta">Não consegui ler a lista de editais prontos. Confira a internet e recarregue a página, ou informe as disciplinas da sua prova.</p>`;
  });

  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const escolha = (form.querySelector('input[name="prova"]:checked') || {}).value;
    const teto = $("#f-teto", raiz).value.trim() === "" ? null : Number($("#f-teto", raiz).value);
    const dataProva = $("#f-prova", raiz).value || null;
    const mensagens = [];
    if (!escolha) mensagens.push("Escolha a sua prova na lista, ou marque que ela não está na lista.");
    if (teto !== null && !(Number.isInteger(teto) && teto >= 0)) mensagens.push("O teto de revisões é um número inteiro, a partir de zero.");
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
      return mostrarErros(raiz, ["Não consegui criar a prova. Confira a internet e tente de novo."]);
    }
    const faltam = app.calc.aClassificar.filter((p) => !(app.cat.ponto(p.pontoId) || {}).exemplo).length;
    app.dizer(faltam ? "A prova foi criada. Agora diga em qual assunto fica cada ponto do seu diário." : "A prova foi criada. Esta é a sua tela de todo dia.");
    app.ir(faltam ? "#classificar" : "#hoje");
  });
}

function telaClassificar(raiz, rota, app) {
  const cat = app.cat;
  const todos = app.calc.aClassificar.filter((p) => !(cat.ponto(p.pontoId) || {}).exemplo);
  if (!todos.length) {
    raiz.innerHTML = `<h1 tabindex="-1">Todos os pontos estão classificados</h1><p>Cada ponto do seu diário já tem disciplina e assunto.</p><div class="linha"><a class="botao pri" href="#hoje">Ver o que fazer hoje</a></div>`;
    return;
  }
  const contagem = new Map();
  for (const t of app.caderno.diario.tentativas) if (!t.apagadoEm) contagem.set(t.pontoId, (contagem.get(t.pontoId) || 0) + 1);
  const lote = todos.slice(0, 20);
  const opcoesAss = (disciplinaId) => `<option value="">Escolha o assunto</option>${cat.assuntosDe(disciplinaId).map((a) => `<option value="${esc(a.id)}">${esc(cat.nomeDoAssunto(a.id))}</option>`).join("")}${disciplinaId ? `<option value="__novo">Criar um assunto novo</option>` : ""}`;

  raiz.innerHTML = `<div class="pilha"><h1 tabindex="-1">Diga em qual assunto fica cada ponto</h1>
      <p class="apoio" id="faltam">${todos.length === 1 ? "Falta 1 ponto" : `Faltam ${todos.length} pontos`} do seu diário antigo. Quando o nome do ponto começa com o nome de uma disciplina, ela já vem escolhida. Você pode parar e continuar depois, e nenhum registro se perde.</p></div>
    ${lote.map((p, i) => `<form class="cartao" data-ponto="${esc(p.pontoId)}" novalidate>
      <div class="topo"><b>${esc(p.nome)}</b><span class="data">${plural(contagem.get(p.pontoId) || 0, "tentativa", "tentativas")}</span></div>
      <div class="campo"><label for="c-disc-${i}">Disciplina</label><select id="c-disc-${i}" data-c="disc"><option value="">Escolha a disciplina</option>${cat.disciplinas.map((x) => `<option value="${esc(x.id)}"${x.id === p.disciplinaSugeridaId ? " selected" : ""}>${esc(x.nome)}</option>`).join("")}</select></div>
      <div class="campo"><label for="c-ass-${i}">Assunto</label><select id="c-ass-${i}" data-c="ass">${opcoesAss(p.disciplinaSugeridaId || "")}</select></div>
      <div class="campo oculto" data-c="caixa-novo"><label for="c-novo-${i}">Nome do assunto novo</label><input type="text" id="c-novo-${i}" data-c="novo"></div>
      <p class="erro" data-c="erro" aria-live="assertive"></p>
      <div class="linha"><button type="submit" class="pri">Classificar este ponto</button></div>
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
      $('[data-c="erro"]', form).textContent = "Escolha a disciplina e o assunto deste ponto.";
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
    app.dizer("Ponto classificado.");
    app.ir("#classificar");
  });
}

export function desenhar(raiz, rota, app) {
  if (rota.nome === "classificar") telaClassificar(raiz, rota, app);
  else telaInicio(raiz, rota, app);
}
