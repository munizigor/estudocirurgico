# Contrato de dados do caderno

Este documento descreve o que a lógica do caderno guarda e devolve. Ele é para quem vai fazer as telas. Tudo o que está aqui é dado: os textos, os rótulos e a ordem das telas são da interface.

A lógica fica em `js/nucleo/` e não depende da página. Ela recebe o diário e a data de hoje e devolve o resultado. A guarda no navegador fica em `js/armazenamento/`.

## Como usar

```js
// A página do caderno fica em /caderno/, e o código na raiz do site, um nível acima.
import { abrirCaderno } from "../js/armazenamento/index.js";
import { novaTentativa, validarNovaTentativa, avisosDaTentativa } from "../js/nucleo/index.js";

const caderno = await abrirCaderno();           // lê o banco, migra a versão 1 se precisar
const tudo = caderno.calcular("2026-12-14");    // listas do dia, indicadores e leitura da semana
```

Para mudanças pequenas (um registro, uma edição, uma exclusão), use as operações da fachada. Elas alteram o diário no lugar e regravam só o que mudou:

```js
const t = novaTentativa({ data, pontoId, marquei, gabarito, certeza, causa }, { id, agora: Date.now() });
if (validarNovaTentativa(t).length === 0) await caderno.registrar("tentativas", t);
await caderno.atualizar("tentativas", t.id, { mudanca: "Anotei a exceção" });
await caderno.apagar("tentativas", t.id);
```

Para mudanças de estrutura (fundir pontos, mover ponto ou assunto, registrar teoria revista), use as operações do núcleo, que devolvem um diário novo, e guarde com `caderno.aplicar(novoDiario)`. Esse caminho compara tudo com o banco, então não o use a cada registro.

O id e o momento (`agora`) vêm de fora, porque a lógica não lê o relógio nem sorteia ids.

## Fachada do armazenamento (`abrirCaderno`)

| Membro | O que faz |
| --- | --- |
| `diario` | O diário atual, só para leitura. |
| `calcular(hoje)` | Tudo o que as telas precisam, para o concurso ativo. |
| `calcularPorDemanda(hoje)` | O mesmo resultado, mas cada parte só é calculada quando é lida. Leia as partes logo, porque uma mudança depois do pedido deixa o resultado velho. |
| `calcularEmSegundoPlano(hoje, { partes })` | O cálculo fora da thread principal, para a tela não congelar. Devolve só as partes pedidas (ou todas). Sem trabalhador ou sem banco, calcula na thread principal e devolve o mesmo resultado. |
| `espaco()` | `{ usado, quota, fracao }` do que o navegador reserva para o site, ou `null` se ele não informa. |
| `modelosDisponiveis()` | Os editais modelo do site, `[{ id, nome, banca, arquivo }]`. Funciona sem internet depois da primeira visita. |
| `criarConcursoDoModelo(id, opcoes)` | Cria o concurso a partir de um edital modelo, e o torna o ativo se o aluno ainda não tinha um. Devolve o id do concurso. |
| `versao` | Número que aumenta a cada mudança, inclusive as vindas de outra aba. Serve para saber se um cálculo ficou velho. |
| `registrar(colecao, entidade)` | Valida e acrescenta uma entidade. Recusa (lança erro) a que não passa na validação e o id repetido. |
| `atualizar(colecao, id, mudancas)` | Muda campos de uma entidade viva e marca o momento. O id e as datas não mudam por aqui. Recusa o resultado inválido. |
| `apagar(colecao, id)` | Apaga a entidade, que fica só com o id e as datas. Não apaga o que está dentro dela. |
| `aplicar(diario)` | Valida e guarda um diário novo, resultado de uma operação do núcleo. Compara tudo com o banco. |
| `aoMudar(f)` | Chama `f` quando outra aba mudar o diário. Devolve uma função que cancela o aviso. |
| `estadoAtual()` | O estado no formato da versão 1, para a página atual se redesenhar depois de `aoMudar`. |
| `concursoAtivo`, `definirConcursoAtivo(id)` | O concurso em que o aluno estuda. Sem escolha, vale o primeiro concurso dele. |
| `texto()` | O texto da cópia, no formato novo, sem os dados de exemplo. |
| `importar(texto)` | Funde uma cópia (formato novo ou da versão 1). Antes, guarda o estado anterior. |
| `desfazerImportacao()` | Volta ao diário de antes da última importação. Devolve `null` quando não há o que desfazer. |
| `lembreteDeCopia()` | `{ atrasada, motivo, diasDesdeCopia, registrosNovos }`. O motivo é `nunca`, `dias` ou `registros`. |
| `armazenamento` | `protegido`, `comum` ou `indisponivel`. |
| `aparelho` | O identificador deste aparelho. |
| `estadoV1`, `gravar(estado)` | Caminho da versão 1. A tela nova só usa `gravar` para marcar a cópia como feita, enquanto não há operação própria (veja `docs/pedidos-ao-back-end.md`). |

