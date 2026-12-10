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
- **As histórias do Igor que o livro pode usar:** nenhuma. Em 10/12/2026 o Igor decidiu tirar também a do capítulo 1, e o livro não tem história nem marca de história.

## As ilustrações

- **Se o livro tem ilustrações:** sim, e elas são parte importante do livro.
- **A direção:** imagens de livro guia, que mostram o passo a passo do método, com a temática médica do livro (a consulta, a ficha de atendimento, o prontuário). Elas não seguem o estilo dos desenhos das aulas de RLM.
- **Como são feitas:** no passo da forma, e podem ser geradas pela API da OpenAI. Nos capítulos, o lugar de cada ilustração fica marcado com o que ela mostra.

## O caso de exemplo

- **Se o livro tem um caso de exemplo:** sim. No fim de cada capítulo, antes do pedido ao leitor, o livro mostra o passo que o próprio leitor, em segunda pessoa, dá com as mesmas três questões.
- **O caso:** três questões de certo ou errado de Direito Constitucional sobre o art. 5º, redigidas para o livro a partir da aula 8 do Prof. Rodrigo (Direitos e deveres individuais e coletivos). O caso inteiro, capítulo por capítulo, está em `docs/ebook/estudo-cirurgico-caso.md`.
- **Quem confere:** o Rodrigo confere o conteúdo jurídico das questões e das anotações antes do merge de cada capítulo.

## O tamanho

- **Capítulos:** uma Introdução, sete capítulos, uma Conclusão (capítulo 8, desde 10/12/2026), as referências (`09-referencias.md`) e a página sobre os autores (`10-autores.md`), do sumário aprovado em 09/12/2026 (`docs/ebook/estudo-cirurgico-sumario.md`): sintomas, exame, diagnóstico, tratamento, novo exame, acompanhamento, alta e conclusão.
- **Páginas:** 66 em A5, na versão preliminar de 10/12/2026. O plano era um guia curto, de cerca de 30 páginas, e o Igor decidiu tratá-lo como livro.

## Onde fica o texto

- **Pasta dos capítulos:** `ebook/estudo-cirurgico/`, um arquivo Markdown por capítulo, com o nome `NN-nome.md`.
