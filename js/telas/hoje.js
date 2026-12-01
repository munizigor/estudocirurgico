// Tela do dia: o que fazer hoje, em listas separadas e na ordem do método.
// Primeiro o que falta tratar, depois a teoria, depois a revisão com questão (com teto) e só então as questões novas.

import { $, esc, br, brCurta, diaDaSemana, plural, link, pill, FRASES, SITUACOES } from "./base.js";

const iPhone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const naTelaInicial = () => navigator.standalone === true || (globalThis.matchMedia && matchMedia("(display-mode: standalone)").matches);

// Avisos sobre a guarda do diário. Aparecem no alto da tela do dia.
export function avisos(app) {
  const c = app.caderno;
  const saida = [];
  if (c.armazenamento === "indisponivel") {
    saida.push(`<div class="aviso alerta" id="aviso-armazenamento"><p><b>Este navegador não deixou guardar o diário.</b> O que você registrar vale só enquanto esta página estiver aberta. Guarde uma cópia antes de fechar, ou abra o caderno fora do modo anônimo.</p><p><a href="#mais/copia">Guardar uma cópia agora</a></p></div>`);
  } else if (app.semBanco) {
    saida.push(`<div class="aviso alerta" id="aviso-armazenamento"><p><b>Este navegador guarda só uma parte do diário.</b> As questões registradas uma a uma ficam guardadas, mas as sessões, os simulados e a prova escolhida se perdem ao fechar a página. Prefira abrir o caderno em outro navegador.</p></div>`);
  } else if (c.armazenamento === "comum" && iPhone() && !naTelaInicial() && !(app.prefs.dicaTelaInicial > Date.now() - 7 * 86400000)) {
    saida.push(`<div class="aviso" id="aviso-armazenamento"><p><b>Adicione o caderno à tela inicial do iPhone.</b> O navegador pode apagar o diário depois de sete dias sem uso, e o caderno na tela inicial reduz esse risco. Toque em Compartilhar e depois em Adicionar à Tela de Início.</p><div class="linha"><button type="button" data-acao="dispensar-dica">Entendi</button></div></div>`);
  }
  const l = c.lembreteDeCopia();
  if (l.atrasada) {
    const motivo = l.motivo === "nunca" ? "Você ainda não guardou nenhuma cópia do diário, e ele fica só neste aparelho."
      : l.motivo === "dias" ? `Faz ${plural(l.diasDesdeCopia, "dia", "dias")} que você guardou a última cópia do diário.`
        : `Você fez ${plural(l.registrosNovos, "registro", "registros")} desde a última cópia do diário.`;
    saida.push(`<div class="aviso alerta" id="aviso-copia"><p>${motivo}</p><p><a href="#mais/copia">Guardar uma cópia agora</a></p></div>`);
  }
  if (app.temExemplo()) {
    saida.push(`<div class="aviso" id="aviso-exemplo"><p>O ponto sobre penas vedadas é um exemplo, para você ver o caderno funcionando. Ele some sozinho quando você fizer o seu primeiro registro.</p><div class="linha"><button type="button" data-acao="apagar-exemplo">Apagar o exemplo agora</button></div></div>`);
  }
  const aClassificar = app.calc.aClassificar.filter((p) => !(app.cat.ponto(p.pontoId) || {}).exemplo);
  if (aClassificar.length) {
    saida.push(`<div class="aviso" id="aviso-classificar"><p>${aClassificar.length === 1 ? "Um ponto do seu diário antigo ainda está sem disciplina e assunto." : `${aClassificar.length} pontos do seu diário antigo ainda estão sem disciplina e assunto.`} Enquanto isso, eles não entram na leitura por assunto.</p><p><a href="#classificar">Classificar os pontos</a></p></div>`);
  }
  return saida.join("");
}

