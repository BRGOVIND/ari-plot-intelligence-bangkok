"""Redacted worktree/build/history secret sweep. Never prints candidate values."""
import argparse
import json
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SKIP_DIRS = {'.git', 'node_modules', 'outputs'}
TEXT_EXTENSIONS = {'.ts', '.tsx', '.js', '.mjs', '.py', '.md', '.json', '.jsonl', '.html', '.css', '.txt', '.geojson', '.osm', '.svg', '.yaml', '.yml', '.toml', '.xml', '.ini', '.env'}
ALNUM32 = re.compile(rb'(?=([A-Za-z0-9]{32}))')
PATTERNS = {
    'private_key_block': re.compile(rb'-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----'),
    'provider_token': re.compile(rb'(?<![A-Za-z0-9])(?:sk-[A-Za-z0-9_-]{16,}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|glpat-[A-Za-z0-9_-]{16,}|xox[baprs]-[A-Za-z0-9-]{16,}|AKIA[A-Z0-9]{16})'),
    'bearer_value': re.compile(rb'(?i)\bBearer\s+[A-Za-z0-9._-]{16,}'),
    'credential_assignment': re.compile(rb'(?i)\b(?:access[_-]?key|api[_-]?key|secret|token|password|authorization)\b\s*[:=]\s*["\']?[A-Za-z0-9+/=_-]{12,}'),
    'jwt': re.compile(rb'\beyJ[A-Za-z0-9_-]{12,}\.eyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}\b'),
}

def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT)

def fnv64(data):
    value = 14695981039346656037
    for byte in data:
        value = ((value ^ byte) * 1099511628211) & 0xffffffffffffffff
    return f'{value:016x}'

def scan(data, name, expected_hash, text_file):
    found = []
    if expected_hash:
        for candidate in ALNUM32.finditer(data):
            if fnv64(candidate.group(1)) == expected_hash:
                found.append({'kind': 'access_key_exact_hash', 'path': name, 'offset': candidate.start()})
    if text_file:
        for kind, pattern in PATTERNS.items():
            for match in pattern.finditer(data):
                line = data.count(b'\n', 0, match.start()) + 1
                found.append({'kind': kind, 'path': name, 'line': line})
    return found

parser = argparse.ArgumentParser()
parser.add_argument('--key-fnv64', help='Nonreversible 64-bit fingerprint of the known access key')
args = parser.parse_args()
if args.key_fnv64 and not re.fullmatch(r'[0-9a-f]{16}', args.key_fnv64):
    parser.error('Expected a 16-character lowercase hex fingerprint')

worktree = []
for path in ROOT.rglob('*'):
    if not path.is_file() or any(part in SKIP_DIRS for part in path.relative_to(ROOT).parts):
        continue
    rel = path.relative_to(ROOT).as_posix()
    data = path.read_bytes()
    worktree += scan(data, rel, args.key_fnv64, path.suffix.lower() in TEXT_EXTENSIONS or path.name.startswith('.env'))

history = []
objects = git('rev-list', '--objects', '--all').decode('utf-8', 'replace').splitlines()
blobs = 0
for row in objects:
    oid, _, name = row.partition(' ')
    if git('cat-file', '-t', oid).strip() != b'blob':
        continue
    blobs += 1
    data = git('cat-file', 'blob', oid)
    ext = Path(name).suffix.lower()
    history += scan(data, f'{oid[:12]}:{name}', args.key_fnv64, ext in TEXT_EXTENSIONS or Path(name).name.startswith('.env'))

messages = git('log', '--all', '--format=%H%n%B%n').decode('utf-8', 'replace').encode()
history += scan(messages, 'commit_messages', args.key_fnv64, True)
config = (ROOT / '.git' / 'config').read_bytes()
local_config = scan(config, '.git/config (not pushed)', args.key_fnv64, True)
result = {
    'worktree_files_scanned': sum(1 for p in ROOT.rglob('*') if p.is_file() and not any(x in SKIP_DIRS for x in p.relative_to(ROOT).parts)),
    'history_blobs_scanned': blobs,
    'worktree_findings': worktree,
    'history_findings': history,
    'local_git_config_findings': local_config,
}
print(json.dumps(result, indent=2))
