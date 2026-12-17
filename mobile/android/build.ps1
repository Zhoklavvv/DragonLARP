# Сборка подписанного APK без Gradle: aapt2 + javac + d8 + zipalign + apksigner.
#
#   powershell -ExecutionPolicy Bypass -File .\dragon_casino\mobile\android\build.ps1
#
# Адрес сервера берётся из dragon_casino\.env (WEBAPP_URL) и вшивается в APK
# как @string/default_url. Поменялся домен — пересобери APK.
#
# Сборка идёт во временной папке с ASCII-путём: aapt2 на Windows не открывает
# каталоги, если в пути есть кириллица. Готовый APK кладётся в dist\.
#
# Требуется: JDK 17 (javac, keytool, jar), Android SDK (build-tools, platforms).
param(
    [string]$Out = "",
    [string]$VersionName = "1.12",
    [int]$VersionCode = 13
)

$ErrorActionPreference = "Stop"

$androidDir = $PSScriptRoot
$projectDir = Split-Path -Parent (Split-Path -Parent $androidDir)
$envFile = Join-Path $projectDir ".env"

if (-not (Test-Path $envFile)) {
    throw "Не найден $envFile — адрес сервера брать неоткуда"
}
$webappUrl = ""
foreach ($line in Get-Content -LiteralPath $envFile -Encoding UTF8) {
    if ($line -match '^\s*WEBAPP_URL\s*=\s*(.+?)\s*$') {
        $webappUrl = $Matches[1].Trim('"', "'").TrimEnd("/")
    }
}
if (-not $webappUrl) {
    throw "В .env нет WEBAPP_URL"
}
if ($webappUrl -notmatch '^https?://') {
    throw "WEBAPP_URL должен начинаться с http:// или https://: $webappUrl"
}

$sdk = $env:ANDROID_HOME
if (-not $sdk) { $sdk = $env:ANDROID_SDK_ROOT }
if (-not $sdk -or -not (Test-Path $sdk)) {
    $fallback = "D:\Android\Sdk"
    if (Test-Path $fallback) { $sdk = $fallback }
}
if (-not $sdk -or -not (Test-Path $sdk)) {
    throw "Не найден Android SDK: задай ANDROID_HOME"
}

$javaHome = $env:JAVA_HOME
if (-not $javaHome -or -not (Test-Path (Join-Path $javaHome "bin\javac.exe"))) {
    throw "Не найден JDK: задай JAVA_HOME на папку с bin\javac.exe"
}
$env:PATH = (Join-Path $javaHome "bin") + ";" + $env:PATH

$bt = Get-ChildItem (Join-Path $sdk "build-tools") -Directory |
    Where-Object {
        (Test-Path (Join-Path $_.FullName "aapt2.exe")) -and
        (Test-Path (Join-Path $_.FullName "apksigner.bat")) -and
        (Test-Path (Join-Path $_.FullName "zipalign.exe"))
    } |
    Sort-Object { [version]($_.Name) } -Descending |
    Select-Object -First 1
if (-not $bt) {
    throw "В build-tools нет aapt2/apksigner/zipalign"
}
$aapt2 = Join-Path $bt.FullName "aapt2.exe"
$aapt = Join-Path $bt.FullName "aapt.exe"
$zipalign = Join-Path $bt.FullName "zipalign.exe"
$apksigner = Join-Path $bt.FullName "apksigner.bat"
$d8 = Join-Path $bt.FullName "d8.bat"

$python = Join-Path $projectDir ".venv\Scripts\python.exe"
if (-not (Test-Path $python)) { $python = "python" }
$apkAssets = Join-Path $projectDir "tools\apk_assets.py"

$platform = Get-ChildItem (Join-Path $sdk "platforms") -Directory |
    Where-Object { Test-Path (Join-Path $_.FullName "android.jar") } |
    Sort-Object Name -Descending |
    Select-Object -First 1
if (-not $platform) {
    throw "Не найден platforms\android-*\android.jar"
}
$androidJar = Join-Path $platform.FullName "android.jar"

$work = Join-Path $env:TEMP "dragon-larp-android"
if (Test-Path $work) {
    Remove-Item $work -Recurse -Force
}
New-Item -ItemType Directory -Force -Path $work | Out-Null
Copy-Item (Join-Path $androidDir "AndroidManifest.xml") $work
Copy-Item (Join-Path $androidDir "res") (Join-Path $work "res") -Recurse
Copy-Item (Join-Path $androidDir "src") (Join-Path $work "src") -Recurse

# Игра целиком: webapp/ кладётся в APK как assets/www (шаг 5) и открывается
# через https://appassets.androidplatform.net (см. MainActivity.serveAsset).
$webappDir = Join-Path $projectDir "webapp"
if (-not (Test-Path $webappDir)) {
    throw "Не найден webapp: $webappDir"
}
$webappMb = [math]::Round((Get-ChildItem $webappDir -Recurse -File | Measure-Object Length -Sum).Sum / 1MB, 2)

if ($work -match '[^\x00-\x7F]') {
    throw "Временная папка содержит не-ASCII символы ($work): aapt2 не соберёт проект. Задай TEMP с ASCII-путём."
}

Write-Host "SDK:      $sdk"
Write-Host "Build:    $($bt.Name)"
Write-Host "Platform: $($platform.Name)"
Write-Host "JDK:      $javaHome"
Write-Host "Server:   $webappUrl (онлайн-режим)"
Write-Host "Game:     $webappMb МБ в assets/www"
Write-Host "Work:     $work"

