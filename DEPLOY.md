# Деплой MentorTaskFlow

Сервер: Ubuntu (Hetzner), `204.168.250.48`, каталог `/var/www/academy-projects/mentora`.

Схема как в остальных проектах на этой машине: контейнеры слушают порт на `127.0.0.1`,
домены и HTTPS настраиваются отдельно хостовым nginx.

```
пользователи ─▶ https://ravand.softclub.tj          ─▶ 127.0.0.1:8092   mentora-web
        SPA  ─▶ https://tmsapi.softclub.tj      ─▶ 127.0.0.1:8093   mentora-api
     браузер ─▶ https://tmsstorage.softclub.tj  ─▶ 127.0.0.1:9092   mentora-minio

                          внутренняя сеть, наружу не публикуются:
                          mentora-db, mentora-worker, mentora-migrator
```

Два независимых compose-проекта, у каждого свой файл настроек:

| Compose | `.env` | Сервисы | Проект |
|---|---|---|---|
| `docker-compose.api.yml` | `.env.api` | `mentora-db` `mentora-minio` `mentora-migrator` `mentora-api` `mentora-worker` | `mentora` |
| `docker-compose.web.yml` | `.env.web` | `mentora-web` | `mentora-web` |

Общей сети им не нужно: маршрутизацию между `ravand.softclub.tj` и `tmsapi.softclub.tj` делает хостовый
nginx, контейнеры друг о друге не знают и деплоятся независимо. Правка или удаление
строки в одном `.env` не может сломать другую половину.

Имя файла нестандартное, поэтому его надо передавать явно — Compose сам подхватывает
только `.env`:

```bash
docker compose --env-file .env.api  -f docker-compose.api.yml  <команда>
docker compose --env-file .env.web  -f docker-compose.web.yml  <команда>
```

Единственное, что связывает два файла, — адреса. `VITE_API_BASE_URL` в `.env.web`
должен указывать на `tmsapi.softclub.tj`, а `Cors__AllowedOrigins__0` в `.env.api` — на
адрес фронта. Расхождение выглядит как «запросы из браузера не уходят, в консоли CORS».

Порты `8092`, `8093`, `9092` свободны — остальные проекты машины занимают
`2358 3001-3004 3010 3011 5000 5401-5403 5407 5409 5459 6380 8001-8003 8007 8082 8085 8347 8348 8999`.

---

## Важно про адреса

Фронт и API обязаны быть **в одной зоне**: либо оба на поддоменах одного корня, либо
оба на одном IP. Смешивать нельзя по двум независимым причинам:

- куки `mtf_rt` и `mtf_csrf` выставлены host-only и с `SameSite=Strict` — между доменом
  и IP они не передаются, и первый же refresh выкинет пользователя;
- страница по `https` не может обращаться к `http`-адресу — браузер блокирует запрос.

`https://ravand.softclub.tj` + `https://tmsapi.softclub.tj` — рабочая пара. `https://ravand.softclub.tj` +
`http://IP:8093` — нет.

---

## 1. Снять предыдущий запуск

На сервере крутится стек под именем проекта `mentortaskflow-prod`: `mtf-worker` в
бесконечном перезапуске, `mtf-web` не собран, порты наружу не проброшены. Имена
сервисов и томов у нового другие, поэтому он не обновляется — его надо убрать.

Если из старой базы что-то нужно, сначала снимите дамп:

```bash
cd /var/www/academy-projects/mentora
docker exec mentortaskflow-prod-postgres-1 \
  pg_dump -U postgres mentortaskflow > ~/mentortaskflow-backup-$(date +%F).sql
```

Затем — **до** `git pull`, пока на диске лежит старый compose-файл:

```bash
docker compose -f docker-compose.prod.yml down -v
```

`-v` удаляет тома вместе с контейнерами: и базу, и файлы MinIO. Так и задумано —
новый стек поднимается с чистого листа, роли БД получают ваши пароли, а bootstrap
заново выдаёт ссылку на пароль администратора.

