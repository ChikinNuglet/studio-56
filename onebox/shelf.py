#!/usr/bin/env python3
"""shelf.py (the one box): the helpers the box's build uses (locks, low priority, the load gate, the module import check, the /file
allow-list), copied from the studio's box as they are written there, pointed at the plugin folder."""
import contextlib, json, os, pathlib, re, shutil, subprocess, sys, time
try:                                   # Windows has no fcntl; lock with msvcrt there (same one-at-a-time rule)
    import fcntl
except ImportError:                    # pragma: no cover (Windows)
    fcntl = None
    try:
        import msvcrt
    except ImportError:
        msvcrt = None
import words

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
NODE = shutil.which("node") or "node"
NO_LICENCE = "licence not recorded"
PREP = {"in", "on", "onto", "with", "of", "at", "for", "by", "from", "under", "over", "to", "a", "the"}
LOOKUP_WARNING = "no live lookup: the box is offline; what it shows is what the studio already has"
FILE_OK = ("lib/bookshelf/", "lib/stock/")
FILE_EXACT = set()
FILE_TYPES = {".png": "image/png", ".htm": "text/html; charset=utf-8", ".html": "text/html; charset=utf-8", ".jpg": "image/jpeg", ".gif": "image/gif"}
expand_public = words.expand_public


def licence_for(*keys):
    """the studio's licence lookup reads its own credits file, which is not part of the plugin: here every source says so"""
    return NO_LICENCE + " (the studio's credits list is not in the plugin; see SOURCES.md)", ""


def known(lic):
    return not str(lic).startswith(NO_LICENCE)


@contextlib.contextmanager
def file_lock(path):
    """One build at a time: fcntl.flock on macOS and Linux, msvcrt.locking on Windows."""
    with open(path, "a+", encoding="utf-8") as lk:
        if fcntl is not None:
            fcntl.flock(lk, fcntl.LOCK_EX)
            yield
            return
        if msvcrt is not None:
            lk.seek(0)
            while True:
                try:
                    msvcrt.locking(lk.fileno(), msvcrt.LK_LOCK, 1); break
                except OSError:
                    time.sleep(0.2)
            try:
                yield
            finally:
                lk.seek(0); msvcrt.locking(lk.fileno(), msvcrt.LK_UNLCK, 1)
            return
        yield


def low(cmd):
    """The command at low priority: 'nice -n 15' where nice exists (macOS, Linux); else as is (see run_low)."""
    return (["nice", "-n", "15"] + list(cmd)) if shutil.which("nice") else list(cmd)


def run_low(cmd, **kw):
    """subprocess.run at low priority, text decoded as UTF-8 on every system. Windows: below-normal priority class."""
    kw.setdefault("encoding", "utf-8"); kw.setdefault("errors", "replace")
    if not shutil.which("nice"):
        if os.name == "nt":
            kw.setdefault("creationflags", getattr(subprocess, "BELOW_NORMAL_PRIORITY_CLASS", 0))
        elif hasattr(os, "nice"):
            kw.setdefault("preexec_fn", lambda: os.nice(15))
    return subprocess.run(low(cmd), **kw)


def load1():
    """1-minute load; 0 where the system has none (Windows: os.getloadavg is missing, so the load gate never refuses)."""
    try:
        return os.getloadavg()[0]
    except (AttributeError, OSError):
        return 0.0


def import_check(files, lock_path, timeout=30):
    """Load each module in node (nice 15, 30 s, import only) and list its exports: proves it is there and loads. One node at a time."""
    rows = []
    with file_lock(lock_path):
        for f in files:
            if not f.endswith((".mjs", ".js")):
                rows.append({"file": f, "ok": False, "exports": [], "error": "not a JS module (a blueprint / text page): nothing to load"})
                continue
            code = "const m = await import(process.argv[1]); console.log(JSON.stringify(Object.keys(m)))"
            t0 = time.time()
            try:
                r = run_low([NODE, "--input-type=module", "-e", code, pathlib.Path(ROOT, f).as_uri()],
                            cwd=ROOT, capture_output=True, text=True, timeout=timeout)
                ok = r.returncode == 0
                ex = json.loads(r.stdout.strip().splitlines()[-1]) if ok and r.stdout.strip() else []
                err = "" if ok else (r.stderr.strip().splitlines() or ["exit %d" % r.returncode])[-1][:300]
            except subprocess.TimeoutExpired:
                ok, ex, err = False, [], "import took over %d s and was stopped" % timeout
            except ValueError:
                ok, ex, err = False, [], "the import printed something that was not the export list"
            rows.append({"file": f, "ok": ok, "exports": ex, "seconds": round(time.time() - t0, 2), "error": err,
                         "ran": "node --input-type=module -e \"import(...)\" %s" % f})
    return rows


def served(rp):
    """True when /file?p=<rp> would really answer: allowed place, allowed type, the file exists."""
    rp = os.path.normpath((rp or "").split("#")[0])
    return (not rp.startswith("..") and not os.path.isabs(rp) and os.path.splitext(rp)[1] in FILE_TYPES
            and (any(rp.startswith(pre) for pre in FILE_OK) or rp in FILE_EXACT) and os.path.isfile(os.path.join(ROOT, rp)))
