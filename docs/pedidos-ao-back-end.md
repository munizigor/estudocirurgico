# Pedidos da interface para o back-end

Esta lista reúne o que faltou na lógica e na fachada durante a construção das telas. Em nenhum destes pontos a interface calcula regra por conta própria. Onde havia um caminho já existente, a tela usa esse caminho e o pedido explica o limite dele.

## Pedidos que afetam o aluno

1. **A abertura lê o banco inteiro.** Com o diário de volume (20 mil tentativas e 3 mil sessões) e a CPU a 4x, `abrirCaderno` leva cerca de 1,1 s só para abrir e ler o IndexedDB. O cálculo e o desenho da tela do dia levam cerca de 250 ms. Para a abertura caber em 200 ms com meses de uso, a tela do dia precisa abrir sem carregar todas as tentativas, por exemplo com um resumo guardado das listas do dia ou com a leitura em etapas. A medição se repete com `npm run teste:abertura`.
2. **Sem IndexedDB, só as questões avulsas ficam guardadas.** No modo de reserva, a fachada grava o estado no formato da versão 1. As sessões, os simulados, a prova escolhida e a classificação dos pontos se perdem ao recarregar. A tela avisa o aluno, mas o certo é guardar o diário completo também nesse modo. A fachada também não informa em que modo está, e a tela descobre olhando se o navegador tem IndexedDB.
3. **Marcar a cópia como feita.** A tela nova não tem operação para isso. Ela chama `caderno.gravar(estadoAtual())` com `ultimaCopia` preenchida, que é o caminho da versão 1 e compara todos os registros. O pedido é uma operação própria, como `caderno.marcarCopiaFeita()`.
4. **A decisão da semana não tem entidade.** A leitura semanal termina numa decisão, e ela fica guardada só neste aparelho, por `guardarMeta("decisaoDaSemana")`. Ela não entra na cópia nem chega ao outro aparelho. O pedido é uma entidade (semana, assunto e data) que entre na fusão.

## Pedidos de conforto

5. **Questões feitas hoje sem calcular todos os indicadores.** A tela do dia não mostra o andamento da meta de questões, porque o número vem de `indicadores`, que é a parte cara. Um contador do dia em `hoje` resolveria.
6. **Dados de exemplo.** A interface cria e remove o ponto de exemplo com `caderno.aplicar`, que compara o diário inteiro. Uma operação da fachada para pôr e tirar o exemplo deixaria a regra num lugar só. As fábricas (`novoPonto`, `novaTentativa`) também não aceitam a marca `exemplo`.
7. **Apagar uma sessão com questões detalhadas.** A interface desliga cada tentativa da sessão (`sessaoId: null`) e depois apaga a sessão, em várias gravações. O pedido é uma operação única, que decida o destino das tentativas.
8. **Ordem das disciplinas.** A disciplina não tem campo de ordem, e o banco devolve as entidades por id. A tela ordena pela criação e pelo id com números, o que funciona para o edital modelo. Um campo `ordem` deixaria isso explícito.
9. **Apagar disciplina, assunto ou ponto.** A tela não oferece essas exclusões, porque o contrato deixa em aberto o que fazer com o que está dentro. O pedido é uma operação que mova ou apague o conteúdo junto.
10. **Editais modelo.** Só existe o da PMDF. Quem estuda para outra prova cria as disciplinas à mão, e os assuntos entram conforme o uso.
11. **Assunto "Geral".** Na versão mínima, o assunto escrito à mão vai para um assunto "Geral" da disciplina, criado pela interface. Ele entra na cobertura do edital como se fosse um item do edital. Uma marca própria no assunto (por exemplo, `livre: true`) deixaria a cobertura e a lista de questões novas ignorarem esse assunto.
