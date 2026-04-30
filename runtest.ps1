param(
	[switch]$Playwright
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

function Invoke-Step {
	param(
		[Parameter(Mandatory = $true)]
		[string]$Name,

		[Parameter(Mandatory = $true)]
		[scriptblock]$Action
	)

	Write-Host "==> $Name"
	& $Action
	$exitCode = if ($null -ne $LASTEXITCODE) { [int]$LASTEXITCODE } else { 0 }
	if ($exitCode -ne 0) {
		throw "Step failed: $Name (exit code $exitCode)"
	}
}

Invoke-Step -Name "Lint" -Action { npm run lint }
Invoke-Step -Name "Unit tests" -Action { npm run test }

if (Test-Path "./tsconfig.json") {
	Invoke-Step -Name "TypeScript check" -Action { npx tsc --noEmit }
} else {
	Write-Host "==> TypeScript check skipped (no tsconfig.json found)"
}

if ($Playwright) {
	Invoke-Step -Name "Playwright e2e tests" -Action { npm run test:e2e }
}