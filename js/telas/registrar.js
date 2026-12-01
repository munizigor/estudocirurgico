// Telas de registro: sessão em lote, questão avulsa, detalhamento da sessão, revisão de um ponto, tratamento, edição e simulado.
// A validação, os avisos e a situação do ponto vêm do núcleo. Aqui ficam os campos, os textos e o caminho entre as telas.

import {
  $, $$, esc, br, brCurta, plural, link, pill, novoId, grupoOps, valorDe, alternativas, mostrarErros,
  LEITURAS, SITUACOES, CAUSAS_POR_FAMILIA, fraseDaCausa, porcento,
  camposDeAssunto, ligarAssunto, assuntoEscolhido, opcoesDeDisciplina, opcoesDeAssunto, RECURSOS,
} from "./base.js";

const inteiro = (v) => (String(v).trim() === "" ? NaN : Number(v));

// O que dizer ao aluno sobre o ponto depois de guardar uma tentativa. A situação e a data vêm do cálculo.
function fraseDaSituacao(app, pontoId, situacaoAntes) {
  const p = app.calc.pontos.find((x) => x.pontoId === pontoId);
  if (!p) return "";
  if (p.voltarTeoria) return "Dois erros seguidos: reveja a teoria antes da próxima questão.";
  if (p.situacao === "tratar") return "Falta anotar a mudança no material.";
  if (p.situacao === "resolvido") return situacaoAntes === "resolvido" ? `Continua resolvido. Próxima revisão em ${br(p.proxima)}.` : `O ponto recebeu alta. Volta em ${br(p.proxima)}.`;
  if (p.situacao === "acomp") return `Próxima revisão em ${br(p.proxima)}.`;
  return "Ponto sem pendência.";
}

/* ---------- Sessão em lote e medição ---------- */

const ERROS_DA_SESSAO = {
  data: "Informe o dia.",
  disciplinaId: "Escolha a disciplina.",
  total: "Informe o total de questões.",
  acertosCerteza: "Os acertos com certeza vão de zero até o total.",
};

function telaSessao(raiz, rota, app) {
  const cat = app.cat;
  const editando = rota.q.get("editar") ? app.caderno.diario.sessoes.find((s) => s.id === rota.q.get("editar") && !s.apagadoEm) : null;
  const medicao = editando ? editando.tipo === "medicao" : rota.q.get("tipo") === "medicao";
  const preferida = cat.disciplina(app.prefs.disciplina) && cat.disciplinas.some((x) => x.id === app.prefs.disciplina) ? app.prefs.disciplina : "";
  const disciplinaId = editando ? editando.disciplinaId : rota.q.get("d") || preferida;
  const assuntoId = editando ? editando.assuntoId || "" : rota.q.get("a") || "";
  const titulo = editando ? "Corrigir sessão" : medicao ? "Medição" : "Sessão de questões";

  raiz.innerHTML = `
    <div class="pilha"><h1 tabindex="-1">${titulo}</h1></div>
    <form id="form" class="pilha" novalidate autocomplete="off">
      ${camposDeAssunto(cat, { disciplinaId, assuntoId, opcional: true })}
      <div class="dupla">
        <div class="campo"><label for="f-total">Questões feitas</label><input type="number" inputmode="numeric" min="1" step="1" id="f-total" value="${editando ? editando.total : ""}"${disciplinaId ? " data-foco" : ""}></div>
        <div class="campo"><label for="f-ac">Acertos com certeza</label><input type="number" inputmode="numeric" min="0" step="1" id="f-ac" value="${editando ? editando.acertosCerteza : ""}"></div>
      </div>
      <details${editando ? " open" : ""}><summary>Dia e tempo</summary><div class="pilha">
        <div class="campo"><label for="f-data">Dia</label><input type="date" id="f-data" value="${editando ? editando.data : app.hoje}" max="${app.hoje}"></div>
        <div class="campo"><label for="f-tempo">Minutos (opcional)</label><input type="number" inputmode="numeric" min="0" class="curto" id="f-tempo" value="${editando && editando.tempoMinutos != null ? editando.tempoMinutos : ""}"></div>
      </div></details>
      <div id="erros" aria-live="assertive"></div>
      <div class="linha"><button class="pri" type="submit" id="salvar">Salvar</button>${editando ? `<a href="#pontos/sessoes">Cancelar</a>` : ""}</div>
    </form>
    <div id="depois" class="pilha" aria-live="polite"></div>`;

  ligarAssunto(raiz, app);
  const total = $("#f-total", raiz);
  const ac = $("#f-ac", raiz);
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
        app.dizer("Sessão corrigida.");
        app.ir("#pontos/sessoes");
        return;
      }
      sessao.assuntoId = assunto;
      await app.guardar(() => app.caderno.registrar("sessoes", sessao));
      app.salvarPref("disciplina", dados.disciplinaId);
      await app.removerExemplo();
    } catch (e) {
      $("#salvar", raiz).disabled = false;
      mostrarErros(raiz, ["Não consegui guardar. Confira os campos."]);
      return;
    }
    const faltam = sessao.total - sessao.acertosCerteza;
    if (faltam > 0) {
      app.dizer(`Sessão registrada. Detalhe ${faltam === 1 ? "a questão que sobrou" : "as " + faltam + " que sobraram"}.`);
      app.ir(link("detalhar", sessao.id));
    } else {
      app.dizer(`Sessão de ${plural(sessao.total, "questão", "questões")} registrada.`);
      app.ir(medicao ? "#sessao?tipo=medicao" : "#sessao");
    }
  });
}

