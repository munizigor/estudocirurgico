// Telas de registro: sessão em lote, questão avulsa, detalhamento da sessão, revisão de um ponto, tratamento, edição e simulado.
// A validação, os avisos e a situação do ponto vêm do núcleo. Aqui ficam os campos, os textos e o caminho entre as telas.

import {
  $, $$, esc, br, brCurta, plural, link, pill, novoId, grupoOps, valorDe, alternativas, mostrarErros,
  LEITURAS, SITUACOES, CAUSAS_POR_FAMILIA, fraseDaCausa, porcento,
  camposDeAssunto, ligarAssunto, assuntoEscolhido,
} from "./base.js";

function abas(atual) {
  const itens = [["sessao", "#registrar", "Sessão"], ["questao", "#questao", "Uma questão"], ["simulado", "#simulado", "Simulado"], ["medicao", "#registrar?tipo=medicao", "Medição"]];
  return `<nav class="abas" aria-label="Tipos de registro">${itens.map(([id, href, nome]) => `<a href="${href}"${id === atual ? ' aria-current="page"' : ""}>${nome}</a>`).join("")}</nav>`;
}

const inteiro = (v) => (String(v).trim() === "" ? NaN : Number(v));

// O que dizer ao aluno sobre o ponto depois de guardar uma tentativa. A situação e a data vêm do cálculo.
function fraseDaSituacao(app, pontoId, situacaoAntes) {
  const p = app.calc.pontos.find((x) => x.pontoId === pontoId);
  if (!p) return "";
  if (p.voltarTeoria) return "Foram dois erros seguidos neste ponto. Ele sai da revisão com questão até você rever a teoria.";
  if (p.situacao === "tratar") return "O ponto fica em falta tratar até você escrever o que mudou no material.";
  if (p.situacao === "resolvido") return situacaoAntes === "resolvido" ? `O ponto continua resolvido, e a próxima revisão dele é em ${br(p.proxima)}.` : `O ponto recebeu alta. Ele volta numa revisão em ${br(p.proxima)}.`;
  if (p.situacao === "acomp") return `A próxima revisão deste ponto é em ${br(p.proxima)}.`;
  return "O ponto está sem pendência.";
}

/* ---------- Sessão em lote e medição ---------- */

const ERROS_DA_SESSAO = {
  data: "Informe o dia da sessão.",
  disciplinaId: "Escolha a disciplina.",
  total: "Informe quantas questões você fez.",
  acertosCerteza: "Os acertos com certeza vão de zero até o total de questões.",
};

