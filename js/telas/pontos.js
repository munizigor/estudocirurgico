// Pontos do diário: busca, histórico de cada ponto, correção e exclusão de registros, e as operações de estrutura
// (renomear, mover de assunto e juntar dois pontos). Também lista as sessões e os simulados, para corrigir ou apagar.

import {
  RECURSOS, $, esc, br, brCurta, plural, link, pill, LEITURAS, SITUACOES, fraseDaCausa, mostrarErros,
  camposDeAssunto, ligarAssunto, assuntoEscolhido,
} from "./base.js";

const abas = (atual) => (!RECURSOS.sessoesESimulados ? "" : `<nav class="abas" aria-label="Partes do diário"><a href="#pontos"${atual === "pontos" ? ' aria-current="page"' : ""}>Assuntos</a><a href="#pontos/sessoes"${atual === "sessoes" ? ' aria-current="page"' : ""}>Sessões e simulados</a></nav>`);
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
    <div class="pilha"><h1 tabindex="-1">Assuntos</h1></div>
    <div class="campo"><label for="busca">Buscar</label><input type="search" id="busca" autocomplete="off"></div>
    <div class="campo"><label for="filtro">Mostrar</label><select id="filtro">
      <option value="">Todos</option><option value="tratar">Falta tratar</option><option value="acomp">Em acompanhamento</option>
      <option value="resolvido">Resolvidos</option><option value="teoria">Voltar à teoria</option><option value="sem">Sem pendência</option></select></div>
    <div class="pilha" id="lista"></div>
    <div class="linha"><button type="button" id="mais" class="oculto">Mostrar mais</button></div>`;
  const listar = () => {
    const termo = sem($("#busca", raiz).value.trim());
    const filtro = $("#filtro", raiz).value;
    const achados = pontos.filter((p) => (!termo || sem(p.nome).includes(termo)) && (!filtro || (filtro === "teoria" ? p.voltarTeoria : p.situacao === filtro)));
    $("#lista", raiz).innerHTML = achados.length ? achados.slice(0, limite).map((p) => `<a class="cartao" href="${link("ponto", p.pontoId)}">
        <div class="topo"><b>${esc(p.nome)}</b>${pill(p.situacao, SITUACOES[p.situacao])}</div></a>`).join("")
      : `<p class="vazio">${pontos.length ? "Nenhum assunto encontrado." : "Sem assuntos ainda. Eles aparecem quando você registra questões."}</p>`;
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
        return `<article class="cartao" data-sessao="${esc(s.id)}"><div class="topo"><b>${brCurta(s.data)}, ${esc(cat.nomeDaDisciplina(s.disciplinaId))}</b>${s.tipo === "medicao" ? pill("neutra", "Medição") : ""}${r.incompleta ? pill("tratar", `Faltam ${r.faltamDetalhar}`) : ""}${r.inconsistente ? pill("ec", "Números não fecham") : ""}</div>
          <p>${s.acertosCerteza} de ${s.total} com certeza</p>
          <div class="linha">${r.incompleta ? `<a class="botao pri" href="${link("detalhar", s.id)}">Detalhar</a>` : ""}<a class="botao" href="#sessao?editar=${encodeURIComponent(s.id)}">Corrigir</a><button type="button" class="perigo" data-apagar-sessao="${esc(s.id)}">Apagar</button></div></article>`;
      }).join("") : `<p class="vazio">Nenhuma sessão.</p>`}
    </section>
    <section class="bloco"><h2>Simulados</h2>
      ${simulados.length ? simulados.map((s) => `<article class="cartao"><div class="topo"><b>${esc(s.nome || "Simulado")}</b><span class="data">${br(s.data)}</span></div>
        <p>${plural((s.disciplinas || []).reduce((n, l) => n + l.total, 0), "questão", "questões")}</p>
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
    raiz.innerHTML = `<h1 tabindex="-1">Assunto não encontrado</h1><p><a href="#pontos">Voltar</a></p>`;
    return;
  }
  const p = app.calc.pontos.find((x) => x.pontoId === ponto.id);
  const assunto = cat.assunto(ponto.assuntoId);
  const tentativas = cat.tentativasDoPonto(ponto.id);
  const outros = app.caderno.diario.pontos.filter((x) => !x.apagadoEm && !x.fundidoEm && x.id !== ponto.id && !x.exemplo);
  // O estado do assunto em etiquetas curtas, como nos cartões da tela de hoje. Os dados vêm do cálculo.
  const etiquetas = !p ? [] : [
    pill(p.situacao, SITUACOES[p.situacao]),
    p.voltarTeoria ? pill("ec", "Voltar à teoria") : p.proxima ? pill("neutra", `Revisão ${brCurta(p.proxima)}`) : "",
    p.situacao === "resolvido" ? pill("ac", `Alta ${brCurta(p.resolvidoEm)}`) : "",
    p.reincidencias ? pill("ed", p.reincidencias === 1 ? "Erro voltou" : `Erro voltou ${p.reincidencias} vezes`) : "",
    p.causaPendente ? pill("tratar", "Sem causa") : "",
    pill("neutra", plural(p.tentativas, "tentativa", "tentativas")),
  ].filter(Boolean);

  raiz.innerHTML = `<div class="pilha"><h1 tabindex="-1">${esc(ponto.nome)}</h1>
      <div class="linha" id="resumo-ponto">${etiquetas.join("")}</div>
      <div class="linha">${!p ? "" : p.voltarTeoria
        ? `<button type="button" class="pri" data-acao="teoria">Revi a teoria</button><a class="botao" href="${link("revisar", ponto.id)}">Revisar</a>`
        : `${p.situacao === "tratar" ? `<a class="botao pri" href="${link("tratar", ponto.id)}">Anotar a mudança</a>` : ""}<a class="botao${p.situacao === "tratar" ? "" : " pri"}" href="${link("revisar", ponto.id)}">Revisar</a>`}</div></div>
    <section class="bloco"><h2>Histórico</h2><div class="pilha" id="historico">
      ${tentativas.length ? tentativas.map((t) => {
        const cod = app.nucleo.leitura(t);
        return `<article class="cartao" data-tentativa="${esc(t.id)}"><div class="topo"><span class="data">${br(t.data)}${ORIGENS[t.origem] ? " · " + ORIGENS[t.origem] : t.sessaoId ? " · Sessão" : ""}</span>${pill(cod, LEITURAS[cod])}</div>
          ${t.referencia ? `<p class="enunciado-texto">${esc(t.referencia)}</p>` : ""}
          ${cod !== "ac" ? `<p>${t.causa ? `<b>${esc(t.causa)}</b>` : pill("tratar", "Sem causa")}</p>` : ""}
          ${t.mudanca ? `<p>${esc(t.mudanca)}</p>` : ""}
          <div class="linha"><a class="botao" href="${link("editar", t.id)}">Corrigir</a><button type="button" class="perigo" data-apagar="${esc(t.id)}">Apagar</button></div></article>`;
      }).join("") : `<p class="vazio">Nenhuma tentativa.</p>`}</div>
    </section>
    <section class="bloco"><h2>Organizar</h2>
      <details><summary>Renomear</summary><form id="form-nome" class="pilha" novalidate>
        <div class="campo"><label for="f-nome">Nome</label><input type="text" id="f-nome" value="${esc(ponto.nome)}" autocomplete="off"></div>
        <div class="linha"><button type="submit">Salvar</button></div></form></details>
${!RECURSOS.assuntoObrigatorio ? "" : `      <details><summary>Mudar de assunto</summary><form id="form-mover" class="pilha" novalidate>
        ${camposDeAssunto(cat, { disciplinaId: assunto && !assunto.provisorio ? assunto.disciplinaId : "", assuntoId: assunto && !assunto.provisorio ? assunto.id : "", opcional: false, rotuloAssunto: "Assunto" })}
        <div class="linha"><button type="submit">Mover</button></div></form></details>`}
      ${outros.length ? `<details><summary>Juntar com outro assunto</summary><form id="form-juntar" class="pilha" novalidate>
        <div class="campo"><label for="f-outro">Outro assunto</label><input type="text" id="f-outro" list="lista-outros" autocomplete="off"><datalist id="lista-outros">${outros.slice(0, 500).map((x) => `<option value="${esc(x.nome)}">`).join("")}</datalist></div>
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
      app.dizer("Anotado. O assunto volta à revisão amanhã.");
      app.redesenhar();
    }
  });
  $("#form-nome", raiz).addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const nome = $("#f-nome", raiz).value.trim();
    if (!nome) return mostrarErros(raiz, ["Escreva o nome."], "#f-nome");
    const igual = app.nucleo.acharPontoPorNome(app.caderno.diario, nome);
    if (igual && igual.id !== ponto.id) return mostrarErros(raiz, ["Já existe assunto com esse nome. Use Juntar."], "#f-nome");
    await app.guardar(() => app.caderno.atualizar("pontos", ponto.id, { nome }));
    app.dizer("Nome mudado.");
    app.redesenhar();
  });
  if ($("#form-mover", raiz)) $("#form-mover", raiz).addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const assuntoId = await assuntoEscolhido(raiz, app);
    if (!assuntoId) return mostrarErros(raiz, ["Escolha a disciplina e o assunto."], "#f-assunto");
    const novo = app.nucleo.moverPonto(app.caderno.diario, { pontoId: ponto.id, assuntoId, agora: Date.now() });
    await app.guardar(() => app.caderno.aplicar(novo));
    app.dizer("Movido.");
    app.redesenhar();
  });
  const juntar = $("#form-juntar", raiz);
  if (juntar) {
    juntar.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const outro = app.nucleo.acharPontoPorNome(app.caderno.diario, $("#f-outro", raiz).value);
      if (!outro || outro.id === ponto.id) return mostrarErros(raiz, ["Escolha o outro assunto na lista."], "#f-outro");
      const novo = app.nucleo.fundirPontos(app.caderno.diario, { origemId: outro.id, destinoId: ponto.id, agora: Date.now() });
      await app.guardar(() => app.caderno.aplicar(novo));
      app.dizer("Assuntos juntados.");
      app.redesenhar();
    });
  }
}

export function desenhar(raiz, rota, app) {
  if (rota.nome === "ponto") telaPonto(raiz, rota, app);
  else if (rota.args[0] === "sessoes") telaSessoes(raiz, rota, app);
  else telaLista(raiz, rota, app);
}
