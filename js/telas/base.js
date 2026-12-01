// Peças comuns das telas: textos do vocabulário do método, formatação e consulta ao diário.
// Nada aqui decide regra de negócio. Situação, fila, indicadores e prescrição vêm do núcleo.

import { FAMILIAS, CAUSAS, prescricaoDaCausa } from "../nucleo/index.js";

// Recursos que ficam desligados na versão mínima do caderno. O cálculo continua rodando por baixo, então ligar um deles
// de volta é só trocar o valor aqui: o histórico do aluno já estará lá.
export const RECURSOS = Object.freeze({
  questoesNovas: false, // lista de assuntos nunca testados ou frios, na tela de hoje e nas ações da semana
  retaFinal: false, // revisão geral antes da prova
  simulado: false,
  medicao: false,
  maisNumeros: false, // números de apoio na tela da semana
  formularioDeFoco: false, // escolha do foco da semana por lista (o cartão de ação continua)
  sessoesESimulados: false, // aba de sessões e simulados em Pontos
  edital: false, // edição de disciplinas e assuntos em Mais
  assuntoObrigatorio: false, // desligado: o registro pede um campo só (o assunto), que vira o ponto. Veja assuntoDoPonto em registrar.js
});

export const $ = (seletor, raiz = document) => raiz.querySelector(seletor);
export const $$ = (seletor, raiz = document) => [...raiz.querySelectorAll(seletor)];

export function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

export function hojeISO(d = new Date()) {
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
export function br(iso) {
  if (!iso) return "";
  const p = iso.split("-");
  return p[2] + "/" + p[1] + "/" + p[0];
}
export function brCurta(iso) {
  if (!iso) return "";
  const p = iso.split("-");
  return p[2] + "/" + p[1];
}
const DIAS = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
export function diaDaSemana(iso) {
  const p = iso.split("-");
  return DIAS[new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).getUTCDay()];
}

