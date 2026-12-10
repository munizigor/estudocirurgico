// Tela "Mais": prova e rotina, edital, cópia entre aparelhos, estado do armazenamento e ajuda.

import { $, esc, pill, plural, novoId, hojeISO, mostrarErros, RECURSOS } from "./base.js";

const TIPOS = [["certoErrado", "Certo ou errado"], ["multipla5", "Múltipla escolha com cinco alternativas"], ["multipla4", "Múltipla escolha com quatro alternativas"]];
// O estado do armazenamento numa etiqueta. A explicação longa fica na tela Como usar e no aviso da tela de hoje.
const ARMAZENAMENTO = {
  protegido: ["ac", "Protegido"],
  comum: ["acomp", "Pode ser apagado se ficar sem uso"],
  indisponivel: ["ec", "Não está sendo guardado"],
};

function textoDoLembrete(l) {
  if (!l.atrasada) return l.diasDesdeCopia === null ? "Nada para copiar ainda." : `Última cópia há ${plural(l.diasDesdeCopia, "dia", "dias")}, ${plural(l.registrosNovos, "registro novo", "registros novos")} desde então.`;
  if (l.motivo === "nunca") return "O diário ainda não tem cópia.";
  if (l.motivo === "dias") return `A última cópia tem ${plural(l.diasDesdeCopia, "dia", "dias")}.`;
  return `${plural(l.registrosNovos, "registro novo", "registros novos")} desde a última cópia.`;
}

function telaMenu(raiz, rota, app) {
  const aClassificar = app.calc.aClassificar.filter((p) => !(app.cat.ponto(p.pontoId) || {}).exemplo).length;
  raiz.innerHTML = `<div class="pilha"><h1 tabindex="-1">Mais</h1></div>
    <nav class="menu" aria-label="Ajustes">
      <a href="#mais/copia"><b>Cópia entre aparelhos</b></a>
      <a href="#mais/concurso"><b>Prova e rotina</b></a>
      ${RECURSOS.edital ? `<a href="#mais/edital"><b>Edital</b></a>` : ""}
      ${aClassificar ? `<a href="#classificar"><b>Classificar pontos antigos (${aClassificar})</b></a>` : ""}
      ${RECURSOS.retaFinal ? `<a href="#retafinal"><b>Revisão geral</b></a>` : ""}
      <a href="#hoje" id="ver-tour"><b>Ver o tour</b></a>
      <a href="#mais/ajuda"><b>Como usar</b></a>
    </nav>
    ${app.abertoInstalado() ? "" : `<section class="bloco" id="s-instalar"><h2>Instalar o caderno</h2>${blocoDeInstalar(app)}</section>`}
    <section class="bloco" id="s-lembrete"><h2>${app.temDespertar() ? "Lembrete do dia" : "Número no ícone"}</h2>${blocoDoLembrete(app)}</section>
    <section class="bloco"><h2>Armazenamento</h2>
      <div class="linha" id="estado-armazenamento">${app.semBanco && app.caderno.armazenamento !== "indisponivel" ? pill("acomp", "Guardado só em parte") : pill(...ARMAZENAMENTO[app.caderno.armazenamento])}<a href="#mais/copia">Guardar cópia</a></div>
      <p><a href="../">Página do curso</a></p>
    </section>`;

  $("#ver-tour", raiz).addEventListener("click", () => app.salvarPref("tourVisto", false));
  ligarLembrete(raiz, app);
  const instalar = $("#instalar", raiz);
  if (instalar) instalar.addEventListener("click", async () => {
    const r = await app.instalar();
    app.dizer(r === "instalado" ? "Caderno instalado. Abra pelo ícone na tela inicial." : r === "recusado" ? "Instalação cancelada." : "O navegador não ofereceu a instalação agora.");
    app.ir("#mais");
  });
}