Os três estados do armazenamento:

| Estado | Significado |
| --- | --- |
| `protegido` | O navegador confirmou que não apaga os dados sozinho. |
| `comum` | Os dados estão guardados, mas o navegador pode apagar depois de um período sem uso (no iPhone, sete dias). |
| `indisponivel` | O navegador não deixou guardar, e os dados só valem enquanto a página estiver aberta. |

O caderno pede ao navegador a proteção dos dados quando ele oferece esse recurso. O pedido pode abrir uma pergunta ao aluno, então `armazenamento` pode mudar de `comum` para `protegido` depois da abertura.

## Várias abas

Cada gravação avisa as outras abas por um canal do navegador. A aba que recebe o aviso lê o banco, junta o que mudou com o que tem na memória (vale a versão de `atualizadoEm` mais recente, como na cópia entre aparelhos) e chama os ouvintes de `aoMudar`. A tela deve ler o estado de novo e se redesenhar. Uma mudança feita nas duas abas ao mesmo tempo no mesmo registro fica com a mais recente.

## Convenções

- **Ordem das listas.** Os pontos vêm ordenados por id, e os pontos a classificar por nome. Não depende de como o diário está guardado, então a ordem não muda ao recarregar. As listas do dia têm a ordem própria descrita abaixo.
- **Datas de estudo** são dias do calendário, no formato `AAAA-MM-DD`. A conta de dias não varia com fuso nem horário de verão.
- **Momentos** (`criadoEm`, `atualizadoEm`, `apagadoEm`) são milissegundos desde 1970.
- **Semana** vai de segunda a domingo.
- **Dados derivados não são guardados.** Situação do ponto, próxima revisão, listas e indicadores são recalculados dos registros. Editar ou apagar um registro antigo corrige tudo sozinho.
- **Exclusão** é marcar `apagadoEm`. O registro apagado guarda só `id`, `criadoEm`, `atualizadoEm` e `apagadoEm`, e o texto some.
- **Dados de exemplo** têm `exemplo: true`. Nunca entram na cópia nem nos indicadores, mas aparecem nas listas do dia para o aluno ver o caderno funcionando.

## Entidades

Toda entidade tem `id`, `criadoEm`, `atualizadoEm` e `apagadoEm` (`null` quando viva).

### Concurso

| Campo | Tipo | Observação |
| --- | --- | --- |
| `nome`, `banca` | texto | |
| `dataProva` | data ou `null` | Sem data, a reta final não é ativada sozinha. |
| `tipoQuestao` | `certoErrado`, `multipla4`, `multipla5` | |
| `erradaAnulaCerta` | verdadeiro ou falso | Define a nota líquida do simulado. |
| `metaQuestoesDia` | número ou `null` | Sem meta, a constância mostra só as questões por dia. |
| `tetoRevisoesDia` | inteiro ou `null` | Sem valor, vale 15. |
| `modeloId` | texto | Presente quando veio de um edital modelo. |

### Disciplina

`concursoId`, `nome`, `questoesNaProva` (número ou `null`), `peso` (padrão 1) e, quando vem do modelo, `grupo` e `questoesEstimadas`.

O peso relativo é `questoesNaProva × peso` dividido pela soma desse produto no concurso. Campo em branco vale 1.

### Assunto

`disciplinaId`, `nome`, `ordem` e, quando vem do modelo, `item` (a numeração do edital) e `grupo`.

### Ponto

