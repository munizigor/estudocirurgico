"""Desenha as ilustrações em SVG do e-book Estudo Cirúrgico.

Uso: python3 desenhar.py
Grava um .svg por ilustração nesta mesma pasta. A ficha de atendimento da
Introdução (00-ficha-de-atendimento.svg) foi desenhada à parte e fica como está.

Todas usam a mesma caixa (300 x 190), o papel creme com a grade clínica e a
paleta do livro. O texto usa as fontes do livro, que o PDF já carrega.
"""
from pathlib import Path

PASTA = Path(__file__).parent

VERDE, MEDIO, CLARO = "#0f4f4a", "#2f7d73", "#e3efec"
CORAL, CORAL_CLARO = "#c8553d", "#f6e3dd"
PAPEL, TINTA, CINZA, CINZA_CLARO, LINHA = "#f5f0e6", "#1f2a2b", "#5d6a6b", "#9aa5a5", "#dde5e3"
BRANCO = "#ffffff"

W, H = 300, 190


def esc(t):
    return t.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def texto(x, y, t, tam=6, peso=400, cor=TINTA, fonte="Inter", ancora="start", italico=False, esp=None, extra=""):
    fam = {"Inter": "Inter", "Serif": "Source Serif", "Fraunces": "Fraunces"}[fonte]
    attrs = f'x="{x}" y="{y}" font-family="{fam}" font-size="{tam}" font-weight="{peso}" fill="{cor}"'
    if ancora != "start":
        attrs += f' text-anchor="{ancora}"'
    if italico:
        attrs += ' font-style="italic"'
    if esp:
        attrs += f' letter-spacing="{esp}"'
    return f"<text {attrs}{extra}>{esc(t)}</text>"


def rotulo(x, y, t, cor=MEDIO, tam=5, ancora="start"):
    """Texto em versalete pequeno, como o cabeçalho de um formulário."""
    return texto(x, y, t.upper(), tam=tam, peso=700, cor=cor, esp=1.0, ancora=ancora)


def ret(x, y, w, h, fill="none", stroke=None, sw=0.8, rx=0, extra=""):
    s = f' stroke="{stroke}" stroke-width="{sw}"' if stroke else ""
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}"{s}{extra}/>'


def linha(x1, y1, x2, y2, cor=LINHA, sw=0.5, extra=""):
    return f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{cor}" stroke-width="{sw}"{extra}/>'


def circulo(cx, cy, r, fill="none", stroke=None, sw=0.8):
    s = f' stroke="{stroke}" stroke-width="{sw}"' if stroke else ""
    return f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{fill}"{s}/>'


def visto(x, y, cor=MEDIO, s=1.0, sw=1.1):
    return (f'<path d="M{x} {y} l{1.8*s} {1.9*s} l{3.0*s} {-4.1*s}" fill="none" stroke="{cor}" '
            f'stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round"/>')


def folha(x, y, w, h, rot=0, sombra=True, fill=BRANCO, rx=2.5):
    """Folha de papel com sombra leve. Devolve a abertura do grupo; feche com '</g>'."""
    cx, cy = x + w / 2, y + h / 2
    s = ret(x + 2, y + 2, w, h, fill=VERDE, rx=rx, extra=' fill-opacity=".12"') if sombra else ""
    return f'<g transform="rotate({rot} {cx} {cy})">' + s + ret(x, y, w, h, fill=fill, rx=rx)


def prancheta(x, y, w, h, rot=0):
    """Prancheta verde com prendedor, como a da ficha de atendimento."""
    cx, cy = x + w / 2, y + h / 2
    p = [f'<g transform="rotate({rot} {cx} {cy})">',
         ret(x + 2.5, y + 2.5, w, h, fill=VERDE, rx=7, extra=' fill-opacity=".14"'),
         ret(x, y, w, h, fill=VERDE, rx=7),
         ret(x + 6, y + 12, w - 12, h - 18, fill=BRANCO, rx=2.5),
         ret(cx - 22, y - 7, 44, 15, fill=MEDIO, rx=4),
         circulo(cx, y - 1, 2.6, fill=PAPEL)]
    return "".join(p)


def carimbo(cx, cy, t, cor=CORAL, rot=-12, tam=9, larg=None):
    larg = larg or (len(t) * tam * 0.72 + 12)
    alt = tam + 8
    return (f'<g transform="rotate({rot} {cx} {cy})" opacity=".9">'
            + ret(cx - larg / 2, cy - alt / 2, larg, alt, stroke=cor, sw=1.4, rx=2.5)
            + ret(cx - larg / 2 + 1.8, cy - alt / 2 + 1.8, larg - 3.6, alt - 3.6, stroke=cor, sw=0.5, rx=1.5)
            + texto(cx, cy + tam * 0.36, t.upper(), tam=tam, peso=800, cor=cor, ancora="middle", esp=1.6)
            + "</g>")


def ecg(y, x0=0, x1=W, pico=None):
    """Traço de eletrocardiograma em coral, o motivo do livro."""
    pico = pico if pico is not None else x0 + 40
    return (f'<path d="M{x0} {y} H{pico} l6 -10 l7 24 l8 -40 l7 26 H{x1}" fill="none" stroke="{CORAL}" '
            f'stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" opacity=".9"/>')


def lapis(x, y, rot=28, comp=96):
    return (f'<g transform="rotate({rot} {x + 4.5} {y + comp / 2})">'
            + ret(x, y, 9, comp, fill=MEDIO, rx=2.5) + ret(x, y, 9, 18, fill=VERDE, rx=2.5)
            + f'<path d="M{x} {y + comp} L{x + 4.5} {y + comp + 12} L{x + 9} {y + comp} Z" fill="{PAPEL}" stroke="{MEDIO}" stroke-width=".8"/>'
            + f'<path d="M{x + 3.3} {y + comp + 8.5} L{x + 4.5} {y + comp + 12} L{x + 5.7} {y + comp + 8.5} Z" fill="{TINTA}"/>'
            + "</g>")


def clipe(x, y, rot=0):
    return (f'<path transform="rotate({rot} {x} {y})" d="M{x} {y + 18} V{y + 3} a3 3 0 0 1 6 0 V{y + 20} '
            f'a4.5 4.5 0 0 1 -9 0 V{y + 6}" fill="none" stroke="{CINZA}" stroke-width="1.2" stroke-linecap="round"/>')


def frasco(x, y, cor=MEDIO):
    """Pequeno frasco de remédio, com tampa e rótulo."""
    return (ret(x + 1.5, y, 7, 3.2, fill=VERDE, rx=0.8)
            + ret(x, y + 3, 10, 13, fill=cor, rx=2)
            + ret(x + 1.8, y + 6.5, 6.4, 5.5, fill=BRANCO, rx=0.8)
            + linha(x + 3, y + 8.6, x + 7, y + 8.6, cor=CINZA_CLARO, sw=0.6)
            + linha(x + 3, y + 10.2, x + 6, y + 10.2, cor=CINZA_CLARO, sw=0.6))


def fundo():
    return (ret(0, 0, W, H, fill=PAPEL, rx=6)
            + '<defs><pattern id="grade" width="10" height="10" patternUnits="userSpaceOnUse">'
            f'<path d="M10 0 H0 V10" fill="none" stroke="{MEDIO}" stroke-opacity=".08" stroke-width=".4"/></pattern></defs>'
            + ret(0, 0, W, H, fill="url(#grade)", rx=6))


def svg(nome, descricao, corpo, alt=H):
    conteudo = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {alt}" role="img" aria-label="{esc(descricao)}">\n'
                + (fundo() if alt == H else fundo().replace(f'height="{H}"', f'height="{alt}"'))
                + "\n" + corpo + "\n</svg>\n")
    (PASTA / f"{nome}.svg").write_text(conteudo, encoding="utf-8")
    print("ok", nome)


