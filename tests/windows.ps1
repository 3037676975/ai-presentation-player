$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$runtime = Get-ChildItem "\Program Files (x86)\Microsoft\EdgeWebView\Application\*\msedgewebview2.exe" -ErrorAction SilentlyContinue
if (!$runtime -and $env:GITHUB_ACTIONS) {
    $setup = "$env:RUNNER_TEMP\MicrosoftEdgeWebView2Setup.exe"
    Invoke-WebRequest 'https://go.microsoft.com/fwlink/p/?LinkId=2124703' -OutFile $setup
    $cert = Get-AuthenticodeSignature $setup
    if ($cert.Status -ne 'Valid' -or $cert.SignerCertificate.Subject -notmatch 'Microsoft Corporation') {throw 'WebView2 signature check failed'}
    Start-Process $setup -ArgumentList '/silent','/install' -Wait
}
$proc = Start-Process "$pwd\dist\AI-Presentation-Player.exe" -ArgumentList '--smoke-test' -WorkingDirectory $pwd -PassThru
if (!$proc.WaitForExit(60000)) { $proc.Kill(); throw 'Timed out waiting for native UI' }
if ($proc.ExitCode -ne 0) {
    if (Test-Path smoke-error.log) {Get-Content smoke-error.log}
    throw "Player exited with $($proc.ExitCode)"
}
Write-Host 'Native startup, embedded assets and page navigation passed.'