function blocoDeInstalar(app) {
  if (app.prefs.instalouEm) return `<p>O caderno já está instalado neste aparelho. Abra pelo ícone na tela inicial.</p>`;
  if (app.podeInstalarDireto()) {
    return `<p>Com o caderno instalado, ele ganha um ícone na tela inicial, abre sem a barra do navegador, mostra no ícone os itens de hoje e o diário fica mais protegido.</p>
      <div class="linha"><button type="button" class="pri" id="instalar">Instalar</button></div>`;
  }
  if (app.ehIphone()) {
    return `<p>No Safari, toque em Compartilhar e depois em Adicionar à Tela de Início. Sem isso, o iPhone pode apagar o diário depois de sete dias sem uso.</p>
      <p>O caderno da Tela de Início não vê o que ficou no Safari. Antes de adicionar, <a href="#mais/copia">guarde uma cópia</a>, e depois traga essa cópia no caderno novo.</p>`;
  }
  return `<p>Para instalar, use a opção Instalar app, ou Adicionar à tela inicial, no menu do navegador. Se ela não aparecer, o caderno talvez já esteja instalado, ou este navegador não oferece a instalação. O Chrome e o Edge oferecem.</p>`;
}

// O lembrete na tela Mais: um botão para pedir a autorização, ou um interruptor depois dela.
function blocoDoLembrete(app) {
  const permissao = app.permissaoDeNotificar();
  if (!app.abertoInstalado() || permissao === "indisponivel") {
    return `<p>Funciona com o caderno instalado como app, aberto pelo ícone na tela inicial.</p>`;
  }
  if (permissao === "denied") {
    return `<p>As notificações do caderno estão bloqueadas. Para ativar, libere nas configurações do aparelho e volte aqui.</p>`;
  }
  if (permissao === "default") {
    return `<p>${app.temDespertar() ? "O caderno avisa nos dias com revisão, no máximo uma vez por dia, entre 8h e 22h, e só se você ainda não o abriu naquele dia." : "O ícone mostra quantos itens há para hoje. Para isso, o aparelho pede a sua autorização de notificações."}</p>
      <div class="linha"><button type="button" class="pri" id="ativar-lembrete">${app.temDespertar() ? "Ativar lembrete" : "Mostrar o número"}</button></div>`;
  }
  if (!app.temDespertar()) return `<p>O ícone mostra quantos itens há para hoje.</p>`;
  return `<label class="caixa-marcar"><input type="checkbox" id="f-lembrete" disabled><span>Avisar nos dias com revisão, entre 8h e 22h, se eu ainda não tiver aberto o caderno.</span></label>
    <p class="apoio">O horário exato é escolhido pelo navegador.</p>`;
}

function ligarLembrete(raiz, app) {
  const botao = $("#ativar-lembrete", raiz);
  if (botao) botao.addEventListener("click", async () => {
    botao.disabled = true;
    const ligado = await app.ativarLembrete();
    app.dizer(ligado ? (app.temDespertar() ? "Lembrete ativado." : "Pronto. O ícone vai mostrar os itens de hoje.")
      : "O aparelho não autorizou as notificações. Dá para mudar isso nas configurações dele.");
    app.ir("#mais");
  });
  const caixa = $("#f-lembrete", raiz);
  if (!caixa) return;
  app.lembreteLigado().then((ligado) => {
    caixa.checked = ligado;
    caixa.disabled = false;
  });
  caixa.addEventListener("change", async () => {
    if (caixa.checked) await app.ativarLembrete();
    else await app.desligarLembrete();
    app.dizer(caixa.checked ? "Lembrete ligado." : "Lembrete desligado.");
  });
}

