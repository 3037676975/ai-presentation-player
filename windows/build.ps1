$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
npm ci --ignore-scripts --no-fund --no-audit
if ($LASTEXITCODE) {throw 'PPTX build dependencies failed'}
python build.py
if ($LASTEXITCODE) {throw 'Offline page build failed'}
$ver = '1.0.2903.40'
$pkg = "$pwd\.cache\Microsoft.Web.WebView2.$ver"
if (!(Test-Path "$pkg\lib\net462\Microsoft.Web.WebView2.Core.dll")) {
    nuget install Microsoft.Web.WebView2 -Version $ver -Source https://api.nuget.org/v3/index.json -OutputDirectory .cache -NonInteractive
    if ($LASTEXITCODE) {throw 'WebView2 SDK restore failed'}
}
$lib = "$pkg\lib\net462"
$loader = "$pkg\runtimes\win-x64\native\WebView2Loader.dll"
$csc = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
$argsList = @(
    '/nologo','/target:winexe','/platform:x64','/optimize+','/codepage:65001',
    '/out:dist\AI-Presentation-Player.exe','/win32icon:windows\cloud.ico',
    '/win32manifest:windows\app.manifest','/reference:System.Windows.Forms.dll',
    '/resource:.cache\smoke.js,smoke.js',
    '/reference:System.Drawing.dll','/resource:dist\Player.html,Player.html',
    "/resource:$loader,WebView2Loader.dll"
)
foreach ($part in @('Core','WinForms')) {
    $dll = "Microsoft.Web.WebView2.$part.dll"
    $argsList += "/reference:$lib\$dll"
    $argsList += "/resource:$lib\$dll,$dll"
}
& $csc @argsList windows\App.cs
if ($LASTEXITCODE) {throw 'C# compilation failed'}
$liteArgs = $argsList -replace '^/out:.*$', '/out:dist\AI-Presentation-Player-Lite.exe' -replace '^/resource:dist.+Player.html,Player.html$', '/resource:.cache\Lite.html,Player.html'
& $csc @liteArgs windows\App.cs
if ($LASTEXITCODE) {throw 'Lite compilation failed'}
if ((Get-Item 'dist\AI-Presentation-Player-Lite.exe').Length -gt 2MB) {throw 'Lite budget exceeded'}
Copy-Item "$pkg\LICENSE.txt" "dist\WebView2-LICENSE.txt"
Get-ChildItem dist -File | Where-Object Name -ne 'SHA256SUMS.txt' | ForEach-Object {
    (Get-FileHash $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant() + '  ' + $_.Name
} | Set-Content dist\SHA256SUMS.txt -Encoding ascii
