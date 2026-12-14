[CmdletBinding()]
param(
  [ValidateSet('domain', 'rstool', 'rstool-mcp', 'backend', 'frontend', 'e2e')]
  [string[]]$Packages = @('domain', 'rstool', 'rstool-mcp', 'backend', 'frontend'),
  [switch]$E2E
)

$ErrorActionPreference = 'Stop'

function Invoke-TestStep([string]$Command, [string[]]$Arguments) {
  Write-Host "Running $Command $Arguments"
  & $Command @Arguments
  if ($LASTEXITCODE -ne 0) {
    throw "$Command $Arguments failed with exit code $LASTEXITCODE"
  }
}

Push-Location (Resolve-Path "$PSScriptRoot/../..")
try {
  if ($E2E) { $Packages += 'e2e' }
  foreach ($package in 'domain', 'rstool', 'rstool-mcp', 'frontend') {
    if ($Packages -contains $package) {
      $filter = if ($package -eq 'frontend') { 'frontend' } else { "@rsconcept/$package" }
      Invoke-TestStep pnpm @('--filter', $filter, 'run', 'typecheck')
      Invoke-TestStep pnpm @('--filter', $filter, 'test')
    }
    if ($package -eq 'domain' -and ($Packages -match '^(rstool|rstool-mcp|frontend|e2e)$')) {
      Invoke-TestStep pnpm @('--filter', '@rsconcept/domain', 'run', 'build')
    }
    if ($package -eq 'rstool' -and $Packages -contains 'rstool-mcp') {
      Invoke-TestStep pnpm @('--filter', '@rsconcept/rstool', 'run', 'build')
    }
  }
  if ($Packages -contains 'backend') {
    Invoke-TestStep pnpm @('--filter', '@rsconcept/domain', 'run', 'build:model-types')
    Push-Location rsconcept/backend
    try {
      Invoke-TestStep uv @('run', 'python', 'manage.py', 'check')
      Invoke-TestStep uv @('run', 'python', 'manage.py', 'makemigrations', '--check', '--dry-run')
      Invoke-TestStep uv @('run', 'python', 'manage.py', 'test')
    } finally {
      Pop-Location
    }
  }
  if ($Packages -contains 'e2e') {
    if ($env:CI -and -not $env:PORTAL_TEST_SITE) {
      Invoke-TestStep pnpm @('--filter', 'frontend', 'run', 'build')
    }
    Invoke-TestStep pnpm @('--filter', 'frontend', 'run', 'test:e2e')
  }
  Write-Host "Passed: $($Packages -join ', ')"
} finally {
  Pop-Location
}