function telaConcurso(raiz, rota, app) {
  const c = app.cat.concurso;
  const provas = app.caderno.diario.concursos.filter((x) => !x.apagadoEm && !x.provisorio);
  raiz.innerHTML = `<div class="pilha"><h1 tabindex="-1">Prova e rotina</h1></div>
    ${provas.length > 1 ? `<div class="campo"><label for="f-ativa">Prova ativa</label><select id="f-ativa">${provas.map((x) => `<option value="${esc(x.id)}"${x.id === c.id ? " selected" : ""}>${esc(x.nome)}</option>`).join("")}</select></div>` : ""}
    <form id="form" class="pilha" novalidate autocomplete="off">
      <div class="campo"><label for="f-nome">Nome da prova</label><input type="text" id="f-nome" value="${esc(c.nome)}"></div>
      <div class="campo"><label for="f-banca">Banca</label><input type="text" id="f-banca" value="${esc(c.banca)}"></div>
      <div class="campo"><label for="f-prova">Data da prova</label><input type="date" id="f-prova" value="${esc(c.dataProva || "")}"></div>
      <div class="campo"><label for="f-teto">Teto de revisões por dia</label><input type="number" inputmode="numeric" min="0" class="curto" id="f-teto" value="${c.tetoRevisoesDia ?? ""}" placeholder="15"></div>
      <div class="campo"><label for="f-meta">Meta de questões por dia (opcional)</label><input type="number" inputmode="numeric" min="0" class="curto" id="f-meta" value="${c.metaQuestoesDia ?? ""}"></div>
      <div class="campo"><label for="f-tipo">Tipo de questão</label><select id="f-tipo">${TIPOS.map(([v, t]) => `<option value="${v}"${v === c.tipoQuestao ? " selected" : ""}>${t}</option>`).join("")}</select></div>
      <label class="caixa-marcar"><input type="checkbox" id="f-anula"${c.erradaAnulaCerta ? " checked" : ""}><span>Uma errada anula uma certa.</span></label>
      <div id="erros" aria-live="assertive"></div>
      <div class="linha"><button class="pri" type="submit" id="salvar">Salvar</button><a href="#mais">Voltar</a></div>
    </form>
    <p><a href="#inicio">Acrescentar outra prova</a></p>`;
  const ativa = $("#f-ativa", raiz);
  if (ativa) ativa.addEventListener("change", async () => {
    await app.guardar(() => app.caderno.definirConcursoAtivo(ativa.value));
    app.dizer("Prova ativa trocada.");
    app.ir("#mais/concurso");
  });
  $("#form", raiz).addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const numero = (id) => ($(id, raiz).value.trim() === "" ? null : Number($(id, raiz).value));
    const teto = numero("#f-teto"), meta = numero("#f-meta");
    const mensagens = [];
    if (!$("#f-nome", raiz).value.trim()) mensagens.push("Escreva o nome da prova.");
    if (teto !== null && !(Number.isInteger(teto) && teto >= 0)) mensagens.push("O teto é um número inteiro, a partir de zero.");
    if (meta !== null && !(Number.isFinite(meta) && meta >= 0)) mensagens.push("A meta é um número a partir de zero.");
    if (mensagens.length) return mostrarErros(raiz, mensagens);
    await app.guardar(() => app.caderno.atualizar("concursos", c.id, {
      nome: $("#f-nome", raiz).value.trim(), banca: $("#f-banca", raiz).value.trim(), dataProva: $("#f-prova", raiz).value || null,
      tetoRevisoesDia: teto, metaQuestoesDia: meta, tipoQuestao: $("#f-tipo", raiz).value, erradaAnulaCerta: $("#f-anula", raiz).checked,
    }));
    app.dizer("Salvo.");
    app.ir("#hoje");
  });
}