// Abaixo do formulário da medição: o que já foi registrado e a comparação, quando há duas medições.
function mostrarMedicao(raiz, app) {
  const m = app.calc.indicadores.medicao;
  if (!m.primeira) return;
  const linha = (x) => `<div class="num"><span>${br(x.data)}</span><b>${porcento(x.geral)}</b><span>${x.geral.numerador} de ${x.geral.questoes}</span></div>`;
  $("#depois", raiz).innerHTML = `<h2>${m.comparavel ? "Partida e medição mais recente" : "Ponto de partida"}</h2>
    <div class="grade" id="medicoes">${linha(m.primeira)}${m.maisRecente ? linha(m.maisRecente) : ""}</div>
`;
}

/* ---------- Formulário de uma questão ---------- */

const ERROS_DA_QUESTAO = {
  data: "Informe o dia.",
  pontoId: "Escreva o ponto do conteúdo.",
  certeza: "Marque certeza ou dúvida.",
  marquei: "Marque a sua resposta.",
  gabarito: "Marque o gabarito.",
  acertou: "Diga se acertou sem olhar.",
  causa: "Escolha a causa do erro.",
};
const AVISOS = {
  "questao-repetida": "Questão já usada neste ponto. O método pede uma diferente.",
  "mesmo-dia": "Já há tentativa deste ponto neste dia. O método pede outro dia.",
};

function blocoDaCausa(causa, mudanca) {
  return `<div id="bloco-erro" class="pilha oculto">
    <fieldset id="g-causa"><legend>Causa</legend>
      ${CAUSAS_POR_FAMILIA.map(([familia, causas]) => `<div class="ops" role="group" aria-label="${esc(familia)}">${grupoOps("causa", causas, causa)}</div>`).join("")}
    </fieldset>
    <p class="aviso oculto" id="prescricao" aria-live="polite"></p>
    <div class="campo"><label for="f-mudanca">O que mudei no material</label>
      <textarea id="f-mudanca" placeholder="O que marquei, o que é o certo e como reconhecer da próxima vez.">${esc(mudanca)}</textarea></div>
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
  const campoReferencia = `<div class="campo"><label for="f-ref">Questão (opcional)</label><input type="text" id="f-ref" value="${esc(t ? t.referencia : "")}" placeholder="Banca, ano, cargo, número" autocomplete="off"></div>`;

  const campoDoPonto = `<div class="campo" id="c-ponto"><label for="f-ponto">Ponto do conteúdo</label>
    <input type="text" id="f-ponto" list="lista-pontos" value="${esc(pontoDaEdicao ? pontoDaEdicao.nome : "")}" placeholder="Ex.: penas vedadas na Constituição"${disciplinaId && !t ? " data-foco" : ""}>
    <datalist id="lista-pontos"></datalist></div>`;

  raiz.innerHTML = `${cfg.cabecalho || ""}
    <div class="pilha"><h1 tabindex="-1">${cfg.titulo}</h1>${cfg.intro || ""}</div>
    <form id="form" class="pilha" novalidate autocomplete="off">
      ${pontoFixo ? "" : `
        ${camposDeAssunto(cat, { disciplinaId, assuntoId, opcional: false, fixaDisciplina: !!cfg.sessao, rotuloAssunto: "Assunto do ponto", entre: campoDoPonto })}
      `}
      ${podeMemoria ? `<label class="caixa-marcar"><input type="checkbox" id="f-memoria"><span>Sem outra questão: vou responder de memória, em voz alta.</span></label>` : ""}
      <div id="b-questao" class="pilha${ehMemoria ? " oculto" : ""}">
        <fieldset><legend>Marquei</legend><div class="ops" id="g-marquei">${grupoOps("marquei", alts, t ? t.marquei : "")}</div></fieldset>
      </div>
      <fieldset id="b-memoria" class="${ehMemoria ? "" : "oculto"}"><legend>Acertei sem olhar?</legend><div class="ops" id="g-acertou">${grupoOps("acertou", [["sim", "Acertei"], ["nao", "Errei"]], t && ehMemoria ? (t.acertou ? "sim" : "nao") : "")}</div></fieldset>
      <fieldset><legend>Certeza ou dúvida?</legend><div class="ops" id="g-certeza">${grupoOps("certeza", [["certeza", "Certeza"], ["duvida", "Dúvida"]], t ? t.certeza : "")}</div></fieldset>
      <fieldset id="b-gabarito" class="${ehMemoria ? "oculto" : ""}"><legend>Gabarito</legend><div class="ops" id="g-gabarito">${grupoOps("gabarito", alts, t ? t.gabarito : "")}</div></fieldset>
      <p id="leitura-viva" aria-live="polite"></p>
      ${blocoDaCausa(t ? t.causa : "", t ? t.mudanca : "")}
      ${referenciaAVista ? campoReferencia : ""}
      <div id="avisos" class="pilha" aria-live="polite"></div>
      <details id="mais-campos"><summary>${dataFixa ? "Questão e banca" : referenciaAVista ? "Dia e banca" : "Dia, questão e banca"}</summary><div class="pilha">
        ${dataFixa ? `<input type="hidden" id="f-data" value="${dataFixa}">` : `<div class="campo"><label for="f-data">Dia</label><input type="date" id="f-data" value="${t ? t.data : cfg.data || app.hoje}" max="${app.hoje}"></div>`}
        ${referenciaAVista ? "" : campoReferencia}
        <div class="campo"><label for="f-banca">Banca (opcional)</label><input type="text" id="f-banca" value="${esc(t ? t.banca : "")}" placeholder="${esc(cat.concurso.banca ? "Em branco, vale " + cat.concurso.banca + "." : "")}" autocomplete="off"></div>
      </div></details>
      <div id="erros" aria-live="assertive"></div>
      <div class="linha"><button class="pri" type="submit" id="salvar">${cfg.rotuloSalvar || "Salvar"}</button>${cfg.cancelar ? `<a href="${cfg.cancelar}">Cancelar</a>` : ""}</div>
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
    $("#leitura-viva", raiz).innerHTML = cod ? pill(cod, LEITURAS[cod]) : "";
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
      if (!$("#f-disc", raiz).value) { mensagens.push("Escolha a disciplina."); foco = "#f-disc"; }
      else if (!v || (v === "__novo" && !$("#f-assunto-novo", raiz).value.trim())) { mensagens.push("Escolha o assunto do ponto."); foco = v === "__novo" ? "#f-assunto-novo" : "#f-assunto"; }
    }
    if (!t && cfg.sessao && cod === "ac") mensagens.push("Acerto com certeza já está contado na sessão. Detalhe só as outras.");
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
      mostrarErros(raiz, ["Não consegui guardar. Confira os campos."]);
      return;
    }
    cfg.depois(nova, antes);
  });
}

