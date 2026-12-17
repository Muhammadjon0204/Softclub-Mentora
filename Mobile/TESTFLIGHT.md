# RAVAND для iPhone через TestFlight

- **Приложение** RAVAND
- **Bundle ID** `tj.softclub.ravand`
- **Сервер** `https://tmsapi.softclub.tj`

Клонируйте весь репозиторий и переключитесь на ветку, переданную для выпуска. Мобильный код находится в `Mobile/` и использует переводы из `Frontend/`. Для сборки нужен Node.js 22.13 или новее.

## Первый выпуск под вашей командой Apple

1. Войдите в [App Store Connect](https://appstoreconnect.apple.com/) аккаунтом из активной команды Apple Developer Program. Зарегистрируйте Bundle ID `tj.softclub.ravand` в [Identifiers](https://developer.apple.com/account/resources/identifiers/list), если его ещё нет в вашей команде. Если идентификатор принадлежит другой команде, сначала согласуйте, кому будет принадлежать приложение.
2. В **Apps → + → New App** создайте запись **RAVAND** для iOS и выберите этот Bundle ID. Если запись уже существует, используйте её. [Создание записи приложения](https://developer.apple.com/help/app-store-connect/create-an-app-record/add-a-new-app/)
3. Соберите и загрузите приложение одним из способов ниже.

## Загрузка с Mac через Xcode

Для этого способа нужны Xcode с iOS SDK 27 или новее и CocoaPods. Вход в Expo не требуется.

Из корня репозитория:

```bash
cd Mobile
npm ci
npx expo prebuild --platform ios
open ios/RAVAND.xcworkspace
```

1. В **Xcode → Settings → Accounts** войдите в свой аккаунт Apple.
2. В целевом приложении **RAVAND → Signing & Capabilities** включите **Automatically manage signing** и выберите ту же команду, где создана запись в App Store Connect.
3. Выберите схему **RAVAND** и устройство сборки **Any iOS Device (arm64)**. Откройте **Product → Archive**, затем в Organizer выберите **Distribute App → App Store Connect** и загрузите архив. Для последующих загрузок включите **Manage version and build numbers** или укажите новый номер сборки в Xcode перед архивированием. [Архив и загрузка через Xcode](https://developer.apple.com/documentation/xcode/distributing-your-app-for-beta-testing-and-releases)

## Облачная сборка через Expo

Репозиторий уже связан с [проектом RAVAND в Expo](https://expo.dev/accounts/muhammadjon0204/projects/ravand-mobile). Для сборки с другой учётной записи ей потребуется доступ к этому проекту. Если проект находится в личном аккаунте и релизами будет заниматься команда, владелец может перенести проект в согласованную Expo Organization и дать выпускающему доступ на сборку. После переноса синхронизируйте поле `expo.owner` с новым владельцем и сохраните существующий `extra.eas.projectId`. [Доступ и перенос проектов Expo](https://docs.expo.dev/accounts/account-types/)

Из корня репозитория:

```bash
cd Mobile
npm ci
npx eas-cli@latest login
npx eas-cli@latest build --platform ios --profile production --auto-submit
```

При первом запуске EAS попросит выбрать команду Apple и настроить сертификат подписи, профиль и доступ для загрузки в App Store Connect. Введите данные в официальном запросе Apple или EAS. Для следующих выпусков повторяйте команду сборки, EAS увеличит номер автоматически. [Документация Expo по TestFlight](https://docs.expo.dev/submit/testflight/)

## Раздача тестировщикам

После обработки сборки в App Store Connect откройте **RAVAND → TestFlight**, назначьте сборку группе и пригласите тестировщиков. Внутренняя группа доступна пользователям вашей команды в App Store Connect. Для внешней группы первая сборка проходит Beta App Review. Если Apple запрашивает доступ для проверки, передайте тестовые данные через поля TestFlight. Для публичного релиза отдельно создайте версию приложения и отправьте её на App Review. [TestFlight у Apple](https://developer.apple.com/testflight/)

Тестировщики устанавливают приложение **TestFlight** и открывают полученное приглашение. На iOS 26 и новее проверьте Liquid Glass во вкладках и при закрытии панели. Войдите как ментор, откройте **Мои задания → Доска**, перетащите карточку из **К выполнению** в **В процессе**, обновите доску и перетащите карточку обратно.