# ---------------------------------------------------------------- capítulo 1

def pessoa(cx, cy, cor):
    """Estudante simples: cabeça e tronco, de roupa comum."""
    return (circulo(cx, cy - 13, 7.5, fill="#e8c9a8")
            + f'<path d="M{cx - 7.5} {cy - 15} a7.5 7.5 0 0 1 15 0 q-7.5 -4 -15 0 Z" fill="{TINTA}"/>'
            + f'<path d="M{cx - 14} {cy + 14} v-8 a14 11 0 0 1 28 0 v8 Z" fill="{cor}"/>')


def sala_de_espera():
    c = []
    # as duas pessoas, cada uma num cartão
    for y, cor, cor_clara, titulo, sub in [
        (14, CORAL, CORAL_CLARO, "Releu o resumo", "e saiu confiante"),
        (98, VERDE, CLARO, "Resolveu questões", "sobre o mesmo texto"),
    ]:
        c.append(ret(10, y, 92, 78, fill=cor_clara, rx=4))
        c.append(pessoa(34, y + 42, cor))
        c.append(texto(56, y + 64, titulo, tam=6.2, peso=700, cor=cor, ancora="middle"))
        c.append(texto(56, y + 72, sub, tam=5.2, fonte="Serif", italico=True, cor=CINZA, ancora="middle"))
    # o resumo aberto e o balão
    c.append(f'<path d="M48 50 l12 -3 v14 l-12 3 Z M60 47 l12 3 v14 l-12 -3 Z" fill="{BRANCO}" stroke="{CORAL}" stroke-width=".7"/>')
    for k in range(3):
        c.append(linha(50, 52 + k * 3, 58, 50 + k * 3, cor=CINZA_CLARO, sw=0.5))
        c.append(linha(62, 50 + k * 3, 70, 52 + k * 3, cor=CINZA_CLARO, sw=0.5))
    c.append(ret(62, 20, 34, 14, fill=BRANCO, stroke=CORAL, sw=0.7, rx=6))
    c.append(f'<path d="M68 33.5 l-4 5 l8 -5" fill="{BRANCO}" stroke="{CORAL}" stroke-width=".7" stroke-linejoin="round"/>')
    c.append(ret(66, 32.6, 7, 1.6, fill=BRANCO))
    c.append(texto(79, 29.5, "Já sei!", tam=6.2, peso=700, cor=CORAL, ancora="middle"))
    # a folha de questões
    c.append(ret(50, 124, 22, 26, fill=BRANCO, stroke=VERDE, sw=0.7, rx=1.5))
    for k in range(3):
        c.append(ret(53, 128 + k * 7, 3.5, 3.5, fill="none", stroke=VERDE, sw=0.5))
        c.append(linha(59, 130 + k * 7, 69, 130 + k * 7, cor=CINZA_CLARO, sw=0.6))
    c.append(visto(53.3, 130, cor=VERDE, s=0.7, sw=0.8))
    c.append(visto(53.3, 137, cor=VERDE, s=0.7, sw=0.8))

    # o gráfico
    gx, gy, gw, base = 122, 14, 168, 140
    c.append(ret(110, 8, 184, 174, fill=BRANCO, rx=4))
    c.append(texto(gx, gy + 10, "Quanto cada um lembrou do texto", tam=7.2, peso=700, cor=VERDE, fonte="Fraunces"))
    c.append(texto(gx, gy + 19, "barra mais alta = lembrou mais", tam=5.2, fonte="Serif", italico=True, cor=CINZA))
    c.append(linha(gx, base, gx + gw - 6, base, cor=TINTA, sw=0.8))
    escala = 0.95
    grupos = [("5 minutos", "depois", 81, 75), ("2 dias", "depois", 54, 68), ("1 semana", "depois", 42, 56)]
    largura = 18
    for i, (l1, l2, releu, testes) in enumerate(grupos):
        x = gx + 10 + i * 54
        for k, (v, cor) in enumerate([(releu, CORAL), (testes, VERDE)]):
            hgt = v * escala
            c.append(ret(x + k * (largura + 2), base - hgt, largura, hgt, fill=cor, rx=1.5))
        venc = VERDE if testes > releu else CORAL
        topo = base - max(releu, testes) * escala
        xv = x + (largura + 2 if testes > releu else 0) + largura / 2
        c.append(texto(xv, topo - 3, "★", tam=6.5, cor=venc, ancora="middle"))
        c.append(texto(x + largura + 1, base + 9, l1, tam=5.6, peso=600, cor=TINTA, ancora="middle"))
        c.append(texto(x + largura + 1, base + 16, l2, tam=5.2, fonte="Serif", italico=True, cor=CINZA, ancora="middle"))
    # legenda
    c.append(ret(gx, base + 24, 6, 6, fill=CORAL, rx=1))
    c.append(texto(gx + 9, base + 29, "releu", tam=5.6, cor=TINTA))
    c.append(ret(gx + 36, base + 24, 6, 6, fill=VERDE, rx=1))
    c.append(texto(gx + 45, base + 29, "resolveu questões", tam=5.6, cor=TINTA))
    c.append(texto(gx + 102, base + 29, "★ quem lembrou mais", tam=5.6, cor=CINZA))
    svg("01-sala-de-espera",
        "Dois estudantes: um releu o resumo e diz já sei, o outro resolveu questões. Ao lado, um gráfico de barras mostra quanto cada um lembrou do texto. Cinco minutos depois, quem releu lembrou um pouco mais. Dois dias e uma semana depois, quem resolveu questões lembrou mais",
        "".join(c))


# ---------------------------------------------------------------- capítulo 2

def campo(x, y, w, nome, valor, cor_valor=TINTA, italico=False):
    return (rotulo(x, y, nome, cor=CINZA_CLARO, tam=4.4)
            + texto(x, y + 9, valor, tam=7.2, peso=500, cor=cor_valor, italico=italico,
                    fonte="Serif" if italico else "Inter")
            + linha(x, y + 12.5, x + w, y + 12.5))


def prontuario_exame():
    c = [ecg(150, pico=24, x1=78), ecg(150, x0=222, pico=240)]
    c.append(prancheta(80, 20, 140, 162, rot=-1.4))
    c.append(rotulo(94, 46, "Prontuário"))
    c.append(texto(94, 55, "Questão 2", tam=6, fonte="Serif", italico=True, cor=CINZA))
    c.append(linha(92, 60, 208, 60, cor=VERDE, sw=0.7))
    c.append(campo(94, 72, 112, "Ponto", "Direito de reunião"))
    c.append(campo(94, 95, 112, "Alternativa marcada", "Certo"))
    c.append(campo(94, 118, 112, "Certeza", "Na dúvida", cor_valor=CINZA, italico=True))
    c.append(campo(94, 141, 112, "Gabarito", "Errado", cor_valor=CORAL))
    c.append("</g>")
    c.append(carimbo(186, 152, "exame", cor=MEDIO, rot=-14, tam=8.5))
    svg("02-prontuario-da-questao",
        "Ficha de prontuário de uma questão, com os campos ponto, alternativa marcada, certeza e gabarito, e o carimbo de exame",
        "".join(c))