/* ---------- Registrar: várias questões, uma por bloco ---------- */

// Cada bloco é uma questão. O botão + acrescenta outra, já com a disciplina e o assunto da anterior, e o − tira a questão.
// Os campos de cada bloco têm o número do bloco no id, para os rótulos e o leitor de tela acharem o campo certo.
function blocoDeQuestao(i, app, { disciplinaId = "", assuntoId = "" } = {}) {
  const cat = app.cat;
  const alts = alternativas(cat.concurso.tipoQuestao);
  return `<section class="questao cartao" data-i="${i}" aria-labelledby="q-titulo-${i}">
    <div class="topo"><h2 id="q-titulo-${i}">Questão</h2>
      <button type="button" class="menos" data-remover="${i}" aria-label="Tirar esta questão">−</button></div>
    <div class="campo"><label for="q-disc-${i}">Disciplina</label><select id="q-disc-${i}" data-c="disc">${opcoesDeDisciplina(cat, disciplinaId)}</select></div>
    <div class="campo"><label for="q-texto-${i}">Texto da questão</label>
      <textarea id="q-texto-${i}" data-c="texto" class="enunciado" placeholder="Cole o enunciado, ou escreva banca, ano e número"></textarea></div>
    <div class="campo"><label for="q-ponto-${i}">${RECURSOS.assuntoObrigatorio ? "Ponto do conteúdo" : "Assunto"}</label>
      <input type="text" id="q-ponto-${i}" data-c="ponto" list="q-lista-${i}" placeholder="${RECURSOS.assuntoObrigatorio ? "Ex.: penas vedadas na Constituição" : "Escolha um do edital ou escreva o seu"}" autocomplete="off"><datalist id="q-lista-${i}"></datalist></div>
    ${!RECURSOS.assuntoObrigatorio ? "" : `<div class="campo" data-c="caixa-assunto"><label for="q-ass-${i}">Assunto do ponto${RECURSOS.assuntoObrigatorio ? "" : " (opcional)"}</label><select id="q-ass-${i}" data-c="ass">${opcoesDeAssunto(cat, disciplinaId, assuntoId, { opcional: !RECURSOS.assuntoObrigatorio })}</select></div>
    <div class="campo oculto" data-c="caixa-novo"><label for="q-novo-${i}">Nome do assunto novo</label><input type="text" id="q-novo-${i}" data-c="novo" autocomplete="off"></div>`}
    <fieldset><legend>Marquei</legend><div class="ops" id="q-marquei-${i}">${grupoOps("marquei-" + i, alts)}</div></fieldset>
    <fieldset><legend>Certeza ou dúvida?</legend><div class="ops" id="q-certeza-${i}">${grupoOps("certeza-" + i, [["certeza", "Certeza"], ["duvida", "Dúvida"]])}</div></fieldset>
    <fieldset><legend>Gabarito</legend><div class="ops" id="q-gabarito-${i}">${grupoOps("gabarito-" + i, alts)}</div></fieldset>
    <p data-c="leitura" aria-live="polite"></p>
    <div class="pilha oculto" data-c="erro">
      <fieldset id="q-causa-${i}"><legend>Causa</legend>
        ${CAUSAS_POR_FAMILIA.map(([familia, causas]) => `<div class="ops" role="group" aria-label="${esc(familia)}">${grupoOps("causa-" + i, causas)}</div>`).join("")}
      </fieldset>
      <p class="aviso oculto" data-c="prescricao" aria-live="polite"></p>
      <div class="campo"><label for="q-mudanca-${i}">O que mudei no material</label>
        <textarea id="q-mudanca-${i}" data-c="mudanca" placeholder="O que marquei, o que é o certo e como reconhecer da próxima vez."></textarea></div>
    </div>
    <div data-c="erros" aria-live="assertive"></div>
  </section>`;
}

