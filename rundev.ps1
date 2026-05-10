
Write-Host "Starting TypeScript watch in background..."
$tscProc = Start-Process -FilePath $env:ComSpec -ArgumentList '/c','npm run build:watch' -WindowStyle Minimized -PassThru

Write-Host "Starting Electron (initial build will run first)..."
npm run start

# When Electron exits, attempt to stop the background TypeScript watch process
if ($tscProc -and -not $tscProc.HasExited) {
	try {
		Stop-Process -Id $tscProc.Id -Force -ErrorAction SilentlyContinue
		Write-Host "Stopped TypeScript watch (process id: $($tscProc.Id))."
	} catch {
		Write-Host "Unable to stop TypeScript watch process: $($_.Exception.Message)"
	}
}