function textoDoMotivo(m) {
  if (m.principal === "erro-com-certeza") return "Vem primeiro porque você errou tendo certeza na última tentativa.";
  if (m.principal === "reincidencia") return `Vem antes porque o erro já voltou ${m.reincidencias === 1 ? "uma vez" : m.reincidencias + " vezes"} neste ponto.`;
  if (m.principal === "atraso") return `A revisão está atrasada há ${plural(m.atrasoDias, "dia", "dias")}.`;
  return "A revisão está marcada para hoje.";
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

  let cabecalho = `Hoje é ${diaDaSemana(app.hoje)}, ${br(app.hoje)}.`;
  if (h.retaFinal.diasParaProva !== null && h.retaFinal.diasParaProva >= 0) {
    cabecalho += h.retaFinal.diasParaProva === 0 ? " A prova é hoje." : ` ${h.retaFinal.diasParaProva === 1 ? "Falta 1 dia" : `Faltam ${h.retaFinal.diasParaProva} dias`} para a prova.`;
  }
  partes.push(`<div class="pilha"><h1 tabindex="-1">Veja o que fazer hoje</h1><p class="apoio">${cabecalho}</p></div>`);
  partes.push(avisos(app));

  if (app.decisao && app.decisao.assuntoId && cat.assunto(app.decisao.assuntoId)) {
    partes.push(`<p class="aviso bom" id="decisao">Na leitura de ${brCurta(app.decisao.em)}, você decidiu colocar mais tempo em ${esc(cat.nomeDoAssunto(app.decisao.assuntoId))}.</p>`);
  }

  if (h.retaFinal.ativa) {
    partes.push(`<section class="bloco" id="s-reta"><h2>A prova está perto, e é hora da revisão geral</h2>
      <p class="apoio">A revisão geral reúne ${plural(h.retaFinal.itens.length, "ponto", "pontos")} que já deram trabalho, com as anotações que você fez em cada um. A lista do dia continua valendo ao lado dela.</p>
      <div class="linha"><a class="botao" href="#retafinal">Abrir a revisão geral</a></div></section>`);
  }

  const nTratar = h.tratar.pontos.length + h.tratar.sessoes.length;
  if (nTratar) {
    partes.push(`<section class="bloco" id="s-tratar"><h2>Comece tratando o que ficou sem anotação</h2>
      <p class="apoio">${nTratar === 1 ? "Este item pede" : `Estes ${nTratar} itens pedem`} escrita, e não questão. Por isso não ${nTratar === 1 ? "entra" : "entram"} no teto de revisões.</p>
      ${emLotes(h.tratar.sessoes, "sessoes", (s) => `<article class="cartao" data-sessao="${esc(s.sessaoId)}">
        <div class="topo"><b>Sessão de ${brCurta(s.data)}, ${esc(cat.nomeDaDisciplina(s.disciplinaId))}</b>${pill("tratar", "Falta detalhar")}</div>
        <p class="apoio">${s.faltamDetalhar === 1 ? "Falta detalhar 1 questão" : `Faltam detalhar ${s.faltamDetalhar} questões`} das ${s.total} da sessão. Enquanto isso, elas contam como não acertadas.</p>
        <div class="linha"><a class="botao pri" href="${link("detalhar", s.sessaoId)}">Detalhar as questões</a></div></article>`, ["sessão", "sessões"])}
      ${emLotes(h.tratar.pontos, "tratar", (p) => cartaoDoPonto(app, p,
        `<p class="apoio">Em ${brCurta(p.ultimaData)}, ${FRASES[p.ultimaLeitura]}, e ainda falta escrever o que você mudou no material.</p>`,
        `<a class="botao pri" href="${link("tratar", p.pontoId)}">Escrever o que mudei</a>`), ["ponto", "pontos"])}
    </section>`);
  }

  if (h.voltarTeoria.length) {
    partes.push(`<section class="bloco" id="s-teoria"><h2>Volte à teoria destes pontos antes de fazer outra questão</h2>
      <p class="apoio">Você errou as duas últimas tentativas de cada um. Uma terceira questão sem estudo só repete o erro, então eles saem da revisão com questão até você rever o conteúdo.</p>
      ${emLotes(h.voltarTeoria, "teoria", (p) => cartaoDoPonto(app, p,
        p.teoriaRevisoes > 0 ? `<p class="apoio">Você já reviu a teoria deste ponto ${p.teoriaRevisoes === 1 ? "uma vez" : p.teoriaRevisoes + " vezes"} e o erro voltou. Vale refazer o diagnóstico, porque a causa pode ser outra.</p>` : "",
        `<button type="button" class="pri" data-acao="teoria" data-id="${esc(p.pontoId)}">Já revi a teoria hoje</button><a class="botao" href="${link("ponto", p.pontoId)}">Ver o ponto</a>`), ["ponto", "pontos"])}
    </section>`);
  }

  const r = h.revisar;
  const resumoDoTeto = r.teto === 0 ? "O seu teto de revisões por dia está em zero."
    : `O seu teto é de ${plural(r.teto, "revisão", "revisões")} por dia${r.feitasHoje ? `, e você já fez ${r.feitasHoje} hoje` : ""}.`;
  partes.push(`<section class="bloco" id="s-revisar"><h2>Revise estes pontos com uma questão diferente</h2>
    <p class="apoio" id="resumo-teto">${resumoDoTeto} A revisão vem antes das questões novas.</p>
    ${r.itens.length ? r.itens.map((p) => cartaoDoPonto(app, p,
      `<p class="apoio">${textoDoMotivo(p.motivo)}</p>`,
      `<a class="botao pri" href="${link("revisar", p.pontoId)}">Registrar a revisão</a>`)).join("")
      : `<p class="vazio">${r.foraDoTeto ? "Você já fez as revisões que cabem no teto de hoje." : "Nenhuma revisão com questão está marcada para hoje."}</p>`}
    ${r.foraDoTeto ? `<p class="apoio" id="fora-do-teto">${r.foraDoTeto === 1 ? "Outro ponto vencido ficou" : `Outros ${r.foraDoTeto} pontos vencidos ficaram`} para os próximos dias, porque ${r.foraDoTeto === 1 ? "passa" : "passam"} do teto. Você muda o teto em <a href="#mais/concurso">Mais, Prova e rotina</a>.</p>` : ""}
  </section>`);

  const t = h.testar.itens;
  const itemDeTeste = (x) => `<article class="cartao">
    <div class="topo"><b>${esc(cat.nomeDoAssunto(x.assuntoId))}</b>${pill("neutra", x.tipo === "nunca" ? "Nunca testado" : "Sem questão recente")}</div>
    <p class="apoio">${esc(cat.nomeDaDisciplina(x.disciplinaId))}. ${x.tipo === "nunca" ? "Você ainda não registrou questão deste assunto." : `A última questão foi há ${x.diasSemQuestao} dias.`}</p>
    <div class="linha"><a class="botao" href="#registrar?d=${encodeURIComponent(x.disciplinaId)}&a=${encodeURIComponent(x.assuntoId)}">Registrar sessão deste assunto</a></div></article>`;
  partes.push(`<section class="bloco" id="s-testar"><h2>Depois da revisão, faça questões novas</h2>
    ${t.length ? `<p class="apoio">O edital tem ${plural(t.length, "assunto", "assuntos")} que você nunca testou ou que está há mais de 30 dias sem questão. A lista começa pelas disciplinas que mais pesam na prova.</p>
      ${t.slice(0, 3).map(itemDeTeste).join("")}
      ${t.length > 3 ? `<details><summary>Ver mais assuntos para testar</summary><div class="pilha">${t.slice(3, 40).map(itemDeTeste).join("")}${t.length > 40 ? `<p class="apoio">A lista continua com mais ${t.length - 40} assuntos. Eles aparecem aqui conforme você testa os primeiros.</p>` : ""}</div></details>` : ""}`
      : `<p class="vazio">Todos os assuntos do edital têm questão nos últimos 30 dias.</p>`}
    <div class="linha"><a class="botao pri" href="#registrar">Registrar uma sessão de questões</a></div>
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
      app.dizer("Anotado. O ponto volta para a revisão com questão a partir de amanhã.");
      app.redesenhar();
    } else if (b.dataset.acao === "apagar-exemplo") {
      await app.removerExemplo();
      app.dizer("O exemplo foi apagado.");
      app.redesenhar();
    } else if (b.dataset.acao === "dispensar-dica") {
      app.salvarPref("dicaTelaInicial", Date.now());
      $("#aviso-armazenamento", raiz).remove();
    }
  });
}

const MOTIVOS_DA_RETA = { "erro-com-certeza": "já teve erro com certeza", reincidencia: "o erro voltou", "nao-resolvido": "ainda não está resolvido" };

function desenharRetaFinal(raiz, app) {
  const ativa = app.calc.hoje.retaFinal;
  const reta = ativa.ativa ? ativa : app.nucleo.calcularRetaFinal(app.caderno.diario, app.hoje, { concursoId: app.caderno.concursoAtivo });
  const limite = 60;
  raiz.innerHTML = `<div class="pilha"><h1 tabindex="-1">Esta é a revisão geral antes da prova</h1>
    <p class="apoio">${reta.diasParaProva === null ? "Você ainda não informou a data da prova, então esta lista não é ativada sozinha." : reta.diasParaProva < 0 ? "A data da prova já passou." : reta.diasParaProva === 0 ? "A prova é hoje." : `${reta.diasParaProva === 1 ? "Falta 1 dia" : `Faltam ${reta.diasParaProva} dias`} para a prova.`}
    Aqui estão os pontos que já tiveram erro com certeza, os que voltaram a dar erro e os que ainda não estão resolvidos, começando pelas disciplinas que mais pesam. Releia o que você anotou em cada um.</p></div>
    ${reta.itens.length ? reta.itens.slice(0, limite).map((p) => {
      const notas = p.anotacoes;
      return `<article class="cartao"><div class="topo"><b>${esc(p.nome)}</b>${pill(p.situacao, SITUACOES[p.situacao])}</div>
        <p class="apoio">${esc(app.cat.onde(p.disciplinaId, p.assuntoId))}. Está aqui porque ${p.motivos.map((m) => MOTIVOS_DA_RETA[m]).join(" e ")}.</p>
        ${notas.length ? `<ul>${notas.map((n) => `<li><span class="data">${brCurta(n.data)}</span> ${esc(n.texto)}</li>`).join("")}</ul>` : `<p class="apoio">Este ponto não tem anotação.</p>`}
        <div class="linha"><a class="botao" href="${link("ponto", p.pontoId)}">Ver o ponto</a></div></article>`;
    }).join("") + (reta.itens.length > limite ? `<p class="apoio">A lista tem mais ${reta.itens.length - limite} pontos, das disciplinas de menor peso.</p>` : "")
      : `<p class="vazio">Nenhum ponto entra na revisão geral por enquanto.</p>`}
    <p><a href="#hoje">Voltar para a tela de hoje</a></p>`;
}

export function desenhar(raiz, rota, app) {
  if (rota.nome === "retafinal") desenharRetaFinal(raiz, app);
  else desenharHoje(raiz, app);
}
