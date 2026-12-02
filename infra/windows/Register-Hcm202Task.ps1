[CmdletBinding(SupportsShouldProcess)]
param(
    [Parameter(Mandatory)]
    [ValidateSet('staging', 'production')]
    [string] $Environment,

    [Parameter(Mandatory)]
    [string] $EnvFile,

    [string] $RepoRoot = (Join-Path $PSScriptRoot '../..'),
    [string] $NodePath,
    [switch] $Start
)

$ErrorActionPreference = 'Stop'
if (-not $NodePath) {
    $NodePath = Get-Command node.exe -CommandType Application |
        Select-Object -First 1 -ExpandProperty Source
}
$root = (Resolve-Path -LiteralPath $RepoRoot).ProviderPath
$config = (Resolve-Path -LiteralPath $EnvFile).ProviderPath
$node = (Resolve-Path -LiteralPath $NodePath).ProviderPath
$taskName = "HCM202-$Environment"

foreach ($relativePath in 'apps/server/src/index.ts', 'apps/web/dist/index.html') {
    if (-not (Test-Path -LiteralPath (Join-Path $root $relativePath) -PathType Leaf)) {
        throw "Missing $relativePath. Run npm ci and npm run build in the release directory."
    }
}
if (-not (Test-Path -LiteralPath (Join-Path $root 'node_modules/pg/package.json') -PathType Leaf)) {
    throw 'Missing runtime dependencies. Run npm ci in the release directory.'
}

if (-not $PSCmdlet.ShouldProcess($taskName, "Register the Node.js task for $root")) {
    return
}

$existing = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
if ($existing.State -eq 'Running') {
    throw "Task $taskName is still running. Check that no class is playing and stop the task before changing releases."
}

$action = New-ScheduledTaskAction -Execute $node -WorkingDirectory $root -Argument (
    '--env-file="{0}" apps/server/src/index.ts' -f $config
)
$principal = New-ScheduledTaskPrincipal -UserId 'NT AUTHORITY\LOCAL SERVICE' -LogonType ServiceAccount
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew `
    -RestartCount 5 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero)
$trigger = New-ScheduledTaskTrigger -AtStartup
Register-ScheduledTask -TaskName $taskName -Action $action -Principal $principal `
    -Settings $settings -Trigger $trigger -Description "HCM202 $Environment behind Cloudflare Tunnel" -Force | Out-Null
if ($Start) {
    Start-ScheduledTask -TaskName $taskName
}
Write-Output $taskName
