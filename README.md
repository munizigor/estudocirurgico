# Estudo Cirúrgico: página do curso e caderno digital

Este é o caderno digital do curso Estudo Cirúrgico. Ele serve para o candidato registrar cada questão que resolve, entender por que errou, ajustar o próprio material e revisar no tempo certo.

## Como o caderno funciona

O método tem seis etapas, e o caderno acompanha cada uma.

1. Exame. O aluno resolve as questões onde já resolve e registra cada uma: o ponto, o que marcou, a certeza e o gabarito. A tela de registro aceita várias questões de uma vez, com um botão para acrescentar e outro para tirar.
2. Diagnóstico. Nas questões que não foram acerto com certeza, ele escolhe uma de seis causas: não sabia, esqueci, confundi, interpretei mal, pegadinha ou desatenção. A causa é obrigatória.
3. Tratamento. O caderno mostra o tratamento da causa, e o aluno escreve o que mudou no próprio material. Sem essa anotação, o ponto fica em "falta tratar".
4. Novo exame. Em outro dia, ele resolve uma questão diferente sobre o mesmo ponto, ou responde de memória quando não há outra questão.
5. Acompanhamento. A revisão seguinte fica para um dia, uma semana ou mais, conforme os acertos. A lista de revisão do dia tem um teto, e dois erros seguidos mandam o aluno de volta à teoria.
6. Alta. O ponto recebe alta com dois acertos tendo certeza, com pelo menos uma semana entre os dois. Ele volta em 30, 60 e 120 dias. Com a data da prova marcada, a revisão que cairia depois da prova vem para antes dela, a um quinto do tempo que faltava, e nos últimos 21 dias a tela de hoje mostra a revisão geral.

Uma vez por semana, o aluno lê três números com a semana anterior ao lado, decide qual assunto recebe mais tempo e guarda uma cópia do diário.

As telas são cinco: Hoje (revisar, revisão geral perto da prova, tratar e voltar à teoria), Registrar (várias questões de uma vez, com + e −), Semana (os três números e as ações da semana), Pontos (o histórico de cada ponto) e Mais (cópia, prova, tour e ajuda). Na primeira abertura, o aluno escolhe um edital modelo ou cria a prova à mão, e quem vem da versão 1 diz a disciplina dos pontos antigos. Na primeira chegada à tela de hoje, um tour guiado apresenta as partes do caderno.

### Versão mínima

O caderno começa numa versão mínima, com o ciclo do método e o que o livro descreve: registrar, diagnosticar, tratar, revisar no dia certo e, perto da prova, a revisão geral. Os outros recursos estão prontos, mas desligados na constante `RECURSOS`, em `js/telas/base.js`: a lista de questões novas, o simulado, a medição, os números de apoio da semana, o formulário de foco, a aba de sessões e simulados, a edição do edital e o assunto separado do ponto. Para ligar um deles, troque o valor para `true`. O cálculo continua rodando por baixo, então o histórico do aluno já estará lá.

No registro, o aluno preenche um campo só, o Ponto, que é o nome que o livro usa. A lista sugere os assuntos do edital e os nomes que ele já usou. Por baixo, o que ele escreve é guardado como ponto: se for o nome de um assunto do edital, o ponto fica nesse assunto, e se não for, fica no assunto "Geral" da disciplina.

## Onde ficam os dados

O caderno continua sem servidor e sem conta. Os registros ficam no navegador do aluno, no aparelho que ele usa, e não passam por nenhum servidor.

Eles são guardados no IndexedDB, que comporta o volume de mais de um ano de estudo intenso. Se o navegador não oferecer o IndexedDB, o caderno guarda no localStorage, como fazia antes, e se nem isso funcionar, os dados valem só até a página ser fechada. O caderno também pede ao navegador que não apague os dados por conta própria.

O diário da versão 1, que ficava no localStorage, é migrado sozinho na primeira abertura. O texto original continua no localStorage, sem alteração, e uma segunda cópia fica no banco.

Para o aluno não perder o diário, o caderno oferece uma cópia em texto. Ao trazer uma cópia de volta, os registros são fundidos um a um: vale a versão editada por último, e o registro apagado continua apagado. O resultado é o mesmo em qualquer ordem de importação, e cópias da versão 1 também são aceitas.