const noBloco = (bloco, c) => bloco.querySelector(`[data-c="${c}"]`);
const marcado = (bloco, nome) => valorDe(bloco, nome + "-" + bloco.dataset.i);

function leituraDoBloco(app, bloco) {
  const m = marcado(bloco, "marquei"), g = marcado(bloco, "gabarito"), c = marcado(bloco, "certeza");
  return m && g && c ? app.nucleo.leitura({ marquei: m, gabarito: g, certeza: c }) : null;
}

function atualizarBloco(app, bloco) {
  const cat = app.cat;
  const ponto = app.nucleo.acharPontoPorNome(app.caderno.diario, noBloco(bloco, "ponto").value);
  const ass = noBloco(bloco, "ass");
  if (ass) {
    noBloco(bloco, "caixa-assunto").classList.toggle("oculto", !!ponto);
    noBloco(bloco, "caixa-novo").classList.toggle("oculto", !!ponto || ass.value !== "__novo");
  }
  const cod = leituraDoBloco(app, bloco);
  noBloco(bloco, "leitura").innerHTML = cod ? pill(cod, LEITURAS[cod]) : "";
  noBloco(bloco, "erro").classList.toggle("oculto", !cod || cod === "ac");
  const causa = marcado(bloco, "causa");
  const pr = noBloco(bloco, "prescricao");
  pr.classList.toggle("oculto", !causa);
  pr.innerHTML = causa ? `<span><b>${esc(causa)}.</b> ${esc(fraseDaCausa(causa))}</span>` : "";
  const lista = bloco.querySelector("datalist");
  const disc = noBloco(bloco, "disc").value;
  if (lista.dataset.disc !== disc) {
    lista.dataset.disc = disc;
    // Os nomes já usados vêm primeiro, depois os assuntos do edital que ainda não viraram ponto.
    const nomes = cat.pontosDe(disc).map((p) => p.nome);
    if (!RECURSOS.assuntoObrigatorio) nomes.push(...cat.assuntosDe(disc).filter((a) => a.nome !== "Geral").map((a) => a.nome));
    const vistos = new Set();
    lista.innerHTML = nomes.filter((n) => { const k = n.trim().toLowerCase(); if (vistos.has(k)) return false; vistos.add(k); return true; })
      .slice(0, 500).map((n) => `<option value="${esc(n)}">`).join("");
  }
}

// Com um campo só, o que o aluno escreve vira o ponto. Se for o nome de um assunto do edital, o ponto fica nesse assunto.
// Se não for, fica no assunto "Geral" da disciplina. Assim as revisões continuam por ponto, como o núcleo calcula.
async function assuntoDoPonto(app, disciplinaId, nome) {
  const alvo = app.nucleo.normalizarNome(nome);
  const doEdital = app.cat.assuntosDe(disciplinaId).find((a) => app.nucleo.normalizarNome(a.nome) === alvo);
  return doEdital ? doEdital.id : assuntoGeral(app, disciplinaId);
}

// O ponto sem assunto escolhido fica no assunto "Geral" da disciplina, criado na primeira vez que é preciso.
async function assuntoGeral(app, disciplinaId) {
  const existentes = app.cat.assuntosDe(disciplinaId);
  const geral = existentes.find((a) => a.nome === "Geral");
  if (geral) return geral.id;
  const assunto = app.nucleo.novoAssunto({ disciplinaId, nome: "Geral", ordem: existentes.reduce((m, a) => Math.max(m, a.ordem || 0), 0) + 1 }, { id: novoId(), agora: Date.now() });
  await app.caderno.registrar("assuntos", assunto);
  return assunto.id;
}

