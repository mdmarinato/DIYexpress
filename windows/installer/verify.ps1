# Disposable Windows runners only. Do not install test fixtures into user profiles.
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:DIYEXPRESS_RUNNER -ne 'github-hosted') {
    throw 'Requires a clean GitHub-hosted Windows runner'
}
$dist = (Resolve-Path "$PSScriptRoot\..\..\dist").Path
$setup = "$dist\DIYexpress-4.0.2-R6-Setup-x64.exe"
$portable = "$dist\DIYexpress-4.0.2-R6-Portable-x64.exe"
$expected = (Get-FileHash $portable).Hash
$install = "$env:LOCALAPPDATA\Programs\DIYexpress"
$app = "$install\DIYexpress.exe"
$store = "$env:LOCALAPPDATA\DIYexpress\Quote workspace\src"
$key = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\DIYexpress.Windows_is1'
$startup = [Environment]::GetFolderPath('Startup') + '\DIYexpress.lnk'
$desktop = [Environment]::GetFolderPath('DesktopDirectory') + '\DIYexpress.lnk'
$program = [Environment]::GetFolderPath('Programs') + '\DIYexpress.lnk'
$shell = New-Object -ComObject WScript.Shell
function Assert-Absent($paths) {
    foreach ($item in $paths) { if (Test-Path -LiteralPath $item) { throw "Unexpected $item" } }
}
Assert-Absent @($install, $store, $key, $startup, $desktop, $program)
$compiler = Join-Path ([Environment]::GetFolderPath('ProgramFilesX86')) 'Inno Setup 6\ISCC.exe'
if (!(Test-Path $compiler)) { $compiler = (Get-Command ISCC.exe).Source }
& $compiler /Qp "$PSScriptRoot\DIYexpress.iss"
if ($LASTEXITCODE -ne 0) { throw 'Setup compilation failed' }
function Invoke-Installer($file, $extra = @()) {
    $options = @('/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART','/SP-') + $extra
    $proc = Start-Process -FilePath $file -ArgumentList $options -Wait -PassThru
    if ($proc.ExitCode -ne 0) { throw "Installer exit code $($proc.ExitCode)" }
    if (Get-Process -Name DIYexpress -ErrorAction SilentlyContinue) { throw 'Unexpected auto-launch' }
}
function Assert-Data {
    foreach ($file in @('progress.json','app-state.json')) {
        if ([IO.File]::ReadAllText("$store\$file") -cne '{"preserve":true}') { throw 'Lost quote data' }
    }
}
function Assert-Installation([bool]$automatic) {
    Assert-Data
    if ((Get-FileHash $app).Hash -ne $expected) { throw 'Installed bytes differ from portable' }
    if ((Get-ItemProperty $key).DisplayVersion -ne '4.0.2.6') { throw 'Registration failed' }
    if ((Test-Path $startup) -ne $automatic) { throw 'Wrong sign-in setting' }
    $links = @($desktop,$program)
    if ($automatic) { $links += $startup }
    foreach ($link in $links) {
        if ($shell.CreateShortcut($link).TargetPath -ne $app) { throw "Wrong shortcut $link" }
    }
}
New-Item -ItemType Directory -Path $store | Out-Null
foreach ($file in @('progress.json','app-state.json')) {
    [IO.File]::WriteAllText("$store\$file",'{"preserve":true}')
}
Invoke-Installer $setup @('/LANG=brazilianportuguese')
Assert-Installation $false
if ((Start-Process $app -ArgumentList '--self-test' -Wait -PassThru).ExitCode -ne 0) {
    throw 'Installed offline pairing and quote test failed'
}
Write-Host 'PASS installed launcher, desktop and Start menu, default startup off'
# Model a prior payload and unrelated file in this isolated profile.
[IO.File]::WriteAllText($app,'prior fixture')
[IO.File]::WriteAllText("$install\keep.txt",'unmanaged')
Invoke-Installer $setup @('/LANG=spanish','/TASKS=startup')
Assert-Installation $true
Invoke-Installer $setup
Assert-Installation $false
Write-Host 'PASS payload upgrade and startup opt-in followed by default opt-out'
Invoke-Installer $setup @('/TASKS=startup')
Assert-Installation $true
$uninstaller = (Get-ItemProperty $key).UninstallString.Trim('"')
if ($uninstaller -ne "$install\unins000.exe") { throw 'Unexpected uninstall path' }
Invoke-Installer $uninstaller
Assert-Absent @($key, $app, $desktop, $program, $startup)
Assert-Data
if ([IO.File]::ReadAllText("$install\keep.txt") -ne 'unmanaged') { throw 'Lost unmanaged file' }
Write-Host 'PASS uninstall removes owned shortcuts and preserves workspace and unrelated files'
$hash = (Get-FileHash $setup).Hash.ToLowerInvariant()
"$hash  $(Split-Path $setup -Leaf)" | Set-Content "$dist\Setup-R6-SHA256.txt" -Encoding ascii
