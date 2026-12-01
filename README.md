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

O caderno continua sem servidor e sem conta. Os registros ficam no navegador do aluno, no aparelho que ele usa, e não passam por nenhum servidor.

Eles são guardados no IndexedDB, que comporta o volume de mais de um ano de estudo intenso. Se o navegador não oferecer o IndexedDB, o caderno guarda no localStorage, como fazia antes, e se nem isso funcionar, os dados valem só até a página ser fechada. O caderno também pede ao navegador que não apague os dados por conta própria.

O diário da versão 1, que ficava no localStorage, é migrado sozinho na primeira abertura. O texto original continua no localStorage, sem alteração, e uma segunda cópia fica no banco.

Para o aluno não perder o diário, o caderno oferece uma cópia em texto. Ao trazer uma cópia de volta, os registros são fundidos um a um: vale a versão editada por último, e o registro apagado continua apagado. O resultado é o mesmo em qualquer ordem de importação, e cópias da versão 1 também são aceitas.

Depois da primeira visita, o service worker (`caderno/sw.js`) permite abrir e usar o caderno sem internet.

Se o caderno estiver aberto em duas abas, cada gravação avisa a outra, que se atualiza sozinha. O cálculo pesado pode rodar num Web Worker (`js/armazenamento/calculo.worker.js`), que lê o banco por conta própria.

## Como o projeto está organizado

A raiz (`index.html`) é a página de apresentação do curso, com o botão que leva ao checkout da Hotmart. O link do checkout fica na constante `CHECKOUT`, no fim do arquivo; enquanto ela estiver vazia, o botão avisa a data de abertura das vendas. O caderno fica em `caderno/` e é aberto e gratuito, como amostra do método. Todo o caderno está no arquivo `caderno/index.html`: a estrutura da página, o estilo e o código. O visual segue o design system da Didatum. A página é publicada pelo GitHub Pages a partir da branch `main`.

- `caderno/index.html`: a página do caderno, com a estrutura, o estilo e o script. O visual segue o design system da Didatum.
- `js/nucleo/`: a lógica pura, sem dependência da página, do relógio ou do armazenamento. Recebe o diário e a data de hoje e devolve o resultado. Roda no Node.
- `js/armazenamento/`: a parte que depende do navegador (IndexedDB, localStorage e pedido de proteção dos dados), reunida numa fachada que a página usa.
- `editais/`: os editais modelo em JSON, com disciplinas, assuntos e número de questões.
- `docs/contrato-de-dados.md`: o contrato de dados da lógica (entidades, vocabulário, o que cada cálculo devolve e o que fica para a interface). É o documento de quem vai fazer as telas.
- `caderno/sw.js`: o service worker, que só controla o caderno. Todo arquivo novo de `js/`, de `editais/` ou da marca precisa entrar na lista dele, e um teste confere isso.
- `testes/`: os testes, descritos abaixo.


Enquanto a página não é refeita, ela ainda fala em "registros" da versão 1. A ponte em `js/nucleo/ponte.js` converte esses registros para o diário do esquema 2 e de volta.

A página usa módulos do navegador, então precisa ser aberta por um endereço (como o do GitHub Pages) e não direto pelo arquivo. A página é publicada pelo GitHub Pages a partir da branch `main`, e o caderno fica no endereço `/caderno/`.

## Como testar

- `npm test` roda os testes da lógica no Node (22 ou mais novo), sem dependências. Eles cobrem os cenários da seção 12 do documento de requisitos, a migração, a cópia e a fusão.
- `npm run teste:navegador` abre o caderno no Chromium (precisa do Playwright) e confere a migração a partir do localStorage, a gravação, a cópia entre dois aparelhos, o uso sem internet, a queda para o localStorage e a criação do concurso a partir do edital modelo.
- `npm run teste:gravacao` mede quanto custa guardar uma mudança num diário de 20 mil tentativas, pela página atual e pela tela nova.
- `npm run teste:volume` mede o recálculo completo com 20 mil tentativas e 3 mil sessões no Chromium com a CPU limitada a 4x, para imitar um celular intermediário. `npm run teste:volume-tela` compara a primeira tela com o cálculo completo, a frio. Os números e o que eles pedem da interface estão no fim do contrato de dados.

O bloco entre os marcadores `LOGICA-INICIO` e `LOGICA-FIM` do `caderno/index.html` é a lógica de revisão da versão 1. Ela ainda é a que a página usa, e os testes a usam como referência para conferir que a migração preserva a situação de cada ponto.

## Licença

O código do caderno é aberto, sob a licença MIT. Você pode usar, mudar e distribuir o caderno, desde que mantenha o aviso de licença que está no arquivo `LICENSE`.

## Marca

Os arquivos da marca ficam em `assets/marca`: o ícone usado como favicon e na tela inicial do celular, o logo horizontal, a miniatura quadrada da Hotmart e o cabeçalho da área de membros. A marca é a caixa marcada em azul-marinho com o nome "Estudo Cirúrgico" na Sora, com "Cirúrgico" no verde da resposta certa, na mesma família visual da Didatum.
