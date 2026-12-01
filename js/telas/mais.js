// Tela "Mais": prova e rotina, edital, cópia entre aparelhos, estado do armazenamento e ajuda.

import { $, esc, plural, novoId, hojeISO, mostrarErros } from "./base.js";

const TIPOS = [["certoErrado", "Certo ou errado"], ["multipla5", "Múltipla escolha com cinco alternativas"], ["multipla4", "Múltipla escolha com quatro alternativas"]];
const ARMAZENAMENTO = {
  protegido: "O navegador confirmou que não apaga o diário por conta própria.",
  comum: "O diário está guardado neste navegador, mas ele pode apagar os dados depois de um período sem uso. No iPhone, isso acontece depois de sete dias, e adicionar o caderno à tela inicial reduz o risco. Guarde uma cópia toda semana.",
  indisponivel: "Este navegador não deixou guardar o diário. O que você registrar vale só enquanto esta página estiver aberta.",
};

function textoDoLembrete(l) {
  if (!l.atrasada) return l.diasDesdeCopia === null ? "Ainda não há registros seus para copiar." : `A última cópia foi feita há ${plural(l.diasDesdeCopia, "dia", "dias")}, e você fez ${plural(l.registrosNovos, "registro", "registros")} desde então.`;
  if (l.motivo === "nunca") return "Você ainda não guardou nenhuma cópia do diário.";
  if (l.motivo === "dias") return `Faz ${plural(l.diasDesdeCopia, "dia", "dias")} que você guardou a última cópia.`;
  return `Você fez ${plural(l.registrosNovos, "registro", "registros")} desde a última cópia.`;
}

function telaMenu(raiz, rota, app) {
  const l = app.caderno.lembreteDeCopia();
  const aClassificar = app.calc.aClassificar.filter((p) => !(app.cat.ponto(p.pontoId) || {}).exemplo).length;
  raiz.innerHTML = `<div class="pilha"><h1 tabindex="-1">Ajuste o caderno e cuide do seu diário</h1></div>
    <nav class="menu" aria-label="Ajustes">
      <a href="#mais/copia"><b>Cópia entre aparelhos</b><span class="apoio">${textoDoLembrete(l)}</span></a>
      <a href="#mais/concurso"><b>Prova e rotina</b><span class="apoio">Data da prova, teto de revisões por dia e meta de questões.</span></a>
      <a href="#mais/edital"><b>Edital</b><span class="apoio">Disciplinas, assuntos, número de questões e peso.</span></a>
      ${aClassificar ? `<a href="#classificar"><b>Classificar os pontos antigos</b><span class="apoio">${aClassificar === 1 ? "Falta 1 ponto" : `Faltam ${aClassificar} pontos`} sem disciplina e assunto.</span></a>` : ""}
      <a href="#retafinal"><b>Revisão geral antes da prova</b><span class="apoio">Os pontos que já deram trabalho, com as suas anotações.</span></a>
      <a href="#mais/ajuda"><b>Como usar o caderno</b><span class="apoio">As seis etapas do método e a rotina da semana.</span></a>
    </nav>
    <section class="bloco"><h2>Onde o diário fica guardado</h2>
      <p id="estado-armazenamento">${app.semBanco && app.caderno.armazenamento !== "indisponivel" ? "Este navegador guarda só as questões registradas uma a uma. As sessões, os simulados e a prova escolhida se perdem ao fechar a página." : ARMAZENAMENTO[app.caderno.armazenamento]}</p>
      <p class="apoio">O diário fica só neste aparelho, sem conta e sem servidor. Nenhum dado seu sai daqui. <span id="espaco"></span></p>
      <p class="apoio"><a href="../">Ir para a página do curso Estudo Cirúrgico</a></p>
    </section>`;
  app.caderno.espaco().then((e) => {
    if (e && e.usado != null && raiz.isConnected) $("#espaco", raiz).textContent = `O site ocupa ${(e.usado / 1048576).toFixed(1).replace(".", ",")} MB neste navegador.`;
  });
}

