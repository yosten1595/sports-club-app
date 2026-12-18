# PreToolUse hook: a PR that changes app code must also change tests (CLAUDE.md section 8).
# Exit code 2 blocks the tool call and feeds stderr back to Claude.
#  - App code : app/**, server/**, shared/**, worker/**, drizzle/** (except test files)
#  - Tests    : **/*.test.ts, **/*.spec.ts, tests/**
#  - The PR body (or the PR command line) may contain the no-tests marker below to pass without tests (only with the user's approval).
# Changed files are compared with origin/main (the commits the PR will contain).
# Messages are ASCII on purpose: Windows PowerShell 5.1 misreads UTF-8 files without a BOM.
$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = [Text.Encoding]::UTF8
[Console]::OutputEncoding = [Text.Encoding]::UTF8

# No-tests marker: Japanese for "reason for no tests:". Built from character codes because
# Windows PowerShell 5.1 reads a script without a BOM as ANSI (Japanese text in this file would be garbled)
$noTestsMarker = -join [char[]](0x30C6, 0x30B9, 0x30C8, 0x306A, 0x3057, 0x306E, 0x7406, 0x7531, 0x3A)

try {
    $data = [Console]::In.ReadToEnd() | ConvertFrom-Json
    $command = $data.tool_input.command
} catch { exit 0 }
if (-not $command) { exit 0 }

$prStmt = ($command -split '&&|\|\||;|\r?\n') | Where-Object { $_ -match '\bgh\s+pr\s+create\b' } | Select-Object -First 1
if (-not $prStmt) { exit 0 }

# The PR body: --body-file <path> (read the file) or --body "<text>".
$body = ''
if ($prStmt -match '--body-file[=\s]+(?:"([^"]+)"|''([^'']+)''|(\S+))') {
    $path = @($Matches[1], $Matches[2], $Matches[3]) | Where-Object { $_ } | Select-Object -First 1
    # Shell variables in the path (e.g. "$S/pr.md") cannot be expanded here. Then only the command itself is searched,
    # so write the marker on the PR command line too (e.g. as a trailing comment).
    if ($path -notmatch '\$' -and (Test-Path -LiteralPath $path)) { $body = Get-Content -LiteralPath $path -Raw -Encoding UTF8 }
}
if ($command.Contains($noTestsMarker) -or $body.Contains($noTestsMarker)) { exit 0 }

$dir = if ($env:CLAUDE_PROJECT_DIR) { $env:CLAUDE_PROJECT_DIR } else { '.' }
$files = & git -C $dir diff --name-only 'origin/main...HEAD' 2>$null
if ($LASTEXITCODE -ne 0 -or -not $files) { exit 0 }

$isTest = { param($f) $f -match '\.(test|spec)\.ts$' -or $f -match '^tests/' }
$app = @($files | Where-Object { $_ -match '^(app|server|shared|worker|drizzle)/' -and -not (& $isTest $_) })
$tests = @($files | Where-Object { & $isTest $_ })

if ($app.Count -gt 0 -and $tests.Count -eq 0) {
    $list = ($app | Select-Object -First 5) -join ', '
    [Console]::Error.WriteLine("[CLAUDE.md rule violation] This PR changes app code ($list) but no tests. Follow the feature-done skill: add tests, run quality-check, and check the changed screens. If tests are truly unnecessary (e.g. a comment or setting only), ask the user first, then write '$noTestsMarker <reason>' in the PR body.")
    exit 2
}
exit 0
