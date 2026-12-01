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
    <div class="pilha"><h1 tabindex="-1">Encontre um ponto do seu diário</h1>
      <p class="apoio">Cada ponto reúne as tentativas, as causas e as anotações que você fez sobre ele.</p></div>
    <div class="campo"><label for="busca">Buscar pelo nome do ponto</label><input type="search" id="busca" autocomplete="off"></div>
    <div class="campo"><label for="filtro">Mostrar</label><select id="filtro">
      <option value="">Todos os pontos</option><option value="tratar">Os que faltam tratar</option><option value="acomp">Os que estão em acompanhamento</option>
      <option value="resolvido">Os resolvidos</option><option value="teoria">Os que pedem volta à teoria</option><option value="sem">Os sem pendência</option></select></div>
    <p class="apoio" id="conta" aria-live="polite"></p>
    <div class="pilha" id="lista"></div>
    <div class="linha"><button type="button" id="mais" class="oculto">Mostrar mais pontos</button></div>`;
  const listar = () => {
    const termo = sem($("#busca", raiz).value.trim());
    const filtro = $("#filtro", raiz).value;
    const achados = pontos.filter((p) => (!termo || sem(p.nome).includes(termo)) && (!filtro || (filtro === "teoria" ? p.voltarTeoria : p.situacao === filtro)));
    $("#conta", raiz).textContent = pontos.length ? `${plural(achados.length, "ponto", "pontos")}.` : "";
    $("#lista", raiz).innerHTML = achados.length ? achados.slice(0, limite).map((p) => `<a class="cartao" href="${link("ponto", p.pontoId)}">
        <div class="topo"><b>${esc(p.nome)}</b>${pill(p.situacao, SITUACOES[p.situacao])}</div>
        <p class="apoio">${esc(cat.onde(p.disciplinaId, p.assuntoId))}. ${plural(p.tentativas, "tentativa", "tentativas")}${p.proxima ? `, e a próxima revisão é em ${br(p.proxima)}` : ""}.${p.voltarTeoria ? " Pede volta à teoria." : ""}</p></a>`).join("")
      : `<p class="vazio">${pontos.length ? "Nenhum ponto com esse nome ou nessa situação." : "O diário ainda não tem pontos. Eles aparecem quando você detalha uma questão que não foi acerto com certeza."}</p>`;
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
    <div class="pilha"><h1 tabindex="-1">Confira as sessões e os simulados que você registrou</h1></div>
    <section class="bloco"><h2>Sessões</h2>
      ${sessoes.length ? sessoes.slice(0, 60).map((s) => {
        const r = app.nucleo.resumoSessao(d, s.id);
        return `<article class="cartao" data-sessao="${esc(s.id)}"><div class="topo"><b>${brCurta(s.data)}, ${esc(cat.nomeDaDisciplina(s.disciplinaId))}</b>${s.tipo === "medicao" ? pill("neutra", "Medição") : ""}</div>
          <p class="apoio">${s.assuntoId ? esc(cat.nomeDoAssunto(s.assuntoId)) + ". " : ""}${plural(s.total, "questão", "questões")}, com ${plural(s.acertosCerteza, "acerto com certeza", "acertos com certeza")}.${r.incompleta ? ` ${r.faltamDetalhar === 1 ? "Falta detalhar 1 questão" : `Faltam detalhar ${r.faltamDetalhar} questões`}.` : ""}${r.inconsistente ? " Há mais questões detalhadas do que a sessão comporta." : ""}</p>
          <div class="linha">${r.incompleta ? `<a class="botao pri" href="${link("detalhar", s.id)}">Detalhar</a>` : ""}<a class="botao" href="#registrar?editar=${encodeURIComponent(s.id)}">Corrigir</a><button type="button" class="perigo" data-apagar-sessao="${esc(s.id)}">Apagar</button></div></article>`;
      }).join("") + (sessoes.length > 60 ? `<p class="apoio">Aparecem as 60 sessões mais recentes.</p>` : "") : `<p class="vazio">Nenhuma sessão registrada.</p>`}
    </section>
    <section class="bloco"><h2>Simulados</h2>
      ${simulados.length ? simulados.map((s) => `<article class="cartao"><div class="topo"><b>${esc(s.nome || "Simulado")}</b><span class="data">${br(s.data)}</span></div>
        <p class="apoio">${plural((s.disciplinas || []).reduce((n, l) => n + l.total, 0), "questão", "questões")} em ${plural((s.disciplinas || []).length, "disciplina", "disciplinas")}.</p>
        <div class="linha"><a class="botao" href="#questao?simulado=${encodeURIComponent(s.id)}">Registrar um erro</a><button type="button" class="perigo" data-apagar-simulado="${esc(s.id)}">Apagar</button></div></article>`).join("") : `<p class="vazio">Nenhum simulado registrado.</p>`}
    </section>`;
  raiz.addEventListener("click", async (ev) => {
    const b = ev.target.closest("button");
    if (!b) return;
    if (b.dataset.apagarSessao) {
      if (!confirmar(b, "Sim, apagar a sessão. As questões detalhadas continuam no diário")) return;
      const id = b.dataset.apagarSessao;
      // As questões detalhadas ficam no diário como questões avulsas, para o diagnóstico de cada uma não se perder.
      for (const t of d.tentativas.filter((x) => !x.apagadoEm && x.sessaoId === id)) await app.caderno.atualizar("tentativas", t.id, { sessaoId: null });
      await app.guardar(() => app.caderno.apagar("sessoes", id));
      app.dizer("A sessão foi apagada.");
      app.redesenhar();
    } else if (b.dataset.apagarSimulado) {
      if (!confirmar(b, "Sim, apagar o simulado")) return;
      await app.guardar(() => app.caderno.apagar("simulados", b.dataset.apagarSimulado));
      app.dizer("O simulado foi apagado.");
      app.redesenhar();
    }
  });
}