function telaSessao(raiz, rota, app) {
  const cat = app.cat;
  const editando = rota.q.get("editar") ? app.caderno.diario.sessoes.find((s) => s.id === rota.q.get("editar") && !s.apagadoEm) : null;
  const medicao = editando ? editando.tipo === "medicao" : rota.q.get("tipo") === "medicao";
  const preferida = cat.disciplina(app.prefs.disciplina) && cat.disciplinas.some((x) => x.id === app.prefs.disciplina) ? app.prefs.disciplina : "";
  const disciplinaId = editando ? editando.disciplinaId : rota.q.get("d") || preferida;
  const assuntoId = editando ? editando.assuntoId || "" : rota.q.get("a") || "";
  const titulo = editando ? "Corrija os números da sessão" : medicao ? "Registre uma medição" : "Registre uma sessão de questões";
  const intro = medicao
    ? "A medição é a sua régua: 30 questões do seu concurso, feitas do jeito de sempre. Registre uma sessão para cada disciplina que entrou nelas. Quando você refizer a medição, o caderno mostra os dois resultados lado a lado."
    : "Informe o total e quantas você acertou tendo certeza. Depois você detalha só as outras, que são as que têm algo a ensinar.";

  raiz.innerHTML = `${editando ? "" : abas(medicao ? "medicao" : "sessao")}
    <div class="pilha"><h1 tabindex="-1">${titulo}</h1><p class="apoio">${intro}</p></div>
    <form id="form" class="pilha" novalidate autocomplete="off">
      ${camposDeAssunto(cat, { disciplinaId, assuntoId, opcional: true })}
      <div class="dupla">
        <div class="campo"><label for="f-total">Quantas questões você fez?</label><input type="number" inputmode="numeric" min="1" step="1" id="f-total" value="${editando ? editando.total : ""}"${disciplinaId ? " data-foco" : ""}></div>
        <div class="campo"><label for="f-ac">Quantas acertou tendo certeza?</label><input type="number" inputmode="numeric" min="0" step="1" id="f-ac" value="${editando ? editando.acertosCerteza : ""}"></div>
      </div>
      <p class="apoio" id="resto" aria-live="polite"></p>
      <details${editando ? " open" : ""}><summary>Mudar o dia ou informar o tempo</summary><div class="pilha">
        <div class="campo"><label for="f-data">Em que dia foi a sessão?</label><input type="date" id="f-data" value="${editando ? editando.data : app.hoje}" max="${app.hoje}"></div>
        <div class="campo"><label for="f-tempo">Quantos minutos durou? (opcional)</label><input type="number" inputmode="numeric" min="0" class="curto" id="f-tempo" value="${editando && editando.tempoMinutos != null ? editando.tempoMinutos : ""}"></div>
      </div></details>
      <div id="erros" aria-live="assertive"></div>
      <div class="linha"><button class="pri" type="submit" id="salvar">${editando ? "Salvar a correção" : medicao ? "Salvar esta disciplina da medição" : "Salvar a sessão"}</button>${editando ? `<a href="#pontos/sessoes">Cancelar</a>` : ""}</div>
    </form>
    <div id="depois" class="pilha" aria-live="polite"></div>`;

  ligarAssunto(raiz, app);
  const total = $("#f-total", raiz);
  const ac = $("#f-ac", raiz);
  const resto = () => {
    const t = inteiro(total.value), a = inteiro(ac.value);
    $("#resto", raiz).textContent = Number.isInteger(t) && Number.isInteger(a) && a >= 0 && a <= t
      ? (t - a === 0 ? "Todas foram acertos com certeza, então não há nada para detalhar." : `${t - a === 1 ? "Sobra 1 questão" : `Sobram ${t - a} questões`} para detalhar, com causa e anotação.`)
      : "";
  };
  total.addEventListener("input", resto);
  ac.addEventListener("input", resto);
  resto();
  if (medicao && !editando) mostrarMedicao(raiz, app);

  $("#form", raiz).addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const tempo = inteiro($("#f-tempo", raiz).value);
    const dados = {
      data: $("#f-data", raiz).value, disciplinaId: $("#f-disc", raiz).value, assuntoId: null,
      total: inteiro(total.value), acertosCerteza: inteiro(ac.value),
      tempoMinutos: Number.isFinite(tempo) ? tempo : null, tipo: medicao ? "medicao" : "estudo",
    };
    const sessao = app.nucleo.novaSessao(dados, { id: novoId(), agora: Date.now() });
    const problemas = app.nucleo.validarNovaSessao(sessao);
    if (problemas.length) {
      const campo = { data: "#f-data", disciplinaId: "#f-disc", total: "#f-total", acertosCerteza: "#f-ac" }[problemas[0].campo];
      mostrarErros(raiz, problemas.map((p) => ERROS_DA_SESSAO[p.campo] || "Confira os campos da sessão."), campo);
      return;
    }
    $("#salvar", raiz).disabled = true;
    try {
      const assunto = await assuntoEscolhido(raiz, app);
      if (editando) {
        await app.guardar(() => app.caderno.atualizar("sessoes", editando.id, { data: dados.data, disciplinaId: dados.disciplinaId, assuntoId: assunto, total: dados.total, acertosCerteza: dados.acertosCerteza, tempoMinutos: dados.tempoMinutos }));
        app.dizer("A sessão foi corrigida.");
        app.ir("#pontos/sessoes");
        return;
      }
      sessao.assuntoId = assunto;
      await app.guardar(() => app.caderno.registrar("sessoes", sessao));
      app.salvarPref("disciplina", dados.disciplinaId);
      await app.removerExemplo();
    } catch (e) {
      $("#salvar", raiz).disabled = false;
      mostrarErros(raiz, ["Não consegui guardar a sessão. Confira os campos e tente de novo."]);
      return;
    }
    const faltam = sessao.total - sessao.acertosCerteza;
    if (faltam > 0) {
      app.dizer(`A sessão de ${plural(sessao.total, "questão", "questões")} foi registrada. Agora detalhe ${faltam === 1 ? "a que sobrou" : "as " + faltam + " que sobraram"}.`);
      app.ir(link("detalhar", sessao.id));
    } else {
      app.dizer(`A sessão de ${plural(sessao.total, "questão", "questões")} foi registrada.`);
      app.ir(medicao ? "#registrar?tipo=medicao" : "#registrar");
    }
  });
}

// Abaixo do formulário da medição: o que já foi registrado e a comparação, quando há duas medições.
function mostrarMedicao(raiz, app) {
  const m = app.calc.indicadores.medicao;
  if (!m.primeira) return;
  const linha = (x) => `<div class="num"><b>${porcento(x.geral)}</b><span>de acerto tendo certeza em ${br(x.data)}, em ${plural(x.geral.questoes, "questão", "questões")}.</span></div>`;
  $("#depois", raiz).innerHTML = `<h2>${m.comparavel ? "Compare o ponto de partida com a medição mais recente" : "Este é o seu ponto de partida"}</h2>
    <div class="grade" id="medicoes">${linha(m.primeira)}${m.maisRecente ? linha(m.maisRecente) : ""}</div>
    <p class="apoio">${m.comparavel ? "A comparação por disciplina fica na tela da semana." : "Sessões de medição do mesmo dia formam uma medição só. Quando você registrar outra, em outro dia, os dois resultados aparecem lado a lado."} <a href="#semana">Abrir a tela da semana</a></p>`;
}

/* ---------- Formulário de uma questão ---------- */

