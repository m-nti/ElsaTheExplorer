# Verify credential-file hygiene on Windows without reading or printing the password.
# The POSIX "mode 600" check is meaningless on NTFS; the security boundary is the ACL.
param([string]$Path = (Join-Path $env:USERPROFILE '.netrc'))

$ErrorActionPreference = 'Stop'
$netrc = $Path

if (-not (Test-Path -LiteralPath $netrc)) {
  Write-Error "missing: $netrc`ncopy $env:USERPROFILE\.config\elsa\ionos\netrc.example to $netrc and fill it locally"
  exit 1
}

# Windows PowerShell 5.1 loads Microsoft.PowerShell.Security lazily for Get-Acl.
# A parent PowerShell 7 (CI's default Windows runner shell, and any pwsh session)
# exports a PSModulePath that lists PowerShell/7/Modules first; 5.1 then resolves
# the Core build of the module, cannot load it, and Get-Acl dies with
# CouldNotAutoloadMatchingModule — the job in PR #110 run 47639248825. Pin this
# engine's own module root first, import explicitly so a module problem fails at
# this line, and fall back to the .NET ACL API, which needs no module at all.
if ($PSVersionTable.PSEdition -eq 'Desktop') {
  $ownModules = Join-Path $PSHOME 'Modules'
  $inherited = @($env:PSModulePath -split ';' | Where-Object { $_ -and $_ -ne $ownModules })
  $env:PSModulePath = (@($ownModules) + $inherited) -join ';'
}

try {
  Import-Module Microsoft.PowerShell.Security -ErrorAction Stop
  $acl = Get-Acl -LiteralPath $netrc
}
catch {
  # Desktop only: the .NET Framework API returns the same FileSecurity object.
  if ($PSVersionTable.PSEdition -ne 'Desktop') { throw }
  $acl = (New-Object System.IO.FileInfo -ArgumentList $netrc).GetAccessControl()
}
$currentSid = ([Security.Principal.WindowsIdentity]::GetCurrent()).User.Value
$allowed = @($currentSid, 'S-1-5-18', 'S-1-5-32-544')  # me, SYSTEM, Administrators

$bad = @()
foreach ($ace in $acl.Access) {
  if ($ace.AccessControlType -ne 'Allow') { continue }
  $sid = $null
  try { $sid = $ace.IdentityReference.Translate([Security.Principal.SecurityIdentifier]).Value } catch { $sid = $ace.IdentityReference.Value }
  if ($allowed -notcontains $sid) { $bad += "$($ace.IdentityReference) $($ace.FileSystemRights)" }
}

if ($bad.Count -gt 0) {
  Write-Error ("unsafe ACL on {0}:`n  {1}`nrestrict with: icacls `"{0}`" /inheritance:r /grant:r `"${env:USERNAME}:(F)`" /grant:r `"*S-1-5-18:(F)`" /grant:r `"*S-1-5-32-544:(F)`"" -f $netrc, ($bad -join "`n  "))
  exit 1
}

Write-Output "credential file present with restricted NTFS ACL"
