"""Monta o PDF preliminar do e-book a partir dos capítulos em Markdown.

Uso: python3 -I ebook/forma/montar_pdf.py [--guia] [saida.pdf]

Sem opção, monta o livro. Com --guia, monta o guia do aluno, a versão curta
do método contada como uma história, que fica em ebook/guia-do-aluno.

Precisa do pandoc, do pdftotext (poppler) e do Playwright com o Chromium.
O PDF é gerado duas vezes: a primeira descobre a página de cada capítulo,
e a segunda escreve essas páginas no sumário.
"""

import html
import pathlib
import re
import subprocess
import sys
import tempfile

RAIZ = pathlib.Path(__file__).resolve().parents[2]
FORMA = RAIZ / "ebook" / "forma"
ARGS = [a for a in sys.argv[1:] if a != "--guia"]
GUIA = "--guia" in sys.argv[1:]

AUTORES = "Rodrigo Augusto e Igor Muniz" if "--guia" in sys.argv[1:] else "Igor Muniz e Rodrigo Augusto"
DATA = "Dezembro de 2026"

if GUIA:
    CAPITULOS = RAIZ / "ebook" / "guia-do-aluno"
    SAIDA = pathlib.Path(ARGS[0]) if ARGS else RAIZ / "ebook" / "guia-do-aluno-preliminar.pdf"
    TITULO = "O ciclo de domínio do erro"
    SUBTITULO = "Um método para parar de errar sempre as mesmas questões"
    TOPO = "O guia do aluno"
    ROTULO = "PARTE"
    AVISO = """<p>Versão preliminar para a revisão dos autores, gerada em {data}. O texto ainda pode mudar e não deve circular fora da revisão.</p>
  <p>O ciclo de domínio do erro foi criado pelo professor Rodrigo Augusto. Este guia segue as aulas dele e conta o ciclo como uma história, e o livro <i>Estudo Cirúrgico</i>, dos mesmos autores, traz os estudos por trás de cada regra.</p>"""
else:
    CAPITULOS = RAIZ / "ebook" / "estudo-cirurgico"
    SAIDA = pathlib.Path(ARGS[0]) if ARGS else RAIZ / "ebook" / "estudo-cirurgico-preliminar.pdf"
    TITULO = "Estudo Cirúrgico"
    SUBTITULO = "Como transformar cada questão errada num ponto que você não erra mais"
    TOPO = "Um guia passo a passo"
    ROTULO = "CAPÍTULO"
    AVISO = """<p>Versão preliminar para a revisão do coautor, gerada em {data}. O texto ainda pode mudar e não deve circular fora da revisão.</p>
  <p>As ilustrações são uma primeira versão, para dar uma ideia do livro pronto.</p>
  <p>As questões do caso de exemplo foram escritas para este livro e ainda passam pela conferência do conteúdo jurídico.</p>"""

ETAPAS = (["Fragilidade", "Diagnóstico", "Tratamento", "Confronto", "Revisão", "Domínio"] if GUIA
          else ["Sintomas", "Exame", "Diagnóstico", "Tratamento", "Novo exame", "Acompanhamento", "Alta"])

ICONE_ILUSTRACAO = """<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="4" width="19" height="16" rx="2" fill="#fff" stroke="#2f7d73" stroke-width="1.3"/><circle cx="8.5" cy="9.5" r="1.8" fill="none" stroke="#c8553d" stroke-width="1.3"/><path d="M3.5 18 L9.5 12.5 L13 15.5 L16 13 L20.5 17" fill="none" stroke="#2f7d73" stroke-width="1.3" stroke-linejoin="round"/></svg>"""

LINHA_ABERTURA = """<svg viewBox="0 0 400 28" preserveAspectRatio="none" aria-hidden="true"><path d="M0 14 H250 L258 6 L266 24 L276 1 L284 14 H392" fill="none" stroke="#c8553d" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/><circle cx="396" cy="14" r="3" fill="#0f4f4a"/></svg>"""


COTA = """<svg viewBox="0 0 400 20" preserveAspectRatio="none" aria-hidden="true"><path d="M2 10 H398 M2 3 V17 M398 3 V17" fill="none" stroke="#3b6b9a" stroke-width="1.1" vector-effect="non-scaling-stroke"/><path d="M-2 14 L6 6 M394 14 L402 6" fill="none" stroke="#d9691c" stroke-width="1.8" vector-effect="non-scaling-stroke"/></svg>"""
if GUIA:
    LINHA_ABERTURA = COTA