const ERROS_DA_QUESTAO = {
  data: "Informe o dia em que você resolveu a questão.",
  pontoId: "Escreva o ponto do conteúdo que a questão cobrou.",
  certeza: "Marque se você respondeu tendo certeza ou com dúvida.",
  marquei: "Marque o que você respondeu.",
  gabarito: "Marque o gabarito.",
  acertou: "Diga se você acertou sem olhar.",
  causa: "Escolha a causa. Ela é obrigatória quando você não acerta tendo certeza.",
};
const AVISOS = {
  "questao-repetida": "Esta questão já foi usada neste ponto. O método pede uma questão diferente, mas você pode registrar assim mesmo.",
  "mesmo-dia": "Já existe uma tentativa deste ponto neste dia. O método pede o novo exame em outro dia, porque a anotação ainda está fresca, mas você pode registrar assim mesmo.",
};

function blocoDaCausa(causa, mudanca) {
  return `<div id="bloco-erro" class="pilha oculto">
    <fieldset id="g-causa"><legend>Por que você não acertou tendo certeza?</legend>
      ${CAUSAS_POR_FAMILIA.map(([familia, causas]) => `<div class="pilha" style="gap:4px"><span class="apoio">${esc(familia)}</span><div class="ops">${grupoOps("causa", causas, causa)}</div></div>`).join("")}
    </fieldset>
    <p class="aviso oculto" id="prescricao" aria-live="polite"></p>
    <div class="campo"><label for="f-mudanca">O que você mudou no seu material por causa deste erro?</label>
      <textarea id="f-mudanca" placeholder="Escreva o que você marcou, o que é o certo e como vai reconhecer isso da próxima vez.">${esc(mudanca)}</textarea>
      <p class="apoio">Pode deixar em branco agora. O ponto fica em falta tratar até você escrever.</p></div>
  </div>`;
}
function ligarCausa(raiz) {
  const mostrar = () => {
    const causa = valorDe(raiz, "causa");
    const p = $("#prescricao", raiz);
    p.classList.toggle("oculto", !causa);
    p.innerHTML = causa ? `<span><b>${esc(causa)}.</b> ${esc(fraseDaCausa(causa))}</span>` : "";
  };
  $("#g-causa", raiz).addEventListener("change", mostrar);
  mostrar();
}

