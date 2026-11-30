#!/usr/bin/env python3
"""Present-tense conjugation of German verbs (regular rules + a table of irregular verbs).

forms(base, particle="", refl=False, obj="") -> [ich, du, er/sie/es, wir, ihr, sie/Sie]  (each is what follows the pronoun)
   particle: separable prefix that moves to the end (abfahren -> base "fahren", particle "ab": "fahre ab")
   refl: reflexive verb ("freue mich")      obj: fixed word after the verb ("Rad fahren": "fahre Rad")
Used by tools/add_verbs.py; the result is reviewed by a human (and unit-checked in content/verbs_check.txt).
"""
import re

# full tables (ich, du, er, wir, ihr, sie)
FULL = {
    "sein":     ["bin", "bist", "ist", "sind", "seid", "sind"],
    "haben":    ["habe", "hast", "hat", "haben", "habt", "haben"],
    "werden":   ["werde", "wirst", "wird", "werden", "werdet", "werden"],
    "können":   ["kann", "kannst", "kann", "können", "könnt", "können"],
    "müssen":   ["muss", "musst", "muss", "müssen", "müsst", "müssen"],
    "dürfen":   ["darf", "darfst", "darf", "dürfen", "dürft", "dürfen"],
    "wollen":   ["will", "willst", "will", "wollen", "wollt", "wollen"],
    "sollen":   ["soll", "sollst", "soll", "sollen", "sollt", "sollen"],
    "mögen":    ["mag", "magst", "mag", "mögen", "mögt", "mögen"],
    "möchten":  ["möchte", "möchtest", "möchte", "möchten", "möchtet", "möchten"],
    "wissen":   ["weiß", "weißt", "weiß", "wissen", "wisst", "wissen"],
    "tun":      ["tue", "tust", "tut", "tun", "tut", "tun"],
}
# stem-changing verbs: (du, er) forms; everything else regular
STEM = {
    "sehen": ("siehst", "sieht"), "geben": ("gibst", "gibt"), "nehmen": ("nimmst", "nimmt"), "essen": ("isst", "isst"),
    "lesen": ("liest", "liest"), "sprechen": ("sprichst", "spricht"), "helfen": ("hilfst", "hilft"),
    "treffen": ("triffst", "trifft"), "fahren": ("fährst", "fährt"), "laufen": ("läufst", "läuft"),
    "schlafen": ("schläfst", "schläft"), "halten": ("hältst", "hält"), "empfehlen": ("empfiehlst", "empfiehlt"),
    "gefallen": ("gefällst", "gefällt"), "fangen": ("fängst", "fängt"), "laden": ("lädst", "lädt"),
    "waschen": ("wäschst", "wäscht"),
}
REFL = ["mich", "dich", "sich", "uns", "euch", "sich"]

def regular(inf):
    if inf.endswith(("eln", "ern")):
        stem = inf[:-1]            # wander-n -> wander ; ich wandere
    else:
        stem = inf[:-2] if inf.endswith("en") else inf[:-1]
    # extra -e- before -st / -t after d, t, or a consonant + n/m (arbeitest, öffnest, but beginnst)
    ins = stem.endswith(("d", "t")) or (re.search(r"[^aeiouäöüylrhnm][nm]$", stem) is not None and not stem.endswith(("nn", "mm")))
    sibilant = stem.endswith(("s", "ß", "x", "z"))          # du heißt, du tanzt (no extra s)
    du = stem + ("est" if ins else "t" if sibilant else "st")
    er = stem + ("et" if ins else "t")
    ich = stem + "e"
    return [ich, du, er, inf, er, inf]

def forms(base, particle="", refl=False, obj=""):
    if base in FULL:
        f = list(FULL[base])
    else:
        f = regular(base)
        if base in STEM:
            du, er = STEM[base]
            f[1], f[2] = du, er
            f[4] = regular(base)[4]           # ihr: regular (ihr fahrt, ihr esst)
            if base == "essen": f[4] = "esst"
            if base == "gefallen": f[4] = "gefallt"
    out = []
    for i, x in enumerate(f):
        parts = [x]
        if refl: parts.append(REFL[i])
        if obj: parts.append(obj)
        if particle: parts.append(particle)
        out.append(" ".join(parts))
    return out

if __name__ == "__main__":
    import sys
    for v in sys.argv[1:]:
        print(v, forms(v))
