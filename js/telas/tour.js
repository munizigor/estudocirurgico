// Tour guiado: destaca as partes da tela de hoje e a navegação, um passo de cada vez.
// Abre sozinho na primeira vez que o aluno chega à tela de hoje com a prova escolhida, e pode ser revisto pela tela Mais.

const PASSOS = [
  { alvo: "#tela h1", titulo: "Esta é a tela de todo dia", texto: "Ela mostra o que fazer hoje, nesta ordem: revisar, tratar os erros e voltar à teoria. Depois, siga para as questões novas." },
  { alvo: "#s-revisar", titulo: "Revisar", texto: "Os pontos com revisão marcada para hoje. Comece o dia por aqui. Use uma questão diferente sobre o mesmo ponto. A lista nunca passa do seu teto." },
  { alvo: "#s-tratar", titulo: "Tratar", texto: "Erro sem anotação aparece aqui. Escreva o que mudou no seu material para o ponto seguir para a revisão." },
  { alvo: "#s-testar", titulo: "Questões novas", texto: "Os assuntos do edital que você ainda não testou, começando pelos que mais pesam na prova." },
  { alvo: 'nav.pe a[data-t="registrar"]', titulo: "Registrar", texto: "Lance as questões que resolveu. Use o + para lançar várias de uma vez. Quando errar, escolha a causa e anote o que mudou." },
  { alvo: 'nav.pe a[data-t="semana"]', titulo: "Semana", texto: "Uma vez por semana, veja os três números e escolha onde pôr mais tempo na semana seguinte." },
  { alvo: 'nav.pe a[data-t="pontos"]', titulo: "Pontos", texto: "Cada ponto guarda o histórico, as causas e as suas anotações. Um ponto mais específico deixa a revisão mais certeira." },
  { alvo: 'nav.pe a[data-t="mais"]', titulo: "Mais", texto: "Aqui você guarda a cópia do diário, ajusta a prova e o teto e pode rever este tour." },
];

let aberto = false;

export function iniciar(app) {
  if (aberto) return;
  const passos = PASSOS.filter((p) => document.querySelector(p.alvo));
  if (!passos.length) return;
  aberto = true;
  let atual = 0;

  const raiz = document.createElement("div");
  raiz.className = "tour";
  raiz.innerHTML = `<div class="tour-luz" aria-hidden="true"></div>
    <div class="tour-caixa" role="dialog" aria-modal="true" aria-labelledby="tour-titulo" aria-describedby="tour-texto" tabindex="-1">
      <span class="tour-passo"></span>
      <h2 id="tour-titulo"></h2>
      <p id="tour-texto"></p>
      <div class="linha"><button type="button" data-tour="pular" class="texto">Pular</button><span class="tour-espaco"></span><button type="button" data-tour="voltar">Voltar</button><button type="button" data-tour="proximo" class="pri"></button></div>
    </div>`;
  document.body.appendChild(raiz);
  const luz = raiz.querySelector(".tour-luz");
  const caixa = raiz.querySelector(".tour-caixa");

  const posicionar = () => {
    const alvo = document.querySelector(passos[atual].alvo);
    if (!alvo) return;
    const r = alvo.getBoundingClientRect();
    const folga = 6;
    Object.assign(luz.style, { top: r.top - folga + "px", left: r.left - folga + "px", width: r.width + folga * 2 + "px", height: r.height + folga * 2 + "px" });
    // A caixa fica do lado em que há mais espaço: abaixo do alvo, ou acima quando o alvo está na metade de baixo da tela.
    const embaixo = r.top + r.height / 2 > window.innerHeight / 2;
    caixa.style.top = embaixo ? "" : r.bottom + 16 + "px";
    caixa.style.bottom = embaixo ? window.innerHeight - r.top + 16 + "px" : "";
  };
  const mostrar = () => {
    const p = passos[atual];
    const alvo = document.querySelector(p.alvo);
    if (alvo && !alvo.closest("nav.pe")) alvo.scrollIntoView({ block: "center" });
    raiz.querySelector(".tour-passo").textContent = `${atual + 1} de ${passos.length}`;
    raiz.querySelector("#tour-titulo").textContent = p.titulo;
    raiz.querySelector("#tour-texto").textContent = p.texto;
    raiz.querySelector('[data-tour="voltar"]').classList.toggle("oculto", atual === 0);
    raiz.querySelector('[data-tour="proximo"]').textContent = atual === passos.length - 1 ? "Começar" : "Próximo";
    requestAnimationFrame(posicionar);
    caixa.focus({ preventScroll: true });
  };
  const fechar = () => {
    app.salvarPref("tourVisto", true);
    window.removeEventListener("resize", posicionar);
    window.removeEventListener("scroll", posicionar, true);
    document.removeEventListener("keydown", teclas, true);
    raiz.remove();
    aberto = false;
    window.scrollTo(0, 0);
    const titulo = document.querySelector("#tela h1");
    if (titulo) titulo.focus({ preventScroll: true });
  };
  // Esc fecha, e o Tab circula só entre os botões do tour.
  const teclas = (ev) => {
    if (ev.key === "Escape") {
      ev.preventDefault();
      fechar();
    } else if (ev.key === "Tab") {
      const botoes = [...caixa.querySelectorAll("button:not(.oculto)")];
      const i = botoes.indexOf(document.activeElement);
      ev.preventDefault();
      botoes[(i + (ev.shiftKey ? -1 : 1) + botoes.length) % botoes.length].focus();
    }
  };
  raiz.addEventListener("click", (ev) => {
    const b = ev.target.closest("button[data-tour]");
    if (!b) return;
    if (b.dataset.tour === "pular") fechar();
    else if (b.dataset.tour === "voltar") { atual = Math.max(0, atual - 1); mostrar(); }
    else if (atual === passos.length - 1) fechar();
    else { atual++; mostrar(); }
  });
  window.addEventListener("resize", posicionar);
  window.addEventListener("scroll", posicionar, true);
  document.addEventListener("keydown", teclas, true);
  mostrar();
}
