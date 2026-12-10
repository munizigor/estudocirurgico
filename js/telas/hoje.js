// Tela do dia: o que fazer hoje, em listas separadas e na ordem do método.
// Na ordem da rotina do livro: primeiro a revisão com questão (com teto), depois a revisão geral quando a prova está perto,
// o que falta tratar, a volta à teoria e só então as questões novas.

import { $, esc, brCurta, plural, link, pill, SITUACOES, RECURSOS } from "./base.js";

const DIA_MS = 86400000;

// O convite para instalar o caderno. No Chrome e no Edge, o botão chama a instalação. No iPhone, o cartão mostra o
// passo a passo do Safari e volta depois de sete dias, porque lá o diário pode ser apagado sem a instalação. Nos outros
// casos, "Agora não" guarda o convite por 30 dias. Com o caderno instalado, ele não aparece.
export function cartaoDeInstalar(app) {
  if (app.abertoInstalado() || app.prefs.instalouEm) return "";
  const d = app.caderno.diario;
  const registrou = d.tentativas.some((t) => !t.apagadoEm && !t.exemplo) || d.sessoes.some((x) => !x.apagadoEm && !x.exemplo);
  if (app.podeInstalarDireto()) {
    if (app.prefs.instalarDispensado > Date.now() - 30 * DIA_MS) return "";
    return `<div class="aviso" id="aviso-instalar"><p><b>Instale o caderno neste aparelho.</b> Ele ganha um ícone na tela inicial, abre sem a barra do navegador e o diário fica mais protegido.</p>
      <div class="linha"><button type="button" class="pri" data-acao="instalar">Instalar</button><button type="button" data-acao="dispensar-instalar">Agora não</button></div></div>`;
  }
  if (app.ehIphone()) {
    if (app.prefs.dicaTelaInicial > Date.now() - 7 * DIA_MS) return "";
    return `<div class="aviso" id="aviso-instalar"><p><b>Adicione o caderno à Tela de Início.</b> Sem isso, o iPhone pode apagar o diário depois de sete dias sem uso. No Safari, toque em Compartilhar e depois em Adicionar à Tela de Início.</p>
      ${registrou ? `<p>O caderno da Tela de Início não vê o que ficou aqui no Safari. Antes de adicionar, <a href="#mais/copia">guarde uma cópia</a>, e depois traga essa cópia no caderno novo.</p>` : ""}
      <div class="linha"><button type="button" data-acao="dispensar-dica">Entendi</button></div></div>`;
  }
  return "";
}

// O convite para o lembrete do dia. Aparece com o caderno instalado, depois do primeiro registro do aluno,
// enquanto ele não respondeu ao pedido de autorização e não tocou em "Agora não".
// No iPhone não há lembrete sem servidor, mas o número no ícone depende da mesma autorização, e é isso que o cartão oferece.
function cartaoDoLembrete(app) {
  if (!app.abertoInstalado() || app.permissaoDeNotificar() !== "default" || app.prefs.lembreteDispensado) return "";
  const d = app.caderno.diario;
  const registrou = d.tentativas.some((t) => !t.apagadoEm && !t.exemplo) || d.sessoes.some((x) => !x.apagadoEm && !x.exemplo);
  if (!registrou) return "";
  const texto = app.temDespertar()
    ? "<b>Quer um lembrete nos dias com revisão?</b> O caderno avisa no máximo uma vez por dia, entre 8h e 22h, e só se você ainda não o abriu naquele dia."
    : "<b>Quer ver no ícone quantos itens há para hoje?</b> Para mostrar esse número, o aparelho pede a sua autorização de notificações.";
  return `<div class="aviso" id="aviso-lembrete"><p>${texto}</p><div class="linha"><button type="button" class="pri" data-acao="ativar-lembrete">${app.temDespertar() ? "Ativar lembrete" : "Mostrar o número"}</button><button type="button" data-acao="dispensar-lembrete">Agora não</button></div></div>`;
}

// Avisos sobre a guarda do diário. Aparecem no alto da tela do dia.
export function avisos(app) {
  const c = app.caderno;
  const saida = [];
  if (c.armazenamento === "indisponivel") {
    saida.push(`<div class="aviso alerta" id="aviso-armazenamento"><p><b>Este navegador não deixou guardar o diário.</b> Ele vale só com esta página aberta.</p><p><a href="#mais/copia">Guardar cópia</a></p></div>`);
  } else if (app.semBanco) {
    saida.push(`<div class="aviso alerta" id="aviso-armazenamento"><p><b>Este navegador guarda só uma parte do diário.</b> Sessões, simulados e a prova escolhida se perdem ao fechar a página.</p></div>`);
  } else {
    const instalar = cartaoDeInstalar(app);
    if (instalar) saida.push(instalar);
  }
  const lembrete = cartaoDoLembrete(app);
  if (lembrete) saida.push(lembrete);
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
    saida.push(`<p class="aviso" id="aviso-classificar"><span>${aClassificar.length === 1 ? "1 ponto antigo está sem disciplina." : `${aClassificar.length} pontos antigos estão sem disciplina.`} <a href="#classificar">Classificar</a></span></p>`);
  }
  return saida.join("");
}