const ORIGENS = { revisao: "Revisão", simulado: "Simulado" };

function telaPonto(raiz, rota, app) {
  const cat = app.cat;
  const ponto = cat.ponto(rota.args[0]);
  if (!ponto || ponto.apagadoEm) {
    raiz.innerHTML = `<h1 tabindex="-1">Não achei este ponto</h1><p><a href="#pontos">Voltar para os pontos</a></p>`;
    return;
  }
  const p = app.calc.pontos.find((x) => x.pontoId === ponto.id);
  const assunto = cat.assunto(ponto.assuntoId);
  const tentativas = cat.tentativasDoPonto(ponto.id);
  const outros = app.caderno.diario.pontos.filter((x) => !x.apagadoEm && !x.fundidoEm && x.id !== ponto.id && !x.exemplo);
  const resumo = !p ? "Este ponto não tem tentativa."
    : [
      `${plural(p.tentativas, "tentativa", "tentativas")} desde ${br(p.primeiraData)}.`,
      p.voltarTeoria ? "As duas últimas foram erros, então o ponto pede volta à teoria antes de outra questão." : p.proxima ? `A próxima revisão é em ${br(p.proxima)}.` : "",
      p.situacao === "resolvido" ? `Recebeu alta em ${br(p.resolvidoEm)}, e a alta não é para sempre: o ponto volta em revisões cada vez mais espaçadas e na revisão geral antes da prova.` : "",
      p.reincidencias ? `O erro já voltou ${p.reincidencias === 1 ? "uma vez" : p.reincidencias + " vezes"}.` : "",
      p.causaPendente ? "Há registro antigo sem causa. Corrija o registro para completar o diagnóstico." : "",
    ].filter(Boolean).join(" ");

  raiz.innerHTML = `<div class="pilha"><h1 tabindex="-1">${esc(ponto.nome)}</h1>
      <div class="linha">${p ? pill(p.situacao, SITUACOES[p.situacao]) : ""}<span class="apoio">${esc(assunto ? cat.onde(assunto.disciplinaId, assunto.id) : "")}</span></div>
      <p id="resumo-ponto">${resumo}</p>
      <div class="linha">${p ? `<a class="botao pri" href="${link("revisar", ponto.id)}">Registrar uma revisão</a>` : ""}${p && p.situacao === "tratar" ? `<a class="botao" href="${link("tratar", ponto.id)}">Escrever o que mudei</a>` : ""}${p && p.voltarTeoria ? `<button type="button" data-acao="teoria">Já revi a teoria hoje</button>` : ""}</div></div>
    <section class="bloco"><h2>Histórico do ponto</h2><div class="pilha" id="historico">
      ${tentativas.length ? tentativas.map((t) => {
        const cod = app.nucleo.leitura(t);
        return `<article class="cartao" data-tentativa="${esc(t.id)}"><div class="topo"><span class="data">${br(t.data)}${ORIGENS[t.origem] ? " · " + ORIGENS[t.origem] : t.sessaoId ? " · Sessão" : ""}</span>${pill(cod, LEITURAS[cod])}</div>
          <p class="apoio">${t.modo === "memoria" ? "Tentativa de memória, sem questão." : `Você marcou ${esc(t.marquei)}, e o gabarito é ${esc(t.gabarito)}.`}${t.referencia ? " " + esc(t.referencia) : ""}</p>
          ${cod !== "ac" ? `<p>${t.causa ? `<b>${esc(t.causa)}.</b> ${esc(fraseDaCausa(t.causa))}` : `<span class="apoio">Falta dizer a causa.</span>`}</p>` : ""}
          ${t.mudanca ? `<p>${esc(t.mudanca)}</p>` : cod !== "ac" ? `<p class="apoio">Falta escrever o que você mudou no material.</p>` : ""}
          <div class="linha"><a class="botao" href="${link("editar", t.id)}">Corrigir</a><button type="button" class="perigo" data-apagar="${esc(t.id)}">Apagar</button></div></article>`;
      }).join("") : `<p class="vazio">Nenhuma tentativa.</p>`}</div>
    </section>
    <section class="bloco"><h2>Organize este ponto</h2>
      <details><summary>Mudar o nome</summary><form id="form-nome" class="pilha" novalidate>
        <div class="campo"><label for="f-nome">Nome do ponto</label><input type="text" id="f-nome" value="${esc(ponto.nome)}" autocomplete="off"></div>
        <div class="linha"><button type="submit">Salvar o nome</button></div></form></details>
      <details><summary>Mudar de assunto</summary><form id="form-mover" class="pilha" novalidate>
        ${camposDeAssunto(cat, { disciplinaId: assunto && !assunto.provisorio ? assunto.disciplinaId : "", assuntoId: assunto && !assunto.provisorio ? assunto.id : "", opcional: false, rotuloAssunto: "Em qual assunto fica este ponto?" })}
        <p class="apoio">O histórico vai junto com o ponto.</p>
        <div class="linha"><button type="submit">Mover o ponto</button></div></form></details>
      ${outros.length ? `<details><summary>Juntar com outro ponto que era o mesmo</summary><form id="form-juntar" class="pilha" novalidate>
        <div class="campo"><label for="f-outro">Qual é o outro ponto?</label><input type="text" id="f-outro" list="lista-outros" autocomplete="off"><datalist id="lista-outros">${outros.slice(0, 500).map((x) => `<option value="${esc(x.nome)}">`).join("")}</datalist></div>
        <p class="apoio">As tentativas do outro ponto passam para este, e a situação é recalculada com a sequência completa. O nome que fica é o deste ponto.</p>
        <div class="linha"><button type="submit">Juntar os dois pontos</button></div></form></details>` : ""}
      <div id="erros" aria-live="assertive"></div>
    </section>
    <p><a href="#pontos">Voltar para os pontos</a></p>`;

  ligarAssunto(raiz, app);
  raiz.addEventListener("click", async (ev) => {
    const b = ev.target.closest("button");
    if (!b) return;
    if (b.dataset.apagar) {
      if (!confirmar(b, "Sim, apagar este registro")) return;
      await app.guardar(() => app.caderno.apagar("tentativas", b.dataset.apagar));
      app.dizer("O registro foi apagado, e a situação do ponto foi recalculada.");
      app.redesenhar();
    } else if (b.dataset.acao === "teoria") {
      const novo = app.nucleo.registrarTeoriaRevista(app.caderno.diario, { pontoId: ponto.id, data: app.hoje, agora: Date.now() });
      await app.guardar(() => app.caderno.aplicar(novo));
      app.dizer("Anotado. O ponto volta para a revisão com questão a partir de amanhã.");
      app.redesenhar();
    }
  });
  $("#form-nome", raiz).addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const nome = $("#f-nome", raiz).value.trim();
    if (!nome) return mostrarErros(raiz, ["Escreva o nome do ponto."], "#f-nome");
    const igual = app.nucleo.acharPontoPorNome(app.caderno.diario, nome);
    if (igual && igual.id !== ponto.id) return mostrarErros(raiz, ["Já existe outro ponto com esse nome. Se os dois são o mesmo, use a opção de juntar."], "#f-nome");
    await app.guardar(() => app.caderno.atualizar("pontos", ponto.id, { nome }));
    app.dizer("O nome foi mudado.");
    app.redesenhar();
  });
  $("#form-mover", raiz).addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const assuntoId = await assuntoEscolhido(raiz, app);
    if (!assuntoId) return mostrarErros(raiz, ["Escolha a disciplina e o assunto de destino."], "#f-assunto");
    const novo = app.nucleo.moverPonto(app.caderno.diario, { pontoId: ponto.id, assuntoId, agora: Date.now() });
    await app.guardar(() => app.caderno.aplicar(novo));
    app.dizer("O ponto mudou de assunto.");
    app.redesenhar();
  });
  const juntar = $("#form-juntar", raiz);
  if (juntar) {
    juntar.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const outro = app.nucleo.acharPontoPorNome(app.caderno.diario, $("#f-outro", raiz).value);
      if (!outro || outro.id === ponto.id) return mostrarErros(raiz, ["Escolha na lista o outro ponto, pelo nome."], "#f-outro");
      const novo = app.nucleo.fundirPontos(app.caderno.diario, { origemId: outro.id, destinoId: ponto.id, agora: Date.now() });
      await app.guardar(() => app.caderno.aplicar(novo));
      app.dizer("Os dois pontos foram juntados.");
      app.redesenhar();
    });
  }
}

export function desenhar(raiz, rota, app) {
  if (rota.nome === "ponto") telaPonto(raiz, rota, app);
  else if (rota.args[0] === "sessoes") telaSessoes(raiz, rota, app);
  else telaLista(raiz, rota, app);
}
