#!/usr/bin/env python3
"""words.py (the one box): the box's word lookup, PUBLIC only: the Wordset synonym list in lib/words/ (CC BY-SA 4.0, its licence
beside it) and nothing else. norm, stem, toks, STOP and core are copied from the studio's word core as they are written there."""
import json, re
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
CORE = ROOT / 'lib' / 'words' / 'wordset-synonyms.json'
W_DIRECT, W_CORE = 3.0, 1.2
_c = {}
STOP = set("a an the and or of to in on at for with by from that this it its is are was were be as into than then so but not no do does did what which who how why when where his her their our your my i you he she we they them him me us thing things something anything some any one two big small little very just like kind sort".split())


def norm(w):
    w = re.sub(r"[^a-z' -]", '', w.lower()).strip()
    return w


def stem(w):
    for suf, rep in (('ies', 'y'), ('sses', 'ss'), ('ing', ''), ('ed', ''), ('es', ''), ('s', '')):
        if len(w) > len(suf) + 2 and w.endswith(suf) and not w.endswith('ss'): return w[:-len(suf)] + rep
    return w


def toks(s):
    return [t for t in re.findall(r"[a-z']+", s.lower()) if len(t) > 1 and t not in STOP]


def core():
    """word -> set of same-meaning words, both directions."""
    if 'core' in _c: return _c['core']
    raw = json.loads(CORE.read_text(encoding='utf-8')) if CORE.exists() else {}
    m = {}
    for w, syns in raw.items():
        a = norm(w)
        for s in syns or []:
            b = norm(s)
            if not a or not b or a == b: continue
            m.setdefault(a, set()).add(b); m.setdefault(b, set()).add(a)
    _c['core'] = m; return m


def expand_public(words):
    """{word: (weight, how)}: the typed word ("asked"), then its same-meaning words in the synonym list ('same as "w"').
    A phrase the list gives back stays one phrase."""
    out, C = {}, core()
    def put(w, wt, how):
        if w and (w not in out or out[w][0] < wt): out[w] = (wt, how)
    for w in words:
        w = norm(w)
        if not w or w in STOP: continue
        put(w, W_DIRECT, 'asked'); put(stem(w), W_DIRECT, 'asked')
        for f in {w, stem(w), w[:-1] if w.endswith('s') else w}:
            for s in C.get(f, ()):
                if s not in STOP: put(s, W_CORE, 'same as "%s"' % w)
    return out
