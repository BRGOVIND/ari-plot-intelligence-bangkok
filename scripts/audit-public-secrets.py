"""Scan every deployed build asset without printing candidate secrets."""
import argparse
import json
import re
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SITE = 'https://ari-plot-intelligence-brgovind-2026.lifedesignkerala.chatgpt.site'
TEXT = {'.js', '.css', '.html', '.json', '.geojson', '.svg', '.txt', '.xml'}
PATTERNS = {
    'private_key_block': rb'-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----',
    'provider_token': rb'(?<![A-Za-z0-9])(?:sk-[A-Za-z0-9_-]{16,}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|glpat-[A-Za-z0-9_-]{16,}|xox[baprs]-[A-Za-z0-9-]{16,}|AKIA[A-Z0-9]{16})',
    'bearer_value': rb'(?i)\bBearer\s+[A-Za-z0-9._-]{16,}',
    'credential_assignment': rb'(?i)\b(?:access[_-]?key|api[_-]?key|secret|token|password|authorization)\b\s*[:=]\s*["\']?[A-Za-z0-9+/=_-]{12,}',
    'jwt': rb'\beyJ[A-Za-z0-9_-]{12,}\.eyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}\b',
}

def fnv64(data):
    value = 14695981039346656037
    for byte in data:
        value = ((value ^ byte) * 1099511628211) & 0xffffffffffffffff
    return f'{value:016x}'

parser = argparse.ArgumentParser()
parser.add_argument('--key-fnv64', required=True)
args = parser.parse_args()
if not re.fullmatch('[0-9a-f]{16}', args.key_fnv64):
    parser.error('Expected a 16-character lowercase hex fingerprint')

findings = []
files = sorted(path for path in (ROOT / 'dist').rglob('*') if path.is_file())
for path in files:
    rel = path.relative_to(ROOT / 'dist').as_posix()
    url = SITE + ('/' if rel == 'index.html' else '/' + rel)
    with urllib.request.urlopen(url, timeout=30) as response:
        data = response.read()
    for candidate in re.finditer(rb'(?=([A-Za-z0-9]{32}))', data):
        if fnv64(candidate.group(1)) == args.key_fnv64:
            findings.append({'path': rel, 'kind': 'access_key_exact_hash'})
    if path.suffix.lower() in TEXT:
        for kind, pattern in PATTERNS.items():
            if re.search(pattern, data):
                findings.append({'path': rel, 'kind': kind})

print(json.dumps({'public_files_scanned': len(files), 'findings': findings}, indent=2))
