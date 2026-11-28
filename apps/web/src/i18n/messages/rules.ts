import { defineMessages } from '../core';

/** Rules reference chrome. The SRD text itself (sections, headings, creatures, condition passages) stays English. */
export const rules = defineMessages(
  {
    title: 'Rules reference',
    intro:
      'The Mausritter SRD, arranged for quick lookups at the table: how to play, inventory, magic, gear and the GM’s procedures.',
    untranslatedNote: 'The rules text is the English SRD (CC BY 4.0); no translation yet.',
    creatures: 'Creatures',
    creaturesBlurb: 'Stat blocks, wants and d6 variants for the SRD’s creatures.',
    conditions: 'Conditions',
    conditionsBlurb: 'How each Condition is gained or removed, as the SRD describes it.',
    backToRules: '← Rules reference',
    sections: 'Sections',
    conditionsInDetail: 'Conditions in detail →',
    srdRef: 'SRD · {ref}',
    poorWeather: 'poor weather for travel',
    poorWeatherNote: '⚠ marks the weather the SRD highlights as poor for travel.',
    conditionCardsLead: 'What each Condition does, and what clears it, is printed on the condition cards.',
    conditionCardsText:
      'That text is not part of the free SRD, so it is not shown here; use your cards. Below is everything the SRD itself says about how each Condition is gained or removed.',
    warbandScale: 'warband scale',
    stats: '{hp} HP · STR {str} · DEX {dex} · WIL {wil}',
    armour: 'Armour {armour}',
    attacks: 'Attacks:',
    criticalDamage: 'Critical damage:',
    wants: 'Wants',
    searchLabel: 'Search the rules',
    searchPlaceholder: 'Search the rules — e.g. encumbered, torches, miscast',
    nothingMatches: 'Nothing matches “{query}”.',
    attribution:
      'Rules text from the Mausritter System Reference Document 2.3 by Losing Games and Isaac Williams, licensed under CC BY 4.0. Transcribed without changes except that links were reduced to their text.',
  },
  {
    ru: {
      title: 'Справочник правил',
      intro:
        'SRD Mausritter, собранный для быстрых справок за столом: как играть, снаряжение, магия, предметы и процедуры ведущего.',
      untranslatedNote: 'Текст правил — английский SRD (CC BY 4.0); перевод пока не готов.',
      creatures: 'Существа',
      creaturesBlurb: 'Характеристики, желания и варианты d6 для существ из SRD.',
      conditions: 'Состояния',
      conditionsBlurb: 'Как каждое состояние получают и снимают — так, как это описывает SRD.',
      backToRules: '← Справочник правил',
      sections: 'Разделы',
      conditionsInDetail: 'Подробнее о состояниях →',
      srdRef: 'SRD · {ref}',
      poorWeather: 'плохая погода для путешествий',
      poorWeatherNote: '⚠ отмечает погоду, которую SRD выделяет как плохую для путешествий.',
      conditionCardsLead: 'Что делает каждое состояние и что его снимает, напечатано на карточках состояний.',
      conditionCardsText:
        'Этого текста нет в бесплатном SRD, поэтому здесь его нет — пользуйтесь карточками. Ниже собрано всё, что сам SRD говорит о том, как состояния получают и снимают.',
      warbandScale: 'масштаб боевого отряда',
      stats: '{hp} ОЗ · СИЛ {str} · ЛОВ {dex} · ВОЛ {wil}',
      armour: 'Броня {armour}',
      attacks: 'Атаки:',
      criticalDamage: 'Критический урон:',
      wants: 'Желания:',
      searchLabel: 'Поиск по правилам',
      searchPlaceholder: 'Поиск по правилам (на английском) — например, encumbered, torches, miscast',
      nothingMatches: 'По запросу «{query}» ничего не найдено.',
      attribution:
        'Текст правил взят из Mausritter System Reference Document 2.3 (авторы — Losing Games и Isaac Williams), лицензия CC BY 4.0. Перенесён без изменений, только ссылки заменены их текстом.',
    },
  },
);