// A matéria do cartão, numa linha curta acima do nome, para o aluno não confundir assuntos de disciplinas diferentes.
function materia(app, disciplinaId) {
  const nome = app.cat.nomeDaDisciplina(disciplinaId);
  return nome ? `<span class="materia">${esc(nome)}</span>` : "";
}

// Na lista de revisão, a etiqueta do cartão diz por que o ponto está ali (o motivo vem do núcleo).
function etiquetaDoMotivo(m) {
  if (m.principal === "erro-com-certeza") return pill("ec", "Erro com certeza");
  if (m.principal === "reincidencia") return pill("ed", m.reincidencias === 1 ? "Erro voltou" : `Erro voltou ${m.reincidencias} vezes`);
  if (m.principal === "atraso") return pill("tratar", `Atrasada ${plural(m.atrasoDias, "dia", "dias")}`);
  return pill("neutra", "Vence hoje");
}

function cartaoDoPonto(app, p, corpo, acoes, etiqueta = pill(p.situacao, SITUACOES[p.situacao])) {
  return `<article class="cartao" data-ponto="${esc(p.pontoId)}">
    ${materia(app, p.disciplinaId)}
    <div class="topo"><b>${esc(p.nome)}</b>${etiqueta}</div>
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
  const partes = [];

  partes.push(`<h1 tabindex="-1">Hoje</h1>`);
  partes.push(avisos(app));

  if (app.decisao && app.decisao.assuntoId && cat.assunto(app.decisao.assuntoId)) {
    partes.push(`<p class="aviso bom" id="decisao">Foco da semana: ${esc(cat.nomeDoAssunto(app.decisao.assuntoId))}.</p>`);
  }

  const r = h.revisar;
  partes.push(`<section class="bloco" id="s-revisar"><h2>Revisar (${r.itens.length})</h2>
    ${r.itens.length ? r.itens.map((p) => cartaoDoPonto(app, p, "",
      `<a class="botao pri" href="${link("revisar", p.pontoId)}">Revisar</a>`, etiquetaDoMotivo(p.motivo) + (p.antesDaProva ? pill("neutra", "Antes da prova") : ""))).join("")
      : `<p class="vazio">${r.foraDoTeto ? "Teto de hoje cumprido." : "Nenhuma revisão para hoje."}</p>`}
  </section>`);

  if (RECURSOS.retaFinal && h.retaFinal.ativa) {
    partes.push(`<section class="bloco" id="s-reta"><h2>Revisão geral antes da prova (${h.retaFinal.itens.length})</h2>
      <div class="linha"><a class="botao" href="#retafinal">Abrir</a></div></section>`);
  }

  const nTratar = h.tratar.pontos.length + h.tratar.sessoes.length;
  if (nTratar) {
    partes.push(`<section class="bloco" id="s-tratar"><h2>Tratar (${nTratar})</h2>
      ${emLotes(h.tratar.sessoes, "sessoes", (s) => `<article class="cartao" data-sessao="${esc(s.sessaoId)}">
        <div class="topo"><b>Sessão de ${brCurta(s.data)}, ${esc(cat.nomeDaDisciplina(s.disciplinaId))}</b>${pill("tratar", s.faltamDetalhar === 1 ? "Falta 1" : `Faltam ${s.faltamDetalhar}`)}</div>
        <div class="linha"><a class="botao pri" href="${link("detalhar", s.sessaoId)}">Detalhar</a></div></article>`, ["sessão", "sessões"])}
      ${emLotes(h.tratar.pontos, "tratar", (p) => cartaoDoPonto(app, p,
        "",
        `<a class="botao pri" href="${link("tratar", p.pontoId)}">Anotar a mudança</a>`), ["ponto", "pontos"])}
    </section>`);
  }

  if (h.voltarTeoria.length) {
    partes.push(`<section class="bloco" id="s-teoria"><h2>Voltar à teoria (${h.voltarTeoria.length})</h2>
      ${emLotes(h.voltarTeoria, "teoria", (p) => cartaoDoPonto(app, p,
        p.teoriaRevisoes > 0 ? `<div>${pill("tratar", "Refazer o diagnóstico")}</div>` : "",
        `<button type="button" class="pri" data-acao="teoria" data-id="${esc(p.pontoId)}">Revi a teoria</button><a class="botao" href="${link("ponto", p.pontoId)}">Ver o ponto</a>`), ["ponto", "pontos"])}
    </section>`);
  }

  const t = RECURSOS.questoesNovas ? h.testar.itens : [];
  const itemDeTeste = (x) => `<article class="cartao">
    ${materia(app, x.disciplinaId)}
    <div class="topo"><b>${esc(cat.nomeDoAssunto(x.assuntoId))}</b>${pill("neutra", x.tipo === "nunca" ? "Nunca testado" : "Frio")}</div>
    <div class="linha"><a class="botao" href="#registrar?d=${encodeURIComponent(x.disciplinaId)}&a=${encodeURIComponent(x.assuntoId)}">Registrar questões</a></div></article>`;
  if (!RECURSOS.questoesNovas) partes.push(`<div class="linha"><a class="botao pri" href="#registrar">Registrar questões</a></div>`);
  else partes.push(`<section class="bloco" id="s-testar"><h2>Questões novas</h2>
    ${t.length ? `${t.slice(0, 3).map(itemDeTeste).join("")}
      ${t.length > 3 ? `<details><summary>Ver mais assuntos</summary><div class="pilha">${t.slice(3, 40).map(itemDeTeste).join("")}</div></details>` : ""}`
      : `<p class="vazio">Todos os assuntos têm questão recente.</p>`}
    <div class="linha"><a class="botao pri" href="#registrar">Registrar questões</a></div>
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
    } else if (b.dataset.acao === "ativar-lembrete") {
      b.disabled = true;
      const ligado = await app.ativarLembrete();
      app.dizer(ligado ? (app.temDespertar() ? "Lembrete ativado. Dá para desligar em Mais." : "Pronto. O ícone vai mostrar os itens de hoje.")
        : "O aparelho não autorizou as notificações. Dá para mudar isso nas configurações dele.");
      app.redesenhar();
    } else if (b.dataset.acao === "dispensar-lembrete") {
      app.salvarPref("lembreteDispensado", true);
      app.dizer("Tudo bem. O lembrete fica em Mais, se mudar de ideia.");
      $("#aviso-lembrete", raiz).remove();
    } else if (b.dataset.acao === "instalar") {
      const r = await app.instalar();
      if (r === "recusado") app.salvarPref("instalarDispensado", Date.now());
      app.dizer(r === "instalado" ? "Caderno instalado. Abra pelo ícone na tela inicial." : "Tudo bem. A instalação fica em Mais.");
      app.redesenhar();
    } else if (b.dataset.acao === "dispensar-instalar") {
      app.salvarPref("instalarDispensado", Date.now());
      app.dizer("Tudo bem. A instalação fica em Mais.");
      $("#aviso-instalar", raiz).remove();
    } else if (b.dataset.acao === "dispensar-dica") {
      app.salvarPref("dicaTelaInicial", Date.now());
      $("#aviso-instalar", raiz).remove();
    }
  });
}