function telaQuestoes(raiz, rota, app) {
  const cat = app.cat;
  const preferida = cat.disciplinas.some((x) => x.id === app.prefs.disciplina) ? app.prefs.disciplina : "";
  let proximo = 0;
  raiz.innerHTML = `<div class="pilha"><h1 tabindex="-1">Registrar questões</h1></div>
    <form id="form" class="pilha" novalidate autocomplete="off">
      <div id="blocos" class="pilha"></div>
      <div class="linha"><button type="button" id="mais-questao" class="mais">+ Questão</button></div>
      <details><summary>Dia</summary><div class="campo"><label for="f-data">Dia</label><input type="date" id="f-data" value="${app.hoje}" max="${app.hoje}"></div></details>
      <div id="erros" aria-live="assertive"></div>
      <div class="linha"><button class="pri" type="submit" id="salvar">Salvar</button></div>
    </form>
    ${RECURSOS.simulado ? `<p class="linha"><a href="#simulado">Registrar simulado</a></p>` : ""}`;
  const blocos = $("#blocos", raiz);

  const numerar = () => {
    const todos = $$(".questao", blocos);
    todos.forEach((b, k) => {
      $("h2", b).textContent = todos.length > 1 ? `Questão ${k + 1}` : "Questão";
      b.querySelector("[data-remover]").classList.toggle("oculto", todos.length === 1);
    });
    $("#salvar", raiz).textContent = todos.length > 1 ? `Salvar ${todos.length} questões` : "Salvar";
  };
  const acrescentar = (base = {}) => {
    const i = ++proximo;
    blocos.insertAdjacentHTML("beforeend", blocoDeQuestao(i, app, base));
    const bloco = blocos.lastElementChild;
    atualizarBloco(app, bloco);
    numerar();
    return bloco;
  };
  const primeiro = acrescentar({ disciplinaId: rota.q.get("d") || preferida, assuntoId: rota.q.get("a") || "" });
  const alvoInicial = noBloco(primeiro, noBloco(primeiro, "disc").value ? "ponto" : "disc");
  alvoInicial.dataset.foco = "";

  $("#mais-questao", raiz).addEventListener("click", () => {
    const ultimo = blocos.lastElementChild;
    const ass = ultimo && noBloco(ultimo, "ass") ? noBloco(ultimo, "ass").value : "";
    const bloco = acrescentar({ disciplinaId: ultimo ? noBloco(ultimo, "disc").value : "", assuntoId: ass === "__novo" ? "" : ass });
    noBloco(bloco, noBloco(bloco, "disc").value ? "ponto" : "disc").focus();
  });
  blocos.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-remover]");
    if (!b || $$(".questao", blocos).length === 1) return;
    const bloco = b.closest(".questao");
    const vizinho = bloco.previousElementSibling || bloco.nextElementSibling;
    bloco.remove();
    numerar();
    noBloco(vizinho, "ponto").focus();
  });
  blocos.addEventListener("change", (ev) => {
    const bloco = ev.target.closest(".questao");
    if (!bloco) return;
    if (ev.target.dataset.c === "disc" && noBloco(bloco, "ass")) noBloco(bloco, "ass").innerHTML = opcoesDeAssunto(cat, ev.target.value, "", { opcional: !RECURSOS.assuntoObrigatorio });
    atualizarBloco(app, bloco);
    if (ev.target.dataset.c === "ass" && ev.target.value === "__novo") noBloco(bloco, "novo").focus();
  });
  blocos.addEventListener("input", (ev) => {
    if (ev.target.dataset.c === "ponto") atualizarBloco(app, ev.target.closest(".questao"));
  });

  $("#form", raiz).addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const data = $("#f-data", raiz).value;
    const todos = $$(".questao", blocos);
    const lidos = [];
    let primeiroComErro = null;
    for (const bloco of todos) {
      const msgs = [];
      const nome = noBloco(bloco, "ponto").value.trim();
      const achado = app.nucleo.acharPontoPorNome(app.caderno.diario, nome);
      const cod = leituraDoBloco(app, bloco);
      const dados = {
        data, pontoId: achado ? achado.id : nome ? "ponto-novo" : "",
        marquei: marcado(bloco, "marquei"), gabarito: marcado(bloco, "gabarito"), certeza: marcado(bloco, "certeza") || undefined,
        causa: cod && cod !== "ac" ? marcado(bloco, "causa") : "", mudanca: cod && cod !== "ac" ? noBloco(bloco, "mudanca").value.trim() : "",
        referencia: noBloco(bloco, "texto").value.trim(),
        origem: "estudo",
      };
      for (const p of app.nucleo.validarNovaTentativa(app.nucleo.novaTentativa(dados, { id: "x", agora: 0 }))) msgs.push(ERROS_DA_QUESTAO[p.campo] || "Confira os campos.");
      if (nome && !achado) {
        const ass = noBloco(bloco, "ass") ? noBloco(bloco, "ass").value : "";
        if (!noBloco(bloco, "disc").value) msgs.push("Escolha a disciplina.");
        else if ((RECURSOS.assuntoObrigatorio && !ass) || (ass === "__novo" && !noBloco(bloco, "novo").value.trim())) msgs.push("Escolha o assunto do ponto.");
      }
      noBloco(bloco, "erros").innerHTML = [...new Set(msgs)].map((m) => `<p class="erro">${esc(m)}</p>`).join("");
      if (msgs.length && !primeiroComErro) primeiroComErro = bloco;
      lidos.push({ bloco, nome, dados });
    }
    if (primeiroComErro) {
      primeiroComErro.scrollIntoView({ block: "start" });
      noBloco(primeiroComErro, "ponto").focus({ preventScroll: true });
      return;
    }
    $("#salvar", raiz).disabled = true;
    let guardadas = 0;
    try {
      for (const { bloco, nome, dados } of lidos) {
        // Dois blocos com o mesmo ponto novo criam o ponto uma vez só: o segundo já o encontra pelo nome.
        let ponto = app.nucleo.acharPontoPorNome(app.caderno.diario, nome);
        if (!ponto) {
          const disciplinaId = noBloco(bloco, "disc").value;
          let assuntoId = noBloco(bloco, "ass") ? noBloco(bloco, "ass").value || (await assuntoGeral(app, disciplinaId)) : await assuntoDoPonto(app, disciplinaId, nome);
          if (assuntoId === "__novo") {
            const nomeAss = noBloco(bloco, "novo").value.trim();
            const existentes = app.cat.assuntosDe(disciplinaId);
            const igual = existentes.find((a) => a.nome.trim().toLowerCase() === nomeAss.toLowerCase());
            if (igual) assuntoId = igual.id;
            else {
              const assunto = app.nucleo.novoAssunto({ disciplinaId, nome: nomeAss, ordem: existentes.reduce((m, a) => Math.max(m, a.ordem || 0), 0) + 1 }, { id: novoId(), agora: Date.now() });
              await app.caderno.registrar("assuntos", assunto);
              assuntoId = assunto.id;
            }
          }
          ponto = app.nucleo.novoPonto({ assuntoId, nome }, { id: novoId(), agora: Date.now() });
          await app.caderno.registrar("pontos", ponto);
        }
        const t = app.nucleo.novaTentativa({ ...dados, pontoId: ponto.id }, { id: novoId(), agora: Date.now() });
        await app.guardar(() => app.caderno.registrar("tentativas", t));
        guardadas++;
      }
      await app.removerExemplo();
      app.salvarPref("disciplina", noBloco(todos[todos.length - 1], "disc").value);
    } catch (e) {
      console.error(e);
      $("#salvar", raiz).disabled = false;
      mostrarErros(raiz, [guardadas ? `${plural(guardadas, "questão foi guardada", "questões foram guardadas")}, mas a seguinte não. Confira os campos.` : "Não consegui guardar. Confira os campos."]);
      for (const { bloco } of lidos.slice(0, guardadas)) bloco.remove();
      numerar();
      return;
    }
    app.dizer(guardadas === 1 ? "Questão registrada." : `${guardadas} questões registradas.`);
    app.ir("#registrar");
  });
}