function telaConcurso(raiz, rota, app) {
  const c = app.cat.concurso;
  const provas = app.caderno.diario.concursos.filter((x) => !x.apagadoEm && !x.provisorio);
  raiz.innerHTML = `<div class="pilha"><h1 tabindex="-1">Ajuste a prova e a sua rotina</h1></div>
    ${provas.length > 1 ? `<div class="campo"><label for="f-ativa">Em qual prova você está estudando?</label><select id="f-ativa">${provas.map((x) => `<option value="${esc(x.id)}"${x.id === c.id ? " selected" : ""}>${esc(x.nome)}</option>`).join("")}</select></div>` : ""}
    <form id="form" class="pilha" novalidate autocomplete="off">
      <div class="campo"><label for="f-nome">Nome da prova</label><input type="text" id="f-nome" value="${esc(c.nome)}"></div>
      <div class="campo"><label for="f-banca">Banca</label><input type="text" id="f-banca" value="${esc(c.banca)}"></div>
      <div class="campo"><label for="f-prova">Quando é a prova?</label><input type="date" id="f-prova" value="${esc(c.dataProva || "")}">
        <p class="apoio">A revisão geral abre sozinha 21 dias antes da prova. Sem data, você a abre pela tela Mais.</p></div>
      <div class="campo"><label for="f-teto">Quantas revisões com questão cabem no seu dia?</label><input type="number" inputmode="numeric" min="0" class="curto" id="f-teto" value="${c.tetoRevisoesDia ?? ""}" placeholder="15">
        <p class="apoio">A lista de revisão do dia nunca passa deste teto. Em branco, vale 15.</p></div>
      <div class="campo"><label for="f-meta">Quantas questões você quer responder por dia? (opcional)</label><input type="number" inputmode="numeric" min="0" class="curto" id="f-meta" value="${c.metaQuestoesDia ?? ""}">
        <p class="apoio">A meta conta questões respondidas, e nunca acertos.</p></div>
      <div class="campo"><label for="f-tipo">Como são as questões?</label><select id="f-tipo">${TIPOS.map(([v, t]) => `<option value="${v}"${v === c.tipoQuestao ? " selected" : ""}>${t}</option>`).join("")}</select></div>
      <label class="caixa-marcar"><input type="checkbox" id="f-anula"${c.erradaAnulaCerta ? " checked" : ""}><span>Nesta prova, uma questão errada anula uma certa.</span></label>
      <div id="erros" aria-live="assertive"></div>
      <div class="linha"><button class="pri" type="submit" id="salvar">Salvar</button><a href="#mais">Voltar</a></div>
    </form>
    <p><a href="#inicio">Acrescentar outra prova ao caderno</a></p>`;
  const ativa = $("#f-ativa", raiz);
  if (ativa) ativa.addEventListener("change", async () => {
    await app.guardar(() => app.caderno.definirConcursoAtivo(ativa.value));
    app.dizer("A prova ativa foi trocada.");
    app.ir("#mais/concurso");
  });
  $("#form", raiz).addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const numero = (id) => ($(id, raiz).value.trim() === "" ? null : Number($(id, raiz).value));
    const teto = numero("#f-teto"), meta = numero("#f-meta");
    const mensagens = [];
    if (!$("#f-nome", raiz).value.trim()) mensagens.push("Escreva o nome da prova.");
    if (teto !== null && !(Number.isInteger(teto) && teto >= 0)) mensagens.push("O teto de revisões é um número inteiro, a partir de zero.");
    if (meta !== null && !(Number.isFinite(meta) && meta >= 0)) mensagens.push("A meta de questões é um número a partir de zero.");
    if (mensagens.length) return mostrarErros(raiz, mensagens);
    await app.guardar(() => app.caderno.atualizar("concursos", c.id, {
      nome: $("#f-nome", raiz).value.trim(), banca: $("#f-banca", raiz).value.trim(), dataProva: $("#f-prova", raiz).value || null,
      tetoRevisoesDia: teto, metaQuestoesDia: meta, tipoQuestao: $("#f-tipo", raiz).value, erradaAnulaCerta: $("#f-anula", raiz).checked,
    }));
    app.dizer("As mudanças foram guardadas.");
    app.ir("#hoje");
  });
}