def radiografia():
    c = []
    # negatoscópio
    c.append(ret(18, 18, 176, 156, fill=VERDE, rx=6))
    c.append(ret(24, 24, 164, 144, fill="#16302e", rx=3))
    c.append(ret(24, 24, 164, 144, fill=MEDIO, rx=3, extra=' fill-opacity=".18"'))
    c.append(texto(32, 38, "QUESTÃO 2", tam=5, peso=700, cor="#8fbfb6", esp=1.2))
    c.append(texto(32, 50, "Sobre o direito de reunião, assinale", tam=6, cor="#b9d6d0", fonte="Serif"))
    c.append(texto(32, 58, "a alternativa correta.", tam=6, cor="#b9d6d0", fonte="Serif"))
    alts = [
        ("A", "Depende de prévia autorização da", "autoridade competente.", "alerta"),
        ("B", "Exige só o prévio aviso à", "autoridade competente.", "certa"),
        ("C", "Só é permitido em locais", "fechados.", ""),
        ("D", "Pode ser feito com armas, se", "houver aviso.", ""),
    ]
    y = 70
    for letra, l1, l2, tipo in alts:
        if tipo == "certa":
            cor, peso = "#ffffff", 600
            c.append(ret(28, y - 7.5, 156, 22, fill="#ffffff", rx=2, extra=' fill-opacity=".10"'))
        elif tipo == "alerta":
            cor, peso = "#e9c9c0", 500
            c.append(ret(28, y - 7.5, 156, 22, fill="none", stroke=CORAL, sw=1, rx=2, extra=' stroke-dasharray="2.5 1.8"'))
        else:
            cor, peso = "#6f8f8a", 400
        c.append(texto(34, y + 2, letra, tam=6.4, peso=700, cor=cor))
        c.append(texto(44, y + 2, l1, tam=6.2, peso=peso, cor=cor))
        c.append(texto(44, y + 10, l2, tam=6.2, peso=peso, cor=cor))
        if tipo == "alerta":
            c.append(f'<g transform="translate(176 {y - 3})"><path d="M0 -6 L6 5 H-6 Z" fill="{CORAL}"/>'
                     + texto(0, 3.6, "!", tam=6.5, peso=800, cor=BRANCO, ancora="middle") + "</g>")
        y += 25
    # cartão do gabarito
    c.append(folha(206, 40, 78, 58, rot=4))
    c.append(rotulo(214, 54, "Gabarito"))
    c.append(texto(214, 70, "Questão 2:", tam=6.4, cor=CINZA))
    c.append(texto(250, 71, "B", tam=13, peso=700, cor=VERDE, fonte="Fraunces"))
    c.append(texto(214, 86, "A troca de “aviso”", tam=5.4, cor=CORAL, fonte="Serif", italico=True))
    c.append(texto(214, 93, "por “autorização”.", tam=5.4, cor=CORAL, fonte="Serif", italico=True))
    c.append("</g>")
    # anotação no prontuário
    c.append(folha(208, 112, 74, 60, rot=-3))
    c.append(rotulo(215, 125, "Prontuário"))
    c.append(texto(215, 138, "Marquei: A", tam=6, cor=TINTA))
    c.append(texto(215, 149, "Gabarito: B", tam=6, cor=TINTA))
    c.append(texto(215, 162, "Erro", tam=6.4, peso=650, cor=CORAL))
    c.append("</g>")
    c.append(lapis(266, 92, rot=32, comp=70))
    svg("02-radiografia-da-questao",
        "Questão de múltipla escolha vista num negatoscópio, com a alternativa certa nítida, a errada parecida marcada com um alerta, o gabarito e a anotação no prontuário",
        "".join(c))


def termometro():
    c = []
    # termômetro
    x, topo, base = 70, 22, 150
    c.append(ret(x - 9, topo - 4, 18, base - topo + 6, fill=BRANCO, stroke=LINHA, sw=1, rx=9))
    c.append(circulo(x, base + 10, 14, fill=BRANCO, stroke=LINHA, sw=1))
    c.append(ret(x - 4, topo + 4, 8, base - topo, fill=CLARO, rx=4))
    c.append(ret(x - 4, 92, 8, base - 92 + 6, fill=MEDIO, rx=4))
    c.append(circulo(x, base + 10, 10, fill=MEDIO))
    for i in range(9):
        yy = topo + 8 + i * 15
        c.append(linha(x + 9, yy, x + 14 if i % 2 == 0 else x + 12, yy, cor=CINZA_CLARO, sw=0.6))
    c.append(texto(x - 14, topo + 12, "certeza", tam=6, ancora="end", fonte="Serif", italico=True, cor=CINZA))
    c.append(texto(x - 14, 96, "dúvida", tam=6, ancora="end", fonte="Serif", italico=True, cor=CINZA))
    c.append(texto(x - 14, base + 2, "chute", tam=6, ancora="end", fonte="Serif", italico=True, cor=CINZA))
    # marcadores
    c.append(circulo(x, topo + 10, 4.5, fill=VERDE))
    c.append(circulo(x, 94, 4.5, fill=BRANCO, stroke=CORAL, sw=1.6))
    c.append(f'<path d="M{x + 18} {topo + 10} H120" stroke="{VERDE}" stroke-width=".8" stroke-dasharray="2 1.6"/>')
    c.append(f'<path d="M{x + 18} 94 H120" stroke="{CORAL}" stroke-width=".8" stroke-dasharray="2 1.6"/>')
    # duas fichas
    c.append(folha(122, 14, 150, 54, rot=0))
    c.append(rotulo(131, 27, "Acerto com certeza"))
    c.append(visto(131, 40, cor=VERDE, s=1.4, sw=1.6))
    c.append(texto(143, 43, "Conta como acerto.", tam=7, peso=500))
    c.append(texto(131, 57, "O ponto segue o calendário normal.", tam=5.6, fonte="Serif", italico=True, cor=CINZA))
    c.append("</g>")
    c.append(folha(122, 76, 150, 62, rot=0))
    c.append(rotulo(131, 89, "Acerto na dúvida", cor=CORAL))
    c.append(texto(131, 104, "Fica pendente.", tam=7, peso=500))
    c.append(texto(131, 118, "Volta no dia seguinte, como um erro.", tam=5.6, fonte="Serif", italico=True, cor=CINZA))
    c.append("</g>")
    # etiqueta pendente
    c.append('<g transform="translate(0 30) rotate(6 238 124)">')
    c.append(f'<path d="M206 112 H262 a3 3 0 0 1 3 3 V133 a3 3 0 0 1 -3 3 H206 L198 124 Z" fill="{CORAL}"/>')
    c.append(circulo(204, 124, 1.8, fill=PAPEL))
    c.append(texto(234, 122, "PENDENTE", tam=5.6, peso=800, cor=BRANCO, ancora="middle", esp=1))
    c.append(texto(234, 131, "retorno amanhã", tam=5, cor=BRANCO, ancora="middle", fonte="Serif", italico=True))
    c.append("</g>")
    c.append(texto(160, 180, "Dois acertos na mesma questão, com tratamentos diferentes.", tam=5.6,
                   fonte="Serif", italico=True, cor=CINZA, ancora="middle"))
    svg("02-termometro-de-certeza",
        "Termômetro de certeza com dois acertos na mesma questão: o acerto com certeza conta, e o acerto na dúvida fica pendente e volta no dia seguinte",
        "".join(c))


# ---------------------------------------------------------------- capítulo 3

