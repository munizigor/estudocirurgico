// Parâmetros de calibragem do caderno (seção 13 do documento de requisitos).
// Ficam todos aqui para que ajustar um valor não exija mexer nas regras.

export const PARAMETROS = Object.freeze({
  // Teto diário de revisões com questão, quando o concurso não define o seu.
  tetoRevisoesDia: 15,
  // Dias mínimos entre o primeiro e o último acerto com certeza da série para o ponto receber alta.
  diasParaAlta: 7,
  // Intervalos, em dias, das revisões do ponto resolvido. O último valor é o teto.
  intervalosResolvido: Object.freeze([30, 60, 120]),
  // A revisão de controle que cairia depois da prova vira uma revisão antes dela, marcada para 1/5 do tempo que faltava.
  fracaoAntesDaProva: 5,
  // A reta final começa quando faltam estes dias, ou menos, para a prova.
  diasRetaFinal: 21,
  // Assunto frio: dias sem nenhuma questão do assunto.
  diasAssuntoFrio: 30,
  // Causa dominante: fração mínima das tentativas com causa, janela em dias e mínimo de tentativas.
  causaDominante: Object.freeze({ fracao: 0.4, dias: 28, minimo: 10 }),
  // Um percentual calculado com menos questões do que isto vem marcado como amostra pequena.
  amostraPequena: 10,
  // A cópia está atrasada depois destes dias ou destes registros novos, o que vier primeiro.
  copia: Object.freeze({ dias: 7, registros: 100 }),
});
