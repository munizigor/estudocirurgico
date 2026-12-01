// Pontos do diário: busca, histórico de cada ponto, correção e exclusão de registros, e as operações de estrutura
// (renomear, mover de assunto e juntar dois pontos). Também lista as sessões e os simulados, para corrigir ou apagar.

import {
  $, esc, br, brCurta, plural, link, pill, LEITURAS, SITUACOES, fraseDaCausa, mostrarErros,
  camposDeAssunto, ligarAssunto, assuntoEscolhido,
} from "./base.js";

const abas = (atual) => `<nav class="abas" aria-label="Partes do diário"><a href="#pontos"${atual === "pontos" ? ' aria-current="page"' : ""}>Pontos</a><a href="#pontos/sessoes"${atual === "sessoes" ? ' aria-current="page"' : ""}>Sessões e simulados</a></nav>`;
const sem = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// Botão que pede um segundo toque antes de apagar.
function confirmar(botao, texto) {
  if (botao.dataset.certo) return true;
  botao.dataset.certo = "1";
  botao.textContent = texto;
  return false;
}

function telaLista(raiz, rota, app) {
  const cat = app.cat;
  const pontos = app.calc.pontos.slice().sort((a, b) => sem(a.nome).localeCompare(sem(b.nome)));
  let limite = 40;
  raiz.innerHTML = `${abas("pontos")}
    <div class="pilha"><h1 tabindex="-1">Pontos</h1></div>
    <div class="campo"><label for="busca">Buscar</label><input type="search" id="busca" autocomplete="off"></div>
    <div class="campo"><label for="filtro">Mostrar</label><select id="filtro">
      <option value="">Todos</option><option value="tratar">Falta tratar</option><option value="acomp">Em acompanhamento</option>
      <option value="resolvido">Resolvidos</option><option value="teoria">Voltar à teoria</option><option value="sem">Sem pendência</option></select></div>
    <p class="apoio" id="conta" aria-live="polite"></p>
    <div class="pilha" id="lista"></div>
    <div class="linha"><button type="button" id="mais" class="oculto">Mostrar mais</button></div>`;
  const listar = () => {
    const termo = sem($("#busca", raiz).value.trim());
    const filtro = $("#filtro", raiz).value;
    const achados = pontos.filter((p) => (!termo || sem(p.nome).includes(termo)) && (!filtro || (filtro === "teoria" ? p.voltarTeoria : p.situacao === filtro)));
    $("#conta", raiz).textContent = pontos.length ? `${plural(achados.length, "ponto", "pontos")}.` : "";
    $("#lista", raiz).innerHTML = achados.length ? achados.slice(0, limite).map((p) => `<a class="cartao" href="${link("ponto", p.pontoId)}">
        <div class="topo"><b>${esc(p.nome)}</b>${pill(p.situacao, SITUACOES[p.situacao])}</div>
        <p class="apoio">${esc(cat.onde(p.disciplinaId, p.assuntoId))}. ${plural(p.tentativas, "tentativa", "tentativas")}${p.proxima ? `, revisão em ${br(p.proxima)}` : ""}.${p.voltarTeoria ? " Voltar à teoria." : ""}</p></a>`).join("")
      : `<p class="vazio">${pontos.length ? "Nenhum ponto encontrado." : "Sem pontos ainda. Eles nascem quando você detalha um erro."}</p>`;
    $("#mais", raiz).classList.toggle("oculto", achados.length <= limite);
  };
  $("#busca", raiz).addEventListener("input", listar);
  $("#filtro", raiz).addEventListener("change", listar);
  $("#mais", raiz).addEventListener("click", () => { limite += 40; listar(); });
  listar();
}