def quadro_diagnostico():
    c = [ret(10, 10, 280, 170, fill=VERDE, rx=6), ret(16, 16, 268, 158, fill="#174f49", rx=3)]
    c.append(texto(150, 31, "QUADRO DE DIAGNÓSTICO", tam=5.6, peso=700, cor="#9fd0c6", ancora="middle", esp=1.6))
    familias = [
        ("Faltou conteúdo", [("Não sabia", "estudar na fonte")]),
        ("A memória falhou", [("Esqueci", "cartão de memória"), ("Confundi", "lado a lado")]),
        ("A leitura falhou", [("Interpretei mal", "anotar a construção"), ("Pegadinha", "palavra e operação"),
                              ("Desatenção", "o cuidado que evita")]),
    ]
    cw = 84
    for i, (fam, causas) in enumerate(familias):
        x = 22 + i * (cw + 4)
        c.append(ret(x, 38, cw, 130, fill="#ffffff", rx=2.5, extra=' fill-opacity=".06"'))
        c.append(texto(x + cw / 2, 50, fam, tam=6.6, peso=600, cor=BRANCO, ancora="middle", fonte="Fraunces"))
        c.append(linha(x + 8, 55, x + cw - 8, 55, cor="#5f958c", sw=0.6))
        for j, (causa, trat) in enumerate(causas):
            y = 63 + j * 34
            c.append(frasco(x + 7, y, cor=CORAL if causa in ("Pegadinha", "Confundi") else MEDIO))
            c.append(texto(x + 22, y + 8, causa, tam=6.6, peso=600, cor=BRANCO))
            c.append(texto(x + 22, y + 16, trat, tam=5.4, cor="#b9d6d0", fonte="Serif", italico=True))
    svg("03-quadro-de-diagnostico",
        "Quadro de diagnóstico com as três famílias de causas, as seis causas e um frasco com o tratamento de cada uma",
        "".join(c))


def ficha_conceito(x, y, w, h, titulo, sub, itens, rot):
    c = [folha(x, y, w, h, rot=rot)]
    c.append(ret(x, y, w, 15, fill=CLARO, rx=2.5))
    c.append(texto(x + 8, y + 10.5, titulo, tam=7.2, peso=700, cor=VERDE))
    c.append(texto(x + 8, y + 25, sub, tam=5.6, fonte="Serif", italico=True, cor=CINZA))
    yy = y + 37
    for t, marca in itens:
        cor = {"so": CORAL, "ambos": MEDIO}.get(marca, TINTA)
        peso = 650 if marca else 400
        c.append(circulo(x + 10, yy - 2, 1.3, fill=cor))
        c.append(texto(x + 15, yy, t, tam=6.4, peso=peso, cor=cor))
        yy += 10.5
    c.append("</g>")
    return "".join(c)


def confundi():
    c = []
    c.append(ficha_conceito(10, 18, 88, 136, "Art. 5º, caput", "Direitos garantidos a todos",
                            [("vida", ""), ("liberdade", ""), ("igualdade", ""), ("segurança", "ambos"),
                             ("propriedade", "")], rot=-2))
    c.append(ficha_conceito(204, 18, 88, 156, "Art. 6º", "Direitos sociais",
                            [("educação", ""), ("saúde", "so"), ("alimentação", ""), ("trabalho", ""),
                             ("moradia", ""), ("transporte e lazer", ""), ("segurança", "ambos"),
                             ("previdência social", ""), ("e outros", "")], rot=2))
    # faixa da diferença
    c.append('<g transform="rotate(-3 150 92)">')
    c.append(ret(104, 70, 92, 46, fill=CORAL_CLARO, stroke=CORAL, sw=0.9, rx=3))
    c.append(rotulo(150, 82, "A diferença", cor=CORAL, ancora="middle"))
    c.append(texto(150, 95, "Saúde só no art. 6º.", tam=6.8, peso=650, cor=TINTA, ancora="middle"))
    c.append(texto(150, 106, "Segurança está nos dois.", tam=6.2, cor=TINTA, ancora="middle"))
    c.append("</g>")
    svg("03-confundi-lado-a-lado",
        "Duas fichas lado a lado, uma com o caput do art. 5º e outra com o art. 6º, e uma faixa no meio com a diferença: saúde só no art. 6º, segurança nos dois",
        "".join(c))


# ---------------------------------------------------------------- capítulo 4

def prontuario_erros():
    c = [ecg(160, pico=20, x1=60), ecg(160, x0=240, pico=256)]
    c.append(prancheta(62, 18, 176, 166, rot=-1.2))
    c.append(rotulo(76, 44, "Prontuário"))
    c.append(texto(224, 44, "dia 1", tam=6, fonte="Serif", italico=True, cor=CINZA, ancora="end"))
    c.append(linha(74, 50, 226, 50, cor=VERDE, sw=0.7))
    # erro com certeza
    c.append(ret(72, 56, 156, 60, fill=CORAL_CLARO, stroke=CORAL, sw=0.9, rx=2.5))
    c.append(texto(80, 69, "1. Art. 5º, caput", tam=7, peso=600))
    c.append(texto(80, 80, "Marquei certo, gabarito errado.", tam=5.8, cor=CINZA))
    c.append(ret(180, 61, 42, 11, fill=CORAL, rx=5.5))
    c.append(texto(201, 68.6, "CERTEZA", tam=5, peso=800, cor=BRANCO, ancora="middle", esp=0.8))
    c.append(linha(80, 88, 220, 88, cor="#ecc3b8", sw=0.5))
    c.append(texto(80, 99, "Atenção especial", tam=6.8, peso=650, cor=CORAL))
    c.append(texto(80, 109, "e novo exame.", tam=6.8, peso=650, cor=CORAL))
    c.append(f'<path d="M214 96 l4 6 l-4 6" fill="none" stroke="{CORAL}" stroke-width="1.3" stroke-linecap="round"/>')
    # erro na dúvida
    c.append(texto(80, 132, "2. Direito de reunião", tam=7, peso=600))
    c.append(texto(80, 143, "Marquei certo, gabarito errado.", tam=5.8, cor=CINZA))
    c.append(ret(180, 124, 42, 11, fill="none", stroke=CINZA_CLARO, sw=0.8, rx=5.5))
    c.append(texto(201, 131.6, "DÚVIDA", tam=5, peso=800, cor=CINZA, ancora="middle", esp=0.8))
    c.append(linha(80, 151, 220, 151, cor=LINHA))
    c.append(texto(80, 162, "Tratamento e novo exame.", tam=6.2, cor=TINTA))
    c.append("</g>")
    svg("04-prontuario-com-dois-erros",
        "Prontuário com dois erros: o cometido com certeza, destacado em coral com a observação atenção especial e novo exame, e o cometido na dúvida",
        "".join(c))


def receita(x, y, w, h, causa, linhas, rot):
    c = [folha(x, y, w, h, rot=rot, fill="#fffdf8")]
    c.append(ret(x, y, w, 13, fill=CLARO, rx=2.5))
    c.append(texto(x + 6, y + 9.4, "℞", tam=8, peso=700, cor=CORAL, fonte="Serif"))
    c.append(texto(x + 16, y + 9.2, causa.upper(), tam=5.2, peso=700, cor=VERDE, esp=1))
    yy = y + 23
    for t, cor in linhas:
        c.append(texto(x + 6, yy, t, tam=5.6, cor=cor or TINTA, fonte="Serif", italico=True))
        yy += 8.4
    c.append("</g>")
    return "".join(c)


