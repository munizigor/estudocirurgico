# Ficha do e-book: Estudo Cirúrgico

Esta ficha guarda o que é só deste livro. As skills do plugin `ebook` leem daqui e param quando falta algo. O que ainda não foi decidido fica como "a preencher", e nunca com um valor inventado. Mudança na ficha entra por PR, com o ok do Igor.

Atualizada em 09/12/2026.

## O livro

- **Título provisório:** Estudo Cirúrgico.
- **Autor:** Igor Muniz e Rodrigo Augusto, em coautoria. Os dois nomes vão na capa e nos créditos.
- **Produto:** o curso Estudo Cirúrgico e o caderno digital deste repositório (README).

## O leitor

- **Quem é:** o adulto que estuda sozinho para concurso, com prova de múltipla escolha ou de certo e errado.
- **O que já sabe:** a preencher.
- **O que o incomoda:** resolve muitas questões e sente que erra as mesmas coisas sem saber por quê.
- **O que ele quer depois de ler:** transformar cada questão errada num ponto que não erra mais (a promessa).

## A promessa e a tese

- **A promessa:** o leitor sai sabendo transformar cada questão errada num ponto que não erra mais.
- **A tese:** quem aprende com cada erro, no tempo certo, rende mais do que quem resolve mais questões.

## O que o livro não promete

- Aprovação ou nota.
- Ensinar a matéria da prova.
- Que os números do método (os intervalos, o teto de 15 revisões e os dois acertos da alta) foram provados pela ciência. Eles são escolhas do método, como a revisão de literatura diz.

## As afirmações a provar

As regras do método, com o nível da revisão de literatura (`docs/revisao-de-literatura.md`).

| Afirmação | Nível na revisão |
| --- | --- |
| Aprender resolvendo questões, e não relendo | comprovado |
| Questão de múltipla escolha serve como treino | comprovado |
| Marcar a certeza e tratar o acerto na dúvida como pendência | apoiado |
| Corrigir todo erro, com explicação | comprovado |
| Dar atenção especial ao erro cometido com certeza | apoiado |
| Registrar o gabarito de toda questão, inclusive a que acertou | comprovado |
| "Pegadinha": entender por que a alternativa errada enganou | apoiado |
| Seis causas de erro, cada uma com seu tratamento | escolha de desenho |
| "Confundi": anotar os dois conceitos lado a lado | apoiado |
| Novo exame com uma questão diferente | apoiado |
| Novo exame em outro dia | comprovado |
| Intervalos crescentes (1 dia, 7 dias, 30, 60, 120) | escolha de desenho |
| Alta com dois acertos com certeza e uma semana entre eles | escolha de desenho |
| Revisões depois da alta e recaída que recomeça a série | comprovado |
| Dois erros seguidos mandam de volta à teoria | escolha de desenho |
| Teto de 15 revisões por dia | escolha de desenho |
| Anotar a mudança no próprio material | apoiado |

## As fontes

- **Artefatos das buscas:** a preencher. Os CSV do SciSpace e do Google Scholar e as buscas no Consensus de dezembro de 2026 não estão no repositório.
- **Revisão de literatura:** `docs/revisao-de-literatura.md`.

## A voz

A voz é a do Igor, na skill `voz` do plugin `metodo`, no palco "E-book". Aqui fica só o que muda neste livro.

- **Quem narra:** o Igor, em primeira pessoa quando o texto fala do autor. O Rodrigo aparece na capa e nos créditos, e não como narrador.
- **A revisão do coautor:** o texto segue a voz do Igor, e o Rodrigo lê cada capítulo e pode pedir ajustes antes do ok do Igor.
- **O tom dentro da voz:** leve, com a ciência por trás. O livro conversa com o concurseiro, explica cada etapa com um exemplo de questão e cita a pesquisa em uma frase, sem virar artigo.
- **O molde de cada capítulo (desde a reescrita de 10/12/2026, a partir da crítica literária e da sugestão de escrita):** uma cena curta de concurseiro na abertura, em segunda pessoa e sem nome, com uma situação típica e genérica de preparação; a ligação com a consulta médica em poucas frases; a tese uma única vez, em destaque; no máximo uma pergunta ao leitor antes de um resultado de pesquisa, além do exercício do caso; o caso de exemplo; e o fecho "Antes de virar a página", com a tarefa e a ponte para o capítulo seguinte (no capítulo 8, "O que fazer a partir de hoje"). Saíram as fórmulas "A ideia do capítulo cabe numa frase" e "Tudo neste capítulo volta à mesma ideia".
- **As fontes no texto:** notas numeradas, reunidas no capítulo "Notas", antes das Referências. O texto cita o pesquisador pelo nome só quando a história do experimento pede.
- **O nível de evidência:** um selo discreto em cada regra, na primeira vez em que ela aparece e no fecho do capítulo ("Comprovado pela pesquisa", "Apoiado pela pesquisa" ou "Escolha do método"), no lugar da frase "nenhum dos estudos reunidos para este livro testou". A Introdução explica os três selos.
- **O caderno digital:** o livro assume que o controle é feito no caderno (estudocirurgico.didatum.com/caderno), apresentado na Introdução, e descreve cada regra por inteiro para quem preferir papel ou planilha. Depois do livro, o caderno foi revisto para acompanhar o texto: ele chama de ponto o que o aluno registra, abre a tela de hoje pelas revisões, mostra a revisão geral nos últimos 21 dias e faz o ajuste da revisão que cairia depois da prova (capítulo 8), uma vez por alta.
- **As histórias do Igor que o livro pode usar:** nenhuma. Em 10/12/2026 o Igor decidiu tirar também a do capítulo 1, e o livro não tem história nem marca de história.

