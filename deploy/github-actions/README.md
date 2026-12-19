# Облачный запуск без домашнего ПК (GitHub Actions)

Workflow `.github/workflows/cloud-runner.yml` поднимает **сервер, бота и туннель**
на раннере GitHub каждые 5 часов и держит их онлайн ~4 ч 50 мин.
Репозиторий публичный, поэтому минуты Actions неограниченны; платить не нужно.

## Один раз

1. Секрет репозитория `BOT_TOKEN` уже задан (`Settings → Secrets → Actions`).
   Проверить: `gh secret list --repo Zhoklavvv/DragonLARP`.
2. Убедись, что workflow не отключён: `Actions → Cloud Dragon LARP (no PC) → Enable workflow`.
3. При желании проверь коротким запуском:
   `gh workflow run cloud-runner.yml --repo Zhoklavvv/DragonLARP -f minutes=3`,
   затем `gh run list --workflow cloud-runner.yml --limit 3`.

## Как это работает

- На каждом запуске скачивается `cloudflared`, поднимается случайный
  `https://*.trycloudflare.com` туннель на `127.0.0.1:8000`.
- Адрес пишется в `.env` (только внутри раннера), запускается `python run.py`
  (в нём же бот в polling), затем `tools/bot_setup.py` обновляет кнопку меню
  и список команд Telegram.
- База `data/casino.db` сохраняется в кеше Actions и восстанавливается
  при следующем цикла. `SECRET_KEY` выводится из `BOT_TOKEN`, отдельно задавать не надо.
- Между циклами бывает до ~10 минут недоступности. Адрес Mini App меняется
  при каждом запуске — бот обновляет кнопку, но открытые страницы надо перезагрузить.

## Что не идеально

- Это не обычный VPS: каждые 5 часов смена URL и короткий перерыв.
- База в облаке **отдельная** от локальной `data/casino.db` на твоём ПК.
  Пока облачный раннер работает, не запускай локальный `run.py` с той же задачей —
  балансы и инвентарь разойдутся.
- Для стабильной круглосуточной работы без перерывов нужен настоящий хостинг
  (Serv00 уже подготовлен: `deploy/serv00/`), после активации аккаунта.

## Полезные команды

```powershell
gh workflow run cloud-runner.yml --repo Zhoklavvv/DragonLARP -f minutes=3
gh run list --workflow cloud-runner.yml --repo Zhoklavvv/DragonLARP --limit 5
gh run view <run-id> --repo Zhoklavvv/DragonLARP --log
```
