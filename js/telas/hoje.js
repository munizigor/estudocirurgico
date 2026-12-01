// Tela do dia: o que fazer hoje, em listas separadas e na ordem do método.
// Primeiro o que falta tratar, depois a teoria, depois a revisão com questão (com teto) e só então as questões novas.

import { $, esc, br, brCurta, diaDaSemana, plural, link, pill, LEITURAS, SITUACOES } from "./base.js";

const iPhone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const naTelaInicial = () => navigator.standalone === true || (globalThis.matchMedia && matchMedia("(display-mode: standalone)").matches);

// Avisos sobre a guarda do diário. Aparecem no alto da tela do dia.
export function avisos(app) {
  const c = app.caderno;
  const saida = [];
  if (c.armazenamento === "indisponivel") {
    saida.push(`<div class="aviso alerta" id="aviso-armazenamento"><p><b>Este navegador não deixou guardar o diário.</b> Ele vale só com esta página aberta.</p><p><a href="#mais/copia">Guardar cópia</a></p></div>`);
  } else if (app.semBanco) {
    saida.push(`<div class="aviso alerta" id="aviso-armazenamento"><p><b>Este navegador guarda só uma parte do diário.</b> Sessões, simulados e a prova escolhida se perdem ao fechar a página.</p></div>`);
  } else if (c.armazenamento === "comum" && iPhone() && !naTelaInicial() && !(app.prefs.dicaTelaInicial > Date.now() - 7 * 86400000)) {
    saida.push(`<div class="aviso" id="aviso-armazenamento"><p><b>Adicione o caderno à tela inicial.</b> O iPhone pode apagar o diário depois de sete dias sem uso. Toque em Compartilhar e em Adicionar à Tela de Início.</p><div class="linha"><button type="button" data-acao="dispensar-dica">Entendi</button></div></div>`);
  }
  const l = c.lembreteDeCopia();
  if (l.atrasada) {
    const motivo = l.motivo === "nunca" ? "O diário ainda não tem cópia."
      : l.motivo === "dias" ? `A última cópia tem ${plural(l.diasDesdeCopia, "dia", "dias")}.`
        : `${plural(l.registrosNovos, "registro novo", "registros novos")} desde a última cópia.`;
    saida.push(`<p class="aviso alerta" id="aviso-copia"><span>${motivo} <a href="#mais/copia">Guardar cópia</a></span></p>`);
  }
  if (app.temExemplo()) {
    saida.push(`<div class="aviso" id="aviso-exemplo"><p>O ponto sobre penas vedadas é um exemplo. Ele some no seu primeiro registro.</p><div class="linha"><button type="button" data-acao="apagar-exemplo">Apagar o exemplo</button></div></div>`);
  }
  const aClassificar = app.calc.aClassificar.filter((p) => !(app.cat.ponto(p.pontoId) || {}).exemplo);
  if (aClassificar.length) {
    saida.push(`<p class="aviso" id="aviso-classificar"><span>${aClassificar.length === 1 ? "1 ponto antigo está sem assunto." : `${aClassificar.length} pontos antigos estão sem assunto.`} <a href="#classificar">Classificar</a></span></p>`);
  }
  return saida.join("");
}

function textoDoMotivo(m) {
  if (m.principal === "erro-com-certeza") return "Erro com certeza na última tentativa.";
  if (m.principal === "reincidencia") return `O erro já voltou ${m.reincidencias === 1 ? "uma vez" : m.reincidencias + " vezes"}.`;
  if (m.principal === "atraso") return `Atrasada há ${plural(m.atrasoDias, "dia", "dias")}.`;
  return "Vence hoje.";
}

function cartaoDoPonto(app, p, corpo, acoes) {
  return `<article class="cartao" data-ponto="${esc(p.pontoId)}">
    <div class="topo"><b>${esc(p.nome)}</b>${pill(p.situacao, SITUACOES[p.situacao])}</div>
    <p class="apoio">${esc(app.cat.onde(p.disciplinaId, p.assuntoId))}</p>
    ${corpo}
    <div class="linha">${acoes}</div>
  </article>`;
}

// As listas sem teto podem ficar longas num diário de meses. A tela desenha o começo de cada uma, e o resto vem a pedido.
const LOTE = 8;
const limites = { sessoes: LOTE, tratar: LOTE, teoria: LOTE };
function emLotes(lista, chave, desenharItem, nome) {
  const resto = lista.length - limites[chave];
  return lista.slice(0, limites[chave]).map(desenharItem).join("")
    + (resto > 0 ? `<div class="linha"><button type="button" data-acao="mais" data-lista="${chave}">Mostrar mais ${resto === 1 ? "1 " + nome[0] : Math.min(resto, 40) + " " + nome[1]}${resto > 40 ? ", de " + resto : ""}</button></div>` : "");
}

