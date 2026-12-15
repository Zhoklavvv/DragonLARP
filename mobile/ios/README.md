# Dragon LARP на iPhone

Честно о главном: **собрать `.ipa` на Windows нельзя.** Компилятор Swift для
iOS и SDK приходят только с Xcode, а Xcode существует только на macOS.
AltStore тоже не собирает приложение — он лишь подписывает и ставит готовый
`.ipa`. Поэтому путей четыре: два работают сразу, третий собирает `.ipa`
в облаке без своего Mac, четвёртый — «по-настоящему» на Mac.

Игра в iOS-проекте **встроена целиком**: `project.yml` копирует `webapp/` в
ресурсы бандла, страница открывается по схеме `dragonlarp://app/index.html`
через `WKURLSchemeHandler`. Интернет для игры не нужен, баланс хранится в
`UserDefaults`. Онлайн-версия (сервер, бот, общий Crash) открывается из меню
«⋯» и требует HTTPS-адрес.

## 1. Сейчас, без Mac и без подписи — PWA

Сайт уже устанавливается как приложение:

1. Открой в Safari адрес игры (HTTPS).
2. Кнопка «Поделиться» → **«На экран «Домой»**.
3. Запускай с иконки: откроется без адресной строки, в полный экран.

Иконка и название берутся из `webapp/manifest.webmanifest` и
`webapp/icons/apple-touch-icon.png`. Вход выполняется по коду из бота
(экран «Вход в Dragon LARP»), Telegram для запуска не нужен.

## 2. Profile Web Clips — иконка на домашнем экране одним файлом

В этой папке лежит `DragonLARP.mobileconfig` — профиль, который создаёт
ярлык сайта на домашнем экране с иконкой и полноэкранным режимом.
`DragonLARP.mobileconfig` указывает на `https://dragonlarp.serv00.net`
(постоянный адрес), `DragonLARP-tunnel.mobileconfig` — на текущий
cloudflare-туннель, он живёт только пока запущен `cloudflared`.

Пересобрать под другой домен:

```powershell
powershell -ExecutionPolicy Bypass -File .\dragon_casino\mobile\ios\make_webclip.ps1 `
    -Url https://your-domain.example -Out .\DragonLARP.mobileconfig
```

Установка на iPhone: перекинь файл (AirDrop, iCloud Drive, почта) → открой →
«Разрешить» → **Настройки → Профиль загружен → Установить**. Профиль без
подписи Apple, iOS покажет предупреждение — это нормально для своего ярлыка.
Удаляется там же: Настройки → Основные → VPN и управление устройством.

## 3. `.ipa` без своего Mac — GitHub Actions + AltStore

В проекте есть готовый workflow `.github/workflows/ios-ipa.yml`: он собирает
`.ipa` на бесплатном macOS-раннере GitHub (macos-26, Xcode 26.6, SDK iOS 26.5)
и подписывает бандл ad-hoc — финальную подпись под AltStore всё равно ставит
AltServer/Sideloadly.

1. Залей проект в **публичный** репозиторий GitHub (для публичных репозиториев
   macOS-минуты бесплатны; для приватных — 2000 минут в месяц).
2. Actions → **iOS IPA (unsigned)** → **Run workflow**. Workflow сам проверит,
   что игра попала в бандл (`DragonLARP.app/webapp/index.html`).
3. Дождись зелёной галочки, скачай артефакт `DragonLARP-unsigned-ipa`,
   внутри `DragonLARP-unsigned.ipa` (ad-hoc подпись, версия 1.4 / build 5).
4. На Windows поставь **AltServer** (altstore.io) и **Sideloadly** или сам
   AltStore; подключи iPhone, войди в Apple ID.
5. AltStore: **My Apps → +** → выбери `DragonLARP-unsigned.ipa`. AltStore
   подпишет его твоим Apple ID и установит.

Если AltStore падает на подписи/входе — это его известная беда конца 2026
(HTTP 503/415, -80045, -22410): попробуй Sideloadly 0.80.0 или iloader,
они подписывают тем же бесплатным Apple ID другим кодом.

`.ipa` уже содержит игру: после установки приложение запускается без
интернета. Адрес сервера можно задать заранее: Settings → Variables → Actions →
`WEBAPP_URL=https://твой-домен`; иначе останется значение из `Info.plist`.

Ограничения бесплатного Apple ID: подпись живёт **7 дней**, потом приложение
перестаёт запускаться и его надо переустановить; одновременно не больше трёх
своих приложений. Это правила Apple, обойти их без платного Developer Program
($99/год) нельзя.

## 4. Настоящий `.ipa` через Xcode (нужен Mac)

Проект готов, генерируется XcodeGen:

```bash
brew install xcodegen
cd mobile/ios
xcodegen generate
open DragonLARP.xcodeproj
```

`project.yml` ссылается на `../../webapp` как на папку ресурсов, поэтому
запускай `xcodegen` из `mobile/ios` внутри полного проекта: папка `webapp/`
должна лежать рядом с `mobile/`.

Дальше в Xcode:

1. Target **DragonLARP** → Signing & Capabilities → выбери свой Apple ID
   (Personal Team хватает для установки на своё устройство).
2. Подключи iPhone, выбери его как run destination, нажми Run — приложение
   установится напрямую, AltStore не нужен.
3. Для `.ipa`: Product → Archive → Distribute App → **Custom / Ad Hoc** →
   Export. Получится `DragonLARP.ipa`, его можно отдать AltStore.

Адрес сервера по умолчанию лежит в `DragonLARP/Info.plist`, ключ
`DragonLARPDefaultURL`. В приложении его можно поменять: меню «⋯» →
«Адрес сервера». Адрес хранится в `UserDefaults`.

### Что внутри

- `DragonLARP/Main.swift` — SwiftUI + WKWebView: прогресс загрузки, меню,
  смена сервера, обработка ошибок, внешние ссылки (`t.me`, `tg://`) уходят
  в Telegram, остальные открываются внутри приложения. `LocalSchemeHandler`
  отдаёт файлы игры по схеме `dragonlarp://` с MIME-типами и
  `Access-Control-Allow-Origin: *` (без него WebKit блокирует ES-модули),
  `/api/*` получает 404 — страница сама уходит в автономный режим.
- `DragonLARP/Info.plist` — бандл, версия, портретная ориентация, адрес
  онлайн-версии.
- `project.yml` — описание проекта для XcodeGen; копирует `../../webapp`
  в ресурсы бандла как `webapp/`.
- `DragonLARP/Assets.xcassets` — иконка приложения.

### Хранение прогресса

У кастомной схемы `dragonlarp://` в WKWebView нет постоянного `localStorage`,
поэтому `webapp/js/storage.js` работает через мост: при старте Swift кладёт
сохранённые значения в `window.__dmNativeStorage`, а изменения страница шлёт
в `webkit.messageHandlers.dmStorage`; Swift пишет их в `UserDefaults`
(ключ `dm_storage`). В браузере, PWA и Android тот же модуль использует
обычный `localStorage`. Проверка: `node tools/storage_test.mjs`.

Вход в приложении — тот же код из бота, что и в Android-версии: страница
показывает код, бот подтверждает, сессия сохраняется в хранилище WebView.
В автономном режиме вход не нужен: аккаунт создаётся локально.
