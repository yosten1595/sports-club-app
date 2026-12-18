# PreToolUse hook: the Nuxt dev server must run on its default port (3000).
# Blocks commands that pick another port. See CLAUDE.md section 5.
# Exit code 2 blocks the tool call and feeds stderr back to Claude.
# Messages are ASCII on purpose: Windows PowerShell 5.1 misreads UTF-8 files without a BOM.
$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = [Text.Encoding]::UTF8
[Console]::OutputEncoding = [Text.Encoding]::UTF8

function Block($msg) {
    [Console]::Error.WriteLine("[CLAUDE.md rule violation] $msg")
    exit 2
}

try {
    $data = [Console]::In.ReadToEnd() | ConvertFrom-Json
    $command = $data.tool_input.command
} catch { exit 0 }
if (-not $command) { exit 0 }

$hint = 'If port 3000 is in use, stop the process holding it with "powershell -NoProfile -File scripts/free-port.ps1 -Port 3000" and start on the default port.'

# Commands that start the Nuxt dev server
$devRe = '(?i)\b(nuxt|nuxi)(\.cmd)?\s+dev\b|\b(pnpm|npm|yarn)(\.cmd)?\s+(run\s+)?dev\b'

if ($command -notmatch $devRe) { exit 0 }

# Changing the port through environment variables anywhere in the same command
if ($command -match '(?i)(\$env:|\bset\s+|\bexport\s+|(^|[\s;&|]))(NUXT_PORT|NITRO_PORT|PORT)\s*=') {
    Block "Do not change the dev server port with PORT / NUXT_PORT / NITRO_PORT. $hint"
}

foreach ($stmt in ($command -split '&&|\|\||;|\r?\n')) {
    if ($stmt -match $devRe -and $stmt -match '(^|\s)(--port|-p)(\s|=|$)') {
        Block "Do not pass --port / -p to the dev server. $hint"
    }
}
exit 0
