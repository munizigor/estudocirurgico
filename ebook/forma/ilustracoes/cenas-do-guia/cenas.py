"""Gera as cenas do guia do aluno pela API de imagens da OpenAI.

Rode nesta pasta: python3 cenas.py g-cena-03 (sem nome, gera todas).
O retrato.png é a referência aprovada da Lia e do tio Wilson. A chave vai pelo
proxy da sessão, por isso o cabeçalho leva "proxy-injected". Cada cena sai em
PNG nesta pasta; converta para webp 1200x800, qualidade 82, em ../g-cena-NN.webp.
No guia, o Wilson é engenheiro civil, e as cenas seguem a paleta de planta.
"""
import json, subprocess, base64, sys, pathlib, concurrent.futures as cf
base = ("Use the attached image only as the character reference: keep LIA (young Brazilian woman, long straight dark-brown hair) "
 "and her uncle WILSON (about 60, short grey hair, grey beard, round dark-rimmed glasses) with exactly the same faces and hair, in the same flat editorial illustration style. "
 "Lia wears an orange t-shirt and jeans. Wilson is a CIVIL ENGINEER at home on a Sunday: navy blue casual shirt with rolled sleeves and beige trousers, no hard hat indoors. "
 "No medical items at all. Palette limited to blueprint navy (#1d3a5f), steel blue (#3b6b9a), pale blue (#e4ecf4), construction orange (#e07b2a) and warm paper cream (#f4f1ea). "
 "No other people unless described. Absolutely no text, letters, numbers or words anywhere in the image (papers show only abstract lines). Generous empty space, no frame, no logos. Scene: ")
cenas = {
 "g-cena-00": "Sunday lunch in Wilson's cozy home dining room. Lia arrives smiling, carrying her spiral notebook and her phone; Wilson welcomes her at a wooden table set for lunch with simple dishes and a jug of juice. A few rolled blueprints and a small architectural model of a house sit on a shelf. Warm afternoon light through a window with a plant.",
 "g-cena-01": "At the lunch table, Lia leans on one hand looking frustrated, next to a printed study summary full of highlighter marks. Wilson, across the table, holds up an open instruction manual of a power drill in one hand and the drill itself in the other, smiling, as if saying that reading the manual many times never put a hole in the wall. A rolled blueprint and a tape measure lie on a side table.",
 "g-cena-02": "At the lunch table, Lia looks discouraged in front of a stack of question sheets covered with many small check and cross marks (abstract marks only). Wilson, calm and kind, holds a building inspection report (abstract lines and a simple sketch of a wall with one crack) toward her and points at the crack, as an engineer explaining that the inspection only revealed something that was already there.",
 "g-cena-03": "At the lunch table, Lia has an open textbook on one side and a few question sheets on the other. Wilson sketches on a small notepad a simple circle of three curved arrows linking the two sides, showing it to Lia, who watches with interest. A pencil and a small set square lie on the table.",
 "g-cena-04": "Lia proudly shows Wilson her phone screen (abstract bars only). Wilson, smiling, holds up a clipboard with a blank inspection checklist form (abstract lines and empty boxes), as if explaining how an engineer writes down each inspection.",
 "g-cena-05": "Lia and Wilson sit side by side at the table, both leaning over a sheet with three highlighted rows, Lia pointing at one row with her pen while thinking hard. Next to them, three different small tools lie in a row: a spirit level, a trowel and a small hammer.",
 "g-cena-06": "Lia at a desk in her bedroom writing in her own study summary, with small colored sticky notes attached to the pages, an orange one stands out. A small index card lies next to the summary. Wilson is not in this scene.",
 "g-cena-07": "The next morning, Lia alone at her desk solving a single new question sheet with a pen, concentrated; her highlighted summary is closed and pushed away to the far side of the desk. A cup of coffee and a small desk calendar with the next day circled.",
 "g-cena-08": "Lia and Wilson standing in front of a large wall calendar where several days are marked with navy circles, orange squares and steel-blue triangles, the marks getting farther apart over the month. Wilson points to a day far ahead; Lia holds her notebook. A rolled blueprint leans against the wall.",
 "g-cena-09": "Lia smiling and celebrating with both arms raised; Wilson, smiling, hands her a single key with a small orange ribbon, like an engineer handing over a finished house. Small confetti in orange and steel blue.",
 "g-cena-10": "Exam day: ONLY LIA, alone; Wilson is NOT in this scene. Lia, calm and confident, sits at a school desk in an exam room marking an answer sheet with a pen, with a few other candidates seen softly and blurred in the background, all in casual clothes. No thought bubbles, no insets.",
}
def gera(nome, prompt):
    destino = pathlib.Path(nome + ".png")
    pathlib.Path(nome + ".txt").write_text(base + prompt)
    r = subprocess.run(["curl", "-sS", "--max-time", "600", "https://api.openai.com/v1/images/edits",
        "-H", "Authorization: Bearer proxy-injected",
        "-F", "model=gpt-image-2.6-sunburst", "-F", "image[]=@retrato.png", "-F", f"prompt=<{nome}.txt",
        "-F", "size=1536x1024", "-F", "quality=high", "-F", "n=1"], capture_output=True, text=True)
    try:
        d = json.loads(r.stdout); destino.write_bytes(base64.b64decode(d["data"][0]["b64_json"])); return f"ok {nome}"
    except Exception:
        return f"{nome} ERRO {r.stdout[:300]} {r.stderr[:200]}"
if __name__ == "__main__":
    pedidas = sys.argv[1:] or list(cenas)
    with cf.ThreadPoolExecutor(5) as ex:
        for res in ex.map(lambda n: gera(n, cenas[n]), pedidas):
            print(res, flush=True)
