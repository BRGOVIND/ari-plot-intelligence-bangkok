# Codex transcript facts

- A Codex read-only share link was opened logged out in the earlier audit. Its rendered conversation showed messages but omitted original tool calls and shell/tool outputs. The exact private key was absent from that observed share. A share page is not the raw AI session transcript requested by the brief.
- Local raw Codex JSONL includes tool calls and outputs. An earlier tool result contained the private application key; an unredacted JSONL must not be linked publicly. Later raw events also include key-bearing tool inputs. Keep the original untouched.
- A redacted local copy is outside this repo. It replaces exact occurrences of the private key with `[REDACTED]` only. Inspect any future share/export separately; the surfaces can differ.

## Make a copy after the session is closed

PowerShell (replace the two paths with the actual source and destination; the destination must be outside the repo):

```powershell
$source = 'C:\path\to\rollout.jsonl'
$copy = 'C:\path\outside\repo\rollout-redacted.jsonl'
$key = Read-Host 'Application access key'
$original = [IO.File]::ReadAllText($source)
$redacted = $original.Replace($key, '[REDACTED]')
[IO.File]::WriteAllText($copy, $redacted, [Text.UTF8Encoding]::new($false))
if ([IO.File]::ReadAllText($copy) -cne $redacted) { throw 'Copy differs beyond redaction' }
"Replacements: $(([regex]::Matches($original, [regex]::Escape($key))).Count)"
```

The exact-key comparison proves the output matches this replacement operation. It does not clear other personal information; scan the copy before uploading it.