/* ---------- Telas que usam o formulário de uma questão ---------- */

function telaQuestao(raiz, rota, app) {
  const simulado = rota.q.get("simulado") ? app.caderno.diario.simulados.find((s) => s.id === rota.q.get("simulado") && !s.apagadoEm) : null;
  montarQuestao(raiz, app, {
    titulo: simulado ? "Erro do simulado" : "Uma questão",
    origem: simulado ? "simulado" : "estudo",
    simuladoId: simulado ? simulado.id : null,
    dataFixa: simulado ? simulado.data : null,
    rodape: simulado ? `<p><a href="#hoje">Terminei</a></p>` : "",
    depois: (t, antes) => {
      app.dizer("Questão registrada. " + fraseDaSituacao(app, t.pontoId, antes));
      app.ir(simulado ? "#questao?simulado=" + encodeURIComponent(simulado.id) : "#questao");
    },
  });
}

const assuntoPorSessao = new Map(); // o assunto escolhido na última questão detalhada de cada sessão

function telaDetalhar(raiz, rota, app) {
  const sessao = app.caderno.diario.sessoes.find((s) => s.id === rota.args[0] && !s.apagadoEm);
  if (!sessao) {
    raiz.innerHTML = `<h1 tabindex="-1">Sessão não encontrada</h1><p><a href="#hoje">Voltar</a></p>`;
    return;
  }
  const r = app.nucleo.resumoSessao(app.caderno.diario, sessao.id);
  const aDetalhar = sessao.total - sessao.acertosCerteza;
  if (!r.incompleta) {
    raiz.innerHTML = `<h1 tabindex="-1">Sessão completa</h1>
      <p>Sessão de ${br(sessao.data)}: ${plural(aDetalhar, "questão detalhada", "questões detalhadas")}.</p>
      ${r.inconsistente ? `<p class="aviso alerta">Há mais questões detalhadas do que a sessão comporta. <a href="#sessao?editar=${encodeURIComponent(sessao.id)}">Corrigir a sessão</a></p>` : ""}
      <div class="linha"><a class="botao pri" href="#hoje">Hoje</a><a class="botao" href="#registrar">Registrar questões</a></div>`;
    return;
  }
  montarQuestao(raiz, app, {
    titulo: "Detalhar a sessão",
    intro: `<p class="aviso" id="faltam"><span><b>${r.faltamDetalhar === 1 ? "Falta 1 questão" : `Faltam ${r.faltamDetalhar} questões`} de ${aDetalhar}.</b> Sessão de ${brCurta(sessao.data)}, ${esc(app.cat.nomeDaDisciplina(sessao.disciplinaId))}.</span></p>`,
    sessao,
    assuntoId: assuntoPorSessao.get(sessao.id),
    origem: "estudo",
    rotuloSalvar: r.faltamDetalhar === 1 ? "Salvar e terminar" : "Salvar e próxima",
    rodape: `<p><a href="#hoje">Terminar depois</a></p>`,
    depois: (t) => {
      const ponto = app.cat.ponto(t.pontoId);
      if (ponto) assuntoPorSessao.set(sessao.id, ponto.assuntoId);
      const depois = app.nucleo.resumoSessao(app.caderno.diario, sessao.id);
      if (depois.incompleta) {
        app.dizer(`Questão guardada. ${depois.faltamDetalhar === 1 ? "Falta 1" : "Faltam " + depois.faltamDetalhar}.`);
        app.ir(link("detalhar", sessao.id));
      } else {
        app.dizer("Sessão completa.");
        app.ir("#hoje");
      }
    },
  });
}