## As ilustrações

- **Se o livro tem ilustrações:** sim, e elas são parte importante do livro.
- **A direção:** imagens de livro guia, que mostram o passo a passo do método, com a temática médica do livro (a consulta, a ficha de atendimento, o prontuário). Elas não seguem o estilo dos desenhos das aulas de RLM.
- **Como são feitas:** todas em SVG, pelo script `ebook/forma/ilustracoes/desenhar.py` (a ficha de atendimento da Introdução foi desenhada à parte), porque têm texto, datas e regras que precisam sair exatos. As duas cenas da primeira versão (a sala de espera do capítulo 1 e a geladeira do capítulo 8) eram imagens geradas pela OpenAI. Na revisão do Rodrigo, elas foram consideradas pouco explicativas e redesenhadas em SVG, com o texto que faltava. As imagens antigas ficam guardadas em `ebook/forma/ilustracoes/arquivo/`.
- **Como entram no livro:** cada marca nos capítulos tem o nome do arquivo, como `[ilustração 02-termometro-de-certeza: descrição]`. O montador do PDF põe a imagem quando o arquivo existe em `ebook/forma/ilustracoes/` e, se não existe, mantém o quadro com a descrição. A descrição serve de texto alternativo.
- **Nas cenas:** os estudantes usam roupa comum, e não jaleco ou uniforme de médico, porque o leitor é concurseiro e o consultório é só a metáfora.

## O caso de exemplo

- **Se o livro tem um caso de exemplo:** sim. No fim de cada capítulo, antes do pedido ao leitor, o livro mostra o passo que o próprio leitor, em segunda pessoa, dá com as mesmas três questões.
- **O caso:** três questões de certo ou errado de Direito Constitucional sobre o art. 5º, redigidas para o livro a partir da aula 8 do Prof. Rodrigo (Direitos e deveres individuais e coletivos). O caso inteiro, capítulo por capítulo, está em `docs/ebook/estudo-cirurgico-caso.md`.
- **Quem confere:** o Rodrigo confere o conteúdo jurídico das questões e das anotações antes do merge de cada capítulo.

## O tamanho

- **Capítulos:** uma Introdução, sete capítulos, uma Conclusão (capítulo 8, desde 10/12/2026), as notas (montadas pelo `ebook/forma/montar_pdf.py` a partir das notas de cada capítulo), as referências (`09-referencias.md`) e a página sobre os autores (`10-autores.md`), do sumário aprovado em 09/12/2026 (`docs/ebook/estudo-cirurgico-sumario.md`): sintomas, exame, diagnóstico, tratamento, novo exame, acompanhamento, alta e conclusão.
- **Páginas:** 76 em A5, na versão preliminar com as ilustrações (eram 72 com os quadros no lugar delas e 66 antes da reescrita). O plano era um guia curto, de cerca de 30 páginas, e o Igor decidiu tratá-lo como livro.

## Onde fica o texto

- **Pasta dos capítulos:** `ebook/estudo-cirurgico/`, um arquivo Markdown por capítulo, com o nome `NN-nome.md`.

## O guia do aluno

Na revisão de 10/12/2026, o Rodrigo achou o tom do livro professoral demais para os alunos. O Igor decidiu ter duas versões. O livro continua como está, para vender no futuro. O guia do aluno é a versão para distribuir aos alunos, mais curta e escrita para que uma criança de 12 anos entenda.