ESQUADRO = ("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20'>"
            "<path d='M3 17 V3 L17 17 Z' fill='none' stroke='%23d9691c' stroke-width='1.7' stroke-linejoin='round'/>"
            "<path d='M6.6 13.6 V10 L10.2 13.6 Z' fill='none' stroke='%23d9691c' stroke-width='1.2'/></svg>")

ESTILO_GUIA = f"""<style>
:root {{ --verde: #1d3a5f; --verde-medio: #3b6b9a; --verde-claro: #e4ecf4; --papel: #f4f1ea; --tinta: #1e2630;
  --cinza: #5b6573; --coral: #d9691c; --coral-claro: #fbe8d6; }}
@page {{ @top-left {{ content: "O ciclo de domínio do erro"; }} }}
.guia section.receita h2::before {{ content: ""; width: 5mm; height: 5mm; background: url("{ESQUADRO}") center/contain no-repeat; }}
</style>"""

ESTILO_EXTRA = (ESTILO_GUIA if GUIA else "")


def capa_guia():
    """Capa do guia: o ciclo em traço de desenho técnico, sobre o papel de planta."""
    import math
    azul, medio, laranja, laranja_claro, cinza = "#1d3a5f", "#3b6b9a", "#d9691c", "#fbe8d6", "#5b6573"
    grade = []
    for i in range(0, 149, 5):
        forte = i % 25 == 0
        grade.append(f'<line x1="{i}" y1="0" x2="{i}" y2="210" stroke="{medio}" stroke-opacity="{.2 if forte else .1}" stroke-width="{.3 if forte else .15}"/>')
    for j in range(0, 211, 5):
        forte = j % 25 == 0
        grade.append(f'<line x1="0" y1="{j}" x2="148" y2="{j}" stroke="{medio}" stroke-opacity="{.2 if forte else .1}" stroke-width="{.3 if forte else .15}"/>')
    cx, cy, r = 92, 143, 26
    p = [f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="none" stroke="{medio}" stroke-width=".8" stroke-dasharray="1.6 1.2"/>',
         f'<line x1="{cx - r - 6}" y1="{cy}" x2="{cx + r + 6}" y2="{cy}" stroke="{medio}" stroke-width=".25" stroke-dasharray="4 1 .6 1"/>',
         f'<line x1="{cx}" y1="{cy - r - 6}" x2="{cx}" y2="{cy + r + 6}" stroke="{medio}" stroke-width=".25" stroke-dasharray="4 1 .6 1"/>']
    for k, etapa in enumerate(ETAPAS):
        a = math.radians(-90 + 60 * k)
        x, y = cx + r * math.cos(a), cy + r * math.sin(a)
        fim = k == len(ETAPAS) - 1
        cor = laranja if fim else azul
        p.append(f'<rect x="{x - 5:.2f}" y="{y - 5:.2f}" width="10" height="10" fill="{laranja_claro if fim else "#ffffff"}" stroke="{cor}" stroke-width=".8"/>')
        p.append(f'<text x="{x:.2f}" y="{y + 1.5:.2f}" text-anchor="middle" font-family="Inter" font-size="4.2" font-weight="700" fill="{cor}">{k + 1}</text>')
        ancora = "middle" if abs(math.cos(a)) < .2 else ("start" if math.cos(a) > 0 else "end")
        lx = cx + (r + (11 if ancora == "middle" else 8)) * math.cos(a)
        ly = cy + (r + 11) * math.sin(a)
        p.append(f'<text x="{lx:.2f}" y="{ly + 1.3:.2f}" text-anchor="{ancora}" font-family="Inter" font-size="3.6" font-weight="{700 if fim else 600}" fill="{cor}">{etapa}</text>')
    p.append(f'<g fill="none" stroke="{medio}" stroke-width=".35"><rect x="112" y="184" width="24" height="10"/><line x1="112" y1="189" x2="136" y2="189"/><line x1="124" y1="189" x2="124" y2="194"/></g>'
             f'<text x="124" y="187.8" text-anchor="middle" font-family="Inter" font-size="2.2" font-weight="600" fill="{medio}" letter-spacing=".3">FOLHA 01</text>'
             f'<text x="118" y="192.6" text-anchor="middle" font-family="Inter" font-size="1.8" fill="{cinza}">ESC. 1:1</text>'
             f'<text x="130" y="192.6" text-anchor="middle" font-family="Inter" font-size="1.8" fill="{cinza}">REV. 0</text>')
    return f"""
<section class="capa capa-guia">
<svg class="fundo" viewBox="0 0 148 210" preserveAspectRatio="none" aria-hidden="true">
  <g>{''.join(grade)}</g>
  {''.join(p)}
</svg>
<div class="topo"><span>{TOPO}</span><span>Concursos</span></div>
<h1>O ciclo<br><em>de domínio<br>do erro</em></h1>
<p class="subtitulo">{html.escape(SUBTITULO)}</p>
<div class="autores">Rodrigo Augusto<br>Igor Muniz</div>
<div class="faixa"><span><b>Versão preliminar</b> para revisão</span><span>{DATA}</span></div>
</section>"""


