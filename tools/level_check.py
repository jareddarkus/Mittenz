#!/usr/bin/env python3
"""Is the owner ready for the next level? Reads the real progress from the live database (read-only) and prints, per
learner and per level, how much vocabulary and grammar is KNOWN (green). READY = at least 80% known in ALL THREE (vocabulary, grammar, verbs).

    export CLOUDFLARE_API_TOKEN=dummy CLOUDFLARE_ACCOUNT_ID=dd8e1d7221d40681bc61e105e1df2b0d   # cloud env: the proxy adds the real token
    python3 tools/level_check.py

Claude: run this at the start and at the end of every working session. When it says READY for a level whose next level
has no content yet, TELL THE OWNER it is time to advance (and offer to build the next level). Never add content to a
higher level before the owner agrees.
"""
import json, subprocess, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
THRESHOLD = 0.8
ORDER = ["A1", "A2", "B1", "B2", "C1", "C2"]

js = """const fs=require('fs');const win={};new Function('window',fs.readFileSync('%s','utf8'))(win);const D=win.MITTENZ_DATA;
const out={};const add=(kind,t,ids)=>{const l=t.level||'A1';(out[l]=out[l]||{words:[],grammar:[],verbs:[]})[kind].push(...ids)};
D.vocab.forEach(t=>add('words',t,t.words.map(w=>w.id)));D.grammar.forEach(t=>add('grammar',t,t.exercises.map(e=>e.id)));D.verbs.forEach(t=>add('verbs',t,t.verbs.map(v=>v.id)));
process.stdout.write(JSON.stringify(out))""" % (ROOT / "data.js")
levels = json.loads(subprocess.check_output(["node", "-e", js], text=True))

raw = subprocess.check_output(["npx", "wrangler", "d1", "execute", "mittenz-db", "--remote", "--json", "--command",
                               "SELECT data FROM progress"], cwd=ROOT / "worker", text=True)
rows = json.loads(raw[raw.index("["):])[0]["results"]

def st(s): return 0 if not s else s.get("st") if s.get("st") is not None else (1 if s.get("last") is True else 0)

print(f"learners with progress: {len(rows)}   (levels with content: {', '.join(l for l in ORDER if l in levels)})")
ready_any = False
for n, r in enumerate(rows, 1):
    d = json.loads(r["data"] or "{}")
    for lv in ORDER:
        if lv not in levels: continue
        w, g, vb = levels[lv]["words"], levels[lv]["grammar"], levels[lv]["verbs"]
        kw = sum(1 for i in w if st(d.get("words", {}).get(i)) == 2); kg = sum(1 for i in g if st(d.get("grammar", {}).get(i)) == 2)
        kv = sum(1 for i in vb if st(d.get("verbs", {}).get(i)) == 2)
        pw, pg, pv = (kw / len(w) if w else 1), (kg / len(g) if g else 1), (kv / len(vb) if vb else 1)
        nxt = ORDER[ORDER.index(lv) + 1] if lv != "C2" else None
        ready = pw >= THRESHOLD and pg >= THRESHOLD and pv >= THRESHOLD
        flag = ""
        if ready and nxt and nxt not in levels: flag = f"  --> READY FOR {nxt}: tell the owner it is time to advance"; ready_any = True
        elif ready: flag = "  (level done)"
        print(f"learner {n} {lv}: vocabulary {kw}/{len(w)} known ({pw:.0%}), grammar {kg}/{len(g)} known ({pg:.0%}), verbs {kv}/{len(vb)} known ({pv:.0%}){flag}")
print("RESULT:", "READY to advance" if ready_any else "not ready yet")
