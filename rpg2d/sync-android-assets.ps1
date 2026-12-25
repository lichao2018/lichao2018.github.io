$ErrorActionPreference = "Stop"

$projectRoot = "e:\lichao2018.github.io\rpg2d"
$distPath = Join-Path $projectRoot "dist"
$androidAssetsPath = Join-Path $projectRoot "android-webview\app\src\main\assets\game"
$androidEntryPath = Join-Path $androidAssetsPath "index.html"
$npmPath = "D:\nodejs\npm.cmd"

Write-Host "==> Building web project..." -ForegroundColor Cyan
Set-Location $projectRoot
& $npmPath run build

if (!(Test-Path $distPath)) {
    throw "Build failed: dist folder not found at $distPath"
}

Write-Host "==> Replacing Android bundled assets..." -ForegroundColor Cyan
if (Test-Path $androidAssetsPath) {
    Remove-Item $androidAssetsPath -Recurse -Force
}

New-Item -ItemType Directory -Path $androidAssetsPath | Out-Null
Copy-Item (Join-Path $distPath "*") $androidAssetsPath -Recurse -Force

if (!(Test-Path $androidEntryPath)) {
    throw "Sync failed: Android asset index not found at $androidEntryPath"
}

Write-Host "==> Rewriting asset paths for local WebView..." -ForegroundColor Cyan
$content = Get-Content $androidEntryPath -Raw

$content = $content.Replace('/rpg2d/dist/assets/', './assets/')
$content = $content.Replace('/rpg2d/dist/favicon.svg', './favicon.svg')
$content = $content.Replace('/rpg2d/dist/icons.svg', './icons.svg')
$content = [System.Text.RegularExpressions.Regex]::Replace(
    $content,
    '\s+crossorigin(?:="[^"]*")?',
    ''
)

Set-Content $androidEntryPath $content -Encoding UTF8

Write-Host "==> Done." -ForegroundColor Green
Write-Host "Android assets synced to: $androidAssetsPath" -ForegroundColor Green