---

## 2. Обновить код и заполнить `.env`

`.env.api` хранит пароли и в репозиторий не входит: там лежит только шаблон `.env.api.example`.
На новом сервере один раз создайте файл из шаблона и заполните его:

```bash
git pull
cp .env.api.example .env.api
nano .env.api
```

Значения секретов сгенерируйте заново, например `openssl rand -hex 32`. Файл `.gitignore` не даст
случайно закоммитить `.env.api`.

`.env.web` секретов не содержит и лежит в репозитории, поэтому заполненные на сервере значения
`git pull` затрёт или упрётся в конфликт. Один раз выполните на сервере:

```bash
git update-index --skip-worktree .env.web
```

После этого git перестанет замечать локальные правки этого файла. Если шаблон файла поменялся в
репозитории, ручной `git pull` откажется обновляться — автодеплой это обходит сам: откладывает
серверные файлы, обновляет код и возвращает их. Вручную новые переменные переносятся так:

```bash
git update-index --no-skip-worktree .env.web
git pull
# перенести свои значения в обновлённый файл
git update-index --skip-worktree .env.web
```

### `.env.api`

Пароли сгенерируйте сами и держите только в этом файле — `POSTGRES_PASSWORD`, три пароля ролей БД,
`MINIO_ROOT_USER`/`MINIO_ROOT_PASSWORD` и `Auth__JwtSigningKey`. Каждый записан **один
раз**: строки подключения и ключи доступа к MinIO `docker-compose.api.yml` собирает из
них сам.

Осталось заполнить руками:

