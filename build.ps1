# SpiderApp Windows build helper
Write-Host "Building SpiderApp (Electron)..." -ForegroundColor Cyan

# Configurable npm package script name. Defaults to `package`.
$packageScript = if (-not [string]::IsNullOrWhiteSpace($env:SPIDER_PACKAGE_SCRIPT)) { $env:SPIDER_PACKAGE_SCRIPT } else { "package" }

function Remove-PathWithRetry {
    param($path, $attempts = 3, $delaySeconds = 3)
    for ($i = 1; $i -le $attempts; $i++) {
        Write-Host "Removing '$path' (attempt $i/$attempts)..." -ForegroundColor Yellow
        try {
            if (Test-Path $path) {
                Remove-Item -LiteralPath $path -Recurse -Force -ErrorAction Stop
            } else {
                Write-Host "'$path' not present." -ForegroundColor DarkGray
                return $true
            }
            Write-Host "Removed '$path'." -ForegroundColor Green
            return $true
        } catch {
            Write-Host "Failed to remove '$path': $($_.Exception.Message)" -ForegroundColor Yellow
            if ($i -lt $attempts) { Start-Sleep -Seconds $delaySeconds }
        }
    }
    return $false
}

# Try to stop a process if running (non-fatal)
function Stop-IfRunning {
    param($name)
    try {
        $procs = Get-Process -Name $name -ErrorAction SilentlyContinue
        if ($procs) {
            Write-Host "Stopping process '$name'..." -ForegroundColor Yellow
            $procs | Stop-Process -Force -ErrorAction SilentlyContinue
        }
    } catch {
        Write-Host "Could not stop process '$name' (it's okay)." -ForegroundColor DarkGray
    }
}

# Conservative cleanup: stop electron if running and remove build artifact folders
Stop-IfRunning "electron"
Stop-IfRunning "node"

Remove-PathWithRetry "dist" 3 2 | Out-Null
Remove-PathWithRetry "release" 2 2 | Out-Null

Write-Host "Running npm script: npm run $packageScript" -ForegroundColor Yellow

function Run-NpmScript {
    param($scriptName)
    $cmdArgs = "/c npm run $scriptName"
    try {
        $p = Start-Process -FilePath "cmd.exe" -ArgumentList $cmdArgs -NoNewWindow -Wait -PassThru
        return $p.ExitCode
    } catch {
        Write-Host "Start-Process failed: $($_.Exception.Message)" -ForegroundColor Yellow
        Write-Host "Falling back to direct invocation (& npm run ...)" -ForegroundColor Yellow
        & npm run $scriptName
        return $LASTEXITCODE
    }
}

$exit = Run-NpmScript $packageScript
if ($exit -eq 0) {
    Write-Host "Build successful!" -ForegroundColor Green
    exit 0
}

Write-Host "Build failed (exit code $exit). Retrying once after cleanup..." -ForegroundColor Yellow

# second attempt: more aggressive cleanup, then retry
Stop-IfRunning "electron"
Stop-IfRunning "node"
Start-Sleep -Seconds 5
Remove-PathWithRetry "dist" 3 2 | Out-Null
Remove-PathWithRetry "release" 3 2 | Out-Null

$exit2 = Run-NpmScript $packageScript
if ($exit2 -eq 0) {
    Write-Host "Build successful on retry!" -ForegroundColor Green
    exit 0
} else {
    Write-Host "Build failed on retry (exit code $exit2)." -ForegroundColor Red
    Write-Host "Tips:" -ForegroundColor Yellow
    Write-Host " - Ensure no editors/AV hold files in the project folder." -ForegroundColor Yellow
    Write-Host " - Try running `npm run $packageScript` manually to see errors." -ForegroundColor Yellow
    Write-Host " - If packaging configuration changed, verify 'build' section in package.json." -ForegroundColor Yellow
    exit $exit2
}