def resumo_com_receitas():
    c = [folha(70, 8, 160, 176, rot=0)]
    c.append(texto(82, 26, "Direitos fundamentais", tam=8.4, peso=600, cor=VERDE, fonte="Fraunces"))
    c.append(texto(82, 35, "resumo, arts. 5º e 6º", tam=5.6, fonte="Serif", italico=True, cor=CINZA))
    # linhas de texto do resumo
    for i, yy in enumerate(range(46, 178, 7)):
        larg = [120, 132, 110, 128, 96, 130, 118, 124, 100, 134, 112, 126, 90, 130, 120, 108, 128, 98, 122][i % 19]
        c.append(linha(82, yy, 82 + larg, yy, cor="#cfd8d6", sw=1.6, extra=' stroke-linecap="round"'))
    # trechos destacados
    c.append(ret(80, 50, 126, 9, fill=MEDIO, rx=1.5, extra=' fill-opacity=".14"'))
    c.append(ret(80, 99, 118, 9, fill=CORAL, rx=1.5, extra=' fill-opacity=".14"'))
    c.append(ret(80, 141, 128, 9, fill=MEDIO, rx=1.5, extra=' fill-opacity=".14"'))
    c.append("</g>")
    # fios ligando a receita ao trecho
    for (x1, y1, x2, y2) in [(80, 54, 64, 44), (198, 103, 214, 96), (80, 145, 64, 144)]:
        c.append(f'<path d="M{x1} {y1} L{x2} {y2}" stroke="{CINZA_CLARO}" stroke-width=".7" stroke-dasharray="1.6 1.4"/>')
    c.append(receita(6, 20, 74, 48, "Confundi",
                     [("Art. 5º, caput: vida,", None), ("liberdade, igualdade...", None),
                      ("Saúde só no art. 6º.", CORAL)], rot=-4))
    c.append(receita(214, 72, 80, 48, "Pegadinha",
                     [("A palavra: “autorização”.", None), ("A operação: trocou o", None),
                      ("“aviso” por ela.", CORAL)], rot=3))
    c.append(receita(8, 122, 76, 50, "Esqueci",
                     [("Cartão: o que exige a", None), ("dissolução compulsória?", None),
                      ("Trânsito em julgado.", CORAL)], rot=-2))
    for (px, py) in [(43, 21), (254, 73), (46, 123)]:
        c.append(circulo(px, py, 2.6, fill=CORAL) + circulo(px - 0.7, py - 0.7, 0.8, fill="#ffffff"))
    svg("04-resumo-com-receitas",
        "Página de resumo com três receitas presas aos trechos a que se referem, uma para confundi, uma para pegadinha e uma para esqueci",
        "".join(c))


# ---------------------------------------------------------------- capítulo 5

def agenda_novo_exame():
    c = []
    # agenda aberta
    c.append(ret(12, 24, 170, 136, fill=VERDE, rx=5))
    c.append(ret(17, 28, 79, 127, fill=BRANCO, rx=2))
    c.append(ret(98, 28, 79, 127, fill=BRANCO, rx=2))
    c.append(linha(97, 28, 97, 155, cor=LINHA, sw=1))
    for i in range(6):
        c.append(circulo(97, 40 + i * 21, 1.6, fill=CINZA_CLARO))
    for (x0, dia, sem) in [(17, "Dia 1", "hoje"), (98, "Dia 2", "amanhã")]:
        c.append(texto(x0 + 8, 44, dia, tam=9, peso=600, cor=VERDE, fonte="Fraunces"))
        c.append(texto(x0 + 71, 44, sem, tam=5.6, fonte="Serif", italico=True, cor=CINZA, ancora="end"))
        c.append(linha(x0 + 6, 50, x0 + 73, 50, cor=VERDE, sw=0.6))
        for k in range(8):
            c.append(linha(x0 + 6, 62 + k * 11.5, x0 + 73, 62 + k * 11.5, cor=LINHA))
    c.append(ret(22, 54, 69, 18, fill=CLARO, rx=2))
    c.append(texto(26, 61.5, "Tratamento", tam=6.6, peso=600, cor=VERDE))
    c.append(texto(26, 69, "Art. 5º, caput", tam=5.4, fonte="Serif", italico=True, cor=CINZA))
    c.append(ret(103, 54, 69, 30, fill=CORAL_CLARO, stroke=CORAL, sw=0.8, rx=2))
    c.append(texto(107, 62, "Retorno:", tam=6.4, peso=700, cor=CORAL))
    c.append(texto(107, 71, "novo exame com", tam=6, cor=TINTA))
    c.append(texto(107, 79, "outra questão", tam=6, cor=TINTA))
    c.append(f'<path d="M70 82 C 82 104, 96 100, 104 88" fill="none" stroke="{CORAL}" stroke-width="1.2" stroke-linecap="round"/>'
             f'<path d="M100 88 L104.5 87.5 L104 92" fill="none" stroke="{CORAL}" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>')
    # ficha do ponto
    c.append(folha(196, 16, 94, 162, rot=2.5))
    c.append(rotulo(204, 30, "Ficha do ponto"))
    c.append(texto(204, 40, "Art. 5º, caput", tam=7, peso=600))
    c.append(linha(202, 45, 284, 45, cor=VERDE, sw=0.6))
    c.append(ret(203, 52, 80, 40, fill="#f7f7f5", stroke=LINHA, sw=0.6, rx=1.5))
    c.append(texto(207, 61, "Questão 1", tam=5.4, peso=700, cor=CINZA_CLARO))
    for k, yy in enumerate((68, 75, 82)):
        c.append(linha(207, yy, 275 - k * 10, yy, cor="#cfd8d6", sw=1.4, extra=' stroke-linecap="round"'))
    c.append(linha(205, 90, 281, 54, cor=CORAL, sw=1.4, extra=' stroke-linecap="round"'))
    c.append(linha(205, 54, 281, 90, cor=CORAL, sw=1.4, extra=' stroke-linecap="round"'))
    c.append(texto(204, 103, "já usada no exame", tam=5.4, fonte="Serif", italico=True, cor=CINZA))
    c.append('<g transform="rotate(-4 243 138)">')
    c.append(ret(204, 112, 80, 46, fill=BRANCO, stroke=MEDIO, sw=0.9, rx=1.5))
    c.append(texto(208, 122, "Questão nova", tam=5.6, peso=700, cor=MEDIO))
    for k, yy in enumerate((130, 137, 144, 151)):
        c.append(linha(208, yy, 278 - (k % 2) * 12, yy, cor="#cfd8d6", sw=1.4, extra=' stroke-linecap="round"'))
    c.append("</g>")
    c.append(clipe(270, 104, rot=8))
    c.append("</g>")
    svg("05-agenda-do-novo-exame",
        "Agenda com o tratamento no dia 1 e, no dia 2, o retorno para um novo exame com outra questão; ao lado, a ficha do ponto com a questão original riscada e uma questão nova presa por um clipe",
        "".join(c))


# ---------------------------------------------------------------- capítulo 6

PONTOS = [
    ("Art. 5º, caput", VERDE, "c", [1, 2, 9, 39]),
    ("Direito de reunião", CORAL, "q", [1, 2, 3, 10, 40]),
    ("Associações", MEDIO, "t", [1, 2, 9, 39]),
]


def marca(forma, cx, cy, cor, r=2.6):
    if forma == "c":
        return circulo(cx, cy, r, fill=cor)
    if forma == "q":
        return ret(cx - r, cy - r, 2 * r, 2 * r, fill=cor, rx=0.6)
    return f'<path d="M{cx} {cy - r * 1.15} L{cx + r * 1.15} {cy + r * 0.9} H{cx - r * 1.15} Z" fill="{cor}"/>'


