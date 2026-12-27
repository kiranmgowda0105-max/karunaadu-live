# Opens the game on real phones over HTTPS, using a temporary address.
#   .\scripts\phone-test.ps1             real translation (uses Sarvam credit)
#   .\scripts\phone-test.ps1 -Fake       free test: made-up translations and a beep
#   .\scripts\phone-test.ps1 -NoTunnel   only on this laptop, at http://localhost:8085
# Press Ctrl+C to stop. The address stops working too.
param([switch]$Fake, [switch]$NoTunnel)

$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$port = 8085

$tunnel = Get-Command cloudflared -ErrorAction SilentlyContinue
if (-not $NoTunnel -and -not $tunnel) {
    Write-Host 'The tunnel program is missing. Install it once, then open a new terminal:'
    Write-Host '  winget install Cloudflare.cloudflared'
    exit 1
}
if (-not $Fake) {
    # Read the key without ever printing it.
    if (-not $env:SARVAM_API_KEY) { $env:SARVAM_API_KEY = [Environment]::GetEnvironmentVariable('SARVAM_API_KEY', 'User') }
    if (-not $env:SARVAM_API_KEY) { Write-Host 'Set SARVAM_API_KEY first, or use -Fake.'; exit 1 }
}

Write-Host '1. Building the page...'
npm --prefix "$root\frontend" run build
if ($LASTEXITCODE -ne 0) { exit 1 }

Write-Host '2. Building the server with the page inside it...'
Push-Location "$root\backend"
try { .\mvnw.cmd -q compile } finally { Pop-Location }
if ($LASTEXITCODE -ne 0) { exit 1 }
$static = "$root\backend\target\classes\static"
if (Test-Path $static) { Remove-Item -Recurse -Force $static }
Copy-Item -Recurse "$root\frontend\dist" $static

Write-Host '3. Starting the server...'
$env:PORT = $port
$env:SPRING_PROFILES_ACTIVE = if ($Fake) { 'fake' } else { $null }
$server = Start-Process -FilePath "$root\backend\mvnw.cmd" -ArgumentList '-q', 'spring-boot:run' -WorkingDirectory "$root\backend" -NoNewWindow -PassThru
try {
    $ready = $false
    for ($i = 0; $i -lt 60 -and -not $ready; $i++) {
        Start-Sleep 1
        try { $ready = (Invoke-RestMethod "http://localhost:$port/api/health" -TimeoutSec 2).status -eq 'ok' } catch { }
    }
    if (-not $ready) { throw 'The server did not start. Read the messages above.' }
    if ($NoTunnel) {
        Write-Host "Ready: http://localhost:$port   (Ctrl+C stops it)"
        Wait-Process -Id $server.Id
    } else {
        Write-Host '4. Opening the tunnel. Open the https://....trycloudflare.com address below on both phones.'
        & $tunnel.Source tunnel --url "http://localhost:$port"
    }
} finally {
    # mvnw starts Java as a child, so stop the whole family.
    cmd /c "taskkill /PID $($server.Id) /T /F >nul 2>nul"
}
