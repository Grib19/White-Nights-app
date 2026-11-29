# Размер базы D1: берём из Cloudflare API через локальный wrangler и кладём в app_settings.
# Запуск: powershell -ExecutionPolicy Bypass -File tools\measure-d1.ps1
$ErrorActionPreference = "Continue"
$root = Split-Path -Parent $PSScriptRoot
$api = Join-Path $root "api"
$node = "C:\Users\gribd\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe"
$wrangler = Join-Path $api "node_modules\wrangler\bin\wrangler.js"
$account = "2496e41034b7d12b20520d9b43eb46c0"
$db = "f000faa3-a52f-4c2d-a60b-edd5752c61e6"

Push-Location $api
try {
  # whoami обновляет токен wrangler, если он истёк
  & $node $wrangler whoami *> $null

  $cfgPath = "$env:APPDATA\xdg.config\.wrangler\config\default.toml"
  $cfg = Get-Content -LiteralPath $cfgPath -Raw
  $token = ([regex]::Match($cfg, 'oauth_token\s*=\s*"([^"]+)"')).Groups[1].Value
  if (-not $token) { throw "Не найден токен wrangler" }

  $res = Invoke-RestMethod -Uri "https://api.cloudflare.com/client/v4/accounts/$account/d1/database/$db" -Headers @{ Authorization = "Bearer $token" } -TimeoutSec 30
  $size = [int64]$res.result.file_size
  $now = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ss.fffZ")

  $sql = "INSERT INTO app_settings (key, value) VALUES ('d1_size', '$size'), ('d1_measured_at', '$now') ON CONFLICT(key) DO UPDATE SET value = excluded.value;"
  & $node $wrangler d1 execute white-nights-db --remote --command $sql *> $null
  Write-Output ("D1: " + $size + " байт, замер " + $now)
} finally {
  Pop-Location
}