Push-Location $work
try {
    # --- 1. Ресурсы -----------------------------------------------------------
    $escapedUrl = $webappUrl.Replace("&", "&amp;").Replace("<", "&lt;").Replace(">", "&gt;")
    $serverXml = @"
<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="default_url" translatable="false">$escapedUrl</string>
</resources>
"@
    [System.IO.File]::WriteAllText((Join-Path $work "res\values\server_url.xml"), $serverXml, (New-Object System.Text.UTF8Encoding($false)))

    & $aapt2 compile --dir res -o res.zip
    if ($LASTEXITCODE -ne 0) { throw "aapt2 compile упал с кодом $LASTEXITCODE" }

    # --- 2. Манифест + ресурсы ------------------------------------------------
    & $aapt2 link -o base-unsigned.apk -I $androidJar --manifest AndroidManifest.xml `
        -R res.zip --java gen --auto-add-overlay `
        --min-sdk-version 24 --target-sdk-version 34 `
        --version-code $VersionCode --version-name $VersionName
    if ($LASTEXITCODE -ne 0) { throw "aapt2 link упал с кодом $LASTEXITCODE" }

    # --- 3. Java --------------------------------------------------------------
    $sources = @()
    $sources += (Get-ChildItem "src" -Recurse -Filter *.java).FullName
    if (Test-Path "gen") {
        $sources += (Get-ChildItem "gen" -Recurse -Filter *.java).FullName
    }
    & "$javaHome\bin\javac.exe" -encoding UTF-8 -source 8 -target 8 -nowarn `
        -classpath $androidJar -d classes @sources
    if ($LASTEXITCODE -ne 0) { throw "javac упал с кодом $LASTEXITCODE" }

    # --- 4. DEX ---------------------------------------------------------------
    & "$javaHome\bin\jar.exe" cf classes.jar -C classes .
    if ($LASTEXITCODE -ne 0) { throw "jar упал с кодом $LASTEXITCODE" }

    New-Item -ItemType Directory -Force -Path dex | Out-Null
    & $d8 --release --min-api 24 --lib $androidJar --output dex classes.jar
    if ($LASTEXITCODE -ne 0) { throw "d8 упал с кодом $LASTEXITCODE" }

    # --- 5. classes.dex и игра внутрь APK ------------------------------------
    if (-not (Test-Path "dex\classes.dex")) { throw "d8 не создал classes.dex" }

    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zip = [System.IO.Compression.ZipFile]::Open((Join-Path $work "base-unsigned.apk"), "Update")
    try {
        [void][System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
            $zip, (Join-Path $work "dex\classes.dex"), "classes.dex",
            [System.IO.Compression.CompressionLevel]::Optimal)
    }
    finally {
        $zip.Dispose()
    }

    # aapt2 -A на Windows пишет в zip обратные слэши, и AssetManager не видит
    # такие файлы. Ассеты добавляет отдельный скрипт с нормальными путями.
    & $python $apkAssets (Join-Path $work "base-unsigned.apk") $webappDir
    if ($LASTEXITCODE -ne 0) { throw "упаковка webapp в APK упала с кодом $LASTEXITCODE" }

    # --- 6. zipalign ----------------------------------------------------------
    & $zipalign -f -p 4 base-unsigned.apk aligned.apk
    if ($LASTEXITCODE -ne 0) { throw "zipalign упал с кодом $LASTEXITCODE" }

    # --- 7. Подпись -----------------------------------------------------------
    $keystoreProject = Join-Path $androidDir "keystore\dragonlarp.jks"
    $keystore = Join-Path $work "dragonlarp.jks"
    $storePass = "dragonlarp"
    $keyAlias = "dragonlarp"

    if (Test-Path $keystoreProject) {
        Copy-Item $keystoreProject $keystore
    }
    else {
        Write-Host "Создаю ключ подписи: $keystoreProject"
        & "$javaHome\bin\keytool.exe" -genkeypair -v `
            -keystore $keystore -storetype PKCS12 -storepass $storePass -keypass $storePass `
            -alias $keyAlias -keyalg RSA -keysize 2048 -validity 10000 `
            -dname "CN=Dragon LARP, O=Dragon LARP, C=RU"
        if ($LASTEXITCODE -ne 0) { throw "keytool упал с кодом $LASTEXITCODE" }
        $keystoreDir = Split-Path -Parent $keystoreProject
        New-Item -ItemType Directory -Force -Path $keystoreDir | Out-Null
        Copy-Item $keystore $keystoreProject
    }

    $apkName = if ($Out) { $Out } else { "DragonLARP-$VersionName.apk" }
    & $apksigner sign --ks $keystore --ks-key-alias $keyAlias `
        --ks-pass "pass:$storePass" --key-pass "pass:$storePass" `
        --min-sdk-version 24 --out $apkName aligned.apk
    if ($LASTEXITCODE -ne 0) { throw "apksigner sign упал с кодом $LASTEXITCODE" }

    & $apksigner verify --print-certs $apkName | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "apksigner verify не подтвердил подпись" }

    $dist = Join-Path $androidDir "dist"
    New-Item -ItemType Directory -Force -Path $dist | Out-Null
    $apkPath = Join-Path $dist $apkName
    Copy-Item (Join-Path $work $apkName) $apkPath -Force

    $sizeMb = [math]::Round((Get-Item $apkPath).Length / 1MB, 2)
    Write-Host ""
    Write-Host "APK: $apkPath ($sizeMb МБ)"
    if (Test-Path $aapt) {
        & $aapt dump badging (Join-Path $work $apkName) |
            Select-String -Pattern "^package|^application-label|^sdkVersion|^targetSdkVersion|launchable-activity" |
            ForEach-Object { Write-Host "  $_" }
    }
    Write-Host "Установка: adb install -r `"$apkPath`""
}
finally {
    Pop-Location
}