`assuntoId`, `nome`, `teoriaRevistaEm` (data ou `null`) e `teoriaRevisoes` (quantas vezes o aluno revisou a teoria). Um ponto fundido em outro fica apagado e com `fundidoEm` apontando para o destino.

O caderno junta as tentativas pelo ponto, e `acharPontoPorNome(diario, nome)` procura sem diferenciar acento, maiúsculas nem espaços repetidos.

### Tentativa

Uma questão registrada individualmente.

| Campo | Tipo | Observação |
| --- | --- | --- |
| `data` | data | Obrigatório. |
| `pontoId` | id | Obrigatório. |
| `modo` | `questao` ou `memoria` | A tentativa de memória é para quando não existe outra questão do ponto. |
| `marquei`, `gabarito` | texto | Obrigatórios no modo `questao`. |
| `acertou` | verdadeiro ou falso | Obrigatório no modo `memoria`, que não tem alternativa nem gabarito. |
| `certeza` | `certeza` ou `duvida` | Obrigatório. |
| `causa` | uma das seis causas | Obrigatória quando a leitura não é `ac`. |
| `mudanca` | texto | Pode ficar em branco. O ponto fica como "falta tratar" até ser preenchida. |
| `referencia` | texto | Opcional. |
| `banca` | texto | Opcional. Em branco, vale a banca do concurso. |
| `tempoSegundos` | número ou `null` | Opcional. |
| `origem` | `estudo`, `revisao` ou `simulado` | `revisao` é a tentativa feita a partir da lista de revisão. |
| `sessaoId`, `simuladoId` | id ou `null` | Ligam a tentativa a uma sessão ou a um simulado. |

### Sessão em lote

`data`, `disciplinaId`, `assuntoId` (opcional), `total` (pelo menos 1), `acertosCerteza` (de 0 até o total), `tempoMinutos` (opcional) e `tipo` (`estudo` ou `medicao`).

A sessão registra os acertos com certeza pelo total. O aluno detalha por tentativa só o resto. As tentativas ligadas à sessão (`sessaoId`) são esse detalhe.

### Simulado

`data`, `nome`, `concursoId` (opcional), `tempoUsadoMinutos`, `tempoLimiteMinutos` e `disciplinas`, uma lista de `{ disciplinaId, total, acertos, erros, brancos }`. Em cada linha, acertos, erros e brancos somam o total (`validarNovoSimulado` confere).

## Vocabulário

**Leitura de uma tentativa**

| Código | Significado |
| --- | --- |
| `ac` | Acertou tendo certeza |
| `ad` | Acertou na dúvida |
| `ed` | Errou na dúvida |
| `ec` | Errou tendo certeza |

**Situação do ponto** (`situacao`)

| Código | Significado |
| --- | --- |
| `sem` | Sem pendência: todas as tentativas foram `ac`. |
| `tratar` | Falta tratar: a última tentativa não foi `ac` e a mudança no material está em branco. |
| `acomp` | Em acompanhamento. |
| `resolvido` | Resolvido: dois ou mais `ac` seguidos, com pelo menos 7 dias entre o primeiro e o último. |

O ponto também tem `voltarTeoria` (verdadeiro quando as duas tentativas mais recentes são erros e a teoria não foi revista depois do último).

**Causas, famílias e tratamento** (`CAUSAS`, `PRESCRICOES`, `prescricaoDaCausa(causa)`)

| Causa | Família | Tratamento (código) | Descrição do curso |
| --- | --- | --- | --- |
| Não sabia | `conteudo` | `voltar-a-fonte` | Voltar à fonte e estudar o ponto antes de fazer mais questões dele |
| Esqueci | `memoria` | `cartao-de-memoria` | Criar um cartão de memória com a pergunta que errou |
| Confundi | `memoria` | `dois-conceitos` | Anotar os dois conceitos lado a lado e dizer a diferença |
| Interpretei mal | `leitura` | `palavra-do-enunciado` | Anotar a palavra do enunciado que enganou |
| Pegadinha | `leitura` | `palavra-e-operacao` | Anotar a palavra que enganou e a operação que a banca fez |
| Desatenção | `leitura` | `armadilha` | Anotar a armadilha. Rever o conteúdo não resolve |

