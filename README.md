# Estudo Cirúrgico: página do curso e caderno digital

Este é o caderno digital do curso Estudo Cirúrgico. Ele serve para o candidato registrar cada questão que resolve, entender por que errou, ajustar o próprio material e revisar no tempo certo.

## Como o caderno funciona

O método tem cinco passos, e o caderno tem uma tela para cada um.

1. O aluno registra a questão logo depois de resolver: o dia, a questão, o ponto do conteúdo, o que marcou, se respondeu tendo certeza ou com dúvida e o gabarito. O caderno mostra na hora se ele acertou tendo certeza, acertou na dúvida, errou na dúvida ou errou tendo certeza.
2. Quando não acerta tendo certeza, ele escolhe o motivo entre seis: não sabia, esqueci, confundi, interpretei mal, pegadinha ou desatenção.
3. Ele escreve o que mudou no próprio material por causa do erro.
4. Ele revisa todos os dias os pontos que o caderno indica, resolvendo uma questão diferente sobre o mesmo ponto. A revisão seguinte fica para um dia, uma semana ou um mês depois, conforme os acertos. Um ponto fica resolvido quando o aluno acerta tendo certeza duas vezes seguidas, com pelo menos uma semana entre as duas.
5. Uma vez por semana, ele lê como está o estudo e guarda uma cópia do diário.

## Onde ficam os dados

O caderno é uma página só, sem servidor e sem conta. Os registros ficam guardados no navegador do aluno, no aparelho que ele usa, e não passam por nenhum servidor. Por isso o caderno pede que o aluno guarde uma cópia toda semana e oferece um jeito de trazer essa cópia de volta. No iPhone, o navegador pode apagar os dados de uma página que fica sete dias sem uso, e a orientação é adicionar a página à tela inicial.

## Como o projeto está organizado

A raiz (`index.html`) é a página de apresentação do curso, com o botão que leva ao checkout da Hotmart. O link do checkout fica na constante `CHECKOUT`, no fim do arquivo; enquanto ela estiver vazia, o botão avisa a data de abertura das vendas. O caderno fica em `caderno/` e é aberto e gratuito, como amostra do método. Todo o caderno está no arquivo `caderno/index.html`: a estrutura da página, o estilo e o código. O visual segue o design system da Didatum. A página é publicada pelo GitHub Pages a partir da branch `main`.

## Como testar a lógica de revisão

A lógica que agrupa as tentativas por ponto e calcula a situação e a próxima revisão fica entre os marcadores `LOGICA-INICIO` e `LOGICA-FIM` do `caderno/index.html`. Ela não depende da página e pode ser executada à parte no Node.

## Licença

O código do caderno é aberto, sob a licença MIT. Você pode usar, mudar e distribuir o caderno, desde que mantenha o aviso de licença que está no arquivo `LICENSE`.

## Marca

Os arquivos da marca ficam em `assets/marca`: o ícone usado como favicon e na tela inicial do celular, o logo horizontal, a miniatura quadrada da Hotmart e o cabeçalho da área de membros. A marca é a caixa marcada em azul-marinho com o nome "Estudo Cirúrgico" na Sora, com "Cirúrgico" no verde da resposta certa, na mesma família visual da Didatum.
