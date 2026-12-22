# Copy posts from the vault into content/blog (no commit, no push). All rules live in scripts/sync-posts.mjs.
# It stops and lists the posts when the vault and the site differ. Nothing is overwritten silently.
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Set-Location $PSScriptRoot
node scripts/sync-posts.mjs --write @args
$code = $LASTEXITCODE
Write-Host ""
if ([Environment]::UserInteractive -and -not [Console]::IsInputRedirected) { Read-Host "Press Enter to close" }
exit $code