`reverConteudoAdianta` é falso só para a desatenção.

## Registro: validação e avisos

| Função | O que devolve |
| --- | --- |
| `validarNovaTentativa(t)` | Lista de problemas `{ campo, motivo }`, vazia quando está certo. |
| `validarNovaSessao(s)` | Idem. |
| `validarNovoSimulado(s)` | Idem. |
| `validarEntidade(colecao, e)` | O problema de uma entidade avulsa em texto, ou `null`. |
| `validarModelo(modelo)` | Lista de problemas de um edital modelo, vazia quando está certo. |
| `avisosDaTentativa(diario, t)` | Avisos que não bloqueiam, só para tentativas de revisão. |
| `resumoSessao(diario, sessaoId)` | `{ faltamDetalhar, incompleta, inconsistente }`. |

Avisos de `avisosDaTentativa`:

- `{ tipo: "questao-repetida" }`: a referência já foi usada no mesmo ponto. O método pede uma questão diferente.
- `{ tipo: "mesmo-dia", tentativaAnteriorId }`: a tentativa tem a mesma data da anterior do ponto. O método pede outro dia.

Na sessão, `faltamDetalhar` é a diferença entre o total e os acertos com certeza, menos as tentativas ligadas que não foram `ac`. `inconsistente` é verdadeiro quando há mais detalhe do que essa diferença.

Fábricas que montam a entidade completa: `novaTentativa`, `novaSessao`, `novoConcurso`, `novaDisciplina`, `novoAssunto`, `novoPonto`, `novoSimulado`. Todas recebem `(dados, { id, agora })`.

## O que o cálculo devolve (`calcularTudo`)

`calcularTudo(diario, hoje, { concursoId })` devolve:

| Campo | Conteúdo |
| --- | --- |
| `hoje` | As listas do dia. |
| `indicadores` | Os indicadores da seção 8. |
| `causaDominante` | `{ geral, porDisciplina }`. |
| `leituraDaSemana` | `{ semana, recomendacoes }`. |
| `pontos` | A situação de cada ponto. |
| `aClassificar` | Os pontos migrados da versão 1 que ainda não têm assunto, com a disciplina sugerida. |

Para uma tela só, dá para chamar as partes: `calcularHoje`, `calcularIndicadores`, `calcularRetaFinal`, `calcularCausaDominante` e `calcularLeituraDaSemana`. Elas aceitam `{ ctx }` (de `criarContexto`) para não refazer o trabalho comum.

### Ponto (em `pontos`)

`pontoId`, `nome`, `assuntoId`, `disciplinaId`, `pesoRelativo`, `situacao`, `proxima` (data ou `null`), `atrasoDias`, `serie`, `intervaloDias` (do ponto resolvido), `antesDaProva` (a revisão marcada é a revisão antes da prova), `resolvidoEm`, `altas` (todas as datas de alta), `reincidencias`, `voltarTeoria`, `teoriaRevistaEm`, `teoriaRevisoes`, `teveEc`, `causaPendente`, `tentativas`, `primeiraData`, `ultimaData`, `ultimaLeitura`, `ultimaTentativaId`.

Quando o concurso tem data de prova, a revisão de controle do ponto resolvido que cairia no dia da prova ou depois dele vira uma revisão antes da prova, marcada para um quinto do tempo que faltava (arredondado, com no mínimo um dia). Isso acontece uma vez por alta: a revisão seguinte volta à regra normal, e uma nova alta, depois de um erro, ganha a sua própria revisão antes da prova. É o ajuste do capítulo 8 do livro.

### As listas do dia (`hoje`)

Quatro listas separadas, e só a de revisão tem teto.

| Campo | O que entra | Limite |
| --- | --- | --- |
| `tratar.pontos` | Pontos em "falta tratar". | Sem limite |
| `tratar.sessoes` | Sessões com questões a detalhar (`{ sessaoId, data, disciplinaId, assuntoId, total, faltamDetalhar, inconsistente }`). | Sem limite |
| `voltarTeoria` | Pontos com a marca "voltar à teoria". | Sem limite |
| `revisar.itens` | Pontos com a próxima revisão vencida ou para hoje, sem a marca de voltar à teoria. | O teto do concurso |
| `testar.itens` | Assuntos nunca testados e assuntos frios. | Sem limite |
| `retaFinal` | `{ ativa, diasParaProva, itens }`. | Sem limite |