// cfg: { titulo, intro, sessao, ponto, origem, simuladoId, tentativa, data, rotuloSalvar, depois(tentativa, situacaoAntes) }
function montarQuestao(raiz, app, cfg) {
  const cat = app.cat;
  const t = cfg.tentativa || null;
  const pontoFixo = cfg.ponto || null;
  const pontoDaEdicao = t ? cat.ponto(t.pontoId) : null;
  const assuntoDaEdicao = pontoDaEdicao ? cat.assunto(pontoDaEdicao.assuntoId) : null;
  const preferida = cat.disciplinas.some((x) => x.id === app.prefs.disciplina) ? app.prefs.disciplina : "";
  const disciplinaId = cfg.sessao ? cfg.sessao.disciplinaId
    : assuntoDaEdicao && !assuntoDaEdicao.provisorio ? assuntoDaEdicao.disciplinaId : cfg.disciplinaId || preferida;
  const assuntoId = cfg.sessao ? cfg.assuntoId || cfg.sessao.assuntoId || "" : assuntoDaEdicao && !assuntoDaEdicao.provisorio ? assuntoDaEdicao.id : "";
  let alts = alternativas(cat.concurso.tipoQuestao);
  if (t && t.modo !== "memoria" && (!alts.includes(t.marquei) || !alts.includes(t.gabarito))) alts = alternativas("");
  const podeMemoria = !!pontoFixo && cfg.origem === "revisao" && !t;
  const ehMemoria = t ? t.modo === "memoria" : false;
  const dataFixa = cfg.sessao ? cfg.sessao.data : cfg.dataFixa || null;
  const referenciaAVista = cfg.origem === "revisao";
  const campoReferencia = `<div class="campo"><label for="f-ref">Qual foi a questão? (opcional)</label><input type="text" id="f-ref" value="${esc(t ? t.referencia : "")}" placeholder="Banca, ano, cargo e número." autocomplete="off"></div>`;

  const campoDoPonto = `<div class="campo" id="c-ponto"><label for="f-ponto">Qual ponto do conteúdo a questão cobrou?</label>
    <input type="text" id="f-ponto" list="lista-pontos" value="${esc(pontoDaEdicao ? pontoDaEdicao.nome : "")}" placeholder="Por exemplo, penas vedadas na Constituição."${disciplinaId && !t ? " data-foco" : ""}>
    <datalist id="lista-pontos"></datalist><p class="apoio" id="ponto-existe" aria-live="polite"></p></div>`;

  raiz.innerHTML = `${cfg.cabecalho || ""}
    <div class="pilha"><h1 tabindex="-1">${cfg.titulo}</h1>${cfg.intro || ""}</div>
    <form id="form" class="pilha" novalidate autocomplete="off">
      ${pontoFixo ? "" : `
        ${camposDeAssunto(cat, { disciplinaId, assuntoId, opcional: false, fixaDisciplina: !!cfg.sessao, rotuloAssunto: "Em qual assunto fica este ponto?", entre: campoDoPonto })}
      `}
      ${podeMemoria ? `<label class="caixa-marcar"><input type="checkbox" id="f-memoria"><span>Não achei outra questão deste ponto. Vou responder ao cartão de memória e explicar a regra em voz alta, sem olhar.</span></label>` : ""}
      <div id="b-questao" class="pilha${ehMemoria ? " oculto" : ""}">
        <fieldset><legend>O que você marcou?</legend><div class="ops" id="g-marquei">${grupoOps("marquei", alts, t ? t.marquei : "")}</div></fieldset>
      </div>
      <fieldset id="b-memoria" class="${ehMemoria ? "" : "oculto"}"><legend>Você acertou sem olhar?</legend><div class="ops" id="g-acertou">${grupoOps("acertou", [["sim", "Acertei"], ["nao", "Errei"]], t && ehMemoria ? (t.acertou ? "sim" : "nao") : "")}</div></fieldset>
      <fieldset><legend>Você respondeu tendo certeza ou com dúvida?</legend><div class="ops" id="g-certeza">${grupoOps("certeza", [["certeza", "Certeza"], ["duvida", "Dúvida"]], t ? t.certeza : "")}</div></fieldset>
      <fieldset id="b-gabarito" class="${ehMemoria ? "oculto" : ""}"><legend>Qual é o gabarito?</legend><div class="ops" id="g-gabarito">${grupoOps("gabarito", alts, t ? t.gabarito : "")}</div></fieldset>
      <p id="leitura-viva" aria-live="polite" class="apoio"></p>
      ${blocoDaCausa(t ? t.causa : "", t ? t.mudanca : "")}
      ${referenciaAVista ? campoReferencia : ""}
      <div id="avisos" class="pilha" aria-live="polite"></div>
      <details id="mais-campos"><summary>${dataFixa ? "Informar a questão ou a banca" : referenciaAVista ? "Mudar o dia ou informar a banca" : "Mudar o dia, informar a questão ou a banca"}</summary><div class="pilha">
        ${dataFixa ? `<input type="hidden" id="f-data" value="${dataFixa}">` : `<div class="campo"><label for="f-data">Em que dia você resolveu a questão?</label><input type="date" id="f-data" value="${t ? t.data : cfg.data || app.hoje}" max="${app.hoje}"></div>`}
        ${referenciaAVista ? "" : campoReferencia}
        <div class="campo"><label for="f-banca">Qual é a banca? (opcional)</label><input type="text" id="f-banca" value="${esc(t ? t.banca : "")}" placeholder="${esc(cat.concurso.banca ? "Em branco, vale " + cat.concurso.banca + "." : "")}" autocomplete="off"></div>
      </div></details>
      <div id="erros" aria-live="assertive"></div>
      <div class="linha"><button class="pri" type="submit" id="salvar">${cfg.rotuloSalvar || "Salvar no diário"}</button>${cfg.cancelar ? `<a href="${cfg.cancelar}">Cancelar</a>` : ""}</div>
    </form>${cfg.rodape || ""}`;

  const form = $("#form", raiz);
  const memoria = () => (t ? ehMemoria : podeMemoria && $("#f-memoria", raiz).checked);

  // Ponto: sugere os já usados na disciplina e esconde o assunto quando o ponto já existe.
  const existente = () => (pontoFixo ? pontoFixo : app.nucleo.acharPontoPorNome(app.caderno.diario, $("#f-ponto", raiz).value));
  const atualizarPonto = () => {
    if (pontoFixo) return;
    const achado = existente();
    $("#c-assunto", raiz).classList.toggle("oculto", !!achado);
    if (achado) $("#c-assunto-novo", raiz).classList.add("oculto");
    else $("#c-assunto-novo", raiz).classList.toggle("oculto", $("#f-assunto", raiz).value !== "__novo");
    const assunto = achado ? cat.assunto(achado.assuntoId) : null;
    $("#ponto-existe", raiz).textContent = achado
      ? `Este ponto já existe${assunto ? " em " + cat.onde(assunto.disciplinaId, assunto.id) : ""}. A tentativa entra no histórico dele.`
      : $("#f-ponto", raiz).value.trim() ? "Este ponto é novo. Escolha o assunto dele." : "Escolha um ponto já usado quando a questão for sobre ele. É assim que o caderno junta as tentativas.";
  };
  const sugerirPontos = () => {
    if (pontoFixo) return;
    const lista = cat.pontosDe($("#f-disc", raiz).value).slice(0, 400);
    $("#lista-pontos", raiz).innerHTML = lista.map((p) => `<option value="${esc(p.nome)}">`).join("");
  };
  if (!pontoFixo) {
    ligarAssunto(raiz, app, () => { sugerirPontos(); atualizarPonto(); });
    $("#f-ponto", raiz).addEventListener("input", atualizarPonto);
    sugerirPontos();
    atualizarPonto();
  }

  const lerLeitura = () => {
    const certeza = valorDe(form, "certeza");
    if (!certeza) return null;
    if (memoria()) {
      const a = valorDe(form, "acertou");
      return a ? app.nucleo.leitura({ modo: "memoria", acertou: a === "sim", certeza }) : null;
    }
    const m = valorDe(form, "marquei"), g = valorDe(form, "gabarito");
    return m && g ? app.nucleo.leitura({ marquei: m, gabarito: g, certeza }) : null;
  };
  const atualizarLeitura = () => {
    const cod = lerLeitura();
    $("#leitura-viva", raiz).innerHTML = cod ? `Este registro fica assim: ${pill(cod, LEITURAS[cod])}` : "";
    $("#bloco-erro", raiz).classList.toggle("oculto", !cod || cod === "ac");
  };
  const atualizarAvisos = () => {
    if (cfg.origem !== "revisao" || !pontoFixo) return;
    const rascunho = { pontoId: pontoFixo.id, origem: "revisao", data: $("#f-data", raiz).value, referencia: $("#f-ref", raiz).value, modo: memoria() ? "memoria" : "questao", id: t ? t.id : undefined };
    $("#avisos", raiz).innerHTML = app.nucleo.avisosDaTentativa(app.caderno.diario, rascunho).map((a) => `<p class="aviso alerta" data-aviso="${a.tipo}">${AVISOS[a.tipo] || ""}</p>`).join("");
  };
  form.addEventListener("change", () => { atualizarLeitura(); atualizarAvisos(); });
  $("#f-ref", raiz).addEventListener("input", atualizarAvisos);
  if (podeMemoria) {
    $("#f-memoria", raiz).addEventListener("change", () => {
      const m = memoria();
      $("#b-questao", raiz).classList.toggle("oculto", m);
      $("#b-gabarito", raiz).classList.toggle("oculto", m);
      $("#b-memoria", raiz).classList.toggle("oculto", !m);
    });
  }
  ligarCausa(raiz);
  atualizarLeitura();
  atualizarAvisos();

  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const cod = lerLeitura();
    const m = memoria();
    const nomeDoPonto = pontoFixo ? pontoFixo.nome : $("#f-ponto", raiz).value.trim();
    const achado = existente();
    const dados = {
      data: $("#f-data", raiz).value, pontoId: achado ? achado.id : nomeDoPonto ? "ponto-novo" : "",
      referencia: $("#f-ref", raiz).value.trim(), banca: $("#f-banca", raiz).value.trim(),
      modo: m ? "memoria" : "questao",
      marquei: m ? "" : valorDe(form, "marquei"), gabarito: m ? "" : valorDe(form, "gabarito"),
      acertou: m ? (valorDe(form, "acertou") ? valorDe(form, "acertou") === "sim" : undefined) : undefined,
      certeza: valorDe(form, "certeza") || undefined,
      causa: cod && cod !== "ac" ? valorDe(form, "causa") : "", mudanca: cod && cod !== "ac" ? $("#f-mudanca", raiz).value.trim() : "",
      origem: t ? t.origem : cfg.origem || "estudo",
      sessaoId: t ? t.sessaoId : cfg.sessao ? cfg.sessao.id : null, simuladoId: t ? t.simuladoId : cfg.simuladoId || null,
    };
    const nova = app.nucleo.novaTentativa(dados, { id: t ? t.id : novoId(), agora: Date.now() });
    const mensagens = app.nucleo.validarNovaTentativa(nova).map((p) => ERROS_DA_QUESTAO[p.campo] || "Confira os campos da questão.");
    let foco = null;
    if (!pontoFixo && !achado && nomeDoPonto) {
      const v = $("#f-assunto", raiz).value;
      if (!$("#f-disc", raiz).value) { mensagens.push("Escolha a disciplina do ponto novo."); foco = "#f-disc"; }
      else if (!v || (v === "__novo" && !$("#f-assunto-novo", raiz).value.trim())) { mensagens.push("Escolha o assunto do ponto novo."); foco = v === "__novo" ? "#f-assunto-novo" : "#f-assunto"; }
    }
    if (!t && cfg.sessao && cod === "ac") mensagens.push("Esta questão foi um acerto com certeza, e ela já está contada nos acertos da sessão. Detalhe só as outras.");
    if (mensagens.length) {
      mostrarErros(raiz, mensagens, foco || (!nomeDoPonto ? "#f-ponto" : null));
      $("#erros", raiz).scrollIntoView({ block: "center" });
      return;
    }
    $("#salvar", raiz).disabled = true;
    const antes = achado ? (app.calc.pontos.find((x) => x.pontoId === achado.id) || {}).situacao : undefined;
    try {
      let ponto = achado;
      if (!ponto) {
        const assunto = await assuntoEscolhido(raiz, app);
        ponto = app.nucleo.novoPonto({ assuntoId: assunto, nome: nomeDoPonto }, { id: novoId(), agora: Date.now() });
        await app.caderno.registrar("pontos", ponto);
      }
      nova.pontoId = ponto.id;
      if (t) {
        const { id, criadoEm, atualizadoEm, apagadoEm, origem, sessaoId, simuladoId, ...mudancas } = nova;
        await app.guardar(() => app.caderno.atualizar("tentativas", t.id, mudancas));
      } else {
        if (ponto.exemplo) nova.exemplo = true;
        await app.guardar(() => app.caderno.registrar("tentativas", nova));
        if (!ponto.exemplo) await app.removerExemplo();
      }
      if (!pontoFixo && $("#f-disc", raiz).value) app.salvarPref("disciplina", $("#f-disc", raiz).value);
    } catch (e) {
      console.error(e);
      $("#salvar", raiz).disabled = false;
      mostrarErros(raiz, ["Não consegui guardar a questão. Confira os campos e tente de novo."]);
      return;
    }
    cfg.depois(nova, antes);
  });
}

