#!/usr/bin/env python3
"""Adds vocabulary from content/*.tsv into data.js (one-off helper used to build the Goethe A1 vocabulary).

  content/<level>_topics.tsv   id|English name|German name|icon          (only NEW topics)
  content/<level>_words_*.tsv  topic|german|english1; english2; ...|alt german 1; alt german 2   (alt optional)

A word whose German text already exists anywhere in data.js is skipped (saved progress is keyed by the word, never touch
existing ones). Words for an existing topic are appended to it; new topics are added at the end of the vocab list.
Afterwards run: python3 tools/make_audio.py   (every new word needs its MP3).
"""
import glob, json, re, subprocess, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
level = sys.argv[1] if len(sys.argv) > 1 else "a1"
data = (ROOT / "data.js").read_text(encoding="utf-8")

have = set(json.loads(subprocess.check_output(["node", "-e", """const fs=require('fs');const w={};new Function('window',fs.readFileSync('%s','utf8'))(w);
process.stdout.write(JSON.stringify(w.MITTENZ_DATA.vocab.flatMap(t=>t.words.map(x=>x.de))))""" % (ROOT / "data.js")], text=True)))
js = lambda s: json.dumps(s, ensure_ascii=False)

topics = {}
order = []
for l in (ROOT / "content" / f"{level}_topics.tsv").read_text(encoding="utf-8").splitlines():
    if l.strip():
        i, en, de, icon = l.split("|"); topics[i] = (en, de, icon); order.append(i)
words = {}
for f in sorted(glob.glob(str(ROOT / "content" / f"{level}_words_*.tsv"))):
    for l in open(f, encoding="utf-8"):
        l = l.rstrip("\n")
        if not l.strip(): continue
        p = l.split("|")
        t, de, en = p[0], p[1].strip(), [x.strip() for x in p[2].split(";") if x.strip()]
        alt = [x.strip() for x in p[3].split(";") if x.strip()] if len(p) > 3 else []
        if de in have: continue
        have.add(de)
        words.setdefault(t, []).append((de, en, alt))
def entry(de, en, alt):
    return f"      [{js(de)}, [{', '.join(js(x) for x in en)}]" + (f", [{', '.join(js(x) for x in alt)}]" if alt else "") + "],\n"

added = 0
for t, ws in words.items():
    block = "".join(entry(*w) for w in ws)
    if t in topics:  # new topic
        continue
    m = re.search(r'topic\("%s",.*?\n    \]\),' % re.escape(t), data, flags=re.S)
    if not m: sys.exit("unknown topic " + t)
    end = m.end() - len("    ]),")
    data = data[:end] + block + data[end:]; added += len(ws)
new_blocks = ""
for t in order:
    ws = words.get(t, [])
    if not ws: continue
    en, de, icon = topics[t]
    new_blocks += f'    topic({js(t)}, {js(en)}, {js(de)}, {js(icon)}, [\n' + "".join(entry(*w) for w in ws) + "    ]),\n"
    added += len(ws)
marker = "\n  ];\n\n  /* Grammar."
assert marker in data
data = data.replace(marker, "\n" + new_blocks.rstrip("\n") + marker.replace("\n  ];", "\n  ];", 1), 1) if False else data.replace(marker, "\n" + new_blocks + "  ];\n\n  /* Grammar.", 1)
(ROOT / "data.js").write_text(data, encoding="utf-8")
print(f"added {added} words in {len(order)} new topics")
