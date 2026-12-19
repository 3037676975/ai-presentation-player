$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$runtime = Get-ChildItem "${env:ProgramFiles(x86)}\Microsoft\EdgeWebView\Application\*\msedgewebview2.exe" -ErrorAction SilentlyContinue
if (!$runtime -and $env:GITHUB_ACTIONS) {
    $setup = "$env:RUNNER_TEMP\MicrosoftEdgeWebView2Setup.exe"
    Invoke-WebRequest 'https://go.microsoft.com/fwlink/p/?LinkId=2124703' -OutFile $setup
    $cert = Get-AuthenticodeSignature $setup
    if ($cert.Status -ne 'Valid' -or $cert.SignerCertificate.Subject -notmatch 'Microsoft Corporation') {throw 'WebView2 signature check failed'}
    $installer = Start-Process $setup -ArgumentList '/silent','/install' -PassThru
    if (!$installer.WaitForExit(100000)) { Write-Warning 'WebView2 installer is still running' }
    Write-Host "WebView2 setup exited $($installer.ExitCode)"
}
Write-Host "Starting the native Windows player"
$proc = Start-Process "$pwd\dist\AI-Presentation-Player.exe" -ArgumentList '--smoke-test' -WorkingDirectory $pwd -PassThru
if (!$proc.WaitForExit(60000)) { $proc.Kill(); throw 'Timed out waiting for native UI' }
if ($proc.ExitCode -ne 0) {
    if (Test-Path smoke-error.log) {Get-Content smoke-error.log}
    throw "Player exited with $($proc.ExitCode)"
}
Write-Host 'Native startup, embedded assets and page navigation passed.'

Write-Host 'Reopening the Windows player with the same test profile'
$again = Start-Process "$pwd\dist\AI-Presentation-Player.exe" -ArgumentList '--smoke-test','--verify-resume' -WorkingDirectory $pwd -PassThru
if (!$again.WaitForExit(60000)) { $again.Kill(); throw 'Timed out while testing playback history' }
if ($again.ExitCode -ne 0) {
    if (Test-Path smoke-error.log) {Get-Content smoke-error.log}
    throw "History test failed with $($again.ExitCode)"
}
Write-Host 'History and the last slide survived an EXE restart.'

Write-Host 'Checking the independent Lite executable'
$small = Start-Process "$pwd\dist\AI-Presentation-Player-Lite.exe" -ArgumentList '--smoke-test' -WorkingDirectory $pwd -PassThru
if (!$small.WaitForExit(60000)) { $small.Kill(); throw 'Lite timeout' }
if ($small.ExitCode -ne 0) {
    if (Test-Path smoke-error.log) {Get-Content smoke-error.log}
    throw "Lite exited with $($small.ExitCode)"
}
Write-Host 'Lite offline PPTX import and navigation passed.'
