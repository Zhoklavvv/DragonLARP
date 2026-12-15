# Собирает архив для загрузки на Serv00, исключая .env, .venv, базу и кэш.
# Запуск из любого места:
#   powershell -ExecutionPolicy Bypass -File .\dragon_casino\deploy\serv00\pack.ps1
param(
    [string]$Out = "dragon_casino-serv00.tar.gz"
)

$ErrorActionPreference = "Stop"
$project = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$parent = Split-Path -Parent $project
$name = Split-Path -Leaf $project
$outPath = Join-Path $parent $Out

Push-Location $parent
try {
    if (Test-Path $outPath) {
        Remove-Item $outPath -Force
    }

    # На сервере не нужны ни база, ни мобильные артефакты: APK собирается
    # локально, а ключ подписи и подавно не должен уезжать на хостинг.
    $excludes = @(
        "--exclude=$name/.venv",
        "--exclude=$name/.env",
        "--exclude=$name/data",
        "--exclude=$name/logs",
        "--exclude=$name/backups",
        "--exclude=$name/mobile/android/build",
        "--exclude=$name/mobile/android/dist",
        "--exclude=$name/mobile/android/keystore",
        "--exclude=$name/mobile/ios/build",
        "--exclude=*.apk",
        "--exclude=*.jks",
        "--exclude=*.keystore",
        "--exclude=*/__pycache__",
        "--exclude=*.pyc"
    )

    & tar @excludes -czf $outPath $name
    if ($LASTEXITCODE -ne 0) {
        throw "tar завершился с кодом $LASTEXITCODE"
    }

    $listing = & tar -tzf $outPath
    if ($LASTEXITCODE -ne 0) {
        throw "не удалось прочитать архив"
    }
    $bad = $listing | Where-Object {
        $_ -eq "$name/.env" -or
        $_ -like "$name/.venv/*" -or
        $_ -like "$name/data*" -or
        $_ -like "$name/mobile/android/dist/*" -or
        $_ -like "$name/mobile/android/keystore/*" -or
        $_ -like "*.apk" -or
        $_ -like "*.jks" -or
        $_ -like "*__pycache__*" -or
        $_ -like "*.pyc"
    }
    if ($bad) {
        Remove-Item $outPath -Force
        throw "В архив попали запрещённые файлы: $($bad -join ', ')"
    }

    $sizeMb = [math]::Round((Get-Item $outPath).Length / 1MB, 2)
    Write-Host "Архив: $outPath ($sizeMb МБ)"
    Write-Host "Дальше: scp `"$outPath`" LOGIN@sN.serv00.com:~/"
}
finally {
    Pop-Location
}