/* ---------- Telas que usam o formulário ---------- */

function telaQuestao(raiz, rota, app) {
  const simulado = rota.q.get("simulado") ? app.caderno.diario.simulados.find((s) => s.id === rota.q.get("simulado") && !s.apagadoEm) : null;
  montarQuestao(raiz, app, {
    cabecalho: simulado ? "" : abas("questao"),
    titulo: simulado ? "Registre um erro do simulado" : "Registre uma questão que você resolveu",
    intro: simulado
      ? `<p class="apoio">O erro do simulado ${esc(simulado.nome || "de " + br(simulado.data))} entra no mesmo caminho dos demais: causa, mudança no material e revisão.</p>`
      : `<p class="apoio">Use esta tela para uma questão avulsa. Para um bloco de questões, a <a href="#registrar">sessão</a> é mais rápida.</p>`,
    origem: simulado ? "simulado" : "estudo",
    simuladoId: simulado ? simulado.id : null,
    dataFixa: simulado ? simulado.data : null,
    rodape: simulado ? `<p><a href="#hoje">Terminei os erros do simulado</a></p>` : "",
    depois: (t, antes) => {
      app.dizer("A questão foi registrada. " + fraseDaSituacao(app, t.pontoId, antes));
      app.ir(simulado ? "#questao?simulado=" + encodeURIComponent(simulado.id) : "#questao");
    },
  });
}

