"""Gera as cenas do guia do aluno pela API de imagens da OpenAI.

Rode nesta pasta: python3 cenas.py g-cena-03 (sem nome, gera todas).
O retrato.png é a referência aprovada da Lia e do tio Wilson. A chave vai pelo
proxy da sessão, por isso o cabeçalho leva "proxy-injected". Cada cena sai em
PNG nesta pasta; converta para webp 1200x800, qualidade 82, em ../g-cena-NN.webp.
"""
import json, subprocess, base64, sys, pathlib, concurrent.futures as cf
base = ("Use the attached image only as the character reference: keep LIA (young Brazilian woman, long straight dark-brown hair, coral t-shirt, jeans) "
 "and her uncle WILSON (about 60, short grey hair, grey beard, round dark-rimmed glasses, deep green casual shirt, beige trousers) exactly the same faces, hair and clothes, in the same flat editorial illustration style. "
 "Palette limited to deep surgical green (#0f4f4a), medium teal (#2f7d73), soft mint (#e3efec), coral red (#c8553d) and warm paper cream (#f5f0e6). "
 "Wilson is a doctor but is at home on a Sunday: no lab coat, no scrubs, no stethoscope. No other people unless described. "
 "Absolutely no text, letters, numbers or words anywhere in the image (papers show only abstract lines). Generous empty space, no frame, no logos. Scene: ")
cenas = {
 "g-cena-00": "Sunday lunch in Wilson's cozy home dining room. Lia arrives smiling, carrying her spiral notebook and her phone; Wilson welcomes her at a wooden table set for lunch with simple dishes and a jug of juice. Warm afternoon light through a window with a plant.",
 "g-cena-01": "At the lunch table, Lia leans on one hand looking frustrated and tired, next to a printed study summary full of yellow highlighter marks and a stack of question sheets. Wilson listens attentively across the table, holding a medicine box and its folded paper leaflet as if making a point.",
 "g-cena-02": "At the lunch table, Lia looks discouraged in front of a stack of question sheets covered with many small check and cross marks (abstract marks only, no letters). Wilson, calm and kind, holds a printed blood test report (abstract lines only) toward her and points at one highlighted line, as a doctor explaining that the exam only revealed something that was already there.",
 "g-cena-03": "At the lunch table, Lia has an open textbook on one side and a few question sheets on the other. Wilson sketches on a small notepad a simple circle of three curved arrows linking the two sides (no text), showing it to Lia, who watches with interest.",
 "g-cena-04": "Lia proudly shows Wilson her phone screen (abstract bars only). Wilson, smiling, holds up a wooden clipboard with a blank medical record form (abstract lines and four empty boxes), as if explaining how a doctor writes down each exam.",
 "g-cena-05": "Lia and Wilson sit side by side at the table, both leaning over a sheet with three highlighted rows, Lia pointing at one row with her pen while thinking hard. Next to them, three small medicine bottles of different colors stand in a row.",
 "g-cena-06": "Lia at a desk in her bedroom writing in her own study summary, with small colored sticky notes attached to the pages like little prescriptions, a coral one stands out. A small index card lies next to the summary. Wilson is not in this scene.",
 "g-cena-07": "The next morning, Lia alone at her desk solving a single new question sheet with a pen, concentrated; her highlighted summary is closed and pushed away to the far side of the desk. A cup of coffee and a small desk calendar with the next day circled.",
 "g-cena-08": "Lia and Wilson standing in front of a large wall calendar where several days are marked with green circles, coral squares and teal triangles, the marks getting farther apart over the month. Wilson points to a day far ahead; Lia holds her notebook.",
 "g-cena-09": "Lia smiling and celebrating with both arms raised; Wilson, smiling, presses a large rubber stamp onto a sheet on his clipboard as a doctor discharging a patient. Small confetti in coral and teal.",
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
pedidas = sys.argv[1:] or list(cenas)
with cf.ThreadPoolExecutor(5) as ex:
    for res in ex.map(lambda n: gera(n, cenas[n]), pedidas):
        print(res, flush=True)