`revisar` traz também `teto`, `feitasHoje` (as revisões já feitas hoje contam para o teto) e `foraDoTeto` (quantos pontos vencidos ficaram de fora).

**Ordem da revisão.** Cada critério só decide quando o anterior empata: primeiro os pontos cuja última leitura foi `ec`, depois os com mais reincidências, depois os de disciplina de maior peso, depois os com mais dias de atraso, e por fim os mais antigos. Cada item traz `motivo`: `{ principal, ultimaLeitura, reincidencias, pesoRelativo, atrasoDias, primeiraData }`. O `principal` é `erro-com-certeza`, `reincidencia`, `atraso` ou `vence-hoje`.

**Testar.** Cada item é `{ assuntoId, disciplinaId, tipo, pesoRelativo, ordem, diasSemQuestao }`, com `tipo` igual a `nunca` ou `frio`. A ordem é a disciplina de maior peso, o nunca testado antes do frio, e a ordem do edital. Assunto frio é o de última questão há mais de 30 dias. A tentativa de memória e a sessão sem assunto não contam como questão do assunto.

**Reta final.** Fica ativa quando faltam 21 dias ou menos para a prova (e a prova não passou). Cada item traz `motivos` (`erro-com-certeza`, `reincidencia`, `nao-resolvido`) e `anotacoes` (as mudanças no material, em ordem de data). As anotações são lidas só quando acessadas (`item.anotacoes`) e não entram no JSON. Sem data de prova, `calcularRetaFinal(diario, hoje)` devolve a lista a qualquer momento.

## Indicadores

Todo percentual vem como `{ valor, numerador, questoes, amostraPequena, incompleto }`. O `valor` é `null` quando não há questões. `amostraPequena` é verdadeiro com menos de 10 questões, e a interface não deve tirar conclusão desse número. `incompleto` é verdadeiro quando há sessão com questões ainda sem detalhe, que contam como não acertadas.

Os indicadores em forma de bloco (`acertoCerteza`, `acertoTotal`, `calibracaoDaCerteza`, `aproveitamentoNaDuvida`) têm o formato `{ geral, semana: { atual, anterior }, porDisciplina: { id: { geral, semana } }, porAssunto: { id: { geral, semana } } }`.

| Campo | Definição |
| --- | --- |
| `semana` | `{ inicio, fim, anteriorInicio, anteriorFim, fechada }`. É a última semana fechada, e no domingo é a semana corrente. |
| `acertoCerteza` | `ac` sobre as questões feitas. |
| `errosQueVoltam` | Contagem de erros (`ec` ou `ed`) em pontos que já tinham uma tentativa anterior diferente de `ac`: `{ total, semana: { atual, anterior }, porDisciplina, porAssunto }`. |
| `pontosResolvidosNaSemana` | Contagem de altas, no mesmo formato. Cada alta conta, e a recaída seguida de nova alta conta de novo. |
| `questoesFeitas` | Soma das sessões e das tentativas sem sessão. Traz `total`, `hoje`, `semana` e os recortes. Tentativas ligadas a uma sessão, de memória ou de simulado não somam. |
| `acertoTotal` | `ac` e `ad` sobre as questões feitas. O simulado entra pelas questões respondidas (acertos mais erros). |
| `calibracaoDaCerteza` | `ac` sobre `ac` mais `ec`. |
| `aproveitamentoNaDuvida` | `ad` sobre `ad` mais `ed`. |
| `pendenciasPonderadas` | `{ disciplinas, assuntos }`, em ordem decrescente de `valor` (pontos não resolvidos vezes o peso relativo). Não projeta nota nem usa meta de acerto. |
| `coberturaDoEdital` | `{ concurso, porDisciplina }`, cada um com `{ testados, total, valor }`. |
| `tendencia` | As últimas 12 semanas, em `geral` e `porDisciplina`. Cada ponto é `{ inicio, questoes, acertoCerteza, parcial }`. |
| `causas` | `{ total, ultimas4Semanas, porDisciplina, porAssunto, porBanca, semCausa }`. Cada contagem traz `total`, `causas` e `familias`. |
| `situacaoDosPontos` | `{ concurso, porDisciplina }`, com a contagem de `sem`, `tratar`, `acomp`, `resolvido` e `voltarTeoria`. |
| `constancia` | `diasComEstudo7`, `diasComEstudo30`, `sequenciaAtual`, `questoesPorDia` e `diasComRevisaoEmDia`. |
| `revisoesAtrasadas` | `{ total, maisAntiga }`. |
| `medicao` | A primeira medição ao lado da mais recente (geral e por disciplina). |
| `simulados` | `{ lista, evolucao }`, com nota bruta, nota líquida e tempo. |
| `pesos` | O peso relativo de cada disciplina. |