function telaSessoes(raiz, rota, app) {
  const cat = app.cat;
  const d = app.caderno.diario;
  const daProva = new Set(cat.disciplinas.map((x) => x.id));
  const sessoes = d.sessoes.filter((s) => !s.apagadoEm && daProva.has(s.disciplinaId)).sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : b.criadoEm - a.criadoEm));
  const simulados = d.simulados.filter((s) => !s.apagadoEm && (!s.concursoId || s.concursoId === app.caderno.concursoAtivo)).sort((a, b) => (a.data < b.data ? 1 : -1));
  raiz.innerHTML = `${abas("sessoes")}
    <div class="pilha"><h1 tabindex="-1">Sessões e simulados</h1></div>
    <section class="bloco"><h2>Sessões</h2>
      ${sessoes.length ? sessoes.slice(0, 60).map((s) => {
        const r = app.nucleo.resumoSessao(d, s.id);
        return `<article class="cartao" data-sessao="${esc(s.id)}"><div class="topo"><b>${brCurta(s.data)}, ${esc(cat.nomeDaDisciplina(s.disciplinaId))}</b>${s.tipo === "medicao" ? pill("neutra", "Medição") : ""}</div>
          <p class="apoio">${s.assuntoId ? esc(cat.nomeDoAssunto(s.assuntoId)) + ". " : ""}${plural(s.total, "questão", "questões")}, ${plural(s.acertosCerteza, "acerto com certeza", "acertos com certeza")}.${r.incompleta ? ` Faltam detalhar ${r.faltamDetalhar}.` : ""}${r.inconsistente ? " Há mais detalhes do que a sessão comporta." : ""}</p>
          <div class="linha">${r.incompleta ? `<a class="botao pri" href="${link("detalhar", s.id)}">Detalhar</a>` : ""}<a class="botao" href="#registrar?editar=${encodeURIComponent(s.id)}">Corrigir</a><button type="button" class="perigo" data-apagar-sessao="${esc(s.id)}">Apagar</button></div></article>`;
      }).join("") + (sessoes.length > 60 ? `<p class="apoio">As 60 mais recentes.</p>` : "") : `<p class="vazio">Nenhuma sessão.</p>`}
    </section>
    <section class="bloco"><h2>Simulados</h2>
      ${simulados.length ? simulados.map((s) => `<article class="cartao"><div class="topo"><b>${esc(s.nome || "Simulado")}</b><span class="data">${br(s.data)}</span></div>
        <p class="apoio">${plural((s.disciplinas || []).reduce((n, l) => n + l.total, 0), "questão", "questões")} em ${plural((s.disciplinas || []).length, "disciplina", "disciplinas")}.</p>
        <div class="linha"><a class="botao" href="#questao?simulado=${encodeURIComponent(s.id)}">Registrar erro</a><button type="button" class="perigo" data-apagar-simulado="${esc(s.id)}">Apagar</button></div></article>`).join("") : `<p class="vazio">Nenhum simulado.</p>`}
    </section>`;
  raiz.addEventListener("click", async (ev) => {
    const b = ev.target.closest("button");
    if (!b) return;
    if (b.dataset.apagarSessao) {
      if (!confirmar(b, "Apagar mesmo? Os erros detalhados ficam")) return;
      const id = b.dataset.apagarSessao;
      // As questões detalhadas ficam no diário como questões avulsas, para o diagnóstico de cada uma não se perder.
      for (const t of d.tentativas.filter((x) => !x.apagadoEm && x.sessaoId === id)) await app.caderno.atualizar("tentativas", t.id, { sessaoId: null });
      await app.guardar(() => app.caderno.apagar("sessoes", id));
      app.dizer("Sessão apagada.");
      app.redesenhar();
    } else if (b.dataset.apagarSimulado) {
      if (!confirmar(b, "Apagar mesmo?")) return;
      await app.guardar(() => app.caderno.apagar("simulados", b.dataset.apagarSimulado));
      app.dizer("Simulado apagado.");
      app.redesenhar();
    }
  });
}

const ORIGENS = { revisao: "Revisão", simulado: "Simulado" };