function telaEdital(raiz, rota, app) {
  const cat = app.cat;
  const aberta = rota.q.get("d");
  raiz.innerHTML = `<div class="pilha"><h1 tabindex="-1">Confira o edital da sua prova</h1>
      <p class="apoio">O número de questões e o peso de cada disciplina definem quanto ela pesa nas listas e na leitura da semana. Em branco, valem 1.</p></div>
    ${cat.disciplinas.map((x, i) => {
      const assuntos = cat.assuntosDe(x.id);
      return `<details data-disc="${esc(x.id)}"${x.id === aberta ? " open" : ""}><summary>${esc(x.nome)}</summary><div class="pilha">
        <form class="pilha" data-form="disciplina" novalidate>
          <div class="campo"><label for="e-nome-${i}">Nome da disciplina</label><input type="text" id="e-nome-${i}" data-c="nome" value="${esc(x.nome)}"></div>
          <div class="dupla">
            <div class="campo"><label for="e-q-${i}">Questões na prova</label><input type="number" inputmode="numeric" min="0" id="e-q-${i}" data-c="questoes" value="${x.questoesNaProva ?? ""}"></div>
            <div class="campo"><label for="e-p-${i}">Peso</label><input type="number" inputmode="decimal" min="0" step="any" id="e-p-${i}" data-c="peso" value="${x.peso ?? ""}"></div>
          </div>
          <div class="linha"><button type="submit">Salvar a disciplina</button></div>
        </form>
        <h3>${plural(assuntos.length, "assunto", "assuntos")}</h3>
        ${assuntos.length ? `<ul>${assuntos.map((a) => `<li>${esc(cat.nomeDoAssunto(a.id))}</li>`).join("")}</ul>` : ""}
        <form class="pilha" data-form="assunto" novalidate>
          <div class="campo"><label for="e-a-${i}">Acrescentar um assunto</label><input type="text" id="e-a-${i}" data-c="assunto" autocomplete="off"></div>
          <div class="linha"><button type="submit">Acrescentar o assunto</button></div>
        </form></div></details>`;
    }).join("")}
    <form id="form-disciplina" class="pilha" novalidate>
      <div class="campo"><label for="f-nova">Acrescentar uma disciplina</label><input type="text" id="f-nova" autocomplete="off"></div>
      <div class="linha"><button type="submit">Acrescentar a disciplina</button><a href="#mais">Voltar</a></div>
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
      app.dizer("A disciplina foi acrescentada.");
      app.ir("#mais/edital?d=" + encodeURIComponent(nova.id));
    } else if (form.dataset.form === "disciplina") {
      const v = (c) => $(`[data-c="${c}"]`, form).value.trim();
      if (!v("nome")) return mostrarErros(raiz, ["Escreva o nome da disciplina."]);
      const n = (c) => (v(c) === "" || !(Number(v(c)) > 0) ? null : Number(v(c)));
      await app.guardar(() => app.caderno.atualizar("disciplinas", disciplinaId, { nome: v("nome"), questoesNaProva: n("questoes"), peso: n("peso") ?? 1 }));
      app.dizer("A disciplina foi guardada.");
      app.ir("#mais/edital?d=" + encodeURIComponent(disciplinaId));
    } else if (form.dataset.form === "assunto") {
      const nome = $('[data-c="assunto"]', form).value.trim();
      if (!nome) return mostrarErros(raiz, ["Escreva o nome do assunto."]);
      const existentes = cat.assuntosDe(disciplinaId);
      await app.guardar(() => app.caderno.registrar("assuntos", app.nucleo.novoAssunto({ disciplinaId, nome, ordem: existentes.reduce((m, a) => Math.max(m, a.ordem || 0), 0) + 1 }, { id: novoId(), agora })));
      app.dizer("O assunto foi acrescentado.");
      app.ir("#mais/edital?d=" + encodeURIComponent(disciplinaId));
    }
  });
}

const RECUSAS = {
  ilegivel: "Esse conteúdo não é uma cópia do diário, ou a cópia veio cortada. Nada foi alterado.",
  formato: "Não encontrei nenhum registro nessa cópia. Nada foi alterado.",
  "sem-registros": "Não encontrei nenhum registro nessa cópia. Nada foi alterado.",
  "versao-nova": "Essa cópia foi feita por uma versão mais nova do caderno. Recarregue esta página para atualizar e tente de novo. Nada foi alterado.",
  incompleta: "A cópia está incompleta, com campos faltando. Nada foi alterado.",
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

  raiz.innerHTML = `<div class="pilha"><h1 tabindex="-1">Guarde uma cópia ou leve o diário para outro aparelho</h1>
      <p class="apoio">A cópia é um arquivo com tudo o que você registrou. Ela serve para não perder o diário e para continuar o estudo no computador ou em outro celular. São duas ações: enviar a cópia de um aparelho e trazer no outro.</p>
      <p id="estado-copia" class="aviso">${textoDoLembrete(c.lembreteDeCopia())}</p></div>
    <section class="bloco"><h2>Neste aparelho, envie a cópia</h2>
      <div class="linha">
        ${podeEnviar ? `<button type="button" class="pri" id="enviar">Enviar a cópia</button>` : ""}
        ${dentroDeQuadro ? "" : `<button type="button" class="${podeEnviar ? "" : "pri"}" id="baixar">Baixar o arquivo da cópia</button>`}
        <button type="button" id="copiar">Copiar como texto</button>
      </div>
      <p class="apoio">${podeEnviar ? "Envie para você mesmo por e-mail, mensagem ou nuvem de arquivos, e abra no outro aparelho." : "Guarde o arquivo num lugar seguro, como o seu e-mail ou uma nuvem de arquivos."} Os dados de exemplo não entram na cópia.</p>
      <p id="msg-exp" aria-live="polite"></p>
      <details id="ver-texto"><summary>Ver o texto da cópia</summary><div class="campo"><label for="exp">Este é o seu diário em formato de texto.</label><textarea id="exp" class="mono" readonly></textarea></div></details>
    </section>
    <section class="bloco"><h2>No outro aparelho, traga a cópia</h2>
      <div class="campo"><label for="imp-arq">Escolha o arquivo da cópia</label><input type="file" id="imp-arq" accept=".json,application/json,text/plain"></div>
      <details><summary>Colar o texto da cópia</summary><div class="pilha">
        <div class="campo"><label for="imp">Cole aqui o texto da cópia</label><textarea id="imp" class="mono"></textarea></div>
        <div class="linha"><button type="button" id="importar">Trazer o texto colado</button></div></div></details>
      <p class="apoio">O caderno junta os dois diários registro por registro. Vale a versão editada por último, e o que foi apagado continua apagado. Trazer a mesma cópia duas vezes não muda nada. Cópias da versão anterior do caderno também entram.</p>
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
      $("#msg-exp", raiz).textContent = "Ainda não há registros seus para copiar.";
      return true;
    }
    return false;
  };
  if (podeEnviar) $("#enviar", raiz).addEventListener("click", async () => {
    if (semRegistros()) return;
    try {
      await navigator.share({ files: [arquivo()], title: "Cópia do diário do Estudo Cirúrgico" });
      await feita("A cópia foi enviada. No outro aparelho, abra o caderno e escolha esse arquivo em Mais, Cópia entre aparelhos.");
    } catch (e) {
      if (e && e.name !== "AbortError") $("#msg-exp", raiz).textContent = "Não consegui abrir o envio. Baixe o arquivo ou copie o texto.";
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
    await feita("O arquivo foi baixado. Guarde num lugar seguro, ou abra no outro aparelho.");
  });
  $("#copiar", raiz).addEventListener("click", async () => {
    if (semRegistros()) return;
    const texto = c.texto();
    $("#exp", raiz).value = texto;
    try {
      await navigator.clipboard.writeText(texto);
      await feita("O texto foi copiado. Cole num lugar seguro, como uma nota ou um e-mail para você mesmo.");
    } catch (e) {
      $("#ver-texto", raiz).open = true;
      $("#exp", raiz).focus();
      $("#exp", raiz).select();
      $("#msg-exp", raiz).textContent = "Não consegui copiar sozinho, mas o texto está selecionado. Copie pelo menu do aparelho.";
    }
  });
  // O texto da cópia pode ter megabytes, então só é gerado quando o aluno pede para ver.
  $("#ver-texto", raiz).addEventListener("toggle", () => { if ($("#ver-texto", raiz).open) $("#exp", raiz).value = c.texto(); });

  const mostrarDesfazer = () => c.lerMeta("anteriorImportacao").then((m) => { if (raiz.isConnected) $("#desfazer", raiz).classList.toggle("oculto", !m); });
  mostrarDesfazer();
  const trazer = async (texto) => {
    const msg = $("#msg-imp", raiz);
    msg.textContent = "Lendo a cópia.";
    const r = await c.importar(texto);
    if (!r.ok) {
      msg.innerHTML = `<span class="erro">${RECUSAS[r.codigo] || "Não consegui ler essa cópia. Nada foi alterado."}</span>`;
      return;
    }
    const rel = r.relatorio;
    msg.textContent = rel.acrescentados + rel.atualizados + rel.apagados === 0
      ? "Este aparelho já tinha tudo o que está nessa cópia. Nada mudou."
      : `A cópia entrou. ${plural(rel.acrescentados, "item novo", "itens novos")}, ${plural(rel.atualizados, "atualizado", "atualizados")} e ${plural(rel.apagados, "apagado", "apagados")}. O que este aparelho tinha de mais recente continua valendo.`;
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
      $("#msg-imp", raiz).textContent = "Cole o texto da cópia ou escolha o arquivo.";
      return;
    }
    trazer(t);
  });
  $("#desfazer", raiz).addEventListener("click", async () => {
    const r = await c.desfazerImportacao();
    $("#msg-imp", raiz).textContent = r ? "A última importação foi desfeita, e o diário voltou ao que era antes dela." : "Não há importação para desfazer.";
    mostrarDesfazer();
  });
}

