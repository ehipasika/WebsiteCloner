param(
  [switch]$Force,
  [switch]$SkipGit,
  [switch]$SkipDeploy
)

$ErrorActionPreference = "Stop"

$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
Set-Location $RepoRoot

Write-Host "=== ehipasika.xyz Notion One-Click Publisher ===" -ForegroundColor Cyan

# 1. Auto-configure proxy from Windows Internet Settings if not already set
if (-not $env:HTTPS_PROXY) {
  try {
    $inet = Get-ItemProperty "HKCU:\Software\Microsoft\Windows\CurrentVersion\Internet Settings" -ErrorAction SilentlyContinue
    if ($inet.ProxyEnable -eq 1 -and $inet.ProxyServer) {
      $proxyUrl = if ($inet.ProxyServer -match "^https?://") { $inet.ProxyServer } else { "http://$($inet.ProxyServer)" }
      $env:HTTPS_PROXY = $proxyUrl
      $env:HTTP_PROXY = $proxyUrl
      $env:NODE_USE_ENV_PROXY = "1"
      Write-Host "[proxy] Using Windows system proxy: $proxyUrl" -ForegroundColor DarkGray
    }
  } catch {
    # Ignore proxy lookup errors
  }
}

# 2. Run incremental (or forced full) Notion sync
Write-Host "`n[1/4] Syncing published posts from Notion..." -ForegroundColor Yellow
if ($Force) {
  npm run sync:notion -- --force
} else {
  npm run sync:notion
}
if ($LASTEXITCODE -ne 0) {
  throw "npm run sync:notion failed with exit code $LASTEXITCODE"
}

# 3. Check for content changes
$changed = git status --porcelain content/notion public/notion-assets
if (-not $changed -and -not $Force) {
  Write-Host "`nNo new or updated Notion articles detected. Everything is already up to date!" -ForegroundColor Green
  exit 0
}

# 4. Commit and push to GitHub
if (-not $SkipGit) {
  Write-Host "`n[2/4] Committing and pushing changes to GitHub..." -ForegroundColor Yellow
  git add content/notion public/notion-assets
  $staged = git diff --cached --name-only
  if ($staged) {
    $timestamp = Get-Date -Format "yyyy-MM-dd HH:mm"
    git commit -m "chore(blog): sync notion posts ($timestamp)"
    if ($LASTEXITCODE -ne 0) { throw "git commit failed" }
    git push origin notion_blog_publisher
    if ($LASTEXITCODE -ne 0) { throw "git push failed" }
  } else {
    Write-Host "No git changes to commit." -ForegroundColor DarkGray
  }
} else {
  Write-Host "`n[2/4] Skipping GitHub commit/push (-SkipGit)." -ForegroundColor DarkGray
}

# 5. Deploy updated content/notion & public/notion-assets to GCP hk-web-1
if (-not $SkipDeploy) {
  Write-Host "`n[3/4] Packaging and uploading content to hk-web-1..." -ForegroundColor Yellow
  $tmpTar = Join-Path $env:TEMP "notion-content-update.tar.gz"
  if (Test-Path $tmpTar) { Remove-Item -Force $tmpTar }

  tar -czf $tmpTar content/notion public/notion-assets
  if ($LASTEXITCODE -ne 0) { throw "tar packaging failed" }

  try {
    gcloud compute scp --quiet --project=project-8568a006-191a-4f11-99f --zone=asia-east2-a $tmpTar hk-web-1:/tmp/notion-content-update.tar.gz
    if ($LASTEXITCODE -ne 0) { throw "gcloud compute scp failed" }

    Write-Host "`n[4/4] Extracting on server and restarting ehipasika.service..." -ForegroundColor Yellow
    $remoteCmd = "set -e; sudo rm -rf /opt/ehipasika/content/notion /opt/ehipasika/public/notion-assets /opt/ehipasika/.next/standalone/content/notion /opt/ehipasika/.next/standalone/public/notion-assets; sudo tar --no-same-owner -xzf /tmp/notion-content-update.tar.gz -C /opt/ehipasika; sudo tar --no-same-owner -xzf /tmp/notion-content-update.tar.gz -C /opt/ehipasika/.next/standalone; rm -f /tmp/notion-content-update.tar.gz; sudo chown -R www-data:www-data /opt/ehipasika/content /opt/ehipasika/public/notion-assets /opt/ehipasika/.next/standalone/content /opt/ehipasika/.next/standalone/public/notion-assets; sudo systemctl restart ehipasika.service; sleep 2; systemctl is-active ehipasika.service"
    gcloud compute ssh hk-web-1 --project=project-8568a006-191a-4f11-99f --zone=asia-east2-a --quiet --command=$remoteCmd
    if ($LASTEXITCODE -ne 0) { throw "Remote deploy command failed" }

    $verify = Invoke-RestMethod -Uri "https://ehipasika.xyz/api/notes" -TimeoutSec 15
    Write-Host "`nDone! https://ehipasika.xyz/ is live with $($verify.notes.Count) posts (syncedAt: $($verify.syncedAt))." -ForegroundColor Green
  } finally {
    if (Test-Path $tmpTar) { Remove-Item -Force $tmpTar }
  }
} else {
  Write-Host "`n[3/4] Skipping server deployment (-SkipDeploy)." -ForegroundColor DarkGray
}