def calendario():
    c = []
    x0, y0, cw, ch = 16, 30, 27, 21.5
    c.append(ret(x0 - 6, 10, 7 * cw + 12, 6 * ch + 32, fill=BRANCO, rx=3))
    c.append(ret(x0 - 6, 10, 7 * cw + 12, 14, fill=VERDE, rx=3))
    c.append(ret(x0 - 6, 18, 7 * cw + 12, 6, fill=VERDE))
    c.append(texto(x0 + 3.5 * cw, 20, "DIAS 1 A 42", tam=5.4, peso=700, cor=BRANCO, ancora="middle", esp=1.4))
    for d in range(1, 43):
        col, lin = (d - 1) % 7, (d - 1) // 7
        x, y = x0 + col * cw, y0 + lin * ch
        c.append(ret(x + 0.6, y + 0.6, cw - 1.2, ch - 1.2, fill=PAPEL if lin % 2 == 0 else "#f8f4ec", rx=1.2))
        c.append(texto(x + 3, y + 7, str(d), tam=5, peso=600, cor=CINZA_CLARO))
        quem = [(f, cor) for (_, cor, f, dias) in PONTOS if d in dias]
        for k, (f, cor) in enumerate(quem):
            c.append(marca(f, x + 6.5 + k * 7, y + 14.5, cor))
    # legenda
    lx = x0 + 7 * cw + 14
    c.append(rotulo(lx, 30, "Retornos"))
    for i, (nome, cor, f, dias) in enumerate(PONTOS):
        y = 46 + i * 30
        c.append(marca(f, lx + 3, y - 2, cor, r=3))
        c.append(texto(lx + 10, y, nome, tam=6, peso=600, cor=TINTA))
        c.append(texto(lx + 10, y + 9, "dias " + ", ".join(map(str, dias)), tam=5.4, fonte="Serif",
                       italico=True, cor=CINZA))
    c.append(texto(lx, 150, "Os retornos se afastam", tam=5.6, fonte="Serif", italico=True, cor=CINZA))
    c.append(texto(lx, 158, "à medida que o ponto", tam=5.6, fonte="Serif", italico=True, cor=CINZA))
    c.append(texto(lx, 166, "melhora.", tam=5.6, fonte="Serif", italico=True, cor=CINZA))
    svg("06-calendario-de-retornos",
        "Calendário dos dias 1 a 42 com os retornos dos três pontos do exemplo: o caput do art. 5º nos dias 1, 2, 9 e 39, o direito de reunião nos dias 1, 2, 3, 10 e 40 e as associações nos dias 1, 2, 9 e 39",
        "".join(c))


# ---------------------------------------------------------------- capítulo 7

def prontuario_alta():
    c = [ecg(40, pico=18, x1=66), ecg(40, x0=234, pico=250)]
    c.append(prancheta(70, 18, 160, 166, rot=1.2))
    c.append(rotulo(84, 44, "Prontuário"))
    c.append(texto(84, 56, "Art. 5º, caput", tam=7.4, peso=600))
    c.append(linha(82, 62, 218, 62, cor=VERDE, sw=0.7))
    c.append(texto(84, 74, "Acerto com certeza nos dias 2 e 9.", tam=5.8, cor=CINZA))
    c.append(rotulo(84, 92, "Consultas de controle", cor=CINZA_CLARO, tam=4.6))
    for i, (dia, depois) in enumerate([(39, "30 dias depois"), (99, "60 dias depois"), (219, "120 dias depois")]):
        y = 100 + i * 17
        c.append(ret(84, y, 132, 14, fill=CLARO if i % 2 == 0 else BRANCO, rx=2))
        c.append(texto(90, y + 9.6, f"Dia {dia}", tam=7, peso=650, cor=VERDE))
        c.append(texto(210, y + 9.6, depois, tam=5.6, fonte="Serif", italico=True, cor=CINZA, ancora="end"))
    c.append(ret(82, 155, 136, 18, fill=CORAL_CLARO, rx=2))
    c.append(texto(150, 166.5, "Se o problema voltar, o tratamento recomeça.", tam=5.5, fonte="Serif",
                   italico=True, cor=CORAL, ancora="middle"))
    c.append("</g>")
    c.append(carimbo(192, 50, "alta", cor=CORAL, rot=-12, tam=10))
    svg("07-prontuario-de-alta",
        "Prontuário com o carimbo de alta e as consultas de controle marcadas para os dias 39, 99 e 219, com o aviso: se o problema voltar, o tratamento recomeça",
        "".join(c))


# ---------------------------------------------------------------- capítulo 8

def linha_do_tempo():
    c = []
    x0, x1 = 22, 280

    def X(d):
        return x0 + (d - 1) * (x1 - x0) / 59

    eixo = 118
    # faixa da revisão geral
    c.append(ret(X(39), 26, X(60) - X(39), 116, fill=CORAL_CLARO, rx=3))
    c.append(rotulo((X(39) + X(60)) / 2, 36, "Revisão geral", cor=CORAL, ancora="middle"))
    c.append(texto((X(39) + X(60)) / 2, 45, "dias 39 a 60", tam=5.4, fonte="Serif", italico=True, cor=CINZA,
                   ancora="middle"))
    # eixo
    c.append(linha(x0, eixo, x1, eixo, cor=VERDE, sw=1.2))
    for d in (1, 10, 20, 30, 40, 50, 60):
        c.append(linha(X(d), eixo - 2.5, X(d), eixo + 2.5, cor=VERDE, sw=0.8))
        c.append(texto(X(d), eixo + 11, str(d), tam=5.4, peso=600, cor=CINZA, ancora="middle"))
    c.append(texto(x0, eixo + 21, "dia", tam=5, fonte="Serif", italico=True, cor=CINZA_CLARO))
    # trilhas dos pontos
    trilhas = [
        ("Art. 5º, caput", VERDE, "c", 64, [(9, "alta"), (39, "controle"), (43, "antes da prova")]),
        ("Direito de reunião", CORAL, "q", 80, [(10, "alta"), (40, "controle"), (44, "antes da prova")]),
        ("Associações", MEDIO, "t", 96, [(9, "alta"), (39, "controle"), (43, "antes da prova")]),
    ]
    for nome, cor, f, y, evs in trilhas:
        c.append(texto(x0, y - 6.5, nome, tam=5.4, peso=600, cor=cor))
        c.append(linha(x0, y, X(60), y, cor=LINHA, sw=0.6, extra=' stroke-dasharray="1.5 1.5"'))
        for d, tipo in evs:
            c.append(marca(f, X(d), y, cor, r=2.8))
    # o único ponto que entra na revisão geral
    c.append(ret(X(46), 58, X(58) - X(46), 12, fill=BRANCO, stroke=VERDE, sw=0.8, rx=6))
    c.append(texto((X(46) + X(58)) / 2, 66, "só o caput entra", tam=5, peso=600, cor=VERDE, ancora="middle"))
    # rótulos dos marcos
    for d1, d2, t in [(9, 10, "alta"), (39, 40, "controle"), (43, 44, "antes da prova")]:
        xm = (X(d1) + X(d2)) / 2
        c.append(linha(xm, 100, xm, eixo - 4, cor=CINZA_CLARO, sw=0.5))
    c.append(texto((X(9) + X(10)) / 2, 152, "dias 9 e 10", tam=5.2, peso=600, cor=TINTA, ancora="middle"))
    c.append(texto((X(9) + X(10)) / 2, 160, "alta", tam=5.2, fonte="Serif", italico=True, cor=CINZA, ancora="middle"))
    c.append(texto(X(39) - 6, 152, "dias 39 e 40", tam=5.2, peso=600, cor=TINTA, ancora="end"))
    c.append(texto(X(39) - 6, 160, "controle", tam=5.2, fonte="Serif", italico=True, cor=CINZA, ancora="end"))
    c.append(texto(X(43) + 4, 152, "dias 43 e 44", tam=5.2, peso=600, cor=TINTA))
    c.append(texto(X(43) + 4, 160, "antes da prova", tam=5.2, fonte="Serif", italico=True, cor=CINZA))
    # prova
    c.append(f'<path d="M{X(60)} {eixo} V20" stroke="{VERDE}" stroke-width="1.2"/>')
    c.append(f'<path d="M{X(60)} 20 H{X(60) - 22} l4 5 l-4 5 H{X(60)} Z" fill="{VERDE}"/>')
    c.append(texto(X(60) - 10, 27.6, "PROVA", tam=4.6, peso=800, cor=BRANCO, ancora="middle", esp=0.6))
    c.append(circulo(X(60), eixo, 3.2, fill=VERDE))
    svg("08-linha-do-tempo-ate-a-prova",
        "Linha do tempo do dia 1 ao dia 60 com a alta nos dias 9 e 10, os controles nos dias 39 e 40, as revisões antes da prova nos dias 43 e 44, a faixa da revisão geral do dia 39 ao 60 e a prova no dia 60; só o caput do art. 5º entra na revisão geral",
        "".join(c))


