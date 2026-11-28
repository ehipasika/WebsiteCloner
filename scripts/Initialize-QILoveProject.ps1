# Run this script in a local PowerShell session.
# Copies only QI'S LOVE project documents; keeps the original files.
$ErrorActionPreference = 'Stop'

$qiSourceRoot = [System.IO.Path]::GetFullPath('D:\Project\WebAIAvatar')
$qiTargetRoot = [System.IO.Path]::GetFullPath('D:\Project\QILoveMiniProgram')
$qiExpectedTarget = 'D:\Project\QILoveMiniProgram'

if ($qiTargetRoot.TrimEnd('\') -cne $qiExpectedTarget) {
  throw 'Unexpected destination. No files were copied.'
}

$qiSourceDocs = Join-Path $qiSourceRoot 'docs\product'
$qiTargetDocs = Join-Path $qiTargetRoot 'docs\product'
$qiLatestName = 'QI_LOVE_WeChat_MVP_PRD_v1.1.md'
$qiLatestSource = Join-Path $qiSourceDocs $qiLatestName

if (-not (Test-Path -LiteralPath $qiLatestSource -PathType Leaf)) {
  throw "The latest product document was not found: $qiLatestSource"
}
if ((Test-Path -LiteralPath $qiTargetRoot) -and
    -not (Test-Path -LiteralPath $qiTargetRoot -PathType Container)) {
  throw 'The destination exists but is not a directory.'
}

$qiNames = @('QI_LOVE_WeChat_MVP_PRD_v1.0.md', $qiLatestName)
# Check every destination before copying; preserve any differing existing file.
foreach ($qiName in $qiNames) {
  $qiSourceFile = Join-Path $qiSourceDocs $qiName
  $qiTargetFile = Join-Path $qiTargetDocs $qiName
  if (-not (Test-Path -LiteralPath $qiSourceFile -PathType Leaf)) { continue }
  if (Test-Path -LiteralPath $qiTargetFile) {
    if (-not (Test-Path -LiteralPath $qiTargetFile -PathType Leaf)) {
      throw "Destination is not a regular file: $qiTargetFile"
    }
    if ((Get-FileHash -LiteralPath $qiSourceFile -Algorithm SHA256).Hash -ne
        (Get-FileHash -LiteralPath $qiTargetFile -Algorithm SHA256).Hash) {
      throw "A different destination file exists; it was left unchanged: $qiTargetFile"
    }
  }
}

$qiUtf8 = New-Object System.Text.UTF8Encoding($false)
$qiReadme = @(
  "# QI'S LOVE WeChat Mini Program"
  ''
  'Project root: D:\Project\QILoveMiniProgram'
  ''
  'Scope: native WeChat customer app and merchant admin using CloudBase.'
  'Current stage: product documentation only; application code is not created yet.'
  ''
  '## Product documents'
  ''
  '- Latest PRD: docs/product/QI_LOVE_WeChat_MVP_PRD_v1.1.md'
  '- Merchant admin: 30 pages and operation interfaces.'
  '- Acceptance: 50 customer and merchant test cases.'
  '- Visual direction: selected first concept, champagne gold.'
  '- Logo: reuse the original SVG; the reference PNG is not the SVG source.'
  ''
  '## Future work'
  ''
  'Keep all jewelry project documents, assets, code and tests in this project root.'
  'Do not import the unrelated WebAIAvatar website into this project.'
  'Commission, customization pricing and withdrawal settings need confirmation.'
) -join [System.Environment]::NewLine
$qiAgentRules = @(
  "# QI'S LOVE project instructions"
  ''
  'The user selected D:\Project\QILoveMiniProgram as the independent project root.'
  'Keep future jewelry project documents, design assets, code and tests here.'
  'Check the working directory before making changes.'
  'If this root is inaccessible, report the limitation instead of writing new'
  'jewelry project code into D:\Project\WebAIAvatar.'
  ''
  'Use docs/product/QI_LOVE_WeChat_MVP_PRD_v1.1.md as the current requirements.'
  'Use a native WeChat mini program and CloudBase. The merchant admin is MVP scope.'
  'Only product documents exist; do not claim an implemented or deployed app.'
  'Use the selected first champagne-gold concept and the original brand SVG logo.'
  'Keep proposed business settings distinct from user-approved decisions.'
) -join [System.Environment]::NewLine

New-Item -ItemType Directory -Path $qiTargetDocs -Force | Out-Null

foreach ($qiName in $qiNames) {
  $qiSourceFile = Join-Path $qiSourceDocs $qiName
  $qiTargetFile = Join-Path $qiTargetDocs $qiName
  if (-not (Test-Path -LiteralPath $qiSourceFile -PathType Leaf)) { continue }
  if (-not (Test-Path -LiteralPath $qiTargetFile)) {
    Copy-Item -LiteralPath $qiSourceFile -Destination $qiTargetFile
  }
  if ((Get-FileHash -LiteralPath $qiSourceFile -Algorithm SHA256).Hash -ne
      (Get-FileHash -LiteralPath $qiTargetFile -Algorithm SHA256).Hash) {
    throw "Copied file did not pass verification: $qiTargetFile"
  }
}

$qiReadmePath = Join-Path $qiTargetRoot 'README.md'
$qiAgentPath = Join-Path $qiTargetRoot 'AGENTS.md'
if (-not (Test-Path -LiteralPath $qiReadmePath)) {
  [System.IO.File]::WriteAllText($qiReadmePath, $qiReadme, $qiUtf8)
}
if (-not (Test-Path -LiteralPath $qiAgentPath)) {
  [System.IO.File]::WriteAllText($qiAgentPath, $qiAgentRules, $qiUtf8)
}

Set-Location -LiteralPath $qiTargetRoot
Write-Host "QI'S LOVE project files are ready in: $qiTargetRoot"
Write-Host "Latest document: $(Join-Path $qiTargetDocs $qiLatestName)"
Write-Host 'Original files were kept. Open the destination as your Work workspace.'