export function novoId() {
  try {
    if (globalThis.crypto && crypto.randomUUID) return crypto.randomUUID();
  } catch (e) { /* cai no sorteio simples */ }
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

export const num = (n) => Number(n).toLocaleString("pt-BR");
export const plural = (n, um, varios) => (n === 1 ? "1 " + um : num(n) + " " + varios);

// Endereço de uma tela. Os ids do edital modelo têm barra, então cada parte é codificada.
export function link(nome, ...partes) {
  return "#" + [nome, ...partes.map((p) => encodeURIComponent(p))].join("/");
}

export const LEITURAS = { ac: "Acertei tendo certeza", ad: "Acertei na dúvida", ed: "Errei na dúvida", ec: "Errei tendo certeza" };
export const SITUACOES = { sem: "Sem pendência", tratar: "Falta tratar", acomp: "Em acompanhamento", resolvido: "Resolvido" };
export const NOMES_DAS_CAUSAS = Object.keys(CAUSAS);
export const NOMES_DAS_FAMILIAS = FAMILIAS;
// As causas agrupadas pelas três famílias do curso: [[nome da família, [causas]], ...].
export const CAUSAS_POR_FAMILIA = Object.keys(FAMILIAS).map((f) => [FAMILIAS[f], NOMES_DAS_CAUSAS.filter((c) => CAUSAS[c] === f)]);

// O tratamento de cada causa, escrito para o aluno. O código do tratamento vem do núcleo.
const TRATAMENTOS = {
  "voltar-a-fonte": "Volte à fonte e estude o assunto antes de fazer mais questões dele.",
  "cartao-de-memoria": "Crie um cartão de memória com a pergunta que você errou.",
  "dois-conceitos": "Anote os dois conceitos lado a lado e diga a diferença entre eles.",
  "palavra-do-enunciado": "Anote a palavra do enunciado que enganou você.",
  "palavra-e-operacao": "Anote a palavra que enganou você e a operação que a banca fez.",
  "armadilha": "Anote a armadilha. Rever o conteúdo não resolve este tipo de erro.",
};
export function textoDoTratamento(causa) {
  const p = prescricaoDaCausa(causa);
  return p ? TRATAMENTOS[p.tratamento] || p.descricao + "." : "";
}
export function fraseDaCausa(causa) {
  const p = prescricaoDaCausa(causa);
  return p ? `${NOMES_DAS_FAMILIAS[p.familia]}. ${textoDoTratamento(causa)}` : "";
}

export function pill(codigo, texto) {
  return `<span class="pill ${esc(codigo)}">${esc(texto)}</span>`;
}

// Um percentual do núcleo em texto. Sem questões, não há número.
export function porcento(p) {
  return !p || p.valor === null ? "Sem questões" : Math.round(p.valor * 100) + "%";
}
// Grupo de opções de escolha única, em botões grandes.
export function grupoOps(nome, opcoes, marcado = "") {
  return opcoes.map((o) => {
    const [v, t] = Array.isArray(o) ? o : [o, o];
    return `<label class="op"><input type="radio" name="${esc(nome)}" value="${esc(v)}"${String(v) === String(marcado) ? " checked" : ""}><span>${esc(t)}</span></label>`;
  }).join("");
}
export function valorDe(form, nome) {
  const e = form.querySelector(`input[name="${nome}"]:checked`);
  return e ? e.value : "";
}

export function alternativas(tipoQuestao) {
  if (tipoQuestao === "certoErrado") return ["Certo", "Errado"];
  if (tipoQuestao === "multipla4") return ["A", "B", "C", "D"];
  if (tipoQuestao === "multipla5") return ["A", "B", "C", "D", "E"];
  return ["Certo", "Errado", "A", "B", "C", "D", "E"];
}

const vivo = (e) => !e.apagadoEm;
const naturais = new Intl.Collator("pt-BR", { numeric: true, sensitivity: "base" });

// O que as telas consultam do diário para montar listas e rótulos: o concurso ativo, as disciplinas e os assuntos dele.
export function catalogo(caderno) {
  const d = caderno.diario;
  const ativo = caderno.concursoAtivo;
  const concurso = d.concursos.find((c) => c.id === ativo && vivo(c)) || null;
  const temProva = !!concurso && !concurso.provisorio;
  const todasDisc = new Map(d.disciplinas.filter(vivo).map((x) => [x.id, x]));
  const todosAss = new Map(d.assuntos.filter(vivo).map((x) => [x.id, x]));
  const disciplinas = temProva
    ? [...todasDisc.values()].filter((x) => !x.provisorio && x.concursoId === concurso.id).sort((a, b) => a.criadoEm - b.criadoEm || naturais.compare(a.id, b.id))
    : [];
  const porDisc = new Map();
  for (const a of todosAss.values()) {
    if (a.provisorio) continue;
    let l = porDisc.get(a.disciplinaId);
    if (!l) porDisc.set(a.disciplinaId, (l = []));
    l.push(a);
  }
  for (const l of porDisc.values()) l.sort((a, b) => (a.ordem || 0) - (b.ordem || 0) || naturais.compare(a.nome, b.nome));
  const pontos = new Map(d.pontos.map((p) => [p.id, p]));
  const resolver = (id) => {
    let p = pontos.get(id);
    for (let i = 0; p && p.fundidoEm && i < 50; i++) p = pontos.get(p.fundidoEm);
    return p || null;
  };
  const nomeDoAssunto = (id) => {
    const a = todosAss.get(id);
    if (!a) return "";
    return a.provisorio ? "A classificar" : (a.item ? a.item + ". " : "") + a.nome;
  };
  const nomeDaDisciplina = (id) => {
    const x = todasDisc.get(id);
    return x ? (x.provisorio ? "A classificar" : x.nome) : "";
  };
  return {
    concurso, temProva, disciplinas,
    disciplina: (id) => todasDisc.get(id) || null,
    assunto: (id) => todosAss.get(id) || null,
    assuntosDe: (disciplinaId) => porDisc.get(disciplinaId) || [],
    ponto: resolver,
    nomeDoAssunto, nomeDaDisciplina,
    // "Disciplina, assunto" de um ponto ou de um item das listas.
    onde: (disciplinaId, assuntoId) => [nomeDaDisciplina(disciplinaId), nomeDoAssunto(assuntoId)].filter((x, i, l) => x && l.indexOf(x) === i).join(", "),
    // Os pontos vivos dos assuntos de uma disciplina, para sugerir nomes já usados.
    pontosDe: (disciplinaId) => d.pontos.filter((p) => vivo(p) && !p.fundidoEm && (todosAss.get(p.assuntoId) || {}).disciplinaId === disciplinaId),
    // As tentativas vivas de um ponto, contando as dos pontos que foram juntados a ele, da mais recente para a mais antiga.
    tentativasDoPonto: (pontoId) => d.tentativas
      .filter((t) => vivo(t) && (resolver(t.pontoId) || {}).id === pontoId)
      .sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : b.criadoEm - a.criadoEm)),
  };
}