def receita_na_geladeira():
    c = []
    # a porta da geladeira
    c.append(ret(14, 6, 186, 184, fill="#e9eeed", rx=8))
    c.append(ret(14, 6, 186, 184, fill="none", stroke="#cfd8d6", sw=1, rx=8))
    c.append(ret(22, 14, 5, 60, fill="#cfd8d6", rx=2.5))
    # a receita, presa por um ímã
    c.append(folha(38, 16, 152, 164, rot=-1.5, fill="#fffdf8"))
    c.append(ret(38, 16, 152, 22, fill=CLARO, rx=2.5))
    c.append(texto(46, 32, "℞", tam=12, peso=700, cor=CORAL, fonte="Serif"))
    c.append(texto(62, 26, "RECEITA DE TODO DIA", tam=5.4, peso=700, cor=VERDE, esp=1))
    c.append(texto(62, 34, "tomar nesta ordem", tam=5.4, fonte="Serif", italico=True, cor=CINZA))
    passos = [
        ("Faça primeiro as revisões do dia", "(no máximo 15)."),
        ("Resolva as questões novas e anote", "se teve certeza ou dúvida."),
        ("Para cada erro, descubra a causa", "(o diagnóstico)."),
        ("Trate o erro no seu material,", "do jeito que a causa pede."),
        ("Errou o mesmo ponto duas vezes", "seguidas? Volte à teoria."),
    ]
    y = 52
    for i, (l1, l2) in enumerate(passos):
        c.append(circulo(50, y - 2, 5, fill=VERDE if i < 4 else CORAL))
        c.append(texto(50, y + 0.2, str(i + 1), tam=6, peso=700, cor=BRANCO, ancora="middle"))
        c.append(texto(60, y, l1, tam=6.2, peso=600, cor=TINTA))
        c.append(texto(60, y + 8, l2, tam=6.2, cor=TINTA))
        if i < 4:
            c.append(linha(46, y + 15, 182, y + 15, cor=LINHA))
        y += 25
    c.append("</g>")
    c.append(circulo(176, 18, 6, fill=CORAL) + circulo(174.5, 16.5, 1.8, fill="#ffffff"))
    # o calendário com os vistos
    c.append(folha(210, 34, 80, 112, rot=2))
    c.append(ret(210, 34, 80, 16, fill=VERDE, rx=2.5))
    c.append(texto(250, 45, "ESTA SEMANA", tam=5, peso=700, cor=BRANCO, ancora="middle", esp=1))
    dias = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"]
    for i, d in enumerate(dias):
        yy = 58 + i * 12
        c.append(texto(218, yy + 3, d, tam=5.6, cor=CINZA))
        c.append(ret(266, yy - 3.5, 9, 9, fill=BRANCO, stroke=CINZA_CLARO, sw=0.6, rx=1))
        if i < 5:
            c.append(visto(267.2, yy + 1, cor=VERDE, s=1.1, sw=1.2))
    c.append("</g>")
    c.append(texto(250, 160, "Um visto por dia", tam=5.8, peso=600, cor=VERDE, ancora="middle"))
    c.append(texto(250, 168, "em que você seguiu", tam=5.4, fonte="Serif", italico=True, cor=CINZA, ancora="middle"))
    c.append(texto(250, 176, "a receita.", tam=5.4, fonte="Serif", italico=True, cor=CINZA, ancora="middle"))
    svg("08-receita-na-geladeira",
        "Receita presa na porta da geladeira com os cinco passos de todo dia: revisões do dia primeiro, no máximo 15; questões novas anotando certeza ou dúvida; a causa de cada erro; o tratamento no seu material; dois erros seguidos no mesmo ponto, voltar à teoria. Ao lado, um calendário da semana com um visto em cada dia em que a receita foi seguida",
        "".join(c))


# ---------------------------------------------------------------- guia do aluno

def ciclo_de_dominio():
    c = []
    etapas = [("Fragilidade", "o que a questão mostra", 3), ("Diagnóstico", "por que você errou", 5),
              ("Tratamento", "corrigir e lapidar", 6), ("Confronto", "outra questão, outro dia", 7),
              ("Revisão", "volta na data certa", 7), ("Domínio", "acertar, explicar, manter", 7)]
    pos = [(55, 56), (150, 56), (245, 56), (245, 134), (150, 134), (55, 134)]
    for i in range(5):
        (x1, y1), (x2, y2) = pos[i], pos[i + 1]
        if y1 == y2:
            d = 1 if x2 > x1 else -1
            c.append(linha(x1 + d * 40, y1, x2 - d * 44, y2, cor=MEDIO, sw=1.4))
            c.append(f'<path d="M{x2 - d * 44} {y2 - 3.5} l{d * 5} 3.5 l{-d * 5} 3.5" fill="none" stroke="{MEDIO}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>')
        else:
            c.append(linha(x1, y1 + 22, x2, y2 - 26, cor=MEDIO, sw=1.4))
            c.append(f'<path d="M{x2 - 3.5} {y2 - 26} l3.5 5 l3.5 -5" fill="none" stroke="{MEDIO}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>')
    for i, ((nome, sub, parte), (x, y)) in enumerate(zip(etapas, pos)):
        fim = nome == "Domínio"
        c.append(ret(x - 40, y - 20, 80, 40, fill=CORAL_CLARO if fim else BRANCO, stroke=CORAL if fim else VERDE, sw=0.9, rx=5))
        c.append(circulo(x - 40, y - 20, 6, fill=CORAL if fim else VERDE))
        c.append(texto(x - 40, y - 17.8, str(i + 1), tam=6.4, peso=700, cor=BRANCO, ancora="middle"))
        c.append(texto(x, y - 3, nome, tam=8, peso=700, cor=CORAL if fim else VERDE, ancora="middle", fonte="Fraunces"))
        c.append(texto(x, y + 7, sub, tam=5.4, fonte="Serif", italico=True, cor=CINZA, ancora="middle"))
        c.append(texto(x, y + 15, f"parte {parte}", tam=4.6, peso=700, cor=CINZA_CLARO, ancora="middle", esp=0.6))
    c.append(f'<path d="M150 111 V79" fill="none" stroke="{CORAL}" stroke-width="1.2" stroke-dasharray="3 2"/>')
    c.append(f'<path d="M146.5 84 l3.5 -5 l3.5 5" fill="none" stroke="{CORAL}" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>')
    c.append(texto(157, 92, "Errou de novo?", tam=6, peso=700, cor=CORAL))
    c.append(texto(157, 100, "Volta ao diagnóstico.", tam=6, peso=600, cor=CORAL))
    c.append(texto(15, 20, "O ciclo de domínio do erro", tam=8, peso=600, cor=VERDE, fonte="Fraunces"))
    c.append(texto(285, 20, "do professor Rodrigo Augusto", tam=5.4, fonte="Serif", italico=True, cor=CINZA, ancora="end"))
    svg("g-ciclo-de-dominio",
        "O ciclo de domínio do erro em seis etapas: fragilidade, diagnóstico, tratamento, confronto, revisão e domínio. Uma seta mostra que, se o ponto errar de novo, ele volta ao diagnóstico",
        "".join(c))