function telaEdital(raiz, rota, app) {
  const cat = app.cat;
  const aberta = rota.q.get("d");
  raiz.innerHTML = `<div class="pilha"><h1 tabindex="-1">Edital</h1></div>
    ${cat.disciplinas.map((x, i) => {
      const assuntos = cat.assuntosDe(x.id);
      return `<details data-disc="${esc(x.id)}"${x.id === aberta ? " open" : ""}><summary>${esc(x.nome)}</summary><div class="pilha">
        <form class="pilha" data-form="disciplina" novalidate>
          <div class="campo"><label for="e-nome-${i}">Nome</label><input type="text" id="e-nome-${i}" data-c="nome" value="${esc(x.nome)}"></div>
          <div class="dupla">
            <div class="campo"><label for="e-q-${i}">Questões na prova</label><input type="number" inputmode="numeric" min="0" id="e-q-${i}" data-c="questoes" value="${x.questoesNaProva ?? ""}"></div>
            <div class="campo"><label for="e-p-${i}">Peso</label><input type="number" inputmode="decimal" min="0" step="any" id="e-p-${i}" data-c="peso" value="${x.peso ?? ""}"></div>
          </div>
          <div class="linha"><button type="submit">Salvar</button></div>
        </form>
        <h3>${plural(assuntos.length, "assunto", "assuntos")}</h3>
        ${assuntos.length ? `<ul>${assuntos.map((a) => `<li>${esc(cat.nomeDoAssunto(a.id))}</li>`).join("")}</ul>` : ""}
        <form class="pilha" data-form="assunto" novalidate>
          <div class="campo"><label for="e-a-${i}">Novo assunto</label><input type="text" id="e-a-${i}" data-c="assunto" autocomplete="off"></div>
          <div class="linha"><button type="submit">Acrescentar</button></div>
        </form></div></details>`;
    }).join("")}
    <form id="form-disciplina" class="pilha" novalidate>
      <div class="campo"><label for="f-nova">Nova disciplina</label><input type="text" id="f-nova" autocomplete="off"></div>
      <div class="linha"><button type="submit">Acrescentar</button><a href="#mais">Voltar</a></div>
    </form>
    <div id="erros" aria-live="assertive"></div>`;
  raiz.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const form = ev.target;
    const caixa = form.closest("details[data-disc]");
    const disciplinaId = caixa ? caixa.dataset.disc : null;
    const agora = Date.now();
    if (form.id === "form-disciplina") {
      const nome = $("#f-nova", raiz).value.trim();
      if (!nome) return mostrarErros(raiz, ["Escreva o nome da disciplina."], "#f-nova");
      const nova = app.nucleo.novaDisciplina({ concursoId: cat.concurso.id, nome }, { id: novoId(), agora });
      await app.guardar(() => app.caderno.registrar("disciplinas", nova));
      app.dizer("Disciplina acrescentada.");
      app.ir("#mais/edital?d=" + encodeURIComponent(nova.id));
    } else if (form.dataset.form === "disciplina") {
      const v = (c) => $(`[data-c="${c}"]`, form).value.trim();
      if (!v("nome")) return mostrarErros(raiz, ["Escreva o nome da disciplina."]);
      const n = (c) => (v(c) === "" || !(Number(v(c)) > 0) ? null : Number(v(c)));
      await app.guardar(() => app.caderno.atualizar("disciplinas", disciplinaId, { nome: v("nome"), questoesNaProva: n("questoes"), peso: n("peso") ?? 1 }));
      app.dizer("Salvo.");
      app.ir("#mais/edital?d=" + encodeURIComponent(disciplinaId));
    } else if (form.dataset.form === "assunto") {
      const nome = $('[data-c="assunto"]', form).value.trim();
      if (!nome) return mostrarErros(raiz, ["Escreva o nome do assunto."]);
      const existentes = cat.assuntosDe(disciplinaId);
      await app.guardar(() => app.caderno.registrar("assuntos", app.nucleo.novoAssunto({ disciplinaId, nome, ordem: existentes.reduce((m, a) => Math.max(m, a.ordem || 0), 0) + 1 }, { id: novoId(), agora })));
      app.dizer("Assunto acrescentado.");
      app.ir("#mais/edital?d=" + encodeURIComponent(disciplinaId));
    }
  });
}

const RECUSAS = {
  ilegivel: "Isso não é uma cópia do diário, ou veio cortada. Nada mudou.",
  formato: "Nenhum registro nessa cópia. Nada mudou.",
  "sem-registros": "Nenhum registro nessa cópia. Nada mudou.",
  "versao-nova": "Cópia de uma versão mais nova do caderno. Recarregue a página e tente de novo.",
  incompleta: "Cópia incompleta. Nada mudou.",
};