Notas sobre a constância:

- Um dia com estudo é um dia com qualquer registro (tentativa, sessão ou simulado).
- A sequência atual só quebra quando o dia termina sem estudo: se hoje ainda não teve estudo, ela vem de ontem.
- Um dia está com a revisão em dia quando nada estava vencido ou quando se fez o que cabia no teto. A conta vai do primeiro dia de estudo, no máximo 30 dias para trás.

Notas sobre a medição: as sessões do tipo `medicao` de uma mesma data formam uma medição. A comparação geral é pelo acerto tendo certeza. Por disciplina, só entram as que aparecem nas duas medições, e muitas terão poucas questões, então vêm como amostra pequena. Com uma medição só, `comparavel` é falso.

## Leitura da semana

`leituraDaSemana.recomendacoes` traz até três itens, por regra e nesta ordem. Cada um é `{ tipo, numeros, itens }`.

1. `assunto-com-mais-pendencias`: o assunto com mais pendências ponderadas. Os `numeros` são os três números da semana para ele (`acertoCerteza`, `errosQueVoltam` e `pontosResolvidos`, cada um com `atual` e `anterior`).
2. `causa-dominante`: a causa e o tratamento correspondente, quando existe uma. Uma causa é dominante com 40% ou mais das tentativas que não foram `ac` nas últimas 4 semanas, com pelo menos 10 tentativas no período.
3. `assuntos-nunca-testados`: os assuntos sem teste da disciplina de maior peso que ainda tem assunto sem teste.

## Edição do diário

Todas devolvem um diário novo e não alteram o que receberam.

| Função | O que faz |
| --- | --- |
| `criarEntidade(diario, colecao, entidade)` | Acrescenta uma entidade. |
| `atualizarEntidade(diario, colecao, id, mudancas, agora)` | Muda campos e marca o momento. |
| `apagarNoDiario(diario, colecao, id, agora)` | Apaga. Não apaga o que está dentro: a interface decide o que fazer com as tentativas. |
| `fundirPontos(diario, { origemId, destinoId, agora })` | As tentativas do ponto de origem passam para o destino, e a situação é recalculada. |
| `moverPonto(diario, { pontoId, assuntoId, agora })` | Muda o ponto de assunto, sem perder histórico. |
| `moverAssunto(diario, { assuntoId, disciplinaId, agora })` | Muda o assunto de disciplina. As sessões ligadas ao assunto vão junto. |
| `registrarTeoriaRevista(diario, { pontoId, data, agora })` | Registra que o aluno revisou a teoria. Tira a marca "voltar à teoria" se a data for igual ou posterior à do último erro. |
| `criarConcursoDoModelo(diario, modelo, { agora, idBase, dataProva })` | Cria o concurso, as disciplinas e os assuntos de um edital modelo. |

Os ids do concurso criado a partir de um modelo são estáveis (`<idBase>`, `<idBase>/d1`, `<idBase>/d1/<item>`). O mesmo modelo criado em dois aparelhos se funde no mesmo concurso. Para criar o mesmo modelo de novo no mesmo aparelho, passe outro `idBase`.

## Edital modelo

Os arquivos ficam em `editais/`, e `editais/indice.json` lista os disponíveis (`{ id, nome, banca, arquivo }`).