const assuntoPorSessao = new Map(); // o assunto escolhido na última questão detalhada de cada sessão

function telaDetalhar(raiz, rota, app) {
  const sessao = app.caderno.diario.sessoes.find((s) => s.id === rota.args[0] && !s.apagadoEm);
  if (!sessao) {
    raiz.innerHTML = `<h1 tabindex="-1">Não achei esta sessão</h1><p>Ela pode ter sido apagada.</p><p><a href="#hoje">Voltar para a tela de hoje</a></p>`;
    return;
  }
  const r = app.nucleo.resumoSessao(app.caderno.diario, sessao.id);
  const aDetalhar = sessao.total - sessao.acertosCerteza;
  if (!r.incompleta) {
    raiz.innerHTML = `<h1 tabindex="-1">Esta sessão está completa</h1>
      <p>Você detalhou ${aDetalhar === 1 ? "a questão" : "as " + aDetalhar + " questões"} que não ${aDetalhar === 1 ? "foi acerto" : "foram acerto"} com certeza na sessão de ${br(sessao.data)}.</p>
      ${r.inconsistente ? `<p class="aviso alerta">Há mais questões detalhadas do que a diferença entre o total e os acertos com certeza. <a href="#registrar?editar=${encodeURIComponent(sessao.id)}">Corrija os números da sessão.</a></p>` : ""}
      <div class="linha"><a class="botao pri" href="#hoje">Ver o que fazer hoje</a><a class="botao" href="#registrar">Registrar outra sessão</a></div>`;
    return;
  }
  montarQuestao(raiz, app, {
    titulo: "Detalhe as questões que não foram acerto com certeza",
    intro: `<p class="aviso" id="faltam"><span><b>${r.faltamDetalhar === 1 ? "Falta 1 questão" : `Faltam ${r.faltamDetalhar} questões`} de ${aDetalhar}.</b> Sessão de ${brCurta(sessao.data)}, ${esc(app.cat.nomeDaDisciplina(sessao.disciplinaId))}. Cada uma leva até um minuto: o ponto, a causa e o que você mudou no material.</span></p>`,
    sessao,
    assuntoId: assuntoPorSessao.get(sessao.id),
    origem: "estudo",
    rotuloSalvar: r.faltamDetalhar === 1 ? "Salvar e terminar" : "Salvar e ir para a próxima",
    rodape: `<p><a href="#hoje">Terminar depois. A sessão fica na lista de tratar.</a></p>`,
    depois: (t) => {
      const ponto = app.cat.ponto(t.pontoId);
      if (ponto) assuntoPorSessao.set(sessao.id, ponto.assuntoId);
      const depois = app.nucleo.resumoSessao(app.caderno.diario, sessao.id);
      if (depois.incompleta) {
        app.dizer(`Questão guardada. ${depois.faltamDetalhar === 1 ? "Falta 1" : "Faltam " + depois.faltamDetalhar}.`);
        app.ir(link("detalhar", sessao.id));
      } else {
        app.dizer("Você detalhou todas as questões desta sessão.");
        app.ir("#hoje");
      }
    },
  });
}