Depois da primeira visita, o service worker (`caderno/sw.js`) permite abrir e usar o caderno sem internet.

O caderno pode ser instalado como app. No Chrome e no Edge, a tela de hoje mostra um convite com o botão Instalar, que chama a instalação do navegador, e "Agora não" guarda o convite por 30 dias. No iPhone, o convite mostra o passo a passo do Safari e volta depois de sete dias, porque lá o diário pode ser apagado sem a instalação. Quando o aluno já tem registros, o convite avisa que o caderno da Tela de Início não vê o que ficou no Safari e manda guardar uma cópia antes. A tela Mais tem a mesma instalação, e nada disso aparece com o caderno aberto pelo ícone. Os ícones ficam em `assets/marca`: o de 512 px serve também como "maskable", porque o visto fica dentro da área segura do Android, e o `icone-notificacao.png` é o visto branco em fundo transparente que o Android usa na barra de notificações.

Quando o caderno está instalado como app, o ícone mostra quantos itens há na tela de hoje. Com o caderno aberto, o número acompanha cada registro. Para ele continuar certo com o caderno fechado, a página guarda no banco a previsão dos próximos 14 dias (`calcularPrevisao`, em `js/nucleo/fila.js`), e o service worker só lê a linha do dia, sem repetir a lógica do método. O service worker só mexe no ícone depois que a página anotou no banco que o caderno já abriu instalado.

No Chrome e no Edge, o caderno instalado pede ao navegador que o acorde mais ou menos uma vez por dia. Nesse momento, o service worker refaz o número do ícone e mostra o lembrete do dia ("Você tem 6 itens no caderno hoje") quando o aluno autorizou as notificações, há pendências, ele ainda não abriu o caderno naquele dia, ainda não houve lembrete no dia e a hora está entre 8h e 21h59. Tocar no lembrete abre a tela de hoje, e abrir o caderno fecha o lembrete que estiver na tela. O horário é escolhido pelo navegador. No iPhone e nos navegadores sem esse recurso, o número só muda quando o caderno é aberto, e não há lembrete.

O caderno só pede a autorização de notificações quando está instalado e o aluno já fez o primeiro registro. O pedido vem num cartão na tela de hoje, com "Ativar lembrete" e "Agora não", e depois de "Agora não" o cartão não volta. Na tela Mais, o aluno ativa o lembrete ou o liga e desliga por um interruptor, e a escolha fica no banco (chave `lembrete`), onde o service worker lê. No iPhone, o mesmo cartão oferece o número no ícone, que lá depende dessa autorização.

Se o caderno estiver aberto em duas abas, cada gravação avisa a outra, que se atualiza sozinha. O cálculo pesado pode rodar num Web Worker (`js/armazenamento/calculo.worker.js`), que lê o banco por conta própria.

## Como o projeto está organizado

A raiz (`index.html`) é a página de apresentação do curso, com o botão que leva ao checkout da Hotmart. O link do checkout fica na constante `CHECKOUT`, no fim do arquivo; enquanto ela estiver vazia, o botão avisa a data de abertura das vendas. O caderno fica em `caderno/` e é aberto e gratuito, como amostra do método. O visual segue o design system da Didatum. A página é publicada pelo GitHub Pages a partir da branch `main`.