// As listas de escolha de disciplina e de assunto, usadas em quase todo formulário.
export function opcoesDeDisciplina(cat, selecionada) {
  return `<option value="">Escolha a disciplina</option>` + cat.disciplinas.map((x) => `<option value="${esc(x.id)}"${x.id === selecionada ? " selected" : ""}>${esc(x.nome)}</option>`).join("");
}
export function opcoesDeAssunto(cat, disciplinaId, selecionado, { opcional = true } = {}) {
  const vazio = opcional ? "Sem assunto" : "Escolha o assunto";
  return `<option value="">${vazio}</option>`
    + cat.assuntosDe(disciplinaId).map((a) => `<option value="${esc(a.id)}"${a.id === selecionado ? " selected" : ""}>${esc(cat.nomeDoAssunto(a.id))}</option>`).join("")
    + (disciplinaId ? `<option value="__novo">Criar assunto novo</option>` : "");
}
// Os dois campos juntos. A tela chama ligarAssunto depois de desenhar, para o assunto acompanhar a disciplina.
export function camposDeAssunto(cat, { disciplinaId = "", assuntoId = "", opcional = true, fixaDisciplina = false, rotuloAssunto = "Assunto", entre = "" } = {}) {
  const disc = fixaDisciplina
    ? `<input type="hidden" id="f-disc" value="${esc(disciplinaId)}">`
    : `<div class="campo"><label for="f-disc">Disciplina</label><select id="f-disc">${opcoesDeDisciplina(cat, disciplinaId)}</select></div>`;
  return `${disc}${entre}
    <div class="campo" id="c-assunto"><label for="f-assunto">${rotuloAssunto}${opcional ? " (opcional)" : ""}</label><select id="f-assunto" data-opcional="${opcional ? 1 : 0}">${opcoesDeAssunto(cat, disciplinaId, assuntoId, { opcional })}</select></div>
    <div class="campo oculto" id="c-assunto-novo"><label for="f-assunto-novo">Nome do assunto novo</label><input type="text" id="f-assunto-novo" autocomplete="off"></div>`;
}
export function ligarAssunto(raiz, app, aoMudar = () => {}) {
  const disc = $("#f-disc", raiz);
  const ass = $("#f-assunto", raiz);
  const caixaNovo = $("#c-assunto-novo", raiz);
  if (!disc || !ass) return;
  const mostrarNovo = () => caixaNovo.classList.toggle("oculto", ass.value !== "__novo");
  disc.addEventListener("change", () => {
    ass.innerHTML = opcoesDeAssunto(app.cat, disc.value, "", { opcional: ass.dataset.opcional === "1" });
    mostrarNovo();
    aoMudar();
  });
  ass.addEventListener("change", () => {
    mostrarNovo();
    if (ass.value === "__novo") $("#f-assunto-novo", raiz).focus();
    aoMudar();
  });
  mostrarNovo();
}
// Devolve o id do assunto escolhido, criando o assunto novo quando o aluno pediu. Devolve null quando ficou em branco.
export async function assuntoEscolhido(raiz, app) {
  const disciplinaId = $("#f-disc", raiz).value;
  const v = $("#f-assunto", raiz).value;
  if (v !== "__novo") return v || null;
  const nome = $("#f-assunto-novo", raiz).value.trim();
  if (!nome || !disciplinaId) return null;
  const existentes = app.cat.assuntosDe(disciplinaId);
  const igual = existentes.find((a) => a.nome.trim().toLowerCase() === nome.toLowerCase());
  if (igual) return igual.id;
  const assunto = app.nucleo.novoAssunto({ disciplinaId, nome, ordem: existentes.reduce((m, a) => Math.max(m, a.ordem || 0), 0) + 1 }, { id: novoId(), agora: Date.now() });
  await app.caderno.registrar("assuntos", assunto);
  return assunto.id;
}

// Mostra os problemas de um formulário numa região viva e leva o foco ao primeiro campo com problema.
export function mostrarErros(raiz, mensagens, focoId) {
  const caixa = $("#erros", raiz);
  if (caixa) caixa.innerHTML = mensagens.map((m) => `<p class="erro">${esc(m)}</p>`).join("");
  const alvo = focoId && raiz.querySelector(focoId);
  if (alvo && mensagens.length) alvo.focus();
}

export const VOLTAR_PARA_HOJE = `<p><a href="#hoje">Voltar para a tela de hoje</a></p>`;