function telaCopia(raiz, rota, app) {
  const c = app.caderno;
  const nomeDoArquivo = () => "estudo-cirurgico-" + hojeISO() + ".json";
  const arquivo = () => new File([c.texto()], nomeDoArquivo(), { type: "application/json" });
  let podeEnviar = false;
  try {
    podeEnviar = !!navigator.canShare && navigator.canShare({ files: [new File(["{}"], "copia.json", { type: "application/json" })] });
  } catch (e) { /* sem compartilhamento de arquivo */ }
  let dentroDeQuadro = true;
  try {
    dentroDeQuadro = window.self !== window.top;
  } catch (e) { /* fica como dentro de quadro */ }

  raiz.innerHTML = `<div class="pilha"><h1 tabindex="-1">Cópia do diário</h1>
      <p id="estado-copia" class="aviso">${textoDoLembrete(c.lembreteDeCopia())}</p></div>
    <section class="bloco"><h2>Enviar deste aparelho</h2>
      <div class="linha">
        ${podeEnviar ? `<button type="button" class="pri" id="enviar">Enviar a cópia</button>` : ""}
        ${dentroDeQuadro ? "" : `<button type="button" class="${podeEnviar ? "" : "pri"}" id="baixar">Baixar o arquivo</button>`}
        <button type="button" id="copiar">Copiar como texto</button>
      </div>
      <p id="msg-exp" aria-live="polite"></p>
      <details id="ver-texto"><summary>Ver o texto da cópia</summary><div class="campo"><label for="exp">Diário em texto</label><textarea id="exp" class="mono" readonly></textarea></div></details>
    </section>
    <section class="bloco"><h2>Trazer para este aparelho</h2>
      <div class="campo"><label for="imp-arq">Arquivo da cópia</label><input type="file" id="imp-arq" accept=".json,application/json,text/plain"></div>
      <details><summary>Colar o texto da cópia</summary><div class="pilha">
        <div class="campo"><label for="imp">Texto da cópia</label><textarea id="imp" class="mono"></textarea></div>
        <div class="linha"><button type="button" id="importar">Trazer</button></div></div></details>
      <p id="msg-imp" aria-live="polite"></p>
      <div class="linha"><button type="button" id="desfazer" class="oculto">Desfazer a última importação</button></div>
    </section>
    <p><a href="#mais">Voltar</a></p>`;

  const feita = async (texto) => {
    await app.marcarCopia();
    $("#msg-exp", raiz).textContent = texto;
    $("#estado-copia", raiz).textContent = textoDoLembrete(c.lembreteDeCopia());
  };
  const semRegistros = () => {
    if (c.lembreteDeCopia().diasDesdeCopia === null && !c.lembreteDeCopia().atrasada) {
      $("#msg-exp", raiz).textContent = "Nada para copiar ainda.";
      return true;
    }
    return false;
  };
  if (podeEnviar) $("#enviar", raiz).addEventListener("click", async () => {
    if (semRegistros()) return;
    try {
      await navigator.share({ files: [arquivo()], title: "Cópia do diário do Estudo Cirúrgico" });
      await feita("Cópia enviada. No outro aparelho, traga o arquivo por esta mesma tela.");
    } catch (e) {
      if (e && e.name !== "AbortError") $("#msg-exp", raiz).textContent = "O envio não abriu. Baixe o arquivo ou copie o texto.";
    }
  });
  if (!dentroDeQuadro) $("#baixar", raiz).addEventListener("click", async () => {
    if (semRegistros()) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(arquivo());
    a.download = nomeDoArquivo();
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    await feita("Arquivo baixado.");
  });
  $("#copiar", raiz).addEventListener("click", async () => {
    if (semRegistros()) return;
    const texto = c.texto();
    $("#exp", raiz).value = texto;
    try {
      await navigator.clipboard.writeText(texto);
      await feita("Texto copiado.");
    } catch (e) {
      $("#ver-texto", raiz).open = true;
      $("#exp", raiz).focus();
      $("#exp", raiz).select();
      $("#msg-exp", raiz).textContent = "O texto está selecionado. Copie pelo menu do aparelho.";
    }
  });
  // O texto da cópia pode ter megabytes, então só é gerado quando o aluno pede para ver.
  $("#ver-texto", raiz).addEventListener("toggle", () => { if ($("#ver-texto", raiz).open) $("#exp", raiz).value = c.texto(); });

  const mostrarDesfazer = () => c.lerMeta("anteriorImportacao").then((m) => { if (raiz.isConnected) $("#desfazer", raiz).classList.toggle("oculto", !m); });
  mostrarDesfazer();
  const trazer = async (texto) => {
    const msg = $("#msg-imp", raiz);
    msg.textContent = "Lendo.";
    const r = await c.importar(texto);
    if (!r.ok) {
      msg.innerHTML = `<span class="erro">${RECUSAS[r.codigo] || "Não consegui ler essa cópia. Nada mudou."}</span>`;
      return;
    }
    const rel = r.relatorio;
    msg.textContent = rel.acrescentados + rel.atualizados + rel.apagados === 0
      ? "Este aparelho já tinha tudo. Nada mudou."
      : `Cópia trazida: ${plural(rel.acrescentados, "item novo", "itens novos")}, ${plural(rel.atualizados, "atualizado", "atualizados")}, ${plural(rel.apagados, "apagado", "apagados")}.`;
    mostrarDesfazer();
  };
  $("#imp-arq", raiz).addEventListener("change", (ev) => {
    const f = ev.target.files[0];
    if (!f) return;
    const leitor = new FileReader();
    leitor.onload = () => trazer(String(leitor.result));
    leitor.readAsText(f);
  });
  $("#importar", raiz).addEventListener("click", () => {
    const t = $("#imp", raiz).value.trim();
    if (!t) {
      $("#msg-imp", raiz).textContent = "Cole o texto ou escolha o arquivo.";
      return;
    }
    trazer(t);
  });
  $("#desfazer", raiz).addEventListener("click", async () => {
    const r = await c.desfazerImportacao();
    $("#msg-imp", raiz).textContent = r ? "Importação desfeita." : "Nada para desfazer.";
    mostrarDesfazer();
  });
}