function anotacoesDoPonto(app, pontoId) {
  const notas = app.cat.tentativasDoPonto(pontoId).filter((t) => t.mudanca && t.mudanca.trim()).reverse();
  return notas.length
    ? `<details><summary>Ver o que anotei neste ponto</summary><ul>${notas.map((t) => `<li><span class="data">${brCurta(t.data)}</span> ${esc(t.mudanca)}</li>`).join("")}</ul></details>`
    : "";
}

function telaRevisar(raiz, rota, app) {
  const ponto = app.cat.ponto(rota.args[0]);
  const p = ponto && app.calc.pontos.find((x) => x.pontoId === ponto.id);
  if (!ponto || ponto.apagadoEm || !p) {
    raiz.innerHTML = `<h1 tabindex="-1">Não achei este ponto</h1><p><a href="#hoje">Voltar para a tela de hoje</a></p>`;
    return;
  }
  montarQuestao(raiz, app, {
    titulo: "Registre a revisão deste ponto",
    intro: `<div class="cartao"><div class="topo"><b>${esc(ponto.nome)}</b>${pill(p.situacao, SITUACOES[p.situacao])}</div>
      <p class="apoio">${esc(app.cat.onde(p.disciplinaId, p.assuntoId))}. A última tentativa foi em ${br(p.ultimaData)}.</p></div>
      <p class="apoio">Resolva uma questão diferente sobre o mesmo ponto e diga como foi. Olhe as anotações só depois de responder.</p>
      ${anotacoesDoPonto(app, ponto.id)}`,
    ponto,
    origem: "revisao",
    rotuloSalvar: "Salvar a revisão",
    cancelar: "#hoje",
    depois: (t, antes) => {
      app.dizer("A revisão foi registrada. " + fraseDaSituacao(app, ponto.id, antes));
      const agora = app.calc.pontos.find((x) => x.pontoId === ponto.id);
      app.ir(agora && agora.situacao === "tratar" ? link("tratar", ponto.id) : "#hoje");
    },
  });
}

function telaEditar(raiz, rota, app) {
  const t = app.caderno.diario.tentativas.find((x) => x.id === rota.args[0] && !x.apagadoEm);
  const ponto = t && app.cat.ponto(t.pontoId);
  if (!t || !ponto) {
    raiz.innerHTML = `<h1 tabindex="-1">Não achei este registro</h1><p><a href="#pontos">Voltar para os pontos</a></p>`;
    return;
  }
  montarQuestao(raiz, app, {
    titulo: "Corrija este registro",
    intro: `<p class="apoio">A situação do ponto e as próximas revisões são recalculadas com a correção.</p>`,
    tentativa: t,
    origem: t.origem,
    rotuloSalvar: "Salvar a correção",
    cancelar: link("ponto", ponto.id),
    depois: (nova) => {
      app.dizer("O registro foi corrigido.");
      app.ir(link("ponto", nova.pontoId));
    },
  });
  $("#mais-campos", raiz).open = true;
}

function telaTratar(raiz, rota, app) {
  const p = app.calc.pontos.find((x) => x.pontoId === rota.args[0]);
  const t = p && app.caderno.diario.tentativas.find((x) => x.id === p.ultimaTentativaId);
  if (!p || !t) {
    raiz.innerHTML = `<h1 tabindex="-1">Não achei este ponto</h1><p><a href="#hoje">Voltar para a tela de hoje</a></p>`;
    return;
  }
  const cod = app.nucleo.leitura(t);
  raiz.innerHTML = `<div class="pilha"><h1 tabindex="-1">Escreva o que você mudou no material</h1>
      <div class="cartao"><div class="topo"><b>${esc(p.nome)}</b>${pill(cod, LEITURAS[cod])}</div>
      <p class="apoio">${esc(app.cat.onde(p.disciplinaId, p.assuntoId))}. Tentativa de ${br(t.data)}${t.modo === "memoria" ? ", de memória" : `: você marcou ${esc(t.marquei)}, e o gabarito é ${esc(t.gabarito)}`}.${t.referencia ? " " + esc(t.referencia) + "." : ""}</p></div>
      <p class="apoio">Todo erro diagnosticado termina numa mudança concreta no seu material. Pode ser uma marcação na lei, uma linha no resumo ou um cartão de memória novo.</p></div>
    <form id="form" class="pilha" novalidate>
      ${blocoDaCausa(t.causa, t.mudanca)}
      <div id="erros" aria-live="assertive"></div>
      <div class="linha"><button class="pri" type="submit" id="salvar">Salvar o tratamento</button><a href="#hoje">Cancelar</a></div>
    </form>`;
  $("#bloco-erro", raiz).classList.remove("oculto");
  ligarCausa(raiz);
  const form = $("#form", raiz);
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const causa = valorDe(form, "causa");
    const mudanca = $("#f-mudanca", raiz).value.trim();
    if (!causa) return mostrarErros(raiz, [ERROS_DA_QUESTAO.causa]);
    if (!mudanca) return mostrarErros(raiz, ["Escreva a mudança que você fez no material. Sem ela, o ponto continua em falta tratar."], "#f-mudanca");
    $("#salvar", raiz).disabled = true;
    await app.guardar(() => app.caderno.atualizar("tentativas", t.id, { causa, mudanca }));
    app.dizer("Tratamento anotado. " + fraseDaSituacao(app, p.pontoId));
    app.ir("#hoje");
  });
}

