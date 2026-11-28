import { defineMessages } from '../core';

/** Layout, account menu, landing page, demo banner and error pages. */
export const shell = defineMessages(
  {
    tagline: 'a table companion for Mausritter',
    intro:
      'Burrow keeps a Mausritter game together: mouse sheets with the slot inventory, the GM’s table with the clock and dice, and a hexcrawl map you reveal as the mice explore. Free, in the browser, on a phone at the table or on a shared screen.',
    gmTitle: 'Running the game',
    gmText: 'Start a campaign, generate a hexcrawl from the SRD tables, and invite your players with a link.',
    gmCta: 'Start a campaign',
    playerTitle: 'Playing a mouse',
    playerText: 'Got an invite link from your GM? Paste it here, then roll up a mouse in a minute.',
    joinLabel: 'Invite link',
    joinPlaceholder: 'https://…/join/…',
    joinCta: 'Join',
    joinInvalid: 'That doesn’t look like an invite link.',
    welcomeBack: 'Welcome back, {name}.',
    continueCta: 'Open your campaigns',
    previewSheetTitle: 'A mouse on one sheet',
    previewSheetText:
      'Attributes, HP, pips and conditions at a glance; items live in the paw, body and pack slots, with usage dots you tick during play.',
    previewMapTitle: 'A world to explore',
    previewMapText:
      'Generate the hexcrawl from the SRD tables, name its places, and reveal hexes as the party travels. Players only see what they have found.',
    previewTableTitle: 'The GM’s table',
    previewTableText:
      'Turns and Watches, weather, encounter checks and shared rolls in one log. Run it on a laptop, or put the map on a big screen.',
    officialSite: 'Mausritter is a game by Isaac Williams. Get the rules at mausritter.com',
    previewNeedle: 'Needle',
    previewTorches: 'Torches',
    previewRations: 'Rations',
    previewCloak: 'Light armour',
    previewPlace: 'Bramblewick',
    previewLog1: 'Turn 3 · Encounter check: nothing stirs',
    previewLog2: 'Pip rolls a DEX save: 7 · success',
    previewLog3: 'Afternoon Watch · Drizzle',
    campaigns: 'Campaigns',
    rules: 'Rules',
    signIn: 'Sign in',
    signOut: 'Sign out',
    createAccount: 'Create account',
    language: 'Language',
    themeSwitch: 'Theme: {theme}. Switch theme',
    'theme.system': 'system',
    'theme.light': 'light',
    'theme.dark': 'dark',
    openCampaigns: 'Open your campaigns',
    createAnAccount: 'Create an account',
    tryDemo: 'Try the demo',
    demoHint: 'The demo needs no account: you’re the GM of a ready-made campaign for 24 hours.',
    demoAddress:
      'Several demos were started from your network in the last hour. Try again later, or create an account.',
    demoBusy:
      'Lots of people are trying the demo right now. Try again in a little while, or create an account.',
    demoError: 'The demo could not be started. Try again in a moment.',
    featureSheetsTitle: 'Mice, not spreadsheets',
    featureSheetsText:
      'Character sheets with slot inventory, conditions, usage dots and encumbrance — on your phone at the table.',
    featureTableTitle: 'The GM’s table',
    featureTableText:
      'Party at a glance, a clock that reminds you about torches and encounter checks, and shared dice.',
    featureMapTitle: 'Hexcrawls',
    featureMapText:
      'Generate a hexcrawl from the SRD tables, edit it, and reveal it to players as they explore.',
    status:
      'Early rebuild, ready for a first playtest: mouse sheets, the GM table, hexcrawls and travel, notes, sessions and the SRD rules reference all work today.',
    demoBanner:
      'You’re trying a demo. Everything here is deleted on {at}. To keep a campaign, sign out and create an account.',
    demoLabel: 'Demo',
    notFoundTitle: 'Lost in the tall grass',
    notFoundText: 'This page does not exist.',
    backHome: 'Back home',
    errorTitle: 'A mouse tripped over the dice',
    errorText: 'Something broke while showing this page. Your saved data is safe.',
    errorReference: 'Reference: {digest}',
    tryAgain: 'Try again',
    yourCampaigns: 'Your campaigns',
    englishOnly:
      'The translation is in progress: game screens and SRD game text (items, spells, creatures, tables) are still in English.',
  },
  {
    ru: {
      tagline: 'помощник за игровым столом для Mausritter',
      intro:
        'Burrow собирает игру в Mausritter в одном месте: листы мышей с ячейками снаряжения, стол ведущего со счётчиком времени и бросками, карта гексов, которую открываешь по мере исследования. Бесплатно, в браузере — в телефоне за столом или на общем экране.',
      gmTitle: 'Ведущему',
      gmText: 'Создайте кампанию, сгенерируйте карту по таблицам SRD и пригласите игроков по ссылке.',
      gmCta: 'Начать кампанию',
      playerTitle: 'Игроку',
      playerText:
        'Ведущий прислал ссылку-приглашение? Вставьте её сюда — и через минуту у вас будет своя мышь.',
      joinLabel: 'Ссылка-приглашение',
      joinPlaceholder: 'https://…/join/…',
      joinCta: 'Войти в игру',
      joinInvalid: 'Это не похоже на ссылку-приглашение.',
      welcomeBack: 'С возвращением, {name}.',
      continueCta: 'Мои кампании',
      previewSheetTitle: 'Мышь на одном листе',
      previewSheetText:
        'Характеристики, ОЗ, зёрнышки и состояния — сразу на виду; предметы лежат в лапах, на теле и в мешке, а точки применения отмечаются по ходу игры.',
      previewMapTitle: 'Мир для исследования',
      previewMapText:
        'Сгенерируйте карту по таблицам SRD, дайте имена местам и открывайте гексы по мере путешествия. Игроки видят только то, что уже нашли.',
      previewTableTitle: 'Стол ведущего',
      previewTableText:
        'Ходы и вахты, погода, проверки столкновений и общие броски в одном журнале. Ведите игру с ноутбука или выведите карту на большой экран.',
      officialSite: 'Mausritter — игра Айзека Уильямса. Правила — на mausritter.com',
      previewNeedle: 'Иголка',
      previewTorches: 'Факелы',
      previewRations: 'Пайки',
      previewCloak: 'Лёгкая броня',
      previewPlace: 'Ежевичка',
      previewLog1: 'Ход 3 · Проверка столкновения: всё тихо',
      previewLog2: 'Пип: спасбросок ЛОВКОСТИ — 7, успех',
      previewLog3: 'Дневная вахта · Морось',
      campaigns: 'Кампании',
      rules: 'Правила',
      signIn: 'Войти',
      signOut: 'Выйти',
      createAccount: 'Регистрация',
      language: 'Язык',
      themeSwitch: 'Тема: {theme}. Сменить тему',
      'theme.system': 'как в системе',
      'theme.light': 'светлая',
      'theme.dark': 'тёмная',
      openCampaigns: 'Мои кампании',
      createAnAccount: 'Создать аккаунт',
      tryDemo: 'Попробовать демо',
      demoHint: 'Для демо не нужен аккаунт: вы ведущий готовой кампании на 24 часа.',
      demoAddress:
        'Из вашей сети за последний час уже запускали несколько демо. Попробуйте позже или создайте аккаунт.',
      demoBusy: 'Сейчас демо пробует слишком много людей. Попробуйте чуть позже или создайте аккаунт.',
      demoError: 'Не получилось запустить демо. Попробуйте ещё раз через минуту.',
      featureSheetsTitle: 'Мыши, а не таблицы',
      featureSheetsText:
        'Листы персонажей с ячейками снаряжения, состояниями, точками применения и перегрузом — прямо в телефоне за столом.',
      featureTableTitle: 'Стол ведущего',
      featureTableText:
        'Вся партия на одном экране, счётчик ходов с напоминаниями о факелах и столкновениях, общие броски.',
      featureMapTitle: 'Исследование гексов',
      featureMapText:
        'Создайте карту по таблицам SRD, отредактируйте её и открывайте игрокам по мере исследования.',
      status:
        'Ранняя версия, готовая к первой игре: листы мышей, стол ведущего, карта и путешествия, заметки, сессии и справочник правил SRD уже работают.',
      demoBanner:
        'Это демо. Всё здесь будет удалено {at}. Чтобы сохранить кампанию, выйдите и создайте аккаунт.',
      demoLabel: 'Демо',
      notFoundTitle: 'Заблудились в высокой траве',
      notFoundText: 'Такой страницы нет.',
      backHome: 'На главную',
      errorTitle: 'Мышь споткнулась о кубики',
      errorText: 'При показе страницы что-то сломалось. Сохранённые данные в порядке.',
      errorReference: 'Код: {digest}',
      tryAgain: 'Попробовать снова',
      yourCampaigns: 'Мои кампании',
      englishOnly:
        'Перевод ещё в работе: игровые экраны и текст из SRD (предметы, заклинания, существа, таблицы) пока на английском.',
    },
  },
);
