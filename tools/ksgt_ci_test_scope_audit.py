#!/usr/bin/env python3
"""Read-only audit: does a push touching a test file make some workflow run that test?

Stdlib only; never runs a workflow, never writes in the repository. A test file is REACHABLE when
one push-triggered workflow lists a path filter matching it AND has a test-runner command matching
it (node --test glob, unittest discover, unittest file argument). py_compile or any other mention
does not count as execution.
"""
import argparse, fnmatch, json, re, sys
from pathlib import Path

SCHEMA = 'ksgt.ci-test-scope-audit.v1'
TEST_GLOBS = ('tests/*.test.cjs', 'tests/test_*.py',
              'experiments/g10-p1/*.test.cjs', 'experiments/g10-p1/test_*.py')
RUN_RE = re.compile(r'^\s*(?:-\s+)?run:\s*(.*)$')
ind = lambda line: len(line) - len(line.lstrip())


def run_commands(lines):
    """Every run: value; | and > block scalars folded onto one line."""
    out, i = [], 0
    while i < len(lines):
        m = RUN_RE.match(lines[i])
        if not m:
            i += 1
            continue
        val = m.group(1).strip()
        if val not in ('|', '>', '|-', '>-'):
            out.append(val.strip('\'' + '"'))
            i += 1
            continue
        at, body, j = ind(lines[i]), [], i + 1
        while j < len(lines) and (not lines[j].strip() or ind(lines[j]) > at):
            body.append(lines[j].strip())
            j += 1
        out.append(' '.join(body))
        i = j
    return out


def parse_workflow(text):
    """(push?, push path filters or None, run commands) from workflow text."""
    lines, push, paths, in_on = text.splitlines(), False, None, False
    for i, line in enumerate(lines):
        if re.match(r'^on\s*:', line):
            in_on = True
        elif in_on and line and not line[0].isspace():
            in_on = False
        m = re.match(r'^(\s+)push\s*:\s*$', line) if in_on else None
        if not m:
            continue
        push, at = True, len(m.group(1))
        for j in range(i + 1, len(lines)):
            cur = lines[j]
            if cur.strip() and ind(cur) <= at:
                break
            pm = re.match(r'^(\s+)paths\s*:\s*$', cur)
            if pm:
                paths, pat = [], len(pm.group(1))
                for k in range(j + 1, len(lines)):
                    s = lines[k].strip()
                    if s and ind(lines[k]) <= pat:
                        break
                    if s.startswith('- '):
                        paths.append(s[2:].strip().strip('\'' + '"'))
                break
    return push, paths, run_commands(lines)


def runner_targets(runs):
    """Glob patterns or file names that run commands hand to node --test or unittest."""
    pats = set()
    for cmd in runs:
        t = [x.strip('\'' + '"') for x in cmd.split()]
        if not ({'node', 'unittest', 'pytest'} & set(t)):
            continue
        if '--test' in t:
            pats.update(x for x in t[t.index('--test') + 1:] if not x.startswith('-'))
        if 'discover' in t:
            start, pat = '.', 'test*.py'
            for i, x in enumerate(t[:-1]):
                start = t[i + 1] if x == '-s' else start
                pat = t[i + 1] if x == '-p' else pat
            pats.add(start.rstrip('/') + '/' + pat)
        elif 'unittest' in t:
            pats.update(x for x in t if x.endswith(('.py', '.cjs')) and 'test' in x.lower())
    return pats


def covered(rel, pats):
    return next((p for p in sorted(pats) if fnmatch.fnmatch(rel, p) or
                 ('/' not in p and fnmatch.fnmatch(rel.rsplit('/', 1)[-1], p))), None)


def audit(root):
    root = Path(root)
    wf = {}
    for p in sorted((root / '.github' / 'workflows').glob('*.yml')):
        push, paths, runs = parse_workflow(p.read_text(encoding='utf8'))
        wf[p.name] = {'push': push, 'paths': paths, 'runner_targets': sorted(runner_targets(runs))}
    files = []
    for g in TEST_GLOBS:
        for p in sorted(root.glob(g)):
            rel = p.relative_to(root).as_posix()
            trig = [w for w, d in wf.items() if d['push'] and (d['paths'] is None or
                    any(fnmatch.fnmatch(rel, f) for f in d['paths']))]
            hit = [w for w in trig if covered(rel, wf[w]['runner_targets'])]
            files.append({'path': rel, 'triggered_by': trig, 'executed_by': hit, 'reachable': bool(hit)})
    s = {'test_files': len(files), 'reachable': sum(f['reachable'] for f in files),
         'unreachable': sum(not f['reachable'] for f in files), 'workflows': len(wf),
         'push_workflows': sum(d['push'] for d in wf.values())}
    return {'schema': SCHEMA, 'summary': s, 'files': files, 'workflows': wf}


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument('--root', default='.')
    ap.add_argument('--json', action='store_true')
    a = ap.parse_args(argv)
    r = audit(a.root)
    if a.json:
        print(json.dumps(r, ensure_ascii=False, indent=1))
        return 0
    s = r['summary']
    print(f"workflows={s['workflows']} push_workflows={s['push_workflows']} test_files={s['test_files']} "
          f"reachable={s['reachable']} unreachable={s['unreachable']}")
    for f in r['files']:
        if not f['reachable']:
            print('UNREACHABLE ' + f['path'] + '  trigger=' + (','.join(f['triggered_by']) or '-'))
    return 0


if __name__ == '__main__':
    sys.exit(main())