/* ---------- Simulado ---------- */

function telaSimulado(raiz, rota, app) {
  const cat = app.cat;
  raiz.innerHTML = `${abas("simulado")}
    <div class="pilha"><h1 tabindex="-1">Registre um simulado</h1>
      <p class="apoio">Informe os acertos e os erros de cada disciplina. O que sobrar do total conta como questão em branco. Depois você registra, um a um, os erros que quer tratar.</p></div>
    <form id="form" class="pilha" novalidate autocomplete="off">
      <div class="campo"><label for="f-nome">Qual é o nome do simulado? (opcional)</label><input type="text" id="f-nome" placeholder="Por exemplo, simulado 3 do cursinho."></div>
      <div class="campo"><label for="f-data">Em que dia você fez?</label><input type="date" id="f-data" value="${app.hoje}" max="${app.hoje}"></div>
      <div class="dupla">
        <div class="campo"><label for="f-usado">Minutos que você usou (opcional)</label><input type="number" inputmode="numeric" min="0" id="f-usado"></div>
        <div class="campo"><label for="f-limite">Minutos de limite (opcional)</label><input type="number" inputmode="numeric" min="0" id="f-limite"></div>
      </div>
      <div class="linhas-sim" id="linhas">${cat.disciplinas.map((x, i) => `<div class="lin" data-disc="${esc(x.id)}"><b>${esc(x.nome)}</b>
        <label>Total<input type="number" inputmode="numeric" min="0" data-c="total" id="s-total-${i}" value="${Number.isInteger(x.questoesNaProva) ? x.questoesNaProva : ""}"></label>
        <label>Acertos<input type="number" inputmode="numeric" min="0" data-c="acertos" id="s-acertos-${i}"></label>
        <label>Erros<input type="number" inputmode="numeric" min="0" data-c="erros" id="s-erros-${i}"></label></div>`).join("")}</div>
      <p class="apoio">A disciplina que ficar sem acertos e sem erros preenchidos não entra no simulado.</p>
      <div id="erros" aria-live="assertive"></div>
      <div class="linha"><button class="pri" type="submit" id="salvar">Salvar o simulado</button></div>
    </form>`;
  $("#form", raiz).addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const linhas = [];
    const mensagens = [];
    for (const lin of $$("#linhas .lin", raiz)) {
      const v = (c) => inteiro($(`[data-c="${c}"]`, lin).value);
      if (Number.isNaN(v("acertos")) && Number.isNaN(v("erros"))) continue;
      const acertos = v("acertos") || 0, erros = v("erros") || 0;
      const total = Number.isNaN(v("total")) ? acertos + erros : v("total");
      linhas.push({ disciplinaId: lin.dataset.disc, total, acertos, erros, brancos: total - acertos - erros });
    }
    if (!linhas.length) mensagens.push("Preencha os acertos e os erros de pelo menos uma disciplina.");
    const num = (id) => { const x = inteiro($(id, raiz).value); return Number.isFinite(x) ? x : null; };
    const sim = app.nucleo.novoSimulado({ data: $("#f-data", raiz).value, nome: $("#f-nome", raiz).value.trim(), concursoId: app.caderno.concursoAtivo, tempoUsadoMinutos: num("#f-usado"), tempoLimiteMinutos: num("#f-limite"), disciplinas: linhas }, { id: novoId(), agora: Date.now() });
    for (const p of app.nucleo.validarNovoSimulado(sim)) {
      if (p.campo === "data") mensagens.push("Informe o dia do simulado.");
      else if (p.motivo === "nao-fecha") mensagens.push(`Em ${cat.nomeDaDisciplina(linhas[+p.campo.split(".")[1]].disciplinaId)}, os acertos e os erros passam do total de questões.`);
    }
    if (mensagens.length) return mostrarErros(raiz, [...new Set(mensagens)]);
    $("#salvar", raiz).disabled = true;
    await app.guardar(() => app.caderno.registrar("simulados", sim));
    await app.removerExemplo();
    app.dizer("O simulado foi registrado. Agora registre os erros que você quer tratar.");
    app.ir("#questao?simulado=" + encodeURIComponent(sim.id));
  });
}

export function desenhar(raiz, rota, app) {
  const telas = { registrar: telaSessao, questao: telaQuestao, detalhar: telaDetalhar, revisar: telaRevisar, tratar: telaTratar, editar: telaEditar, simulado: telaSimulado };
  telas[rota.nome](raiz, rota, app);
}
