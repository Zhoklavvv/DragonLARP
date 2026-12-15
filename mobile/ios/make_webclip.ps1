# Профиль Web Clip для iPhone: иконка сайта на домашнем экране, запуск без
# адресной строки. Ставится на устройство без Mac, Xcode и Apple ID.
#
#   powershell -ExecutionPolicy Bypass -File .\dragon_casino\mobile\ios\make_webclip.ps1
#   powershell ... -Url https://example.com -Out C:\Temp\MyClip.mobileconfig
#
# Адрес по умолчанию берётся из dragon_casino\.env (WEBAPP_URL).
param(
    [string]$Url = "",
    [string]$Out = "",
    [string]$Label = "Dragon LARP"
)

$ErrorActionPreference = "Stop"

$iosDir = $PSScriptRoot
$project = Split-Path -Parent (Split-Path -Parent $iosDir)
$envFile = Join-Path $project ".env"

if (-not $Url) {
    if (-not (Test-Path $envFile)) {
        throw "Не найден $envFile — укажи адрес через -Url https://..."
    }
    foreach ($line in Get-Content -LiteralPath $envFile -Encoding UTF8) {
        if ($line -match '^\s*WEBAPP_URL\s*=\s*(.+?)\s*$') {
            $Url = $Matches[1].Trim('"', "'")
        }
    }
}
if (-not $Url) { throw "Пустой адрес: задай -Url https://..." }
$Url = $Url.TrimEnd("/")
if ($Url -notmatch '^https?://[^\s/]+') {
    throw "Адрес должен начинаться с http:// или https:// и содержать домен: $Url"
}

if (-not $Out) {
    $Out = Join-Path $project "DragonLARP.mobileconfig"
}
$Out = [System.IO.Path]::GetFullPath($Out)
$outDir = Split-Path -Parent $Out
if (-not (Test-Path $outDir)) { New-Item -ItemType Directory -Force -Path $outDir | Out-Null }

$iconPath = Join-Path $project "webapp\icons\apple-touch-icon.png"
if (-not (Test-Path $iconPath)) {
    throw "Нет иконки $iconPath — сначала запусти tools\make_icons.ps1"
}
$iconB64 = [Convert]::ToBase64String([System.IO.File]::ReadAllBytes($iconPath))
$iconLines = for ($i = 0; $i -lt $iconB64.Length; $i += 76) {
    "                " + $iconB64.Substring($i, [Math]::Min(76, $iconB64.Length - $i))
}

function Escape-Xml([string]$value) {
    return $value.Replace("&", "&amp;").Replace("<", "&lt;").Replace(">", "&gt;")
}

$urlXml = Escape-Xml $Url
$labelXml = Escape-Xml $Label
$profileUuid = ([guid]::NewGuid().ToString()).ToUpper()
$clipUuid = ([guid]::NewGuid().ToString()).ToUpper()
$hostName = ([Uri]$Url).Host

$lines = @(
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
    '<plist version="1.0">',
    '<dict>',
    '    <key>PayloadContent</key>',
    '    <array>',
    '        <dict>',
    '            <key>FullScreen</key>',
    '            <true/>',
    '            <key>Icon</key>',
    '            <data>'
) + $iconLines + @(
    '            </data>',
    '            <key>IsRemovable</key>',
    '            <true/>',
    '            <key>Label</key>',
    "            <string>$labelXml</string>",
    '            <key>PayloadDescription</key>',
    "            <string>Ярлык на $labelXml (без адресной строки).</string>",
    '            <key>PayloadDisplayName</key>',
    "            <string>$labelXml</string>",
    '            <key>PayloadIdentifier</key>',
    "            <string>com.dragonlarp.webclip.$($clipUuid.Substring(0, 8))</string>",
    '            <key>PayloadType</key>',
    '            <string>com.apple.webClip.managed</string>',
    '            <key>PayloadUUID</key>',
    "            <string>$clipUuid</string>",
    '            <key>PayloadVersion</key>',
    '            <integer>1</integer>',
    '            <key>Precomposed</key>',
    '            <true/>',
    '            <key>URL</key>',
    "            <string>$urlXml</string>",
    '        </dict>',
    '    </array>',
    '    <key>PayloadDescription</key>',
    "    <string>Добавляет ярлык $labelXml ($hostName) на домашний экран iPhone.</string>",
    '    <key>PayloadDisplayName</key>',
    "    <string>$labelXml — ярлык на сайт</string>",
    '    <key>PayloadIdentifier</key>',
    "    <string>com.dragonlarp.profile.$($profileUuid.Substring(0, 8))</string>",
    '    <key>PayloadOrganization</key>',
    "    <string>$labelXml</string>",
    '    <key>PayloadRemovalDisallowed</key>',
    '    <false/>',
    '    <key>PayloadType</key>',
    '    <string>Configuration</string>',
    '    <key>PayloadUUID</key>',
    "    <string>$profileUuid</string>",
    '    <key>PayloadVersion</key>',
    '    <integer>1</integer>',
    '</dict>',
    '</plist>'
)

$xml = ($lines -join "`r`n") + "`r`n"
[System.IO.File]::WriteAllText($Out, $xml, (New-Object System.Text.UTF8Encoding($false)))

# Проверка, что XML разбирается: битый профиль iPhone просто не установит.
try {
    [xml]$check = $xml
    $root = $check.plist.dict
    if (-not $root) { throw "нет корневого dict" }
}
catch {
    throw "Сгенерированный профиль не разбирается как XML: $($_.Exception.Message)"
}

$sizeKb = [math]::Round((Get-Item $Out).Length / 1KB, 1)
Write-Host "Профиль: $Out ($sizeKb КБ)"
Write-Host "Адрес:   $Url"
Write-Host "Иконка:  $iconPath"
Write-Host ""
Write-Host "Установка: перекинь файл на iPhone (AirDrop, iCloud, почта) -> открой ->"
Write-Host "Настройки -> Профиль загружен -> Установить. Ярлык появится на домашнем экране."
