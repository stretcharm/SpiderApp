
Write-Host "Running initial build..."
npm run build

Write-Host "Starting TypeScript watch as background job (no new window)..."
$tscJob = Start-Job -Name "tsc-watch" -ScriptBlock {
	npm run build:watch
}

Write-Host "Starting Electron..."
npm run app

# When Electron exits, attempt to stop the background TypeScript watch job
if ($tscJob) {
	try {
		if (Get-Job -Name "tsc-watch" -ErrorAction SilentlyContinue) {
			Stop-Job -Name "tsc-watch" -Force -ErrorAction SilentlyContinue
			Remove-Job -Name "tsc-watch" -Force -ErrorAction SilentlyContinue
			Write-Host "Stopped TypeScript watch job."
		}
	} catch {
		Write-Host "Unable to stop TypeScript watch job: $($_.Exception.Message)"
	}
}