function desenharRetaFinal(raiz, app) {
  const ativa = app.calc.hoje.retaFinal;
  const reta = ativa.ativa ? ativa : app.nucleo.calcularRetaFinal(app.caderno.diario, app.hoje, { concursoId: app.caderno.concursoAtivo });
  const limite = 60;
  raiz.innerHTML = `<div class="pilha"><h1 tabindex="-1">Revisão geral</h1></div>
    ${reta.itens.length ? reta.itens.slice(0, limite).map((p) => {
      const notas = p.anotacoes;
      return `<article class="cartao">${materia(app, p.disciplinaId)}<div class="topo"><b>${esc(p.nome)}</b>${pill(p.situacao, SITUACOES[p.situacao])}</div>
        ${notas.length ? `<ul>${notas.map((n) => `<li><span class="data">${brCurta(n.data)}</span> ${esc(n.texto)}</li>`).join("")}</ul>` : ""}
        <div class="linha"><a class="botao" href="${link("ponto", p.pontoId)}">Ver o ponto</a></div></article>`;
    }).join("") 
      : `<p class="vazio">Nada por enquanto.</p>`}
    <p><a href="#hoje">Voltar</a></p>`;
}

export function desenhar(raiz, rota, app) {
  if (rota.nome === "retafinal") desenharRetaFinal(raiz, app);
  else desenharHoje(raiz, app);
}
