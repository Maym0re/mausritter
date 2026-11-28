/**
 * Wording for the campaign log and session recaps, which the server writes as text (ADR 0014). English is the
 * source and must stay byte-for-byte what the log always said; Russian follows docs/i18n/glossary-ru.md.
 * Only the app's own wording lives here: names, labels, SRD text and table entries are inserted as stored.
 */
export type LogLocale = 'en' | 'ru';

/** Plural forms (Intl.PluralRules categories), chosen by the `count` param. */
type Plural = { one: string; few?: string; many?: string; other: string };
type Message = string | Plural;
type Params = Record<string, string | number>;

const en = {
  // shared fallbacks and terms
  aMouse: 'A mouse',
  someone: 'Someone',
  'attr.str': 'STR',
  'attr.dex': 'DEX',
  'attr.wil': 'WIL',
  // roll / save / luck / reaction / encounter
  rollLabel: 'Roll',
  rollTitle: '{label}: {notation}',
  saveTitle: '{name}: {attr} save{mode}{label}',
  saveAdvantage: ' with Advantage',
  saveDisadvantage: ' with Disadvantage',
  saveLabel: ' ({label})',
  saveRollsJoin: ' & ',
  saveDetail: '{rolls} vs {target} → {outcome}',
  success: 'success',
  failure: 'failure',
  luckLabel: 'Luck',
  luckTitle: '{label} ({chance}-in-6)',
  luckHappens: 'It happens',
  luckNotHappens: 'It doesn’t happen',
  reactionTitle: 'Reaction: {label}',
  encounterTitle: 'Encounter check',
  encounterYes: 'Encounter!{hour}',
  encounterHour: ' In hour {hour}.',
  encounterOmen: 'An omen — signs of an encounter',
  encounterNone: 'All quiet',
  // time and weather
  weatherTitle: 'Day {day}: {text}',
  weatherPoor: 'Poor weather: STR save per Watch of travel, or Exhausted',
  clockTitle: 'Time passes: +{count} Turns',
  // characters
  joins: '{name} joins the party',
  damageArmour: '{count} stopped by armour',
  damageStr: '{count} to STR',
  died: '{who} has died',
  takesDamage: '{who} takes {total} damage',
  aCreature: 'A creature',
  creatureKind: 'creature',
  creatureEnters: '{name} enters the fray ({kind})',
  creatureEntersNamed: '{name} enters the fray',
  strSavePassed: '{who} passes the STR save',
  strSaveCritical: '{who} fails the STR save — {critical}',
  strSaveInjured: '{who} fails the STR save — Injured',
  restTitle: '{who} takes a {kind} rest',
  'rest.short': 'short',
  'rest.long': 'long',
  'rest.full': 'full',
  restRestored: 'restored {restored}',
  aSpell: 'a spell',
  castTitle: '{who} casts {spell} at power {power}',
  castDice: 'dice {dice}',
  castMarked: '{count} usage marked',
  castDepleted: 'spell depleted',
  castMiscast: 'miscast: {wilLost} WIL damage',
  castDrained: 'Drained',
  castPhysical: 'physical dice',
  miscastPassed: '{who} passes the WIL save after a miscast',
  miscastFailed: '{who} fails the WIL save — Drained',
  recharges: '{who} recharges {spell}',
  spellFound: '{who} gains a spell: {spell}',
  spellFoundRoll: 'rolled {roll} on 2d8',
  // hirelings
  hirelingsFallback: 'hirelings',
  aHireling: 'a hireling',
  recruitPaid: 'paid {paid}p to ask around',
  recruitSave: 'WIL save {roll}: {outcome}',
  recruitPhysical: '(physical)',
  passed: 'passed',
  failed: 'failed',
  recruitHired: '{who} finds {available} × {type} looking for work and hires {hired}',
  recruitNone: '{who} finds no {type} looking for work',
  wagesTitle: '{who} pays {name} {paid}p in wages',
  wagesDays: '{count} day(s)',
  shareTitle: '{who} gives {name} a {paid}p share',
  shareXp: '+{xp} XP',
  shareNoXp: 'no XP (not above the daily wage)',
  // pip purse and banks
  itemGiven: '{who} gives {name} the {item}',
  pipsEarned: '{who} gains {amount}p',
  pipsSpent: '{who} spends {amount}p',
  pipsGiven: '{who} gives {name} {amount}p',
  pipsSelfless: '{who} spends {amount}p on the community',
  pipsSelflessXp: '+{xp} XP',
  pipsDeposited: '{who} banks {amount}p in {bank}',
  pipsWithdrawn: '{who} takes {amount}p out of the bank in {bank}',
  pipsFee: 'fee {fee}p',
  aCharacter: 'a character',
  aBank: 'a bank',
  // table events
  sessionStarted: 'Session {number} begins{title}',
  sessionTitle: ': {title}',
  sessionEnded: 'Session {number} ends',
  mapImported: 'A map with {count} hexes was imported{replaced}',
  mapReplaced: ', replacing the old one',
  noteShared: '{who} shares a note: {title}',
  cardShown: '{who} shows the table: {title}',
  siteFallback: 'site',
  siteEncounter: 'Encounter table — {site}',
  aFaction: 'A faction',
  aFactionLower: 'a faction',
  itsGoal: 'its goal',
  aGoal: 'a goal',
  factionProgress: '{faction} works towards “{goal}”',
  factionMarks: '{marks} progress ({progress}/{goalMarks})',
  factionNoProgress: 'no progress',
  factionComplete: 'goal complete: add a new resource',
  factionHelp: 'The mice help {faction}: “{goal}”',
  factionSetBack: 'The mice set back {faction}: “{goal}”',
  factionInterference: '{sign}{amount} progress ({progress}/{goalMarks})',
  tableFallback: 'Table',
  generatedFallback: 'Generated',
  aNewHex: 'a new hex',
  travelTitle: 'The party travels to {to} ({watches}{difficult})',
  travelWatches: { one: '{count} Watch', other: '{count} Watches' },
  travelDifficult: ', difficult terrain',
  travelSaves: {
    one: 'poor weather: {count} STR save each or Exhausted',
    other: 'poor weather: {count} STR saves each or Exhausted',
  },
  forageTitle: {
    one: 'The party forages: {count} use of rations',
    other: 'The party forages: {count} uses of rations',
  },
  memberJoined: '{who} joined the table',
  mapGenerated: 'A new hexcrawl map was drawn',
  mapRevealed: { one: '{count} hex revealed on the map', other: '{count} hexes revealed on the map' },
  // recap (B-063)
  'recap.Travel': 'Travel',
  'recap.Weather': 'Weather',
  'recap.Danger': 'Danger',
  'recap.Magic': 'Magic',
  'recap.Discoveries': 'Discoveries',
  'recap.Encounters': 'Encounters',
  'recap.Hirelings': 'Hirelings',
  'recap.New faces': 'New faces',
  recapSession: 'Session {number}{title}',
  recapNothing: 'Nothing was logged for everyone this session.',
  spanPoint: 'Day {day}, {watch} Watch',
  spanNoTime: '{from} (no game time passed)',
  spanWatches: { one: '{count} Watch', other: '{count} Watches' },
  spanTurns: '{count} Turns',
  spanSame: '{from} ({length})',
  spanRange: '{from} → {to} ({length})',
  'watch.Morning': 'Morning',
  'watch.Afternoon': 'Afternoon',
  'watch.Evening': 'Evening',
  'watch.Night': 'Night',
} satisfies Record<string, Message>;