- **Forma:** uma história contada de ponta a ponta. A Lia estuda para um concurso, e o tio dela, Wilson, que é engenheiro civil, mostra nos almoços de domingo que cuidar de um erro se parece com cuidar de uma obra. Cada parte é um domingo, segue uma ou mais aulas do Rodrigo e termina com um quadro "Faça agora".
- **Regras:** as mesmas do livro e o mesmo caso de exemplo (o art. 5º), sem notas, sem referências e sem os selos de nível da pesquisa. A última página remete ao livro para quem quiser os estudos.
- **Voz:** frases curtas, palavras do dia a dia, muitas analogias (o manual da furadeira, a rachadura que a vistoria mostra, o teste de carga em outro dia, o rosto conhecido no ônibus, a fofoca que ninguém desmente, o caminho na grama) e as falas entre aspas, sem travessão.
- **Tema visual:** engenharia, sem nada do tema médico do livro. O papel é quadriculado como uma planta, com azul de planta (`#1d3a5f`) e laranja de obra (`#d9691c`). A abertura de cada parte tem uma linha de cota no lugar do eletrocardiograma, o quadro "Faça agora" tem um esquadro no lugar do ℞, e a capa mostra o ciclo em traço de desenho técnico. Na capa e na página de rosto, o Rodrigo vem antes do Igor.
- **Ilustrações:** cada parte tem uma cena da história (`g-cena-00` a `g-cena-10`, em webp), gerada pela API da OpenAI com `ilustracoes/cenas-do-guia/cenas.py` a partir de um retrato da Lia e do tio Wilson aprovado pelo Igor, para os dois ficarem iguais em todas as cenas. As cenas não têm texto, e o Wilson aparece sem nada de médico. O que explica o método fica nos desenhos em SVG do guia, feitos por `ilustracoes/desenhar_guia.py`, todos com o prefixo `g-`. Eles partem dos desenhos do livro, com a paleta e os nomes da obra: a ficha da questão, a régua de certeza, o quadro de diagnóstico com etiquetas de reparo, o resumo com reparos, o laudo de domínio e o checklist de todo dia. O `desenhar.py` continua só com os desenhos do livro.
- **Caderno modelo:** o guia não remete ao caderno digital. No fim dele há um caderno modelo para preencher à mão, com a folha de questões, a ficha do ponto, a agenda de retornos, o checklist de todo dia, a folha da reta final e uma tabela com todas as datas.
- **Pasta:** `ebook/guia-do-aluno/`. O PDF sai com `python3 ebook/forma/montar_pdf.py --guia` e fica em `ebook/guia-do-aluno-preliminar.pdf`, com 57 páginas em A5.

### O guia segue as aulas do Rodrigo

Depois da primeira versão do guia, o Rodrigo mandou o material que ele já usa com os alunos, em cards de Instagram. Numa primeira rodada, o guia foi organizado pelas seis etapas do **ciclo de domínio do erro**. Em seguida, o Igor pediu que o guia seguisse a ordem das aulas do Rodrigo, que são os catorze cards na sequência em que ele os mandou. As aulas vizinhas foram juntadas em oito partes, e o ciclo ficou na parte 7, onde junta o que as partes anteriores ensinaram. O ciclo continua com seis etapas, com a lapidação do material dentro do tratamento, embora um dos cards mostre uma versão com sete passos. O que a revisão de literatura levantou entra para conferir e detalhar cada etapa, com as datas, a certeza e os limites do método. O livro continua com os nomes médicos.

| Parte do guia | Aulas do Rodrigo | O que corresponde no livro |
| --- | --- | --- |
| 1. A teoria é só uma etapa | da teoria ao domínio; o esquecimento | Sintomas |
| 2. A falsa percepção sobre o erro | "estou estudando errado", "não estou evoluindo", "não sei nada" | Sintomas |
| 3. Teoria e questões caminham juntas | teoria, questões e volta ao material; as questões geram retorno | Exame (a ficha, o gabarito e a certeza) |
| 4. Placar ou diagnóstico | placar ou diagnóstico; o percentual de acerto não é o que importa | Exame |
| 5. Errou? O que fazer depois | os seis passos depois do erro; a questão revela fragilidades; o estudo ativo e as cinco perguntas | Diagnóstico (as seis causas) |
| 6. O material como organismo vivo | o material como organismo vivo; do erro à ação concreta | Tratamento |
| 7. O ciclo de domínio do erro | a questão só termina quando gera aprendizado; o ciclo de domínio do erro | Novo exame, acompanhamento e alta |
| 8. A rotina | o ciclo todo dia | Receita |
| O caderno modelo | | O caderno digital |

As cenas da história vão de `g-cena-00` a `g-cena-10`, em ordem de leitura: as partes 2 e 3 ganharam cenas novas, e a parte 7 tem três (o confronto, o calendário e a entrega da chave, que marca o domínio). A parte 3 tem um desenho próprio, o círculo da teoria, das questões e da volta ao material (`g-teoria-e-questoes`).

Com isso, o guia se descolou do livro e ganhou título e capa próprios. O título é **O ciclo de domínio do erro**, com o subtítulo "Um método para parar de errar sempre as mesmas questões". A capa troca o eletrocardiograma e a ficha de atendimento do livro pelo ciclo, com as seis etapas em volta de um círculo e o domínio em laranja, e o cabeçalho das páginas traz o título do guia. A página de rosto diz que o ciclo é do Rodrigo e que o livro *Estudo Cirúrgico*, dos mesmos autores, traz os estudos. A história continua com a Lia e o tio Wilson. Em 10/12/2026, o Igor pediu que o tema médico saísse do guia, e o Wilson passou a ser engenheiro civil, com as comparações da obra.

Os bordões dos cards (como "não conte erros, corrija erros") não entram no texto, porque o guia segue as regras de escrita do projeto. Os desenhos que o guia divide com o livro mantêm os nomes do livro, e o texto do guia explica a correspondência na parte 7.