function telaAjuda(raiz) {
  const passo = (titulo, texto) => `<div class="cartao"><h3>${titulo}</h3><p>${texto}</p></div>`;
  raiz.innerHTML = `<div class="pilha"><h1 tabindex="-1">Como usar</h1>
      <p>O caderno é a ferramenta do método do curso Estudo Cirúrgico. Você continua resolvendo questões onde já resolve, com o seu material. O caderno registra o que aconteceu e mostra o que fazer com cada erro, para ele não voltar na prova.</p></div>
    <section class="bloco"><h2>As seis etapas do método</h2>
      ${passo("1. Exame", "Resolva a questão e marque se respondeu tendo certeza ou com dúvida, antes de conferir o gabarito. Depois, registre em Registrar: a disciplina, o texto da questão, o ponto, o que marcou, a certeza e o gabarito. Use o + para lançar várias de uma vez.")}
      ${passo("2. Diagnóstico", "Quando não acertar tendo certeza, escolha uma de seis causas: não sabia, esqueci, confundi, interpretei mal, pegadinha ou desatenção. O acerto na dúvida também entra, porque na prova ele pode virar erro.")}
      ${passo("3. Tratamento", "Cada causa pede uma ação, e o caderno mostra qual. Escreva o que você mudou no seu material: uma marcação na lei, uma linha no resumo ou um cartão de memória. Enquanto isso não estiver escrito, o ponto fica em Tratar.")}
      ${passo("4. Novo exame", "Em outro dia, resolva uma questão diferente sobre o mesmo ponto e registre a revisão. Se não existir outra questão, responda ao cartão de memória e explique a regra em voz alta, sem olhar.")}
      ${passo("5. Acompanhamento", "O caderno marca a revisão seguinte para um dia, uma semana ou mais, conforme os seus acertos. Um erro leva o ponto de volta ao começo. Dois erros seguidos mandam você rever a teoria antes da próxima questão.")}
      ${passo("6. Alta", "O ponto recebe alta com dois acertos tendo certeza, com pelo menos uma semana entre eles. A alta não é para sempre: ele volta em 30, 60 e 120 dias.")}
    </section>
    <section class="bloco"><h2>O nome do ponto</h2>
      <p>No campo Ponto, você pode escolher um assunto do edital ou escrever um ponto seu. Um ponto mais específico, como "Hífen com prefixos", deixa a revisão mais certeira do que um ponto largo, como "Ortografia".</p>
    </section>
    <section class="bloco"><h2>A rotina de todo dia</h2>
      <p>Abra a tela de hoje antes de fazer questões novas. Comece pelas revisões, que têm um teto por dia. Depois, trate o que ficou sem anotação, volte à teoria onde o caderno pedir e siga para as questões novas.</p>
    </section>
    <section class="bloco"><h2>Quando a prova está perto</h2>
      <p>Com a data da prova marcada em Mais, o caderno faz dois ajustes. Quando faltam 21 dias ou menos, a tela de hoje mostra a revisão geral, com os pontos que você já errou com certeza, os que tiveram o erro de volta e os que ainda não receberam alta. E, quando uma revisão de controle cairia depois da prova, o caderno a traz para antes dela, a cerca de um quinto do tempo que faltava.</p>
    </section>
    <section class="bloco"><h2>A rotina de toda semana</h2>
      <p>Uma vez por semana, abra a tela da semana. Ela mostra três números, com a semana anterior ao lado: o acerto tendo certeza, os erros que voltam e os pontos que receberam alta. Escolha onde pôr mais tempo e guarde uma cópia do diário.</p>
    </section>
    <section class="bloco"><h2>O que o caderno não faz</h2>
      <p>O caderno não é banco de questões, não usa meta de acerto, não estima a sua nota e não compara você com outros candidatos. A comparação é sua com você mesmo, de uma semana para a outra.</p>
    </section>
    <p><a href="#hoje">Ir para Hoje</a></p>`;
}

export function desenhar(raiz, rota, app) {
  const telas = { concurso: telaConcurso, edital: telaEdital, copia: telaCopia, ajuda: telaAjuda };
  (telas[rota.args[0]] || telaMenu)(raiz, rota, app);
}
