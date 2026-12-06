# SpiderApp release helper
# Publishes the installer already built by build.ps1 to a GitHub Release.
# Tag = v<package.json version>, e.g. v0.0.27-beta.
$ErrorActionPreference = "Stop"

$version = (Get-Content -Raw -Path "package.json" | ConvertFrom-Json).version
$tag = "v$version"
$installer = Join-Path "release" "Spider Solitaire Setup $version.exe"

if (-not (Test-Path -LiteralPath $installer)) {
    throw "Installer not found: $installer. Run build.ps1 first."
}

if (git status --porcelain) {
    throw "Working tree has uncommitted changes. Commit or stash before releasing."
}

Write-Host "Release $tag from $installer" -ForegroundColor Cyan
$answer = Read-Host "Publish this to GitHub? (y/N)"
if ($answer -notmatch '^[Yy]') {
    Write-Host "Cancelled." -ForegroundColor Yellow
    exit 0
}

git rev-parse -q --verify "refs/tags/$tag" | Out-Null
if ($LASTEXITCODE -ne 0) {
    Write-Host "Creating tag $tag at HEAD..." -ForegroundColor Yellow
    git tag $tag
}

Write-Host "Pushing tag $tag..." -ForegroundColor Yellow
git push origin $tag

Write-Host "Creating GitHub release $tag..." -ForegroundColor Yellow
gh release create $tag $installer --title "Spider Solitaire $tag" --generate-notes

Write-Host "Released $tag." -ForegroundColor Green