function telaAjuda(raiz) {
  const passo = (titulo, texto) => `<div class="cartao"><h3>${titulo}</h3><p>${texto}</p></div>`;
  raiz.innerHTML = `<div class="pilha"><h1 tabindex="-1">Veja como usar o caderno</h1>
      <p>O caderno é a ferramenta do método do curso Estudo Cirúrgico. Você continua resolvendo questões onde já resolve, com o seu material. O caderno registra o que aconteceu e mostra o que fazer com cada erro, para ele não voltar na prova.</p></div>
    <section class="bloco"><h2>As seis etapas do método</h2>
      ${passo("1. Exame", "Resolva a questão e marque se respondeu tendo certeza ou com dúvida, antes de conferir o gabarito. No fim do bloco, registre a sessão: a disciplina, o total de questões e quantas você acertou tendo certeza.")}
      ${passo("2. Diagnóstico", "Detalhe só as questões que não foram acerto com certeza. Para cada uma, diga o ponto do conteúdo e escolha uma de seis causas: não sabia, esqueci, confundi, interpretei mal, pegadinha ou desatenção. O acerto na dúvida também entra, porque na prova ele pode virar erro.")}
      ${passo("3. Tratamento", "Cada causa pede uma ação, e o caderno mostra qual. Escreva o que você mudou no seu material: uma marcação na lei, uma linha no resumo ou um cartão de memória. Enquanto isso não estiver escrito, o ponto fica em falta tratar.")}
      ${passo("4. Novo exame", "Em outro dia, resolva uma questão diferente sobre o mesmo ponto e registre a revisão. Se não existir outra questão, responda ao cartão de memória e explique a regra em voz alta, sem olhar.")}
      ${passo("5. Acompanhamento", "O caderno marca a revisão seguinte para um dia, uma semana ou mais, conforme os seus acertos. Um erro leva o ponto de volta ao começo. Dois erros seguidos tiram o ponto das questões até você rever a teoria.")}
      ${passo("6. Alta", "O ponto fica resolvido com dois acertos tendo certeza, com pelo menos uma semana entre eles. A alta não é para sempre: o ponto volta em 30, 60 e 120 dias, e na revisão geral dos 21 dias antes da prova.")}
    </section>
    <section class="bloco"><h2>A rotina de todo dia</h2>
      <p>Abra a tela de hoje antes de fazer questões novas. Trate o que ficou sem anotação, volte à teoria onde o caderno pedir e faça as revisões, que têm um teto por dia. Só depois vá para as questões novas, de preferência dos assuntos que o caderno aponta como nunca testados ou sem questão há mais de 30 dias.</p>
    </section>
    <section class="bloco"><h2>A rotina de toda semana</h2>
      <p>Uma vez por semana, abra a leitura da semana. Ela mostra três números, com a semana anterior ao lado: o acerto tendo certeza, os erros que voltam e os pontos resolvidos. Saia dela com uma decisão sobre qual assunto recebe mais tempo, e guarde uma cópia do diário.</p>
    </section>
    <section class="bloco"><h2>O que o caderno não faz</h2>
      <p>O caderno não é banco de questões, não usa meta de acerto, não estima a sua nota e não compara você com outros candidatos. A comparação é sua com você mesmo, de uma semana para a outra.</p>
    </section>
    <p><a href="#hoje">Ir para a tela de hoje</a></p>`;
}

export function desenhar(raiz, rota, app) {
  const telas = { concurso: telaConcurso, edital: telaEdital, copia: telaCopia, ajuda: telaAjuda };
  (telas[rota.args[0]] || telaMenu)(raiz, rota, app);
}