export type LogMessageKey = keyof typeof en;

const ru: Record<LogMessageKey, Message> = {
  aMouse: 'Мышь',
  someone: 'Кто-то',
  // Genitive, as in "спасбросок СИЛЫ".
  'attr.str': 'СИЛЫ',
  'attr.dex': 'ЛОВКОСТИ',
  'attr.wil': 'ВОЛИ',
  rollLabel: 'Бросок',
  rollTitle: '{label}: {notation}',
  saveTitle: '{name}: спасбросок {attr}{mode}{label}',
  saveAdvantage: ' с преимуществом',
  saveDisadvantage: ' с помехой',
  saveLabel: ' ({label})',
  saveRollsJoin: ' и ',
  saveDetail: '{rolls} против {target} → {outcome}',
  success: 'успех',
  failure: 'провал',
  luckLabel: 'Удача',
  luckTitle: '{label} ({chance} из 6)',
  luckHappens: 'Случается',
  luckNotHappens: 'Не случается',
  reactionTitle: 'Реакция: {label}',
  encounterTitle: 'Проверка столкновения',
  encounterYes: 'Столкновение!{hour}',
  encounterHour: ' На {hour}-м часу.',
  encounterOmen: 'Знамение — признаки столкновения',
  encounterNone: 'Всё тихо',
  weatherTitle: 'День {day}: {text}',
  weatherPoor: 'Плохая погода: спасбросок СИЛЫ за каждую вахту в пути, иначе Изнурён',
  clockTitle: {
    one: 'Время идёт: +{count} ход',
    few: 'Время идёт: +{count} хода',
    many: 'Время идёт: +{count} ходов',
    other: 'Время идёт: +{count} хода',
  },
  joins: '{name} присоединяется к отряду',
  damageArmour: 'броня поглотила {count}',
  damageStr: '{count} по СИЛЕ',
  died: '{who} погибает',
  takesDamage: '{who} получает урон: {total}',
  aCreature: 'Существо',
  creatureKind: 'существо',
  creatureEnters: '{name} вступает в бой ({kind})',
  creatureEntersNamed: '{name} вступает в бой',
  strSavePassed: '{who} проходит спасбросок СИЛЫ',
  strSaveCritical: '{who} проваливает спасбросок СИЛЫ — {critical}',
  strSaveInjured: '{who} проваливает спасбросок СИЛЫ — Ранен',
  restTitle: '{who}: {kind} отдых',
  'rest.short': 'короткий',
  'rest.long': 'долгий',
  'rest.full': 'полный',
  restRestored: 'восстановлено {restored}',
  aSpell: 'заклинание',
  castTitle: '{who} творит {spell} (сила {power})',
  castDice: 'кубики {dice}',
  castMarked: 'отмечено применений: {count}',
  castDepleted: 'заклинание истощено',
  castMiscast: 'сбой заклинания: урон ВОЛЕ {wilLost}',
  castDrained: 'Опустошён',
  castPhysical: 'физические кубики',
  miscastPassed: '{who} проходит спасбросок ВОЛИ после сбоя заклинания',
  miscastFailed: '{who} проваливает спасбросок ВОЛИ — Опустошён',
  recharges: '{who} перезаряжает {spell}',
  spellFound: '{who} получает заклинание: {spell}',
  spellFoundRoll: 'выпало {roll} на 2d8',
  hirelingsFallback: 'подёнщики',
  aHireling: 'подёнщик',
  recruitPaid: 'заплачено {paid} з. за расспросы',
  recruitSave: 'спасбросок ВОЛИ {roll}: {outcome}',
  recruitPhysical: '(физический бросок)',
  passed: 'пройден',
  failed: 'провален',
  recruitHired: '{who} находит желающих работать ({type}): {available}, нанято: {hired}',
  recruitNone: '{who} не находит желающих работать ({type})',
  wagesTitle: '{who} выплачивает жалованье {paid} з.: {name}',
  wagesDays: { one: '{count} день', few: '{count} дня', many: '{count} дней', other: '{count} дня' },
  shareTitle: '{who} выдаёт долю {paid} з.: {name}',
  shareXp: '+{xp} ПО',
  shareNoXp: 'без ПО (не больше дневного жалованья)',
  itemGiven: '{who} передаёт: {item} — {name}',
  pipsEarned: '{who} получает {amount} з.',
  pipsSpent: '{who} тратит {amount} з.',
  pipsGiven: '{who} отдаёт {amount} з.: {name}',
  pipsSelfless: '{who} тратит {amount} з. на благо общины',
  pipsSelflessXp: '+{xp} ПО',
  pipsDeposited: '{who} кладёт {amount} з. в банк: {bank}',
  pipsWithdrawn: '{who} забирает {amount} з. из банка: {bank}',
  pipsFee: 'сбор {fee} з.',
  aCharacter: 'персонаж',
  aBank: 'банк',
  sessionStarted: 'Начало сессии {number}{title}',
  sessionTitle: ': {title}',
  sessionEnded: 'Конец сессии {number}',
  mapImported: {
    one: 'Импортирована карта из {count} гекса{replaced}',
    few: 'Импортирована карта из {count} гексов{replaced}',
    many: 'Импортирована карта из {count} гексов{replaced}',
    other: 'Импортирована карта из {count} гекса{replaced}',
  },
  mapReplaced: ' вместо прежней',
  noteShared: '{who} делится заметкой: {title}',
  cardShown: '{who} показывает столу: {title}',
  siteFallback: 'точка интереса',
  siteEncounter: 'Таблица столкновений — {site}',
  aFaction: 'Фракция',
  aFactionLower: 'фракция',
  itsGoal: 'без названия',
  aGoal: 'без названия',
  factionProgress: '{faction} продвигается к цели «{goal}»',
  factionMarks: 'прогресс +{marks} ({progress}/{goalMarks})',
  factionNoProgress: 'без прогресса',
  factionComplete: 'цель выполнена: добавьте новый ресурс',
  factionHelp: 'Мыши помогают: {faction} — «{goal}»',
  factionSetBack: 'Мыши мешают: {faction} — «{goal}»',
  factionInterference: 'прогресс {sign}{amount} ({progress}/{goalMarks})',
  tableFallback: 'Таблица',
  generatedFallback: 'Сгенерировано',
  aNewHex: 'новый гекс',
  travelTitle: 'Отряд переходит: {to} ({watches}{difficult})',
  travelWatches: { one: '{count} вахта', few: '{count} вахты', many: '{count} вахт', other: '{count} вахты' },
  travelDifficult: ', труднопроходимая местность',
  travelSaves: {
    one: 'плохая погода: каждому {count} спасбросок СИЛЫ, иначе Изнурён',
    few: 'плохая погода: каждому {count} спасброска СИЛЫ, иначе Изнурён',
    many: 'плохая погода: каждому {count} спасбросков СИЛЫ, иначе Изнурён',
    other: 'плохая погода: каждому {count} спасброска СИЛЫ, иначе Изнурён',
  },
  forageTitle: {
    one: 'Отряд добывает пропитание: {count} применение пайков',
    few: 'Отряд добывает пропитание: {count} применения пайков',
    many: 'Отряд добывает пропитание: {count} применений пайков',
    other: 'Отряд добывает пропитание: {count} применения пайков',
  },
  memberJoined: '{who} присоединяется к столу',
  mapGenerated: 'Нарисована новая карта гексов',
  mapRevealed: {
    one: 'На карте открыт {count} гекс',
    few: 'На карте открыто {count} гекса',
    many: 'На карте открыто {count} гексов',
    other: 'На карте открыто {count} гекса',
  },
  'recap.Travel': 'Путешествие',
  'recap.Weather': 'Погода',
  'recap.Danger': 'Опасности',
  'recap.Magic': 'Магия',
  'recap.Discoveries': 'Открытия',
  'recap.Encounters': 'Столкновения',
  'recap.Hirelings': 'Подёнщики',
  'recap.New faces': 'Новые лица',
  recapSession: 'Сессия {number}{title}',
  recapNothing: 'В этой сессии в общий журнал ничего не попало.',
  spanPoint: 'День {day}, {watch} вахта',
  spanNoTime: '{from} (игровое время не прошло)',
  spanWatches: { one: '{count} вахта', few: '{count} вахты', many: '{count} вахт', other: '{count} вахты' },
  spanTurns: { one: '{count} ход', few: '{count} хода', many: '{count} ходов', other: '{count} хода' },
  spanSame: '{from} ({length})',
  spanRange: '{from} → {to} ({length})',
  'watch.Morning': 'утренняя',
  'watch.Afternoon': 'дневная',
  'watch.Evening': 'вечерняя',
  'watch.Night': 'ночная',
};