function telaPonto(raiz, rota, app) {
  const cat = app.cat;
  const ponto = cat.ponto(rota.args[0]);
  if (!ponto || ponto.apagadoEm) {
    raiz.innerHTML = `<h1 tabindex="-1">Ponto não encontrado</h1><p><a href="#pontos">Voltar</a></p>`;
    return;
  }
  const p = app.calc.pontos.find((x) => x.pontoId === ponto.id);
  const assunto = cat.assunto(ponto.assuntoId);
  const tentativas = cat.tentativasDoPonto(ponto.id);
  const outros = app.caderno.diario.pontos.filter((x) => !x.apagadoEm && !x.fundidoEm && x.id !== ponto.id && !x.exemplo);
  const resumo = !p ? "Sem tentativas."
    : [
      `${plural(p.tentativas, "tentativa", "tentativas")} desde ${br(p.primeiraData)}.`,
      p.voltarTeoria ? "Dois erros seguidos: reveja a teoria." : p.proxima ? `Próxima revisão em ${br(p.proxima)}.` : "",
      p.situacao === "resolvido" ? `Alta em ${br(p.resolvidoEm)}.` : "",
      p.reincidencias ? `O erro já voltou ${p.reincidencias === 1 ? "uma vez" : p.reincidencias + " vezes"}.` : "",
      p.causaPendente ? "Há registro antigo sem causa." : "",
    ].filter(Boolean).join(" ");

  raiz.innerHTML = `<div class="pilha"><h1 tabindex="-1">${esc(ponto.nome)}</h1>
      <div class="linha">${p ? pill(p.situacao, SITUACOES[p.situacao]) : ""}<span class="apoio">${esc(assunto ? cat.onde(assunto.disciplinaId, assunto.id) : "")}</span></div>
      <p id="resumo-ponto">${resumo}</p>
      <div class="linha">${p ? `<a class="botao pri" href="${link("revisar", ponto.id)}">Revisar</a>` : ""}${p && p.situacao === "tratar" ? `<a class="botao" href="${link("tratar", ponto.id)}">Anotar a mudança</a>` : ""}${p && p.voltarTeoria ? `<button type="button" data-acao="teoria">Revi a teoria</button>` : ""}</div></div>
    <section class="bloco"><h2>Histórico</h2><div class="pilha" id="historico">
      ${tentativas.length ? tentativas.map((t) => {
        const cod = app.nucleo.leitura(t);
        return `<article class="cartao" data-tentativa="${esc(t.id)}"><div class="topo"><span class="data">${br(t.data)}${ORIGENS[t.origem] ? " · " + ORIGENS[t.origem] : t.sessaoId ? " · Sessão" : ""}</span>${pill(cod, LEITURAS[cod])}</div>
          <p class="apoio">${t.modo === "memoria" ? "De memória." : `Marquei ${esc(t.marquei)}, gabarito ${esc(t.gabarito)}.`}${t.referencia ? " " + esc(t.referencia) : ""}</p>
          ${cod !== "ac" ? `<p>${t.causa ? `<b>${esc(t.causa)}.</b> ${esc(fraseDaCausa(t.causa))}` : `<span class="apoio">Sem causa.</span>`}</p>` : ""}
          ${t.mudanca ? `<p>${esc(t.mudanca)}</p>` : cod !== "ac" ? `<p class="apoio">Falta anotar a mudança no material.</p>` : ""}
          <div class="linha"><a class="botao" href="${link("editar", t.id)}">Corrigir</a><button type="button" class="perigo" data-apagar="${esc(t.id)}">Apagar</button></div></article>`;
      }).join("") : `<p class="vazio">Nenhuma tentativa.</p>`}</div>
    </section>
    <section class="bloco"><h2>Organizar</h2>
      <details><summary>Renomear</summary><form id="form-nome" class="pilha" novalidate>
        <div class="campo"><label for="f-nome">Nome do ponto</label><input type="text" id="f-nome" value="${esc(ponto.nome)}" autocomplete="off"></div>
        <div class="linha"><button type="submit">Salvar</button></div></form></details>
      <details><summary>Mudar de assunto</summary><form id="form-mover" class="pilha" novalidate>
        ${camposDeAssunto(cat, { disciplinaId: assunto && !assunto.provisorio ? assunto.disciplinaId : "", assuntoId: assunto && !assunto.provisorio ? assunto.id : "", opcional: false, rotuloAssunto: "Assunto" })}
        <div class="linha"><button type="submit">Mover</button></div></form></details>
      ${outros.length ? `<details><summary>Juntar com outro ponto</summary><form id="form-juntar" class="pilha" novalidate>
        <div class="campo"><label for="f-outro">Outro ponto</label><input type="text" id="f-outro" list="lista-outros" autocomplete="off"><datalist id="lista-outros">${outros.slice(0, 500).map((x) => `<option value="${esc(x.nome)}">`).join("")}</datalist></div>
        <p class="apoio">As tentativas do outro passam para este. Fica o nome deste.</p>
        <div class="linha"><button type="submit">Juntar</button></div></form></details>` : ""}
      <div id="erros" aria-live="assertive"></div>
    </section>
    <p><a href="#pontos">Voltar</a></p>`;

  ligarAssunto(raiz, app);
  raiz.addEventListener("click", async (ev) => {
    const b = ev.target.closest("button");
    if (!b) return;
    if (b.dataset.apagar) {
      if (!confirmar(b, "Apagar mesmo?")) return;
      await app.guardar(() => app.caderno.apagar("tentativas", b.dataset.apagar));
      app.dizer("Registro apagado.");
      app.redesenhar();
    } else if (b.dataset.acao === "teoria") {
      const novo = app.nucleo.registrarTeoriaRevista(app.caderno.diario, { pontoId: ponto.id, data: app.hoje, agora: Date.now() });
      await app.guardar(() => app.caderno.aplicar(novo));
      app.dizer("Anotado. O ponto volta à revisão amanhã.");
      app.redesenhar();
    }
  });
  $("#form-nome", raiz).addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const nome = $("#f-nome", raiz).value.trim();
    if (!nome) return mostrarErros(raiz, ["Escreva o nome do ponto."], "#f-nome");
    const igual = app.nucleo.acharPontoPorNome(app.caderno.diario, nome);
    if (igual && igual.id !== ponto.id) return mostrarErros(raiz, ["Já existe ponto com esse nome. Use Juntar."], "#f-nome");
    await app.guardar(() => app.caderno.atualizar("pontos", ponto.id, { nome }));
    app.dizer("Nome mudado.");
    app.redesenhar();
  });
  $("#form-mover", raiz).addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const assuntoId = await assuntoEscolhido(raiz, app);
    if (!assuntoId) return mostrarErros(raiz, ["Escolha a disciplina e o assunto."], "#f-assunto");
    const novo = app.nucleo.moverPonto(app.caderno.diario, { pontoId: ponto.id, assuntoId, agora: Date.now() });
    await app.guardar(() => app.caderno.aplicar(novo));
    app.dizer("Ponto movido.");
    app.redesenhar();
  });
  const juntar = $("#form-juntar", raiz);
  if (juntar) {
    juntar.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const outro = app.nucleo.acharPontoPorNome(app.caderno.diario, $("#f-outro", raiz).value);
      if (!outro || outro.id === ponto.id) return mostrarErros(raiz, ["Escolha o outro ponto na lista."], "#f-outro");
      const novo = app.nucleo.fundirPontos(app.caderno.diario, { origemId: outro.id, destinoId: ponto.id, agora: Date.now() });
      await app.guardar(() => app.caderno.aplicar(novo));
      app.dizer("Pontos juntados.");
      app.redesenhar();
    });
  }
}

export function desenhar(raiz, rota, app) {
  if (rota.nome === "ponto") telaPonto(raiz, rota, app);
  else if (rota.args[0] === "sessoes") telaSessoes(raiz, rota, app);
  else telaLista(raiz, rota, app);
}