function anotacoesDoPonto(app, pontoId) {
  const notas = app.cat.tentativasDoPonto(pontoId).filter((t) => t.mudanca && t.mudanca.trim()).reverse();
  return notas.length
    ? `<details><summary>Minhas anotações</summary><ul>${notas.map((t) => `<li><span class="data">${brCurta(t.data)}</span> ${esc(t.mudanca)}</li>`).join("")}</ul></details>`
    : "";
}

function telaRevisar(raiz, rota, app) {
  const ponto = app.cat.ponto(rota.args[0]);
  const p = ponto && app.calc.pontos.find((x) => x.pontoId === ponto.id);
  if (!ponto || ponto.apagadoEm || !p) {
    raiz.innerHTML = `<h1 tabindex="-1">Ponto não encontrado</h1><p><a href="#hoje">Voltar</a></p>`;
    return;
  }
  montarQuestao(raiz, app, {
    titulo: "Revisão",
    intro: `<div class="cartao"><div class="topo"><b>${esc(ponto.nome)}</b>${pill(p.situacao, SITUACOES[p.situacao])}</div></div>
      ${anotacoesDoPonto(app, ponto.id)}`,
    ponto,
    origem: "revisao",
    rotuloSalvar: "Salvar",
    cancelar: "#hoje",
    depois: (t, antes) => {
      app.dizer("Revisão registrada. " + fraseDaSituacao(app, ponto.id, antes));
      const agora = app.calc.pontos.find((x) => x.pontoId === ponto.id);
      app.ir(agora && agora.situacao === "tratar" ? link("tratar", ponto.id) : "#hoje");
    },
  });
}

function telaEditar(raiz, rota, app) {
  const t = app.caderno.diario.tentativas.find((x) => x.id === rota.args[0] && !x.apagadoEm);
  const ponto = t && app.cat.ponto(t.pontoId);
  if (!t || !ponto) {
    raiz.innerHTML = `<h1 tabindex="-1">Registro não encontrado</h1><p><a href="#pontos">Voltar</a></p>`;
    return;
  }
  montarQuestao(raiz, app, {
    titulo: "Corrigir registro",
    tentativa: t,
    origem: t.origem,
    rotuloSalvar: "Salvar",
    cancelar: link("ponto", ponto.id),
    depois: (nova) => {
      app.dizer("Registro corrigido.");
      app.ir(link("ponto", nova.pontoId));
    },
  });
  $("#mais-campos", raiz).open = true;
}

function telaTratar(raiz, rota, app) {
  const p = app.calc.pontos.find((x) => x.pontoId === rota.args[0]);
  const t = p && app.caderno.diario.tentativas.find((x) => x.id === p.ultimaTentativaId);
  if (!p || !t) {
    raiz.innerHTML = `<h1 tabindex="-1">Ponto não encontrado</h1><p><a href="#hoje">Voltar</a></p>`;
    return;
  }
  const cod = app.nucleo.leitura(t);
  raiz.innerHTML = `<div class="pilha"><h1 tabindex="-1">Tratar o erro</h1>
      <div class="cartao"><div class="topo"><b>${esc(p.nome)}</b>${pill(cod, LEITURAS[cod])}</div></div></div>
    <form id="form" class="pilha" novalidate>
      ${blocoDaCausa(t.causa, t.mudanca)}
      <div id="erros" aria-live="assertive"></div>
      <div class="linha"><button class="pri" type="submit" id="salvar">Salvar</button><a href="#hoje">Cancelar</a></div>
    </form>`;
  $("#bloco-erro", raiz).classList.remove("oculto");
  ligarCausa(raiz);
  const form = $("#form", raiz);
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const causa = valorDe(form, "causa");
    const mudanca = $("#f-mudanca", raiz).value.trim();
    if (!causa) return mostrarErros(raiz, [ERROS_DA_QUESTAO.causa]);
    if (!mudanca) return mostrarErros(raiz, ["Escreva a mudança no material."], "#f-mudanca");
    $("#salvar", raiz).disabled = true;
    await app.guardar(() => app.caderno.atualizar("tentativas", t.id, { causa, mudanca }));
    app.dizer("Anotado. " + fraseDaSituacao(app, p.pontoId));
    app.ir("#hoje");
  });
}

/* ---------- Simulado ---------- */

// Questões, acertos e brancos de uma disciplina do simulado, e os erros que sobram. Devolve null quando os acertos estão em branco.
function contaDoSimulado(lin) {
  const v = (c) => inteiro($(`[data-c="${c}"]`, lin).value);
  const acertos = v("acertos");
  if (!Number.isInteger(acertos)) return null;
  const brancos = Number.isInteger(v("brancos")) ? v("brancos") : 0;
  const total = Number.isInteger(v("total")) ? v("total") : acertos + brancos;
  return { total, acertos, brancos, erros: total - acertos - brancos };
}