| Переменная | Чем | Обязательна |
|---|---|---|
| `Bootstrap__AdminEmail` | почта первого администратора | **да** |
| `Notifications__SmtpHost` и остальные `Smtp*` | учётка почтового провайдера | для писем |
| `Telegram__BotToken` | выдаёт @BotFather | только при `Telegram__Enabled=true` |
| `Ai__ApiKey` | ключ Gemini из [Google AI Studio](https://aistudio.google.com/apikey) (или Anthropic при `Ai__Provider=Anthropic`) | только при `Ai__Enabled=true` |

Без `Bootstrap__AdminEmail` мигратор пропустит создание первой организации и напишет об
этом в лог — упасть не упадёт, но и учётной записи, под которой войти, не появится.

Если будете менять пароли: не используйте `;` и `#` — первый ломает строку подключения
Npgsql, второй начинает комментарий в `.env`. Сгенерированные значения в hex таких
символов не содержат.

Домены уже проставлены, менять не нужно — строки для справки:

```
Auth__AppBaseUrl=https://ravand.softclub.tj
Auth__CsrfCookieDomain=softclub.tj
Notifications__AppBaseUrl=https://ravand.softclub.tj
Cors__AllowedOrigins__0=https://ravand.softclub.tj
Storage__PublicEndpoint=https://tmsstorage.softclub.tj
```

`Cors__AllowedOrigins__0` должен совпадать с адресом фронта **точно** — схема, хост, без
слеша на конце. Этот же список проверяет заголовок `Origin` у `/auth/refresh`, поэтому
опечатка ломает и вход, и продление сессии.

`Auth__CsrfCookieDomain` — общий регистрируемый домен (`softclub.tj`, без поддомена и без
точки впереди), **не** адрес API. Фронт и API живут на разных поддоменах
(`ravand.` / `tmsapi.`), а кука `mtf_csrf` без `Domain` — host-only: API её видит, а
`document.cookie` на странице SPA — нет, `X-CSRF-Token` не уходит, и каждый `/auth/refresh`
(то есть каждое обновление страницы) отвечает `CSRF_VALIDATION_FAILED`. Пустое значение
годится только если фронт и API когда-нибудь окажутся на одном хосте.

### `.env.web`

Одна содержательная строка, уже заполнена:

```
VITE_API_BASE_URL=https://tmsapi.softclub.tj
```

Она обязана указывать на тот же адрес, который в разделе 5 отдан tmsapi.softclub.tj.
Значение вшивается в JavaScript **при сборке образа**, поэтому его изменение требует
пересборки, а не перезапуска контейнера.

---

## 3. Запуск бэкенда

```bash
docker compose --env-file .env.api -f docker-compose.api.yml up -d --build mentora-api mentora-worker
```

`mentora-db`, `mentora-minio` и `mentora-migrator` подтянутся сами как зависимости.
Порядок соблюдается автоматически: база становится healthy → мигратор применяет
миграции и выходит → стартуют API и worker.

---

## 4. Проверка

```bash
docker compose --env-file .env.api -f docker-compose.api.yml ps
```

Ожидается: `mentora-db` и `mentora-minio` — `healthy`, `mentora-api` — `healthy`,
`mentora-worker` — `Up` (у него нет healthcheck: он не обслуживает HTTP),
`mentora-migrator` — `Exited (0)`.

```bash
curl http://127.0.0.1:8093/health/live     # процесс жив
curl http://127.0.0.1:8093/health/ready    # база, хранилище, AI
```

`/health/ready` показывает `ai` как `Degraded` — это норма, AI-сводки выключены
(`Ai__Enabled=false`) и на работоспособность не влияют.

**Включить Telegram-бота.** Создайте бота у @BotFather и допишите в `.env.api` на сервере:

```bash
Telegram__Enabled=true
Telegram__BotUsername=<имя бота без @>
Telegram__BotToken=<токен от @BotFather>
Telegram__WebhookSecret=<openssl rand -hex 32>
Telegram__WebhookUrl=https://tmsapi.softclub.tj/api/v1/telegram/webhook
```

После `docker compose -f docker-compose.api.yml up -d mentora-api mentora-worker` сервер сам
проверит токен, опубликует меню команд и зарегистрирует вебхук — в логе `mentora-api` появится
`Telegram: webhook registered`. Если вебхук зарегистрировать не удалось (нет HTTPS у
`tmsapi`, секрет с недопустимыми символами), сервер переключится на long polling и напишет
`receiving updates by long polling` — бот работает и так. Проверка: напишите боту `/start` —
он ответит приветствием; затем «Подключить Telegram» в профиле и кнопка «Отправить тест».

**Включить ИИ-отчёты (Gemini).** `.env.api` в репозитории нет, поэтому новые строки в него
нужно дописать на сервере руками — `git pull` их не принесёт:

```bash
Ai__Enabled=true
Ai__Provider=Gemini
Ai__ApiKey=<ключ из aistudio.google.com/apikey>
Ai__ModelId=gemini-3.8-flash
Ai__FallbackModelId=gemini-3.5-flash
```

Затем `docker compose -f docker-compose.api.yml up -d mentora-api` — после этого `/health/ready`
показывает `ai` как `Healthy`. Если осталась старая строка `Ai__ModelId=claude-sonnet-5`,
API не стартует и пишет в лог, что модель не подходит к провайдеру. Ключ — секрет: только в
`.env.api` на сервере, никогда в репозитории.

**Ссылка на установку пароля администратора** печатается в лог мигратора и больше
нигде не появляется:

```bash
docker compose --env-file .env.api -f docker-compose.api.yml logs mentora-migrator | grep -i password
```

---

## 5. nginx на хосте

```nginx
# Один раз на весь nginx (в http-контексте, например /etc/nginx/conf.d/websocket-upgrade.conf).
# Нужен realtime-обновлениям (/api/v1/realtime): браузер держит с API WebSocket.
map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      close;
}

server {
    server_name ravand.softclub.tj;                      # пользователи заходят сюда
    location / {
        proxy_pass         http://127.0.0.1:8092;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
    }
}

server {
    server_name tmsapi.softclub.tj;                  # сюда SPA шлёт запросы

    # Загрузка файлов ограничена приложением 50 MB. Дефолт nginx — 1 MB,
    # и лимит срабатывает на каждом слое, где его не подняли.
    client_max_body_size 50m;

    location / {
        proxy_pass         http://127.0.0.1:8093;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        # WebSocket для realtime. Без этих двух строк обновления всё равно работают,
        # но через long polling — медленнее и с лишними запросами. Таймаут 120s не мешает:
        # сервер шлёт ping каждые 15 секунд.
        proxy_set_header   Upgrade           $http_upgrade;
        proxy_set_header   Connection        $connection_upgrade;
        proxy_read_timeout 120s;
    }
}

```

Для `tmsstorage.softclub.tj` нужен отдельный виртуальный хост. Уберите этот домен из
`server_name` веб-приложения, если он там есть. В блоке хранилища, который обслуживает
HTTPS, замените прежний `location /` на `include /etc/nginx/snippets/ravand-storage.conf;`.
Сохраните действующие директивы `listen` и TLS. Сниппет направляет запросы в S3 API MinIO
на порту `9092` и сохраняет путь, параметры и заголовок `Host`, входящие в подпись.

```bash
sudo install -m 0644 deploy/nginx/ravand-storage.conf /etc/nginx/snippets/ravand-storage.conf
sudo nginx -t && sudo systemctl reload nginx
```

При первичной установке создайте блок `server` с `listen 80;`, `server_name tmsstorage.softclub.tj;`
и указанным `include`. Затем настройте HTTPS через Certbot.

```bash
sudo certbot --nginx -d ravand.softclub.tj -d tmsapi.softclub.tj -d tmsstorage.softclub.tj
```

Проверьте, что публичный адрес хранилища возвращает `200` с пустым телом.

```bash
curl -sS -i https://tmsstorage.softclub.tj/minio/health/live
```

Все три поддомена обязаны быть под одним корнем — иначе `SameSite=Strict` разведёт
фронт и API по разным сайтам и куки перестанут ходить.

---

## 6. Фронт

Ставится отдельно и от бэкенда не зависит:

```bash
docker compose --env-file .env.web -f docker-compose.web.yml up -d --build
```

`VITE_API_BASE_URL` вшивается в JavaScript **на этапе сборки образа**, а не читается
при запуске. Сменили домен — нужна пересборка (`--build`), перезапуска контейнера с
новым `.env.web` недостаточно.

---

## 7. Обновление

Compose пересоздаёт только те контейнеры, у которых изменился образ:

```bash
git pull

# только API и worker
docker compose --env-file .env.api -f docker-compose.api.yml up -d --build --no-deps mentora-api mentora-worker

# только фронт — бэкенд не затрагивается вообще
docker compose --env-file .env.web -f docker-compose.web.yml up -d --build

# применить новые миграции
docker compose --env-file .env.api -f docker-compose.api.yml up -d --build mentora-migrator
```

### Автоматический деплой (CI/CD)

Каждый push в `main` запускает `CI` и `deploy` параллельно. Результаты тестов
остаются в CI. Деплой зависит от успешной сборки обоих образов с тегом SHA в GitHub
Container Registry. При ошибке сборки работающие контейнеры продолжают обслуживать сайт.

На рабочем сервере скрипт `deploy/ravand-deploy.sh` обновляет API, worker и веб-приложение
в действующих Compose-проектах `api-service` и `web-service`. Скрипт запускает миграции
перед обновлением API и возвращает предыдущие образы приложений при сбое запуска. Откат
образов сохраняет уже применённые миграции. После обновления GitHub проверяет сайт, API и
публичный адрес MinIO.

Откат на ранее собранную версию запускается через Actions → deploy → Run workflow
на ветке `main`. В поле `image_tag` укажите полный SHA опубликованных образов.

#### Настройка доступа

- Установите `deploy/ravand-deploy.sh` на сервере в `/usr/local/sbin/ravand-deploy`
  с владельцем `root` и правами `0755`. При изменении этого скрипта обновите
  установленную копию через административный SSH-доступ.
- Добавьте отдельный ключ деплоя в `authorized_keys` с параметрами
  `restrict,command="/usr/local/sbin/ravand-deploy"`. Приватный ключ хранится в
  секрете среды GitHub Actions `production` с именем `RAVAND_DEPLOY_KEY`.
- В переменной репозитория `RAVAND_SERVER_KNOWN_HOST` хранится проверенная запись
  `known_hosts` рабочего сервера. Для чтения и записи образов workflow использует
  краткоживущий `GITHUB_TOKEN`.

| Необязательная переменная GitHub | Значение по умолчанию |
|---|---|
| `VITE_API_BASE_URL` | `https://tmsapi.softclub.tj` |
| `PUBLIC_WEB_URL` | `https://ravand.softclub.tj` |
| `PUBLIC_STORAGE_URL` | `https://tmsstorage.softclub.tj` |

---

## 8. Логи

```bash
docker compose --env-file .env.api -f docker-compose.api.yml logs -f mentora-api
docker compose --env-file .env.api -f docker-compose.api.yml logs -f mentora-worker
docker compose --env-file .env.api -f docker-compose.api.yml logs mentora-migrator
docker compose --env-file .env.web -f docker-compose.web.yml logs mentora-web
```

Логи пишутся в JSON (Serilog). Ротации нет — на долгоживущем сервере стоит добавить
`logging.options.max-size` в compose или настроить `/etc/docker/daemon.json`.

---

## Смена паролей на уже существующей базе

`scripts/db/01-roles.sh` выполняется только при инициализации пустого тома. Если база
уже есть, пароли меняются вручную и должны совпасть с `.env.api`:

```bash
docker exec -it mentora-db psql -U postgres -d mentortaskflow -c \
  "ALTER ROLE mentortaskflow_app       WITH PASSWORD 'значение APP_DB_PASSWORD';
   ALTER ROLE mentortaskflow_migrator  WITH PASSWORD 'значение MIGRATOR_DB_PASSWORD';
   ALTER ROLE mentortaskflow_retention WITH PASSWORD 'значение RETENTION_DB_PASSWORD';"
```

---

## Если что-то не поднялось

**`mentora-worker` в `Restarting`** — почти всегда незаполненная настройка: контейнер
падает на старте, а не работает вполсилы, это осознанное поведение (DEPLOY-015). Точную
причину показывает первая строка исключения:

```bash
docker compose --env-file .env.api -f docker-compose.api.yml logs mentora-worker | head -30
```

**`mentora-migrator` вышел с ненулевым кодом** — API и worker не стартуют вовсе, они
ждут его успешного завершения. Обычно это неверный `MIGRATOR_DB_PASSWORD` или
недоступная база.

**Запросы из браузера не уходят, в консоли CORS** — `Cors__AllowedOrigins__0` не совпал
с адресом фронта. Сверьте посимвольно, включая схему и отсутствие слеша на конце.

**Вход проходит, но через 15 минут выкидывает** — не сохранилась кука. Проверьте, что
сайт открыт по `https` и `Auth__RequireSecureCookies=true`; по `http` эта комбинация не
работает.

**Вход проходит, но выкидывает на логин при КАЖДОМ обновлении страницы** — `refresh`
отвечает `403 CSRF_VALIDATION_FAILED` (видно в Network → `refresh` → Response). Если фронт
и API на разных поддоменах, проверьте `Auth__CsrfCookieDomain` — без него `mtf_csrf`
host-only, и SPA не может её прочитать, чтобы отправить `X-CSRF-Token`.

**Файл не загружается, обрывается на большом размере** — `client_max_body_size` у
хостового nginx. Приложение разрешает 50 MB, дефолт nginx — 1 MB.

**При открытии решения появляется форма входа.** Если публичная проверка MinIO отдаёт HTML
RAVAND, запросы хранилища попадают на фронтенд. Проверьте выбор HTTPS-хоста в nginx и маршрут
прокси перед ним. После применения конфигурации откройте PDF в карточке задания под тимлидом
и скачайте тот же файл.
