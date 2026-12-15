# Dragon LARP для Android

Нативная WebView-обёртка, внутри которой лежит **вся игра**: папка `webapp/`
копируется в APK как `assets/www` и открывается с
`https://appassets.androidplatform.net/`. Бэкенда внутри APK нет, `/api/*` на
этом адресе отдаёт 404, поэтому приложение сразу запускается в автономном
режиме и работает без интернета. Онлайн-версия (сервер, бот, общий Crash)
открывается из меню «⋯» → «Адрес сервера». AndroidX и Gradle не нужны — APK
собирается штатными утилитами SDK.

## Сборка

Нужны JDK 17 и Android SDK (build-tools + platforms). Пути — через
`JAVA_HOME` и `ANDROID_HOME` (или `D:\Android\Sdk`).

```powershell
powershell -ExecutionPolicy Bypass -File .\dragon_casino\mobile\android\build.ps1
```

Что делает скрипт:

1. читает `WEBAPP_URL` из `dragon_casino\.env` и пишет его в
   `res\values\server_url.xml` (адрес онлайн-версии вшивается в APK);
2. `aapt2 compile` + `aapt2 link` — ресурсы и манифест;
3. `javac` + `jar` + `d8` — `classes.dex`;
4. кладёт `classes.dex` в APK;
5. упаковывает `webapp/` в `assets/www` скриптом `tools/apk_assets.py`
   (пути через `/`, без обратных слэшей — иначе AssetManager не находит файлы);
6. выравнивает `zipalign`, подписывает `apksigner` (v2/v3);
7. проверяет подпись и печатает `package`, `application-label`, SDK.

Готовый файл: `mobile/android/dist/DragonLARP-<версия>.apk`.
Параметры: `-VersionName 1.2 -VersionCode 3 -Out Name.apk`.

Сборка идёт во `%TEMP%\dragon-larp-android`: `aapt2` на Windows не открывает
каталоги, если в пути есть кириллица. Если `TEMP` указывает на путь с
не-ASCII символами, скрипт остановится с явной ошибкой — тогда задай
`$env:TEMP=C:\Temp`.

Ключ подписи: `mobile/android/keystore/dragonlarp.jks` (создаётся при первой
сборке, пароль `dragonlarp`, alias `dragonlarp`). Ключ в `.gitignore` и не
попадает в архив для хостинга. **Потеряешь ключ — обновление поверх
установленного приложения не встанет**, придётся удалять и ставить заново.

## Установка

```powershell
adb install -r .\dragon_casino\mobile\android\dist\DragonLARP-1.2.apk
```

Без adb: перекинуть APK на телефон, открыть, разрешить установку из
неизвестных источников. Приложение не в Google Play, подпись самодельная —
Play Protect может спросить подтверждение, это нормально.

## Оффлайн и онлайн

- При запуске приложение открывает встроенную игру. Баланс, инвентарь и
  история лежат в `localStorage` WebView (origin
  `https://appassets.androidplatform.net`) и не требуют сети.
- Меню «⋯» → «Адрес сервера» → `https://...` переключает на сервер: там
  работают вход по коду из бота, общий Crash и синхронизация. Вернуться —
  «Встроенная игра».
- Адрес хранится в `SharedPreferences` и переживает перезапуск. Значение по
  умолчанию — то, что было в `.env` на момент сборки.
- Локальный и серверный режимы не смешиваются: у каждого свой аккаунт.

## Вход в онлайн-версии

`initData` вне Telegram нет, поэтому приложение показывает экран «Вход в
Dragon LARP» с кодом: его нужно подтвердить кнопкой в боте
(`https://t.me/dragonlarp_bot?start=login_<КОД>`). После подтверждения
сессия сохраняется в хранилище WebView. Во встроенной игре вход не нужен.

## Отладка

Ошибки JavaScript пишутся в logcat:

```powershell
adb logcat -s DragonLARP
```

Строка `[DragonLARP] boot: offline` подтверждает, что страница загрузилась и
автономный движок включился. Если её нет — смотри `chromium` и проверь, что
`assets/www/index.html` на месте:

```powershell
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::OpenRead((Resolve-Path .\mobile\android\dist\DragonLARP-1.2.apk))
$zip.Entries | Where-Object { $_.FullName -like "assets/www/*" } | Select-Object -First 5
$zip.Dispose()
```
