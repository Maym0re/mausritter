import { defineMessages } from '../core';

/** Messages for RPC errors by code (contract messages are English, so the client localizes by code). */
export const errors = defineMessages(
  {
    sessionEnded: 'Your session has ended. Please sign in again.',
    tooMany: 'Too many requests. Wait a moment and try again.',
    server: 'The server had a problem. Please try again in a moment.',
    network: 'Can’t reach the server. Check your connection and try again.',
    generic: 'Something went wrong. Please try again.',
    FORBIDDEN: 'You aren’t allowed to do that.',
    NOT_FOUND: 'Not found. It may have been deleted.',
    VERSION_CONFLICT: 'Someone else changed this first. The latest version is loaded; try again.',
    LAST_GM: 'A campaign needs at least one GM.',
    BAD_REQUEST: 'Some of the values aren’t valid.',
  },
  {
    ru: {
      sessionEnded: 'Сессия закончилась. Войдите ещё раз.',
      tooMany: 'Слишком много запросов. Подождите немного и попробуйте снова.',
      server: 'На сервере что-то пошло не так. Попробуйте ещё раз через минуту.',
      network: 'Нет связи с сервером. Проверьте подключение и попробуйте снова.',
      generic: 'Что-то пошло не так. Попробуйте ещё раз.',
      FORBIDDEN: 'Это действие вам недоступно.',
      NOT_FOUND: 'Не найдено. Возможно, это уже удалили.',
      VERSION_CONFLICT: 'Кто-то изменил это раньше вас. Загружена свежая версия — попробуйте снова.',
      LAST_GM: 'В кампании должен остаться хотя бы один ведущий.',
      BAD_REQUEST: 'Некоторые значения указаны неверно.',
    },
  },
);