def capa():
    if GUIA:
        return capa_guia()
    grade = []
    for i in range(0, 149, 5):
        peso = 0.35 if i % 25 == 0 else 0.15
        grade.append(f'<line x1="{i}" y1="0" x2="{i}" y2="210" stroke="#2f7d73" stroke-opacity=".{1 if peso < .2 else 2}" stroke-width="{peso}"/>')
    for j in range(0, 211, 5):
        peso = 0.35 if j % 25 == 0 else 0.15
        grade.append(f'<line x1="0" y1="{j}" x2="148" y2="{j}" stroke="#2f7d73" stroke-opacity=".{1 if peso < .2 else 2}" stroke-width="{peso}"/>')
    itens = []
    for k, etapa in enumerate(ETAPAS):
        y = 140 + k * 6.3
        cor = "#c8553d" if etapa == ETAPAS[-1] else "#2f7d73"
        itens.append(
            f'<text x="72" y="{y + 1.4}" font-family="Inter" font-size="2.6" font-weight="600" fill="#9aa5a5">{k + 1:02d}</text>'
            f'<text x="79" y="{y + 1.4}" font-family="Inter" font-size="3.4" font-weight="{600 if etapa == ETAPAS[-1] else 500}" fill="#1f2a2b">{etapa}</text>'
            f'<rect x="122" y="{y - 2.4}" width="4.4" height="4.4" rx=".8" fill="none" stroke="{cor}" stroke-width=".45"/>'
            f'<path d="M122.9 {y} L124.1 {y + 1.3} L126.2 {y - 1.3}" fill="none" stroke="{cor}" stroke-width=".7" stroke-linecap="round" stroke-linejoin="round"/>'
            f'<line x1="72" y1="{y + 3.3}" x2="127" y2="{y + 3.3}" stroke="#dde5e3" stroke-width=".25"/>'
        )
    return f"""
<section class="capa">
<svg class="fundo" viewBox="0 0 148 210" preserveAspectRatio="none" aria-hidden="true">
  <g>{''.join(grade)}</g>
  <path d="M0 113 H38 L42 106 L47 122 L53 96 L58 113 H76 L79 109 L82 115 L85 113 H103 L109 119 L128 99" fill="none" stroke="#c8553d" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>
  <g transform="translate(0 3) rotate(-2.2 99 158)">
    <rect x="66.5" y="123.5" width="66" height="68" rx="2.2" fill="#0f4f4a" fill-opacity=".10"/>
    <rect x="65" y="122" width="66" height="68" rx="2.2" fill="#ffffff"/>
    <rect x="88" y="118.6" width="20" height="6.4" rx="1.6" fill="#0f4f4a"/>
    <circle cx="98" cy="121.8" r="1.1" fill="#f5f0e6"/>
    <text x="72" y="131.5" font-family="Inter" font-size="2.5" font-weight="700" letter-spacing=".5" fill="#2f7d73">FICHA DE ATENDIMENTO</text>
    <text x="72" y="135.6" font-family="Source Serif" font-style="italic" font-size="3" fill="#5d6a6b">Paciente: a questão que você errou</text>
    {''.join(itens)}
  </g>
</svg>
<div class="topo"><span>{TOPO}</span><span>Concursos</span></div>
<h1>Estudo<br><em>Cirúrgico</em></h1>
<p class="subtitulo">{html.escape(SUBTITULO)}</p>
<div class="autores">Igor Muniz<br>Rodrigo Augusto</div>
<div class="faixa"><span><b>Versão preliminar</b> para revisão</span><span>{DATA}</span></div>
</section>"""