function telaSimulado(raiz, rota, app) {
  const cat = app.cat;
  raiz.innerHTML = `
    <div class="pilha"><h1 tabindex="-1">Simulado</h1></div>
    <form id="form" class="pilha" novalidate autocomplete="off">
      <div class="campo"><label for="f-nome">Nome (opcional)</label><input type="text" id="f-nome"></div>
      <div class="campo"><label for="f-data">Dia</label><input type="date" id="f-data" value="${app.hoje}" max="${app.hoje}"></div>
      <div class="dupla">
        <div class="campo"><label for="f-usado">Minutos usados</label><input type="number" inputmode="numeric" min="0" id="f-usado"></div>
        <div class="campo"><label for="f-limite">Limite em minutos</label><input type="number" inputmode="numeric" min="0" id="f-limite"></div>
      </div>
      <div class="pilha" id="linhas">${cat.disciplinas.map((x, i) => `<fieldset class="sim-disc" data-disc="${esc(x.id)}" aria-labelledby="s-nome-${i}">
        <h2 id="s-nome-${i}" class="sim-nome">${esc(x.nome)}</h2>
        <div class="sim-campos">
          <div class="campo"><label for="s-total-${i}">Questões</label><input type="number" inputmode="numeric" min="0" data-c="total" id="s-total-${i}" value="${Number.isInteger(x.questoesNaProva) ? x.questoesNaProva : ""}"></div>
          <div class="campo"><label for="s-acertos-${i}">Acertos</label><input type="number" inputmode="numeric" min="0" data-c="acertos" id="s-acertos-${i}"></div>
          <div class="campo"><label for="s-brancos-${i}">Em branco</label><input type="number" inputmode="numeric" min="0" data-c="brancos" id="s-brancos-${i}" placeholder="0"></div>
        </div>
        <p data-c="resultado" aria-live="polite"></p>
      </fieldset>`).join("")}</div>
      <div id="erros" aria-live="assertive"></div>
      <div class="linha"><button class="pri" type="submit" id="salvar">Salvar</button></div>
    </form>`;
  // Os erros saem da conta: questões menos acertos menos brancos. A disciplina sem acertos preenchidos fica de fora.
  $("#linhas", raiz).addEventListener("input", (ev) => {
    const lin = ev.target.closest(".sim-disc");
    const c = contaDoSimulado(lin);
    $('[data-c="resultado"]', lin).innerHTML = !c ? "" : c.erros < 0 ? `<span class="erro">Acertos e brancos passam do total.</span>` : pill(c.erros ? "ec" : "ac", c.erros === 1 ? "1 erro" : `${c.erros} erros`);
  });
  $("#form", raiz).addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const linhas = [];
    const mensagens = [];
    for (const lin of $$("#linhas .sim-disc", raiz)) {
      const c = contaDoSimulado(lin);
      if (!c) continue;
      linhas.push({ disciplinaId: lin.dataset.disc, total: c.total, acertos: c.acertos, erros: Math.max(c.erros, 0), brancos: c.brancos });
    }
    if (!linhas.length) mensagens.push("Preencha os acertos de pelo menos uma disciplina.");
    const num = (id) => { const x = inteiro($(id, raiz).value); return Number.isFinite(x) ? x : null; };
    const sim = app.nucleo.novoSimulado({ data: $("#f-data", raiz).value, nome: $("#f-nome", raiz).value.trim(), concursoId: app.caderno.concursoAtivo, tempoUsadoMinutos: num("#f-usado"), tempoLimiteMinutos: num("#f-limite"), disciplinas: linhas }, { id: novoId(), agora: Date.now() });
    for (const p of app.nucleo.validarNovoSimulado(sim)) {
      if (p.campo === "data") mensagens.push("Informe o dia.");
      else if (p.motivo === "nao-fecha") mensagens.push(`Em ${cat.nomeDaDisciplina(linhas[+p.campo.split(".")[1]].disciplinaId)}, acertos e brancos passam do total.`);
    }
    if (mensagens.length) return mostrarErros(raiz, [...new Set(mensagens)]);
    $("#salvar", raiz).disabled = true;
    await app.guardar(() => app.caderno.registrar("simulados", sim));
    await app.removerExemplo();
    app.dizer("Simulado registrado. Registre os erros que quer tratar.");
    app.ir("#questao?simulado=" + encodeURIComponent(sim.id));
  });
}

export function desenhar(raiz, rota, app) {
  const telas = { registrar: telaQuestoes, sessao: telaSessao, detalhar: telaDetalhar, revisar: telaRevisar, tratar: telaTratar, editar: telaEditar, simulado: telaSimulado };
  // A tela de uma questão só fica para os erros do simulado. Sem simulado, vale a tela de registrar questões.
  if (rota.nome === "questao") (rota.q.get("simulado") ? telaQuestao : telaQuestoes)(raiz, rota, app);
  else telas[rota.nome](raiz, rota, app);
}