```json
{
  "formato": 1, "id": "pmdf-cfp-2023", "nome": "...", "banca": "Instituto AOCP",
  "tipoQuestao": "multipla5", "erradaAnulaCerta": false, "dataProva": null,
  "fonte": { "edital": "...", "retificacao": "...", "provaAplicadaEm": "2023-05-21", "observacoes": ["..."] },
  "disciplinas": [
    { "nome": "Língua Portuguesa", "grupo": "Conhecimentos Gerais", "questoesNaProva": 10, "peso": 1,
      "assuntos": [{ "item": "1", "nome": "...", "grupo": "..." }] }
  ]
}
```

O edital da PMDF (`pmdf-cfp-2023`) tem 12 disciplinas, 236 assuntos e 80 questões, com a distribuição contada no caderno da prova aplicada em 21/05/2023.

Quem cria o concurso a partir do modelo ainda precisa classificar os pontos que vieram da versão 1. `aClassificar` lista esses pontos, com `disciplinaSugeridaId` quando o começo do nome do ponto coincide com o nome de uma disciplina. A lógica sugere, mas não classifica sozinha. Para classificar, use `moverPonto`.

## Migração da versão 1

Acontece sozinha na primeira abertura, e nenhum registro se perde.

- Cada registro vira uma tentativa com o mesmo id, `origem` igual a `estudo` e `modo` igual a `questao`. O campo `criado` vira `criadoEm` e `atualizadoEm`.
- Cada texto de ponto distinto vira um ponto, com a mesma normalização de antes. O nome exibido é o do primeiro registro.
- Os pontos ficam num assunto e numa disciplina provisórios (`provisorio: true`, nome "A classificar"), dentro de um concurso provisório.
- As tentativas antigas sem causa continuam válidas, com `causaPendente` verdadeiro no ponto. A obrigatoriedade da causa vale para os registros novos.
- O texto original do localStorage continua lá, sem alteração, e uma segunda cópia fica no banco.
- A migração não usa o relógio nem sorteia ids. O mesmo diário antigo dá o mesmo resultado em qualquer aparelho, então migrar em dois aparelhos e juntar as cópias não duplica nada.

Depois da migração, a situação de cada ponto é igual à que a versão 1 calculava. As únicas diferenças são as mudanças de regra: o intervalo crescente do ponto resolvido e a marca "voltar à teoria".

## Cópia e uso em mais de um aparelho

A cópia é um único arquivo JSON com `formato`, `esquema`, `exportadoEm`, `aparelho` e `dados` (uma lista por entidade). A importação aceita o formato novo e o da versão 1 (objeto com `registros` ou lista de registros).

A fusão é registro por registro:

- Entre duas versões do mesmo registro vale a de `atualizadoEm` mais recente. No empate, vale a exclusão.
- O resultado é o mesmo em qualquer ordem de importação, e importar a mesma cópia duas vezes não muda nada.
- A cópia é validada inteira antes de qualquer mudança. Cópia cortada ou incompleta não altera nada.

`importar(texto)` devolve `{ ok, codigo, erro }` quando recusa, e `{ ok: true, trazidos, relatorio, origem, estadoV1 }` quando aceita. O `relatorio` tem `acrescentados`, `atualizados`, `apagados` e `ignorados`. O `trazidos` conta só os registros novos da versão 1, então uma cópia que só traz edições mostra zero embora tenha atualizado registros. A interface deve usar o `relatorio` para a mensagem.

Códigos de recusa: `ilegivel` (não é JSON, ou está cortado), `formato` (JSON que não é uma cópia), `sem-registros`, `versao-nova` (feita por um caderno mais novo) e `incompleta` (faltam campos). O `erro` traz uma frase pronta para depuração, e a interface deve escrever a sua.

## Parâmetros

Ficam todos em `js/nucleo/parametros.js`, num lugar só.

| Parâmetro | Valor |
| --- | --- |
| `tetoRevisoesDia` | 15 |
| `diasParaAlta` | 7 |
| `intervalosResolvido` | 30, 60 e 120 dias |
| `diasRetaFinal` | 21 |
| `fracaoAntesDaProva` | 5 (a revisão antes da prova fica a um quinto do tempo que faltava) |
| `diasAssuntoFrio` | 30 |
| `causaDominante` | 40% das tentativas em 28 dias, com mínimo de 10 |
| `amostraPequena` | menos de 10 questões |
| `copia` | 7 dias ou 100 registros novos |