def rosto():
    return f"""
<section class="rosto">
<div>
  <div class="titulo">{TITULO}</div>
  <div class="sub">{html.escape(SUBTITULO)}</div>
  <div class="aut">{AUTORES}</div>
</div>
<div class="aviso">
  {AVISO.format(data=DATA.lower())}
</div>
</section>"""


def cabecalho(linha, arquivo):
    titulo = linha.lstrip("# ").strip()
    m = re.match(r"(\d+)\.\s+(.*)", titulo)
    numero = m.group(1) if m else None
    resto = m.group(2) if m else titulo
    principal, _, complemento = resto.partition(":")
    complemento = complemento.strip()
    if complemento:
        complemento = complemento[0].upper() + complemento[1:]
    if numero:
        rotulo = f"{ROTULO} {numero}"
    else:
        rotulo = principal.strip().upper()
    return {"rotulo": rotulo, "numero": numero, "titulo": principal.strip(), "complemento": complemento, "arquivo": arquivo}


def ilustracao(m):
    """Põe a imagem no lugar da marca quando o arquivo existe; senão, mantém o quadro com a descrição."""
    nome, descricao = m.group(1), m.group(2)
    pasta = FORMA / "ilustracoes"
    if nome and (pasta / f"{nome}.svg").exists():
        desenho = (pasta / f"{nome}.svg").read_text(encoding="utf-8")
        return f'<figure class="figura">{desenho}</figure>'
    if nome and (pasta / f"{nome}.webp").exists():
        alt = html.escape(re.sub(r"<[^>]+>", "", descricao), quote=True)
        return f'<figure class="figura cena"><img src="ilustracoes/{nome}.webp" alt="{alt}"></figure>'
    return (f'<div class="ilustracao">{ICONE_ILUSTRACAO}<div><div class="rotulo">Ilustração prevista</div>'
            f'<p>{descricao}</p></div></div>')


def corpo(md, prefixo=""):
    """Converte um capítulo e devolve o HTML e a lista de notas dele, que vão para o fim do livro."""
    saida = subprocess.run(["pandoc", "-f", "markdown-implicit_figures", "-t", "html", "--wrap=none", "--section-divs",
                            f"--id-prefix={prefixo}"],
                           input=md, capture_output=True, text=True, check=True).stdout
    notas = ""
    m = re.search(r'<aside id="[^"]*footnotes"[^>]*>(.*?)</aside>', saida, flags=re.S)
    if m:
        notas = re.sub(r"<hr\s*/?>", "", m.group(1))
        notas = re.sub(r'\s*<a href="#[^"]+" class="footnote-back"[^>]*>.*?</a>', "", notas, flags=re.S)
        saida = saida[:m.start()] + saida[m.end():]
    saida = re.sub(r"<p>\[ilustração(?: ([\w-]+))?: (.*?)\]</p>", ilustracao, saida, flags=re.S)

    def classe(m):
        titulo = m.group(2).lower()
        extra = ""
        if "exemplo" in titulo:
            extra = " exemplo"
        elif titulo.startswith(("o que fazer a partir de hoje", "antes de virar a página", "faça agora")):
            extra = " receita"
        return f'<section id="{m.group(1)}" class="level2{extra}">\n<h2>{m.group(2)}</h2>'

    saida = re.sub(r'<section id="([^"]+)" class="level2">\s*<h2>(.*?)</h2>', classe, saida)

    def foto(m):
        arquivo = FORMA / "autores" / f"{m.group(1).removeprefix(prefixo)}.webp"
        if not arquivo.exists():
            return m.group(0)
        return (f'<section id="{m.group(1)}" class="level2 autor">\n<div class="autor-topo">'
                f'<img class="foto" src="autores/{arquivo.name}" alt="{m.group(2)}"><h2>{m.group(2)}</h2></div>')

    return re.sub(r'<section id="([^"]+)" class="level2">\n<h2>(.*?)</h2>', foto, saida), notas