- `caderno/index.html`: a moldura da página (cabeçalho, navegação e estilo). Feita primeiro para o celular.
- `js/telas/`: as telas. `app.js` abre o caderno e cuida da navegação, `base.js` tem os textos e as peças comuns, e cada tela fica num arquivo (`hoje`, `registrar`, `semana`, `pontos`, `mais` e `inicio`), e o tour guiado fica em `tour.js`. Só a tela de hoje é carregada na abertura. As telas não calculam regra: situação do ponto, fila, indicadores e prescrição vêm do núcleo.
- `js/nucleo/`: a lógica pura, sem dependência da página, do relógio ou do armazenamento. Recebe o diário e a data de hoje e devolve o resultado. Roda no Node.
- `js/armazenamento/`: a parte que depende do navegador (IndexedDB, localStorage e pedido de proteção dos dados), reunida numa fachada que a página usa.
- `editais/`: os editais modelo em JSON, com disciplinas, assuntos e número de questões.
- `docs/contrato-de-dados.md`: o contrato de dados da lógica (entidades, vocabulário, o que cada cálculo devolve e o que fica para a interface). É o documento de quem vai fazer as telas.
- `docs/pedidos-ao-back-end.md`: o que faltou na lógica e na fachada durante a construção das telas.
- `docs/revisao-de-literatura.md`: a pesquisa que sustenta cada regra do método, com o nível de evidência de cada uma e o que ajustar no material do curso.
- `docs/ebook/estudo-cirurgico.md`: a ficha do e-book do Estudo Cirúrgico (leitor, promessa, tese, afirmações com o nível da revisão e voz), que as skills do plugin `ebook` leem.
- `caderno/sw.js`: o service worker, que só controla o caderno. Todo arquivo novo de `js/`, de `editais/` ou da marca precisa entrar na lista dele, e um teste confere isso.
- `testes/`: os testes, descritos abaixo.

A ponte em `js/nucleo/ponte.js` converte o diário para o formato de registros da versão 1 e de volta. Ela continua em uso na guarda de reserva (sem IndexedDB) e na importação de cópias antigas.

A página usa módulos do navegador, então precisa ser aberta por um endereço (como o do GitHub Pages) e não direto pelo arquivo. A página é publicada pelo GitHub Pages a partir da branch `main`, e o caderno fica no endereço `/caderno/`.

## Como testar

- `npm test` roda os testes da lógica no Node (22 ou mais novo), sem dependências. Eles cobrem os cenários da seção 12 do documento de requisitos, a migração, a cópia e a fusão.
- `npm run teste:navegador` abre o caderno no Chromium (precisa do Playwright). `guarda.cjs` confere a migração a partir do localStorage, a gravação, a cópia entre dois aparelhos, o uso sem internet, a queda para o localStorage e a criação do concurso a partir do edital modelo. `fluxos.cjs` percorre as telas com tamanho de celular: a sessão de 30 questões e o detalhamento, a causa obrigatória, o teto da revisão, o novo exame, a volta à teoria, a alta, a leitura da semana, a medição, o simulado e os alvos de toque.
- `npm run teste:abertura` mede a abertura da página de verdade até o primeiro desenho da tela do dia, com a CPU a 4x, num diário pequeno e no de volume.
- `npm run teste:gravacao` mede quanto custa guardar uma mudança num diário de 20 mil tentativas, pela página atual e pela tela nova.
- `npm run teste:volume` mede o recálculo completo com 20 mil tentativas e 3 mil sessões no Chromium com a CPU limitada a 4x, para imitar um celular intermediário. `npm run teste:volume-tela` compara a primeira tela com o cálculo completo, a frio. Os números e o que eles pedem da interface estão no fim do contrato de dados.

A lógica de revisão da versão 1 ficou guardada em `testes/referencia-v1.js`, entre os marcadores `LOGICA-INICIO` e `LOGICA-FIM`. A página não a usa mais. Os testes a usam como referência para conferir que a migração preserva a situação de cada ponto.

Antes de publicar, vale conferir num celular de verdade, em iPhone e em Android: escolher a prova, registrar uma sessão de 30 questões e detalhar as que sobraram, fazer uma revisão pela tela de hoje, abrir a leitura da semana, enviar a cópia e trazê-la no computador, adicionar o caderno à tela inicial e abrir sem internet.

## Licença

O código do caderno é aberto, sob a licença MIT. Você pode usar, mudar e distribuir o caderno, desde que mantenha o aviso de licença que está no arquivo `LICENSE`.

## Marca

Os arquivos da marca ficam em `assets/marca`: o ícone usado como favicon e na tela inicial do celular, o logo horizontal, a miniatura quadrada da Hotmart e o cabeçalho da área de membros. A marca é a caixa marcada em azul-marinho com o nome "Estudo Cirúrgico" na Sora, com "Cirúrgico" no verde da resposta certa, na mesma família visual da Didatum.