const TABLES: Record<LogLocale, Record<LogMessageKey, Message>> = { en, ru };
const pluralRules = new Map<LogLocale, Intl.PluralRules>();

function pick(locale: LogLocale, message: Message, count: unknown): string {
  if (typeof message === 'string') return message;
  let rules = pluralRules.get(locale);
  if (!rules) pluralRules.set(locale, (rules = new Intl.PluralRules(locale)));
  return message[rules.select(Number(count)) as keyof Plural] ?? message.other;
}

export type LogT = (key: LogMessageKey, params?: Params) => string;

/** A translator for one locale; unknown locales fall back to English. Missing params stay as `{name}`. */
export function logT(locale: LogLocale = 'en'): LogT {
  const loc: LogLocale = locale in TABLES ? locale : 'en';
  return (key, params) => {
    const text = pick(loc, TABLES[loc][key], params?.count);
    return params
      ? text.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m))
      : text;
  };
}

const READING = /^Day (\d+), (Morning|Afternoon|Evening|Night) Watch(?:, Turn (\d+))?$/;
const READING_TURN: Record<LogLocale, string> = { en: ', Turn {turn}', ru: ', ход {turn}' };

/**
 * Clock readings are stored in log payloads in English ("Day 2, Evening Watch, Turn 3"). They are the app's
 * own wording, so they are re-rendered for other locales; anything that doesn't match is shown as stored.
 */
export function localizeReading(reading: string | null, locale: LogLocale = 'en'): string | null {
  if (reading === null || locale === 'en') return reading;
  const m = READING.exec(reading);
  if (!m) return reading;
  const t = logT(locale);
  const point = t('spanPoint', { day: m[1]!, watch: t(`watch.${m[2]}` as LogMessageKey) });
  return m[3] ? point + READING_TURN[locale].replace('{turn}', m[3]) : point;
}