function desenharHoje(raiz, app) {
  const h = app.calc.hoje;
  const cat = app.cat;
  const prova = cat.concurso.dataProva;
  const partes = [];

  let cabecalho = `${diaDaSemana(app.hoje)}, ${br(app.hoje)}.`;
  if (h.retaFinal.diasParaProva !== null && h.retaFinal.diasParaProva >= 0) {
    cabecalho += h.retaFinal.diasParaProva === 0 ? " A prova é hoje." : ` ${h.retaFinal.diasParaProva === 1 ? "Falta 1 dia" : `Faltam ${h.retaFinal.diasParaProva} dias`} para a prova.`;
  }
  partes.push(`<div class="pilha"><h1 tabindex="-1">Hoje</h1><p class="apoio">${cabecalho}</p></div>`);
  partes.push(avisos(app));

  if (app.decisao && app.decisao.assuntoId && cat.assunto(app.decisao.assuntoId)) {
    partes.push(`<p class="aviso bom" id="decisao">Foco da semana: ${esc(cat.nomeDoAssunto(app.decisao.assuntoId))}.</p>`);
  }

  if (h.retaFinal.ativa) {
    partes.push(`<section class="bloco" id="s-reta"><h2>Revisão geral antes da prova</h2>
      <p class="apoio">${plural(h.retaFinal.itens.length, "ponto", "pontos")}, com as suas anotações.</p>
      <div class="linha"><a class="botao" href="#retafinal">Abrir</a></div></section>`);
  }

  const nTratar = h.tratar.pontos.length + h.tratar.sessoes.length;
  if (nTratar) {
    partes.push(`<section class="bloco" id="s-tratar"><h2>Tratar (${nTratar})</h2>
      ${emLotes(h.tratar.sessoes, "sessoes", (s) => `<article class="cartao" data-sessao="${esc(s.sessaoId)}">
        <div class="topo"><b>Sessão de ${brCurta(s.data)}, ${esc(cat.nomeDaDisciplina(s.disciplinaId))}</b>${pill("tratar", "Falta detalhar")}</div>
        <p class="apoio">${s.faltamDetalhar === 1 ? "Falta detalhar 1 questão" : `Faltam detalhar ${s.faltamDetalhar} questões`} das ${s.total}.</p>
        <div class="linha"><a class="botao pri" href="${link("detalhar", s.sessaoId)}">Detalhar</a></div></article>`, ["sessão", "sessões"])}
      ${emLotes(h.tratar.pontos, "tratar", (p) => cartaoDoPonto(app, p,
        `<p class="apoio">${LEITURAS[p.ultimaLeitura]} em ${brCurta(p.ultimaData)}. Falta anotar a mudança no material.</p>`,
        `<a class="botao pri" href="${link("tratar", p.pontoId)}">Anotar a mudança</a>`), ["ponto", "pontos"])}
    </section>`);
  }

  if (h.voltarTeoria.length) {
    partes.push(`<section class="bloco" id="s-teoria"><h2>Voltar à teoria (${h.voltarTeoria.length})</h2>
      <p class="apoio">Dois erros seguidos. Estude antes da próxima questão.</p>
      ${emLotes(h.voltarTeoria, "teoria", (p) => cartaoDoPonto(app, p,
        p.teoriaRevisoes > 0 ? `<p class="apoio">Teoria já revista ${p.teoriaRevisoes === 1 ? "uma vez" : p.teoriaRevisoes + " vezes"}, e o erro voltou. Refaça o diagnóstico.</p>` : "",
        `<button type="button" class="pri" data-acao="teoria" data-id="${esc(p.pontoId)}">Revi a teoria</button><a class="botao" href="${link("ponto", p.pontoId)}">Ver o ponto</a>`), ["ponto", "pontos"])}
    </section>`);
  }

  const r = h.revisar;
  const resumoDoTeto = `${r.feitasHoje} de ${r.teto} feitas hoje. Use uma questão diferente em cada ponto.`;
  partes.push(`<section class="bloco" id="s-revisar"><h2>Revisar (${r.itens.length})</h2>
    <p class="apoio" id="resumo-teto">${resumoDoTeto}</p>
    ${r.itens.length ? r.itens.map((p) => cartaoDoPonto(app, p,
      `<p class="apoio">${textoDoMotivo(p.motivo)}</p>`,
      `<a class="botao pri" href="${link("revisar", p.pontoId)}">Revisar</a>`)).join("")
      : `<p class="vazio">${r.foraDoTeto ? "Teto de hoje cumprido." : "Nenhuma revisão para hoje."}</p>`}
    ${r.foraDoTeto ? `<p class="apoio" id="fora-do-teto">${r.foraDoTeto === 1 ? "Mais 1 ponto vencido fica" : `Mais ${r.foraDoTeto} pontos vencidos ficam`} para depois, pelo teto. <a href="#mais/concurso">Mudar o teto</a></p>` : ""}
  </section>`);

  const t = h.testar.itens;
  const itemDeTeste = (x) => `<article class="cartao">
    <div class="topo"><b>${esc(cat.nomeDoAssunto(x.assuntoId))}</b>${pill("neutra", x.tipo === "nunca" ? "Nunca testado" : "Frio")}</div>
    <p class="apoio">${esc(cat.nomeDaDisciplina(x.disciplinaId))}${x.tipo === "nunca" ? "" : `. Última questão há ${x.diasSemQuestao} dias`}.</p>
    <div class="linha"><a class="botao" href="#registrar?d=${encodeURIComponent(x.disciplinaId)}&a=${encodeURIComponent(x.assuntoId)}">Registrar sessão</a></div></article>`;
  partes.push(`<section class="bloco" id="s-testar"><h2>Questões novas</h2>
    ${t.length ? `<p class="apoio">${plural(t.length, "assunto", "assuntos")} sem questão nos últimos 30 dias, por peso na prova.</p>
      ${t.slice(0, 3).map(itemDeTeste).join("")}
      ${t.length > 3 ? `<details><summary>Ver mais assuntos</summary><div class="pilha">${t.slice(3, 40).map(itemDeTeste).join("")}${t.length > 40 ? `<p class="apoio">E mais ${t.length - 40}.</p>` : ""}</div></details>` : ""}`
      : `<p class="vazio">Todos os assuntos têm questão recente.</p>`}
    <div class="linha"><a class="botao pri" href="#registrar">Registrar sessão</a></div>
  </section>`);

  raiz.innerHTML = partes.join("");

  raiz.addEventListener("click", async (ev) => {
    const b = ev.target.closest("button[data-acao]");
    if (!b) return;
    if (b.dataset.acao === "mais") {
      limites[b.dataset.lista] += 40;
      const rolagem = window.scrollY;
      await app.redesenhar();
      window.scrollTo(0, rolagem);
    } else if (b.dataset.acao === "teoria") {
      b.disabled = true;
      const novo = app.nucleo.registrarTeoriaRevista(app.caderno.diario, { pontoId: b.dataset.id, data: app.hoje, agora: Date.now() });
      await app.guardar(() => app.caderno.aplicar(novo));
      app.dizer("Anotado. O ponto volta à revisão amanhã.");
      app.redesenhar();
    } else if (b.dataset.acao === "apagar-exemplo") {
      await app.removerExemplo();
      app.dizer("Exemplo apagado.");
      app.redesenhar();
    } else if (b.dataset.acao === "dispensar-dica") {
      app.salvarPref("dicaTelaInicial", Date.now());
      $("#aviso-armazenamento", raiz).remove();
    }
  });
}

