import { defineMessages } from '../core';

/** Layout, account menu, landing page, demo banner and error pages. */
export const shell = defineMessages(
  {
    tagline: 'a table companion for Mausritter',
    campaigns: 'Campaigns',
    rules: 'Rules',
    signIn: 'Sign in',
    signOut: 'Sign out',
    createAccount: 'Create account',
    language: 'Language',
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
      campaigns: 'Кампании',
      rules: 'Правила',
      signIn: 'Войти',
      signOut: 'Выйти',
      createAccount: 'Регистрация',
      language: 'Язык',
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
