$tokens = $null
$errors = $null
[System.Management.Automation.Language.Parser]::ParseFile('k:\Development\SpiderApp\build.ps1', [ref]$tokens, [ref]$errors) | Out-Null
if ($errors -and $errors.Count -gt 0) {
    $errors | ForEach-Object { Write-Host $_.Message -ForegroundColor Red }
    exit 1
} else {
    Write-Host 'Syntax OK' -ForegroundColor Green
    exit 0
}