## Regras de agenda

- **Falta tratar:** entra na lista de tratamento no mesmo dia.
- **Em acompanhamento depois de um erro:** próxima revisão 1 dia depois da última tentativa.
- **Série de um `ac` depois do erro:** 7 dias depois.
- **Série de dois ou mais `ac` com menos de 7 dias entre o primeiro e o último:** o que for mais tarde entre 1 dia depois da última tentativa e 7 dias depois do primeiro `ac` da série.
- **Resolvido:** a primeira revisão é em 30 dias. O intervalo dobra a cada `ac` feito na data marcada ou depois dela (30, 60, 120, 120...). O acerto antecipado mantém o intervalo, contado da tentativa feita.
- **Recaída:** qualquer tentativa que não seja `ac` num ponto resolvido zera a série, e o intervalo recomeça.
- **Atraso:** revisar depois da data não muda a regra. A próxima data conta sempre da tentativa que o aluno fez.
- **Tentativa de memória:** move a agenda como as demais e conta para o teto do dia, mas não é questão feita e não entra nos percentuais.
- **Acerto na dúvida (`ad`):** conta como pendência, igual a um erro, para a agenda.

## O que é da interface

A lógica devolve dados e códigos. Estes pontos ficam para a etapa de experiência do usuário:

- Todos os textos, rótulos e mensagens, inclusive as de erro e de aviso.
- A mensagem de importação (veja acima, sobre `trazidos` e `relatorio`).
- O que fazer com as tentativas quando um assunto ou um ponto é apagado.
- Como avisar o aluno quando `armazenamento` não é `protegido`.
- Como sugerir um novo diagnóstico quando o erro volta mesmo depois de `teoriaRevisoes` maior que zero.

## Desempenho

A lógica foi feita para 20 mil tentativas e 3 mil sessões (mais de um ano de estudo intenso). O alvo do documento de requisitos é recalcular tudo em menos de 200 ms num celular intermediário.

Não há celular na bancada, então a medição é no Chromium com a CPU limitada a 4x, o fator que a ferramenta de auditoria do Chrome usa para imitar um celular intermediário. Os números abaixo são desse teste, e não de um aparelho real.

| Situação (CPU a 4x) | Tempo |
| --- | --- |
| Cálculo completo (`calcularTudo`), aquecido | 110 a 120 ms (mediana), com picos de 180 a 280 ms |
| Primeira tela a frio (`calcularHoje`) | 130 a 180 ms (mediana perto de 150 ms) |
| Cálculo completo a frio | 230 a 330 ms (mediana perto de 260 ms) |

Em resumo: a primeira tela a frio e o cálculo aquecido ficam dentro dos 200 ms. O cálculo completo a frio ainda não, e os picos aquecidos também passam do limite de vez em quando (coleta de lixo). Os números a frio incluem a compilação do código, que uma página real paga uma vez só.

Guardar uma mudança num diário de 20 mil tentativas (CPU sem limite, incluindo a escrita no banco): cerca de 29 ms pelo caminho da página atual (`gravar`, que recebe o estado inteiro) e cerca de 1 ms pela tela nova (`registrar`, `atualizar`, `apagar`). Com a CPU a 4x, espere algo perto de quatro vezes isso.

O que isso pede da interface:

- Na abertura, use `caderno.calcularPorDemanda(hoje)`: cada parte (`hoje`, `indicadores`, `leituraDaSemana` e as outras) só é calculada quando é lida, e uma vez só. Deixe os indicadores para quando o aluno abrir a leitura da semana. O cálculo completo a frio não deve travar a abertura.
- Se o cálculo completo a frio for um problema na prática, use `caderno.calcularEmSegundoPlano(hoje, { partes })`, que roda num Web Worker e não congela a tela. O trabalhador lê o banco por conta própria, então o diário não é copiado da tela. O resultado volta por cópia, então peça só as partes de que precisa.
- Confira num celular de verdade antes de publicar. Os números aqui são uma estimativa.

Para repetir as medições: `npm run teste:volume` (cálculo completo, aquecido e a frio), `npm run teste:volume-tela` (primeira tela contra cálculo completo, a frio) e `npm run teste:gravacao` (custo de guardar uma mudança).