const MOTIVOS_DA_RETA = { "erro-com-certeza": "Teve erro com certeza", reincidencia: "erro voltou", "nao-resolvido": "não resolvido" };

function desenharRetaFinal(raiz, app) {
  const ativa = app.calc.hoje.retaFinal;
  const reta = ativa.ativa ? ativa : app.nucleo.calcularRetaFinal(app.caderno.diario, app.hoje, { concursoId: app.caderno.concursoAtivo });
  const limite = 60;
  raiz.innerHTML = `<div class="pilha"><h1 tabindex="-1">Revisão geral</h1>
    <p class="apoio">${reta.diasParaProva === null ? "Sem data de prova informada." : reta.diasParaProva < 0 ? "A data da prova já passou." : reta.diasParaProva === 0 ? "A prova é hoje." : `${reta.diasParaProva === 1 ? "Falta 1 dia" : `Faltam ${reta.diasParaProva} dias`} para a prova.`}
    Pontos que já deram trabalho, por peso na prova. Releia as anotações.</p></div>
    ${reta.itens.length ? reta.itens.slice(0, limite).map((p) => {
      const notas = p.anotacoes;
      return `<article class="cartao"><div class="topo"><b>${esc(p.nome)}</b>${pill(p.situacao, SITUACOES[p.situacao])}</div>
        <p class="apoio">${esc(app.cat.onde(p.disciplinaId, p.assuntoId))}. ${p.motivos.map((m) => MOTIVOS_DA_RETA[m]).join(", ")}.</p>
        ${notas.length ? `<ul>${notas.map((n) => `<li><span class="data">${brCurta(n.data)}</span> ${esc(n.texto)}</li>`).join("")}</ul>` : `<p class="apoio">Sem anotação.</p>`}
        <div class="linha"><a class="botao" href="${link("ponto", p.pontoId)}">Ver o ponto</a></div></article>`;
    }).join("") + (reta.itens.length > limite ? `<p class="apoio">E mais ${reta.itens.length - limite} pontos.</p>` : "")
      : `<p class="vazio">Nenhum ponto por enquanto.</p>`}
    <p><a href="#hoje">Voltar</a></p>`;
}

export function desenhar(raiz, rota, app) {
  if (rota.nome === "retafinal") desenharRetaFinal(raiz, app);
  else desenharHoje(raiz, app);
}