def capitulos():
    lista = []
    for arquivo in sorted(CAPITULOS.glob("[0-9][0-9]-*.md")):
        texto = arquivo.read_text(encoding="utf-8")
        primeira, _, resto = texto.partition("\n")
        info = cabecalho(primeira, arquivo.name)
        prefixo = f"c{info['numero'] or arquivo.stem}-"
        info["html"], info["notas"] = corpo(resto, prefixo)
        info["html"] = info["html"].replace("?utm_source=claude_desktop", "")
        lista.append(info)
    blocos = []
    for c in lista:
        if c["notas"]:
            nome = f"{ROTULO.capitalize()} {c['numero']}. {c['titulo']}" if c["numero"] else c["titulo"]
            blocos.append(f'<section class="notas-capitulo"><h2>{html.escape(nome)}</h2>{c["notas"]}</section>')
    if blocos:
        notas = {"rotulo": "NOTAS", "numero": None, "titulo": "Notas", "complemento": "", "arquivo": "notas",
                 "notas": "", "html": "".join(blocos)}
        posicao = next((i for i, c in enumerate(lista) if c["arquivo"].endswith("referencias.md")), len(lista))
        lista.insert(posicao, notas)
    return lista


def sumario(lista, paginas):
    itens = []
    for c in lista:
        n = c["numero"] or ""
        sub = f"<small>{html.escape(c['complemento'])}</small>" if c["complemento"] else ""
        p = paginas.get(c["rotulo"], "")
        itens.append(f'<li><span class="n">{n}</span><span class="t">{html.escape(c["titulo"])}{sub}</span><span class="p">{p}</span></li>')
    return f'<section class="sumario"><h2>Sumário</h2><ol>{"".join(itens)}</ol></section>'


def documento(lista, paginas):
    partes = [capa(), rosto(), sumario(lista, paginas)]
    for c in lista:
        numero = f'<div class="numero">{c["numero"]}</div>' if c["numero"] else ""
        compl = f'<div class="complemento">{html.escape(c["complemento"])}</div>' if c["complemento"] else ""
        classe = "capitulo"
        if c["arquivo"].endswith("referencias.md"):
            classe += " referencias"
        elif c["arquivo"] == "notas":
            classe += " notas"
        partes.append(
            f'<article class="{classe}"><header class="abertura"><div class="rotulo">{c["rotulo"]}</div>{numero}'
            f'<h1>{html.escape(c["titulo"])}</h1>{compl}{LINHA_ABERTURA}</header>{c["html"]}</article>')
    return f"""<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><title>{html.escape(TITULO)}</title>
<link rel="stylesheet" href="livro.css">{ESTILO_EXTRA}</head>
<body class="{"guia" if GUIA else "livro"}">{''.join(partes)}</body></html>"""


IMPRIMIR = """
const {chromium} = require('playwright');
(async () => {
  const [entrada, saida] = process.argv.slice(2);
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.goto('file://' + entrada, {waitUntil: 'networkidle'});
  await p.evaluate(() => document.fonts.ready);
  await p.pdf({path: saida, preferCSSPageSize: true, printBackground: true, displayHeaderFooter: false, tagged: true, outline: true});
  await b.close();
})();
"""


def imprimir(html_texto, destino):
    entrada = FORMA / "_livro.html"
    entrada.write_text(html_texto, encoding="utf-8")
    with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False) as js:
        js.write(IMPRIMIR)
    try:
        subprocess.run(["node", js.name, str(entrada), str(destino)], check=True)
    finally:
        pathlib.Path(js.name).unlink()
        entrada.unlink()


def paginas_dos_capitulos(pdf, lista):
    total = int(re.search(r"Pages:\s+(\d+)", subprocess.run(["pdfinfo", str(pdf)], capture_output=True, text=True).stdout).group(1))
    achadas = {}
    rotulos = [c["rotulo"] for c in lista]
    for pagina in range(1, total + 1):
        texto = subprocess.run(["pdftotext", "-f", str(pagina), "-l", str(pagina), "-layout", str(pdf), "-"],
                               capture_output=True, text=True).stdout
        linhas = {re.sub(r"\s+", "", linha) for linha in texto.splitlines()}
        for r in rotulos:
            if r not in achadas and r.replace(" ", "") in linhas:
                achadas[r] = pagina
    return achadas


def main():
    lista = capitulos()
    imprimir(documento(lista, {}), SAIDA)
    paginas = paginas_dos_capitulos(SAIDA, lista)
    imprimir(documento(lista, paginas), SAIDA)
    faltam = [c["rotulo"] for c in lista if c["rotulo"] not in paginas]
    print(f"PDF em {SAIDA}. Páginas no sumário: {paginas}. Sem página: {faltam or 'nenhum'}")


if __name__ == "__main__":
    main()