def teoria_ao_dominio():
    c = []
    caixas = [("Teoria", "a aula, o livro, o resumo", "apresenta o assunto", BRANCO, VERDE),
              ("Processo de construção", "as questões e o ciclo", "consolida o assunto", CLARO, MEDIO),
              ("Domínio", "acertar, explicar, manter", "o ponto está firme", CORAL_CLARO, CORAL)]
    for i, (nome, sub, papel, fill, cor) in enumerate(caixas):
        x = 14 + i * 96
        c.append(ret(x, 52, 80, 84, fill=fill, stroke=cor, sw=1, rx=6))
        c.append(texto(x + 40, 76, nome if i != 1 else "Processo de", tam=8 if i != 1 else 7.4, peso=700, cor=cor, ancora="middle", fonte="Fraunces"))
        if i == 1:
            c.append(texto(x + 40, 86, "construção", tam=7.4, peso=700, cor=cor, ancora="middle", fonte="Fraunces"))
        c.append(linha(x + 14, 94, x + 66, 94, cor=LINHA, sw=0.6))
        c.append(texto(x + 40, 106, sub, tam=5.4, fonte="Serif", italico=True, cor=CINZA, ancora="middle"))
        c.append(texto(x + 40, 122, papel, tam=6, peso=600, cor=TINTA, ancora="middle"))
        if i < 2:
            c.append(linha(x + 82, 94, x + 93, 94, cor=MEDIO, sw=1.4))
            c.append(f'<path d="M{x + 89} 90.5 l4 3.5 l-4 3.5" fill="none" stroke="{MEDIO}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>')
    c.append(texto(150, 32, "A teoria é só a primeira etapa", tam=8.4, peso=600, cor=VERDE, ancora="middle", fonte="Fraunces"))
    c.append(texto(150, 162, "É nas questões que o assunto fica firme.", tam=6.2, fonte="Serif", italico=True, cor=CINZA, ancora="middle"))
    svg("g-teoria-ao-dominio",
        "Três etapas: a teoria, que apresenta o assunto; o processo de construção, com as questões e o ciclo, que consolida o assunto; e o domínio",
        "".join(c))


def placar_ou_diagnostico():
    c = []
    c.append(texto(150, 24, "A questão é placar ou diagnóstico?", tam=8.4, peso=600, cor=VERDE, ancora="middle", fonte="Fraunces"))
    # placar
    c.append(ret(16, 40, 120, 96, fill=TINTA, rx=6))
    c.append(texto(76, 56, "PLACAR", tam=6.4, peso=800, cor=BRANCO, ancora="middle", esp=1.4))
    c.append(linha(76, 64, 76, 124, cor="#3b4a4b", sw=0.8))
    c.append(texto(46, 76, "acertos", tam=5.6, cor=CINZA_CLARO, ancora="middle"))
    c.append(texto(106, 76, "erros", tam=5.6, cor=CINZA_CLARO, ancora="middle"))
    c.append(texto(46, 108, "60", tam=24, peso=700, cor="#7fc4b4", ancora="middle"))
    c.append(texto(106, 108, "40", tam=24, peso=700, cor="#e28a75", ancora="middle"))
    c.append(texto(76, 150, "Só conta.", tam=6.6, peso=600, cor=TINTA, ancora="middle"))
    c.append(texto(76, 159, "Não diz o que fazer.", tam=5.8, fonte="Serif", italico=True, cor=CINZA, ancora="middle"))
    # diagnóstico
    c.append(prancheta(172, 38, 112, 104, rot=1.5))
    c.append(rotulo(184, 64, "Diagnóstico"))
    for k, (t, cor) in enumerate([("Onde acertei", VERDE), ("Onde errei", CORAL), ("O que reforçar", MEDIO)]):
        y = 80 + k * 16
        c.append(ret(184, y - 6, 7, 7, fill="none", stroke=cor, sw=0.8, rx=1))
        c.append(visto(184.8, y - 2.4, cor=cor, s=0.9, sw=1))
        c.append(texto(196, y, t, tam=6.4, peso=600, cor=TINTA))
    c.append("</g>")
    c.append(texto(228, 150, "Mostra onde agir.", tam=6.6, peso=600, cor=VERDE, ancora="middle"))
    c.append(texto(228, 159, "É assim que você deve usar a questão.", tam=5.6, fonte="Serif", italico=True, cor=CINZA, ancora="middle"))
    svg("g-placar-ou-diagnostico",
        "De um lado, um placar com 60 acertos e 40 erros, que só conta. Do outro, uma ficha de diagnóstico que mostra onde você acertou, onde errou e o que reforçar",
        "".join(c))


def teoria_e_questoes():
    c = []
    c.append(texto(150, 22, "Teoria e questões caminham juntas", tam=8.4, peso=600, cor=VERDE, ancora="middle", fonte="Fraunces"))
    caixas = [("Teoria", "apresenta o assunto", 112, 50), ("Questões", "buscam na memória", 176, 132), ("Volta ao material", "no ponto exato", 48, 132)]
    for i, (nome, sub, x, y) in enumerate(caixas):
        c.append(ret(x - 38, y - 15, 76, 30, fill=BRANCO, stroke=VERDE, sw=0.9, rx=5))
        c.append(circulo(x - 38, y - 15, 5.5, fill=VERDE))
        c.append(texto(x - 38, y - 12.9, str(i + 1), tam=6, peso=700, cor=BRANCO, ancora="middle"))
        c.append(texto(x, y - 1, nome, tam=6.8, peso=700, cor=VERDE, ancora="middle", fonte="Fraunces"))
        c.append(texto(x, y + 8, sub, tam=5, fonte="Serif", italico=True, cor=CINZA, ancora="middle"))
    def seta(d, px, py, ang):
        import math
        a = math.radians(ang)
        c.append(f'<path d="{d}" fill="none" stroke="{MEDIO}" stroke-width="1.4"/>')
        for s_ in (-1, 1):
            b = a + math.pi + s_ * 0.5
            c.append(linha(px, py, px + 5 * math.cos(b), py + 5 * math.sin(b), cor=MEDIO, sw=1.4))
    seta("M150 56 Q180 70 182 115", 182, 115, 88)
    seta("M138 136 Q112 152 86 136", 86, 136, 150)
    seta("M42 115 Q44 70 74 56", 74, 56, -28)
    c.append(texto(112, 96, "o círculo se repete", tam=5.4, fonte="Serif", italico=True, cor=CINZA, ancora="middle"))
    c.append(texto(112, 104, "até o ponto ficar firme", tam=5.4, fonte="Serif", italico=True, cor=CINZA, ancora="middle"))
    c.append(linha(215, 132, 230, 132, cor=CORAL, sw=1.3))
    c.append(f'<path d="M226 128.5 l5 3.5 l-5 3.5" fill="none" stroke="{CORAL}" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>')
    c.append(ret(233, 116, 56, 32, fill=CORAL_CLARO, stroke=CORAL, sw=1, rx=5))
    c.append(texto(261, 130, "Domínio", tam=7.4, peso=700, cor=CORAL, ancora="middle", fonte="Fraunces"))
    c.append(texto(261, 140, "o ponto está firme", tam=4.8, fonte="Serif", italico=True, cor=CINZA, ancora="middle"))
    svg("g-teoria-e-questoes",
        "Um círculo com três paradas: a teoria, que apresenta o assunto; as questões, que buscam o assunto na memória; e a volta ao material, no ponto exato. Quando o ponto fica firme, ele sai do círculo para o domínio",
        "".join(c))

if __name__ == "__main__":
    sala_de_espera()
    prontuario_exame()
    radiografia()
    termometro()
    quadro_diagnostico()
    confundi()
    prontuario_erros()
    resumo_com_receitas()
    agenda_novo_exame()
    calendario()
    prontuario_alta()
    linha_do_tempo()
    receita_na_geladeira()
    ciclo_de_dominio()
    teoria_ao_dominio()
    placar_ou_diagnostico()
    teoria_e_questoes()
