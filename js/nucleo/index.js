// Ponto de entrada da lógica do caderno. Nada aqui lê o relógio, a página ou o armazenamento:
// as funções recebem o diário e a data de hoje e devolvem o resultado.

export { PARAMETROS } from "./parametros.js";
export { numeroDoDia, dataValida, somaDias, difDias, inicioDaSemana } from "./datas.js";
export {
  ESQUEMA, COLECOES, CAUSAS, FAMILIAS, ORIGENS, MODOS,
  diarioVazio, normalizarNome, leitura, validarDiario, validarEntidade,
} from "./modelo.js";
export { calcularPontos, calcularPonto } from "./agenda.js";
export {
  migrarV1, ehFormatoV1, pontosAClassificar, sugerirDisciplina, idDoPontoV1,
  ID_CONCURSO_V1, ID_DISCIPLINA_A_CLASSIFICAR, ID_ASSUNTO_A_CLASSIFICAR,
} from "./migracao.js";
export { exportarCopia, lerCopia, importarCopia, fundirDiarios, semExemplo, FORMATO_COPIA } from "./fusao.js";
export { copiaAtrasada, classificarArmazenamento } from "./copia.js";
export { registrosDoDiario, diarioDosRegistros, aplicarRegistros, ehRegistroDaPagina } from "./ponte.js";
export { apagarEntidade } from "./modelo.js";
export { escolherConcurso, pesosRelativos, criarContexto } from "./contexto.js";
export {
  resumoSessao, validarNovaTentativa, validarNovaSessao, validarNovoSimulado, avisosDaTentativa, acharPontoPorNome,
  novaTentativa, novaSessao, novoConcurso, novaDisciplina, novoAssunto, novoPonto, novoSimulado,
} from "./registro.js";
export { fundirPontos, moverPonto, moverAssunto, registrarTeoriaRevista, criarConcursoDoModelo, validarModelo, criarEntidade, atualizarEntidade, apagarNoDiario } from "./edicao.js";
export { calcularHoje, calcularRetaFinal, calcularPrevisao, contarPendentes, DIAS_DE_PREVISAO } from "./fila.js";
export { calcularIndicadores, referenciaSemanal } from "./indicadores.js";
export { PRESCRICOES, prescricaoDaCausa, calcularCausaDominante, calcularLeituraDaSemana } from "./prescricao.js";
export { calcularTudo, calcularPorDemanda } from "./tudo.js";
