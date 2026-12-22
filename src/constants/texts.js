const RUSSIAN_TEXTS = {
  FEEDBACK_USER: "Пользователь",
  FEEDBACK_NO_USERNAME: "нет username",
  FEEDBACK_HEADER: "📬 <b>Новый ответ на рассылку!</b>",
  FEEDBACK_FROM: "От",
  FEEDBACK_PROMPT: "Следующее сообщение (текст, фото или видео) получит администратор бота.",
  FEEDBACK_FAILED: "Отправка не подтверждена. Чтобы попробовать ещё раз, нажми «Ответить».",
  FIRST_RUN: "Первое напоминание",
  EXPIRED_POINTER: "Открой новую карточку: этот указатель больше недоступен.",
  MENU: {
    START: `👋 Привет!

Я — бот для осознанности и выработки привычек.
Буду напоминать о том, что важно.

🧘‍♀️ «Указатели» — мудрые цитаты и практические подсказки для возвращения внимания в настоящий момент (недвойственность, дзен)
⏳ Своё напоминание — текст, 📷 фото или 🎬 видео с любой частотой
`,
    MAIN: '🏠 Главное меню',
    SETTINGS: '⚙️ Настройки:',
    REMINDERS: '⏳ Напоминания 👇',
    HELP: `📖 Справка по боту:

🧘‍♀️ «Указатели» — мудрые мысли, цитаты и подсказки для возвращения внимания в настоящий момент (недвойственность, дзен, осознанность)
⏳ «Напоминания» — создание и управление напоминаниями (текст, фото, видео)
⚙️ «Настройки» — часовой пояс, тихие часы, язык и день рождения

💡 Чтобы создать напоминание, нажми «⏳ Напоминания» ➡️ «➕ Создать». Можно указать интервал в минутах или точное время (например, 09:00).`,
    ONBOARDING_TIMEZONE_PROMPT: (
      timezone,
      quietHoursText = '23:00–08:00',
      languageName = '🇷🇺 Русский'
    ) =>
      `🌍 Твой часовой пояс: <b>${timezone}</b>\n🔕 Тихие часы: <b>${quietHoursText}</b> (рассчитываются по нему)\n🌐 Язык бота: <b>${languageName}</b>\n\nЕсли определился не твой язык или ты в другом регионе — настрой их ниже 👇`,
    ONBOARDING_TIMEZONE_BUTTON: '🌍 Выбрать часовой пояс',
    ONBOARDING_LANGUAGE_BUTTON: '🌐 Сменить язык / Change language',
    ONBOARDING_BIRTHDAY_BUTTON: '🎂 Указать день рождения'
  },

  POINTERS: {
    MENU_LABEL: 'Выбери случайный указатель, избранное или поиск.',
    EMPTY: 'Пока нет указателей.',
    FAVORITE_EMPTY:
      'У тебя пока нет избранных указателей. Читая случайные указатели, нажимай «⭐ В избранное», чтобы сохранить понравившиеся.',
    FAVORITE_ADDED: 'Добавлено в избранное ⭐',
    FAVORITE_REMOVED: 'Удалено из избранного',
    FAVORITE_REMINDER_EMPTY:
      'У тебя пока нет избранных указателей. Сначала добавь понравившиеся указатели в избранное.',
    FAVORITE_BADGE_INFO: 'Ты просматриваешь своё личное избранное ⭐',
    EXPIRE_BADGE_INFO:
      '⏳ Это сообщение автоматически исчезнет. Нажми «⭐ В избранное», чтобы сохранить его.',
    FAVORITE_TOAST: (current, total) =>
      total ? `⭐ Избранное: ${current} из ${total}` : '⭐ Режим: Избранное'
  },

  SEARCH: {
    HINT: '🔍 Введите текст для поиска, отрывок указателя или имя автора.\nУкажите текст для поиска или автора — бот найдет совпадения.\nПример: /find (или /f) Будда или /find [отрывок указателя]',
    NOT_FOUND: (query, lang) =>
      `❌ Указатели с текстом «${query}» (${lang.toUpperCase()}) не найдены.\n\nПопробуйте ввести другой текст, фрагмент указателя или автора.\nЛибо нажмите кнопку ниже, чтобы завершить поиск:`,
    NOT_FOUND_REPEAT: (query, lang) =>
      `⚠️ По запросу «${query}» (${lang.toUpperCase()}) по-прежнему ничего не найдено.\n\nПопробуйте:\n• ввести только основу слова (без окончаний)\n• указать имя автора (например, Будда, Лао-цзы, Махарши)\n• проверить выбранный язык\n\n⬇️ Введите другой запрос или завершите поиск:`,
    CANCEL_BUTTON: '❌ Завершить поиск',
    CANCELLED: 'Поиск завершён.',
    PAGINATION_STATUS: (total, shown) => `ℹ️ Найдено всего: ${total}. Показаны: 1–${shown}`,
    MORE_BUTTON: (remaining) => `Показать ещё (${remaining}) ➡️`,
    ALL_SHOWN: (total) => `✅ Показаны все найденные указатели (${total}).`,
    EXPIRED_SESSION: 'Поисковая сессия устарела. Отправьте /find (или /f) заново.'
  },

  REMINDERS: {
    NONE: 'У тебя нет напоминаний.',
    CREATED: 'Готово. Напоминание создано.',
    ASK_TEXT: 'Что будет приходить в напоминании?',
    ASK_TEXT_SUBTITLE: '✍️ Введи текст, выбери из предложенных или отправь 📷 фото / 🎬 видео',
    ASK_INTERVAL: 'Как часто напоминать:',
    ASK_INTERVAL_HINT:
      '⌨️ Можно выбрать кнопкой или ввести количество минут цифрами (или время, например 09:00)',
    ASK_DELETE_AFTER: '🗑 Автоудаление напоминания',
    ASK_DELETE_AFTER_HINT: '⌨️ Можно выбрать кнопкой или ввести количество секунд цифрами',
    MIN_INTERVAL: 'Минимум — 1 минута',
    MAX_INTERVAL: '⚠️ Максимальный интервал — 525 600 минут (1 год). Введи меньшее число минут.',
    LIMIT_REACHED:
      '⚠️ Достигнут лимит напоминаний (максимум 100). Удали неактуальные, чтобы создать новое.',
    INVALID_SECONDS: '⌨️ Введи количество секунд цифрами',
    CONFIRM_STATUS: 'Ты точно хочешь изменить статус напоминания?',
    NOT_FOUND: 'Напоминание не найдено',
    STATUS_UPDATED: 'Статус изменен',
    DELETED: 'Напоминание удалено',
    CONFIRM_DELETE_BUTTON: '🗑 Подтвердить',
    CANCEL_DELETE_BUTTON: '❌ Отмена',
    TEXT_TOO_LONG: '⚠️ Текст напоминания слишком длинный (максимум 4000 символов).',
    PHOTO_FALLBACK: '📷 Фотография',
    PHOTO_PREFIX: '📷 Фото',
    VIDEO_PREFIX: '🎬 Видео',
    AUTO_DELETE_DEFAULT_LABEL: 'автоудаление: через 10 сек',
    AUTO_DELETE_CUSTOM_PREFIX: 'автоудаление'
  },

  STATUS: {
    ACTIVE: '🟢 Активно',
    PAUSED: '⏸️ Пауза'
  },

  SETTINGS: {
    LANGUAGE_TITLE: '🌐 Выберите язык / Select language / Оберіть мову / Elige idioma:',
    LANGUAGE_CHANGED: '✅ Язык изменён на Русский',
    CUSTOMIZE_PROMPT: 'Нажми на нужный пункт для изменения:',
    TIMEZONE_REGION_PROMPT: '🌍 Выберите регион:',
    TIMEZONE_CITY_PROMPT: () => `🌍 Выберите город:`,
    TIMEZONE_SET: (tz) => `✅ Часовой пояс установлен:\n🌍 ${tz}`,
    QUIET_MENU_PROMPT:
      '🔕 <b>Расписание тихих часов</b>\n\nВ этот период напоминания не будут приходить.',
    QUIET_SET_PRESET: (start, end) => `✅ Часы тишины установлены: <b>${start}:00–${end}:00</b>`,
    QUIET_CUSTOM_PROMPT:
      '✍️ Введи часы тишины в формате <code>НАЧАЛО-КОНЕЦ</code> (например, <code>23-8</code>, <code>23:35-07:00</code> или <code>22:00-07:00</code>):',
    QUIET_CUSTOM_ERROR:
      '⚠️ Пожалуйста, укажите часы в формате <code>23-8</code>, <code>23:35-07:00</code> или <code>22:00-07:00</code>:',
    QUIET_RANGE_ERROR: '⚠️ Часы должны быть от 0 до 23, минуты от 0 до 59 и не совпадать:',
    QUIET_CUSTOM_SUCCESS: (start, end, startMinute = 0, endMinute = 0) => {
      const formattedStartHour = String(start).padStart(2, '0');
      const formattedStartMinute = String(startMinute).padStart(2, '0');
      const formattedEndHour = String(end).padStart(2, '0');
      const formattedEndMinute = String(endMinute).padStart(2, '0');
      return `✅ Часы тишины установлены: <b>${formattedStartHour}:${formattedStartMinute} - ${formattedEndHour}:${formattedEndMinute}</b>`;
    },
    QUIET_PRESETS: {
      early: '🌅 22:00 – 07:00 (Ранний)',
      standard: '🌙 23:00 – 08:00 (Стандартный)',
      nightOwl: '🦉 00:00 – 09:00 (Сова)',
      late: '🌌 01:00 – 10:00 (Поздний)',
      custom: '✍️ Задать своё время'
    },
    QUIET_STATUS: (enabled, range) =>
      enabled ? `🔕 Включены (${range})` : `🔔 Выключены (${range})`,
    BIRTHDAY_NOT_SET:
      'День рождения не указан. Укажи его, и в этот день я пришлю до восьми поздравлений с интервалом два часа.',
    BIRTHDAY_SET_VALUE: (formattedDate) => `Твой день рождения: <b>${formattedDate}</b>`,
    BIRTHDAY_SCHEDULE_INFO: (quietText) =>
      `В твой день рождения пришлю до 8 поздравлений с интервалом 2 часа с соблюдением тихих часов (${quietText}).`,
    BIRTHDAY_PROMPT: 'Напиши день и месяц, например 05.09. Год не нужен',
    BIRTHDAY_ERROR: '⚠️ Проверь дату: нужна существующая дата в формате ДД.ММ, например 05.09',
    BIRTHDAY_SAVED: (formattedDate) => `🎂 Запомнил, твой день рождения — ${formattedDate}`,
    BIRTHDAY_FEB29_NOTE: 'В невисокосные годы поздравим 28 февраля.',
    BIRTHDAY_DELETED: '🎂 Дата рождения удалена. Поздравления больше не придут.'
  },

  SUPPORT: `🛠 Техподдержка, обратная связь и пожелания:
👉 @pirial_mersus

Группа в Telegram: @dzenline

Если захочешь поблагодарить за бота или поддержать проект материально — напиши @Streamline6 ❤️`,

  SUPPORT_DIRECT: '💬 Поддержка (@pirial_mersus)',
  SUPPORT_COMMUNITY: '👥 Telegram Сообщество (@dzenline)',
  SUPPORT_THANKS: '❤️ Сказать спасибо (@Streamline6)',

  AUTH: {
    USER_NOT_FOUND: '❌ Ошибка: пользователь не найден',
    CODE_MESSAGE: (code) =>
      `🔐 Твой код для входа в приложение:\n\n<code>${code}</code>\n\n⏱ Код действителен 10 минут.\nВведи его в приложении для авторизации.`,
    GET_NEW_CODE_BUTTON: '🔄 Получить новый код',
    GENERIC_ERROR: '❌ Произошла ошибка. Попробуй позже.'
  },

  FALLBACK: {
    UNKNOWN_MESSAGE: 'Я не понял это сообщение. Пожалуйста, воспользуйся меню ниже 👇',
    OFFER_CREATE_REMINDER: '💡 Хочешь создать напоминание из этого текста?',
    BUTTON_CREATE_REMINDER: '➕ Создать напоминание с этим текстом'
  },

  ADMIN: {
    CANCEL_BROADCAST: '❌ Создание рассылки отменено.',
    BROADCAST_NOT_PENDING: 'Рассылка не ожидает подтверждения',
    SOURCE_MESSAGE_NOT_FOUND: 'Исходное сообщение не найдено',
    BROADCAST_STARTING: 'Запуск рассылки...',
    BROADCAST_STARTED: '🚀 Рассылка началась. По завершении придет отчет.',
    REPLY_CANCELLED: 'Отправка ответа отменена.',
    SPECIFY_POINTER_NUMBER: '⚠️ Укажите номер указателя. Пример: /p 42 или получить pointer 42',
    POINTER_NOT_FOUND: (number, lang) =>
      `❌ Указатель #${number} (${lang.toUpperCase()}) не найден в базе.`
  },

  FEEDBACK_SUCCESS: '✅ Твоё сообщение передано администратору. Большое спасибо за обратную связь!',

  INTERVALS: {
    OPTIONS: ['10 сек', '30 сек', '1 мин', 'Не удалять'],
    MAP: { '10 сек': 10, '30 сек': 30, '1 мин': 60 }
  }
};

const ENGLISH_TEXTS = {
  FEEDBACK_USER: "User",
  FEEDBACK_NO_USERNAME: "no username",
  FEEDBACK_HEADER: "📬 <b>New reply to your broadcast</b>",
  FEEDBACK_FROM: "From",
  FEEDBACK_PROMPT: "The bot administrator will receive your next message (text, photo or video).",
  FEEDBACK_FAILED: "Delivery was not confirmed. To try again, tap Reply.",
  FIRST_RUN: "First reminder",
  EXPIRED_POINTER: "Open a new card: this pointer is no longer available.",
  MENU: {
    START: `👋 Hello!

I am a bot for mindfulness and building habits.
I will remind you about what truly matters.

🧘‍♀️ "Pointers" — wise quotes and practical clues to return your attention to the present moment (non-duality, Zen)
⏳ Custom reminder — text, 📷 photo, or 🎬 video at any frequency
`,
    MAIN: '🏠 Main menu',
    SETTINGS: '⚙️ Settings:',
    REMINDERS: '⏳ Reminders 👇',
    HELP: `📖 Bot help:

🧘‍♀️ "Pointers" — wise thoughts, quotes, and clues to return attention to the present moment (non-duality, Zen, mindfulness)
⏳ "Reminders" — create and manage reminders (text, photo, video)
⚙️ "Settings" — timezone, quiet hours, language and birthday

💡 To create a reminder, press "⏳ Reminders" ➡️ "➕ Create". You can set interval in minutes or exact daily time (e.g., 09:00).`,
    ONBOARDING_TIMEZONE_PROMPT: (
      timezone,
      quietHoursText = '23:00–08:00',
      languageName = '🇬🇧 English'
    ) =>
      `🌍 Your timezone: <b>${timezone}</b>\n🔕 Quiet hours: <b>${quietHoursText}</b> (calculated based on it)\n🌐 Bot language: <b>${languageName}</b>\n\nIf your language is different or you are in another region, customize them below 👇`,
    ONBOARDING_TIMEZONE_BUTTON: '🌍 Choose timezone',
    ONBOARDING_LANGUAGE_BUTTON: '🌐 Change language / Сменить язык',
    ONBOARDING_BIRTHDAY_BUTTON: '🎂 Add birthday'
  },

  POINTERS: {
    MENU_LABEL: 'Choose a random pointer, favorites or search.',
    EMPTY: 'No pointers yet.',
    FAVORITE_EMPTY:
      'You have no favorite pointers yet. While reading pointers, click "⭐ To favorites" to save them.',
    FAVORITE_ADDED: 'Added to favorites ⭐',
    FAVORITE_REMOVED: 'Removed from favorites',
    FAVORITE_REMINDER_EMPTY:
      'You have no favorite pointers yet. First add pointers to your favorites.',
    FAVORITE_BADGE_INFO: 'You are browsing your personal favorites ⭐',
    EXPIRE_BADGE_INFO:
      '⏳ This message will disappear automatically. Click "⭐ To favorites" to save it.',
    FAVORITE_TOAST: (current, total) =>
      total ? `⭐ Favorites: ${current} of ${total}` : '⭐ Mode: Favorites'
  },

  SEARCH: {
    HINT: '🔍 Enter text, pointer excerpt or author name to search.\nSpecify search text or author, and the bot will find matches.\nExample: /find (or /f) Buddha or /find [pointer excerpt]',
    NOT_FOUND: (query, lang) =>
      `❌ Pointers matching «${query}» (${lang.toUpperCase()}) not found.\n\nTry entering a different text, pointer excerpt, or author.\nOr click the button below to cancel search:`,
    NOT_FOUND_REPEAT: (query, lang) =>
      `⚠️ Still no pointers found for «${query}» (${lang.toUpperCase()}).\n\nTry:\n• entering the word root without endings\n• specifying an author name (e.g. Buddha, Lao Tzu, Maharshi)\n• checking search language\n\n⬇️ Enter a different query or cancel search:`,
    CANCEL_BUTTON: '❌ Cancel search',
    CANCELLED: 'Search cancelled.',
    PAGINATION_STATUS: (total, shown) => `ℹ️ Total found: ${total}. Shown: 1–${shown}`,
    MORE_BUTTON: (remaining) => `Show more (${remaining}) ➡️`,
    ALL_SHOWN: (total) => `✅ All found pointers shown (${total}).`,
    EXPIRED_SESSION: 'Search session expired. Send /find (or /f) again.'
  },

  REMINDERS: {
    NONE: 'You have no reminders.',
    CREATED: 'Done. Reminder created.',
    ASK_TEXT: 'What should the reminder say?',
    ASK_TEXT_SUBTITLE: '✍️ Type text, choose from suggestions or send 📷 photo / 🎬 video',
    ASK_INTERVAL: 'How often to remind:',
    ASK_INTERVAL_HINT: '⌨️ You can select with a button, enter minutes or time (e.g., 09:00)',
    ASK_DELETE_AFTER: '🗑 Auto-delete reminder',
    ASK_DELETE_AFTER_HINT: '⌨️ You can select with a button or type the number of seconds',
    MIN_INTERVAL: 'Minimum — 1 minute',
    MAX_INTERVAL:
      '⚠️ Maximum interval is 525,600 minutes (1 year). Enter a smaller number of minutes.',
    LIMIT_REACHED: '⚠️ Reminder limit reached (maximum 100). Delete old ones to create a new one.',
    INVALID_SECONDS: '⌨️ Enter the number of seconds as digits',
    CONFIRM_STATUS: 'Are you sure you want to change the reminder status?',
    NOT_FOUND: 'Reminder not found',
    STATUS_UPDATED: 'Status updated',
    DELETED: 'Reminder deleted',
    CONFIRM_DELETE_BUTTON: '🗑 Confirm',
    CANCEL_DELETE_BUTTON: '❌ Cancel',
    TEXT_TOO_LONG: '⚠️ Reminder text is too long (maximum 4000 characters).',
    PHOTO_FALLBACK: '📷 Photo',
    PHOTO_PREFIX: '📷 Photo',
    VIDEO_PREFIX: '🎬 Video',
    AUTO_DELETE_DEFAULT_LABEL: 'auto-delete: in 10 sec',
    AUTO_DELETE_CUSTOM_PREFIX: 'auto-delete'
  },

  STATUS: {
    ACTIVE: '🟢 Active',
    PAUSED: '⏸️ Paused'
  },

  SETTINGS: {
    LANGUAGE_TITLE: '🌐 Выберите язык / Select language / Оберіть мову / Elige idioma:',
    LANGUAGE_CHANGED: '✅ Language switched to English',
    CUSTOMIZE_PROMPT: 'Tap an option below to customize:',
    TIMEZONE_REGION_PROMPT: '🌍 Select region:',
    TIMEZONE_CITY_PROMPT: () => `🌍 Select city:`,
    TIMEZONE_SET: (tz) => `✅ Timezone set:\n🌍 ${tz}`,
    QUIET_MENU_PROMPT: '🔕 <b>Quiet hours</b>\n\nDuring this period, reminders will not be sent.',
    QUIET_SET_PRESET: (start, end) => `✅ Quiet hours set: <b>${start}:00–${end}:00</b>`,
    QUIET_CUSTOM_PROMPT:
      '✍️ Enter quiet hours as <code>START-END</code> (e.g. <code>23-8</code>, <code>23:35-07:00</code> or <code>22:00-07:00</code>):',
    QUIET_CUSTOM_ERROR:
      '⚠️ Please specify hours in format <code>23-8</code>, <code>23:35-07:00</code> or <code>22:00-07:00</code>:',
    QUIET_RANGE_ERROR:
      '⚠️ Hours must be between 0 and 23, minutes between 0 and 59, and must not match:',
    QUIET_CUSTOM_SUCCESS: (start, end, startMinute = 0, endMinute = 0) => {
      const formattedStartHour = String(start).padStart(2, '0');
      const formattedStartMinute = String(startMinute).padStart(2, '0');
      const formattedEndHour = String(end).padStart(2, '0');
      const formattedEndMinute = String(endMinute).padStart(2, '0');
      return `✅ Custom quiet hours set: <b>${formattedStartHour}:${formattedStartMinute} - ${formattedEndHour}:${formattedEndMinute}</b>`;
    },
    QUIET_PRESETS: {
      early: '🌅 22:00 – 07:00 (Early)',
      standard: '🌙 23:00 – 08:00 (Standard)',
      nightOwl: '🦉 00:00 – 09:00 (Night Owl)',
      late: '🌌 01:00 – 10:00 (Late)',
      custom: '✍️ Custom schedule'
    },
    QUIET_STATUS: (enabled, range) =>
      enabled ? `🔕 Enabled (${range})` : `🔔 Disabled (${range})`,
    BIRTHDAY_NOT_SET:
      "No birthday set. Add it and I'll send up to eight greetings on that day, two hours apart.",
    BIRTHDAY_SET_VALUE: (formattedDate) => `Your birthday: <b>${formattedDate}</b>`,
    BIRTHDAY_SCHEDULE_INFO: (quietText) =>
      `On your birthday I'll send up to 8 greetings, two hours apart, respecting your quiet hours (${quietText}).`,
    BIRTHDAY_PROMPT: 'Write the day and month, e.g. 05.09. The year is not needed',
    BIRTHDAY_ERROR: '⚠️ Please check the date: use a valid date in DD.MM format, e.g. 05.09',
    BIRTHDAY_SAVED: (formattedDate) => `🎂 Got it, your birthday is ${formattedDate}`,
    BIRTHDAY_FEB29_NOTE: 'In non-leap years we will celebrate on 28 February.',
    BIRTHDAY_DELETED: '🎂 Birthday deleted. No more birthday greetings will be sent.'
  },

  SUPPORT: `🛠 Support, feedback & suggestions:
👉 @pirial_mersus

Telegram community: @dzenline

If you would like to say thanks for the bot or support the project financially - message @Streamline6 ❤️`,

  SUPPORT_DIRECT: '💬 Support (@pirial_mersus)',
  SUPPORT_COMMUNITY: '👥 Telegram Community (@dzenline)',
  SUPPORT_THANKS: '❤️ Say Thanks (@Streamline6)',

  AUTH: {
    USER_NOT_FOUND: '❌ Error: user not found',
    CODE_MESSAGE: (code) =>
      `🔐 Your code to sign in to the app:\n\n<code>${code}</code>\n\n⏱ The code is valid for 10 minutes.\nEnter it in the app to sign in.`,
    GET_NEW_CODE_BUTTON: '🔄 Get new code',
    GENERIC_ERROR: '❌ An error occurred. Please try again later.'
  },

  FALLBACK: {
    UNKNOWN_MESSAGE: "I didn't understand that message. Please use the menu below 👇",
    OFFER_CREATE_REMINDER: '💡 Would you like to create a reminder from this text?',
    BUTTON_CREATE_REMINDER: '➕ Create reminder with this text'
  },

  ADMIN: {
    CANCEL_BROADCAST: '❌ Создание рассылки отменено.',
    BROADCAST_NOT_PENDING: 'Рассылка не ожидает подтверждения',
    SOURCE_MESSAGE_NOT_FOUND: 'Исходное сообщение не найдено',
    BROADCAST_STARTING: 'Запуск рассылки...',
    BROADCAST_STARTED: '🚀 Рассылка началась. По завершении придет отчет.',
    REPLY_CANCELLED: 'Отправка ответа отменена.',
    SPECIFY_POINTER_NUMBER: '⚠️ Укажите номер указателя. Пример: /p 42 или получить pointer 42',
    POINTER_NOT_FOUND: (number, lang) =>
      `❌ Указатель #${number} (${lang.toUpperCase()}) не найден в базе.`
  },

  FEEDBACK_SUCCESS:
    '✅ Your message has been forwarded to the administrator. Thank you for your feedback!',

  INTERVALS: {
    OPTIONS: ['10 sec', '30 sec', '1 min', 'Do not delete'],
    MAP: { '10 sec': 10, '30 sec': 30, '1 min': 60 }
  }
};

const UKRAINIAN_TEXTS = {
  FEEDBACK_USER: "Користувач",
  FEEDBACK_NO_USERNAME: "без імені користувача",
  FEEDBACK_HEADER: "📬 <b>Нова відповідь на розсилку</b>",
  FEEDBACK_FROM: "Від",
  FEEDBACK_PROMPT: "Наступне повідомлення (текст, фото або відео) отримає адміністратор бота.",
  FEEDBACK_FAILED: "Надсилання не підтверджено. Щоб спробувати ще раз, натисни «Відповісти».",
  FIRST_RUN: "Перше нагадування",
  EXPIRED_POINTER: "Відкрий нову картку: цей вказівник більше недоступний.",
  MENU: {
    START: `👋 Привіт!

Я — бот для усвідомленості та вироблення звичок.
Я нагадуватиму про те, що важливо.

🧘‍♀️ «Вказівники» — мудрі цитати та практичні підказки для повернення уваги в теперішній момент (недвоїстість, дзен)
⏳ Власне нагадування — текст, 📷 фото або 🎬 відео з будь-якою частотою
`,
    MAIN: '🏠 Головне меню',
    SETTINGS: '⚙️ Налаштування:',
    REMINDERS: '⏳ Керування нагадуваннями 👇',
    HELP: `📖 Довідка по боту:

🧘‍♀️ «Вказівники» — мудрі думки, цитати та підказки для повернення уваги в теперішній момент (недвоїстість, дзен, усвідомленість)
⏳ «Нагадування» — створення та керування нагадуваннями (текст, фото, відео)
⚙️ «Налаштування» — часовий пояс, тихі години, мова та день народження

💡 Щоб створити нагадування, натисни «⏳ Нагадування» ➡️ «➕ Створити». Можна вказати інтервал у хвилинах або точний час (наприклад, 09:00).`,
    ONBOARDING_TIMEZONE_PROMPT: (
      timezone,
      quietHoursText = '23:00–08:00',
      languageName = '🇺🇦 Українська'
    ) =>
      `🌍 Твій часовий пояс: <b>${timezone}</b>\n🔕 Тихі години: <b>${quietHoursText}</b> (розраховуються за ним)\n🌐 Мова бота: <b>${languageName}</b>\n\nЯкщо мова визначилася невірно або ти в іншому регіоні — налаштуй їх нижче 👇`,
    ONBOARDING_TIMEZONE_BUTTON: '🌍 Обрати часовий пояс',
    ONBOARDING_LANGUAGE_BUTTON: '🌐 Змінити мову / Change language',
    ONBOARDING_BIRTHDAY_BUTTON: '🎂 Вказати день народження'
  },

  POINTERS: {
    MENU_LABEL: 'Вибери випадковий вказівник, обране або пошук.',
    EMPTY: 'Поки немає вказівників.',
    FAVORITE_EMPTY:
      'У тебе поки немає обраних вказівників. Читаючи випадкові вказівники, натискай «⭐ До обраного», щоб зберегти ті, що сподобалися.',
    FAVORITE_ADDED: 'Додано до обраного ⭐',
    FAVORITE_REMOVED: 'Вилучено з обраного',
    FAVORITE_REMINDER_EMPTY:
      'У тебе поки немає обраних вказівників. Спочатку додай вказівники, що сподобалися, до обраного.',
    FAVORITE_BADGE_INFO: 'Ти переглядаєш своє особисте обране ⭐',
    EXPIRE_BADGE_INFO:
      '⏳ Це повідомлення автоматично зникне. Натисни «⭐ До обраного», щоб зберегти його.',
    FAVORITE_TOAST: (current, total) =>
      total ? `⭐ Обране: ${current} з ${total}` : '⭐ Режим: Обране'
  },

  SEARCH: {
    HINT: "🔍 Введіть текст для пошуку, уривок вказівника або ім'я автора.\nВкажіть текст для пошуку або автора — бот знайде збіги.\nПриклад: /find (або /f) Будда або /find [уривок вказівника]",
    NOT_FOUND: (query, lang) =>
      `❌ Вказівники за запитом «${query}» (${lang.toUpperCase()}) не знайдені.\n\nСпробуйте ввести інший текст, уривок вказівника або автора.\nАбо натисніть кнопку нижче, щоб завершити пошук:`,
    NOT_FOUND_REPEAT: (query, lang) =>
      `⚠️ За запитом «${query}» (${lang.toUpperCase()}) як і раніше нічого не знайдено.\n\nСпробуйте:\n• ввести лише основу слова (без закінчень)\n• вказати ім'я автора (наприклад, Будда, Лао-цзи, Махарші)\n• перевірити мову пошуку\n\n⬇️ Введіть інший запит або завершіть пошук:`,
    CANCEL_BUTTON: '❌ Завершити пошук',
    CANCELLED: 'Пошук завершено.',
    PAGINATION_STATUS: (total, shown) => `ℹ️ Всього знайдено: ${total}. Показано: 1–${shown}`,
    MORE_BUTTON: (remaining) => `Показати ще (${remaining}) ➡️`,
    ALL_SHOWN: (total) => `✅ Показано всі знайдені вказівники (${total}).`,
    EXPIRED_SESSION: 'Пошукова сесія застаріла. Надішліть /find (або /f) знову.'
  },

  REMINDERS: {
    NONE: 'У тебе немає нагадувань.',
    CREATED: 'Готово. Нагадування створено.',
    ASK_TEXT: 'Що приходитиме в нагадуванні?',
    ASK_TEXT_SUBTITLE: '✍️ Введи текст, обери із запропонованих або надішли 📷 фото / 🎬 відео',
    ASK_INTERVAL: 'Як часто нагадувати:',
    ASK_INTERVAL_HINT:
      '⌨️ Можна вибрати кнопкою, ввести кількість хвилин або час (наприклад, 09:00)',
    ASK_DELETE_AFTER: '🗑 Автовидалення нагадування',
    ASK_DELETE_AFTER_HINT: '⌨️ Можна вибрати кнопкою або ввести кількість секунд цифрами',
    MIN_INTERVAL: 'Мінімум — 1 хвилина',
    MAX_INTERVAL:
      '⚠️ Максимальний інтервал — 525 600 хвилин (1 рік). Введи меншу кількість хвилин.',
    LIMIT_REACHED:
      '⚠️ Досягнуто ліміт нагадувань (максимум 100). Видали неактуальні, щоб створити нове.',
    INVALID_SECONDS: '⌨️ Введи кількість секунд цифрами',
    CONFIRM_STATUS: 'Ти дійсно хочеш змінити статус нагадування?',
    NOT_FOUND: 'Нагадування не знайдено',
    STATUS_UPDATED: 'Статус змінено',
    DELETED: 'Нагадування видалено',
    CONFIRM_DELETE_BUTTON: '🗑 Підтвердити',
    CANCEL_DELETE_BUTTON: '❌ Скасувати',
    TEXT_TOO_LONG: '⚠️ Текст нагадування занадто довгий (максимум 4000 символів).',
    PHOTO_FALLBACK: '📷 Фотографія',
    PHOTO_PREFIX: '📷 Фото',
    VIDEO_PREFIX: '🎬 Відео',
    AUTO_DELETE_DEFAULT_LABEL: 'автовидалення: через 10 сек',
    AUTO_DELETE_CUSTOM_PREFIX: 'автовидалення'
  },

  STATUS: {
    ACTIVE: '🟢 Активно',
    PAUSED: '⏸️ Пауза'
  },

  SETTINGS: {
    LANGUAGE_TITLE: '🌐 Выберите язык / Select language / Оберіть мову / Elige idioma:',
    LANGUAGE_CHANGED: '✅ Мову змінено на Українську',
    CUSTOMIZE_PROMPT: 'Обери потрібний пункт для зміни:',
    TIMEZONE_REGION_PROMPT: '🌍 Оберіть регіон:',
    TIMEZONE_CITY_PROMPT: () => `🌍 Оберіть місто:`,
    TIMEZONE_SET: (tz) => `✅ Часовий пояс встановлено:\n🌍 ${tz}`,
    QUIET_MENU_PROMPT: '🔕 <b>Години тиші</b>\n\nУ цей період нагадування не приходитимуть.',
    QUIET_SET_PRESET: (start, end) => `✅ Години тиші встановлено: <b>${start}:00–${end}:00</b>`,
    QUIET_CUSTOM_PROMPT:
      '✍️ Введи години тиші у форматі <code>ПОЧАТОК-КІНЕЦЬ</code> (наприклад, <code>23-8</code>, <code>23:35-07:00</code> або <code>22:00-07:00</code>):',
    QUIET_CUSTOM_ERROR:
      '⚠️ Будь ласка, вкажи години у форматі <code>23-8</code>, <code>23:35-07:00</code> або <code>22:00-07:00</code>:',
    QUIET_RANGE_ERROR: '⚠️ Години мають бути від 0 до 23, хвилини від 0 до 59 і не збігатися:',
    QUIET_CUSTOM_SUCCESS: (start, end, startMinute = 0, endMinute = 0) => {
      const formattedStartHour = String(start).padStart(2, '0');
      const formattedStartMinute = String(startMinute).padStart(2, '0');
      const formattedEndHour = String(end).padStart(2, '0');
      const formattedEndMinute = String(endMinute).padStart(2, '0');
      return `✅ Години тиші встановлено: <b>${formattedStartHour}:${formattedStartMinute} - ${formattedEndHour}:${formattedEndMinute}</b>`;
    },
    QUIET_PRESETS: {
      early: '🌅 22:00 – 07:00 (Ранній)',
      standard: '🌙 23:00 – 08:00 (Стандартний)',
      nightOwl: '🦉 00:00 – 09:00 (Нічна сова)',
      late: '🌌 01:00 – 10:00 (Пізній)',
      custom: '✍️ Вказати свій час'
    },
    QUIET_STATUS: (enabled, range) =>
      enabled ? `🔕 Увімкнено (${range})` : `🔔 Вимкнено (${range})`,
    BIRTHDAY_NOT_SET:
      'День народження не вказано. Вкажи його, і цього дня я надішлю до восьми привітань з інтервалом дві години.',
    BIRTHDAY_SET_VALUE: (formattedDate) => `Твій день народження: <b>${formattedDate}</b>`,
    BIRTHDAY_SCHEDULE_INFO: (quietText) =>
      `У твій день народження надішлю до 8 привітань з інтервалом 2 години з дотриманням тихих годин (${quietText}).`,
    BIRTHDAY_PROMPT: 'Напиши день і місяць, наприклад 05.09. Рік не потрібен',
    BIRTHDAY_ERROR: '⚠️ Перевір дату: потрібна наявна дата у форматі ДД.ММ, наприклад 05.09',
    BIRTHDAY_SAVED: (formattedDate) => `🎂 Запам’ятав, твій день народження — ${formattedDate}`,
    BIRTHDAY_FEB29_NOTE: 'У невисокосні роки привітаємо 28 лютого.',
    BIRTHDAY_DELETED: '🎂 Дату народження видалено. Привітання більше не надходитимуть.'
  },

  SUPPORT: `🛠 Техпідтримка, зворотний зв'язок та побажання:
👉 @pirial_mersus

Група в Telegram: @dzenline

Якщо захочеш подякувати за бота або підтримати проєкт матеріально — напиши @Streamline6 ❤️`,

  SUPPORT_DIRECT: '💬 Підтримка (@pirial_mersus)',
  SUPPORT_COMMUNITY: '👥 Telegram Спільнота (@dzenline)',
  SUPPORT_THANKS: '❤️ Подякувати (@Streamline6)',

  AUTH: {
    USER_NOT_FOUND: '❌ Помилка: користувача не знайдено',
    CODE_MESSAGE: (code) =>
      `🔐 Твій код для входу в застосунок:\n\n<code>${code}</code>\n\n⏱ Код діє 10 хвилин.\nВведи його в застосунку для авторизації.`,
    GET_NEW_CODE_BUTTON: '🔄 Отримати новий код',
    GENERIC_ERROR: '❌ Сталася помилка. Спробуй пізніше.'
  },

  FALLBACK: {
    UNKNOWN_MESSAGE: 'Я не зрозумів це повідомлення. Будь ласка, скористайся меню нижче 👇',
    OFFER_CREATE_REMINDER: '💡 Бажаєш створити нагадування з цього тексту?',
    BUTTON_CREATE_REMINDER: '➕ Створити нагадування з цим текстом'
  },

  ADMIN: {
    CANCEL_BROADCAST: '❌ Створення розсилки скасовано.',
    BROADCAST_NOT_PENDING: 'Розсилка не очікує підтвердження',
    SOURCE_MESSAGE_NOT_FOUND: 'Вихідне повідомлення не знайдено',
    BROADCAST_STARTING: 'Запуск розсилки...',
    BROADCAST_STARTED: '🚀 Розсилка розпочалася. Після завершення надійде звіт.',
    REPLY_CANCELLED: 'Надсилання відповіді скасовано.',
    SPECIFY_POINTER_NUMBER: '⚠️ Вкажіть номер вказівника. Приклад: /p 42 або отримати pointer 42',
    POINTER_NOT_FOUND: (number, lang) =>
      `❌ Вказівник #${number} (${lang.toUpperCase()}) не знайдено в базі.`
  },

  FEEDBACK_SUCCESS:
    '✅ Твоє повідомлення передано адміністратору. Щиро дякуємо за зворотний зв’язок!',

  INTERVALS: {
    OPTIONS: ['10 сек', '30 сек', '1 хв', 'Не видаляти'],
    MAP: { '10 сек': 10, '30 сек': 30, '1 хв': 60 }
  }
};

const SPANISH_TEXTS = {
  FEEDBACK_USER: "Usuario",
  FEEDBACK_NO_USERNAME: "sin nombre de usuario",
  FEEDBACK_HEADER: "📬 <b>Nueva respuesta a tu difusión</b>",
  FEEDBACK_FROM: "De",
  FEEDBACK_PROMPT: "El administrador del bot recibirá tu próximo mensaje (texto, foto o vídeo).",
  FEEDBACK_FAILED: "No se ha confirmado el envío. Para volver a intentarlo, pulsa Responder.",
  FIRST_RUN: "Primer recordatorio",
  EXPIRED_POINTER: "Abre una tarjeta nueva: este puntero ya no está disponible.",
  MENU: {
    START: `👋 ¡Hola!

Soy un bot para la atención plena y el desarrollo de hábitos.
Te recordaré lo que verdaderamente importa.

🧘‍♀️ «Punteros» — citas sabias y pistas prácticas para devolver tu atención al momento presente (no-dualidad, Zen)
⏳ Recordatorio personalizado — texto, 📷 foto o 🎬 video con cualquier frecuencia
`,
    MAIN: '🏠 Menú principal',
    SETTINGS: '⚙️ Ajustes:',
    REMINDERS: '⏳ Gestión de recordatorios 👇',
    HELP: `📖 Ayuda del bot:

🧘‍♀️ «Punteros» — pensamientos sabios, citas y pistas para devolver la atención al momento presente (no-dualidad, Zen, atención plena)
⏳ «Recordatorios» — crear y gestionar recordatorios (texto, foto, video)
⚙️ «Ajustes» — zona horaria, horas de silencio, idioma y cumpleaños

💡 Para crear un recordatorio, presiona «⏳ Recordatorios» ➡️ «➕ Crear». Puedes indicar el intervalo en minutos o la hora exacta (por ejemplo, 09:00).`,
    ONBOARDING_TIMEZONE_PROMPT: (
      timezone,
      quietHoursText = '23:00–08:00',
      languageName = '🇪🇸 Español'
    ) =>
      `🌍 Tu zona horaria: <b>${timezone}</b>\n🔕 Horas de silencio: <b>${quietHoursText}</b> (calculadas en base a ella)\n🌐 Idioma del bot: <b>${languageName}</b>\n\nSi el idioma no es el tuyo o estás en otra región, ajústalos abajo 👇`,
    ONBOARDING_TIMEZONE_BUTTON: '🌍 Elegir zona horaria',
    ONBOARDING_LANGUAGE_BUTTON: '🌐 Cambiar idioma / Change language',
    ONBOARDING_BIRTHDAY_BUTTON: '🎂 Indicar cumpleaños'
  },

  POINTERS: {
    MENU_LABEL: 'Elige un puntero al azar, favoritos o búsqueda.',
    EMPTY: 'Aún no hay punteros.',
    FAVORITE_EMPTY:
      'Aún no tienes punteros favoritos. Al leer punteros aleatorios, pulsa «⭐ A favoritos» para guardar los que te gusten.',
    FAVORITE_ADDED: 'Añadido a favoritos ⭐',
    FAVORITE_REMOVED: 'Eliminado de favoritos',
    FAVORITE_REMINDER_EMPTY:
      'Aún no tienes punteros favoritos. Primero añade los punteros que te gusten a favoritos.',
    FAVORITE_BADGE_INFO: 'Estás viendo tus favoritos personales ⭐',
    EXPIRE_BADGE_INFO:
      '⏳ Este mensaje desaparecerá automáticamente. Haz clic en "⭐ A favoritos" para guardarlo.',
    FAVORITE_TOAST: (current, total) =>
      total ? `⭐ Favoritos: ${current} de ${total}` : '⭐ Modo: Favoritos'
  },

  SEARCH: {
    HINT: '🔍 Introduce el texto de búsqueda, fragmento del puntero o nombre del autor.\nIndique el texto para buscar o el autor y el bot encontrará coincidencias.\nEjemplo: /find (o /f) Buda o /find [fragmento del puntero]',
    NOT_FOUND: (query, lang) =>
      `❌ No se encontraron punteros para «${query}» (${lang.toUpperCase()}).\n\nIntenta ingresar otro texto, fragmento de puntero o autor.\nO presiona el botón abajo para cancelar la búsqueda:`,
    NOT_FOUND_REPEAT: (query, lang) =>
      `⚠️ Aún no se encontraron punteros para «${query}» (${lang.toUpperCase()}).\n\nIntenta:\n• escribir solo la raíz de la palabra\n• especificar el autor (por ejemplo, Buda, Lao Tzu, Maharshi)\n• verificar el idioma de búsqueda\n\n⬇️ Ingresa otra consulta o cancela la búsqueda:`,
    CANCEL_BUTTON: '❌ Cancelar búsqueda',
    CANCELLED: 'Búsqueda cancelada.',
    PAGINATION_STATUS: (total, shown) => `ℹ️ Total encontrados: ${total}. Mostrados: 1–${shown}`,
    MORE_BUTTON: (remaining) => `Mostrar más (quedan ${remaining}) ➡️`,
    ALL_SHOWN: (total) => `✅ Se han mostrado todos los punteros encontrados (${total}).`,
    EXPIRED_SESSION: 'La sesión de búsqueda ha caducado. Envía /find (o /f) de nuevo.'
  },

  REMINDERS: {
    NONE: 'No tienes recordatorios.',
    CREATED: 'Listo. Recordatorio creado.',
    ASK_TEXT: '¿Qué mensaje llegará en el recordatorio?',
    ASK_TEXT_SUBTITLE: '✍️ Escribe el texto, elige una sugerencia o envía 📷 foto / 🎬 video',
    ASK_INTERVAL: 'Con qué frecuencia recordar:',
    ASK_INTERVAL_HINT:
      '⌨️ Puedes elegir con un botón, escribir minutos o una hora (por ejemplo, 09:00)',
    ASK_DELETE_AFTER: '🗑 Autoeliminación del recordatorio',
    ASK_DELETE_AFTER_HINT:
      '⌨️ Puedes elegir con un botón o escribir la cantidad de segundos en números',
    MIN_INTERVAL: 'Mínimo — 1 minuto',
    MAX_INTERVAL:
      '⚠️ El intervalo máximo es de 525 600 minutos (1 año). Ingresa un número menor de minutos.',
    LIMIT_REACHED:
      '⚠️ Límite de recordatorios alcanzado (máximo 100). Elimina los antiguos para crear uno nuevo.',
    INVALID_SECONDS: '⌨️ Introduce la cantidad de segundos en números',
    CONFIRM_STATUS: '¿Seguro que deseas cambiar el estado del recordatorio?',
    NOT_FOUND: 'Recordatorio no encontrado',
    STATUS_UPDATED: 'Estado actualizado',
    DELETED: 'Recordatorio eliminado',
    CONFIRM_DELETE_BUTTON: '🗑 Confirmar',
    CANCEL_DELETE_BUTTON: '❌ Cancelar',
    TEXT_TOO_LONG: '⚠️ El texto del recordatorio es demasiado largo (máximo 4000 caracteres).',
    PHOTO_FALLBACK: '📷 Foto',
    PHOTO_PREFIX: '📷 Foto',
    VIDEO_PREFIX: '🎬 Video',
    AUTO_DELETE_DEFAULT_LABEL: 'autoeliminación: en 10 seg',
    AUTO_DELETE_CUSTOM_PREFIX: 'autoeliminación'
  },

  STATUS: {
    ACTIVE: '🟢 Activo',
    PAUSED: '⏸️ Pausado'
  },

  SETTINGS: {
    LANGUAGE_TITLE: '🌐 Выберите язык / Select language / Оберіть мову / Elige idioma:',
    LANGUAGE_CHANGED: '✅ Idioma cambiado a Español',
    CUSTOMIZE_PROMPT: 'Toca una opción abajo para personalizar:',
    TIMEZONE_REGION_PROMPT: '🌍 Selecciona región:',
    TIMEZONE_CITY_PROMPT: () => `🌍 Selecciona ciudad:`,
    TIMEZONE_SET: (tz) => `✅ Zona horaria establecida:\n🌍 ${tz}`,
    QUIET_MENU_PROMPT:
      '🔕 <b>Horas de silencio</b>\n\nDurante este período no se enviarán recordatorios.',
    QUIET_SET_PRESET: (start, end) =>
      `✅ Horas de silencio configuradas: <b>${start}:00–${end}:00</b>`,
    QUIET_CUSTOM_PROMPT:
      '✍️ Introduce las horas de silencio en formato <code>INICIO-FIN</code> (ej. <code>23-8</code>, <code>23:35-07:00</code> o <code>22:00-07:00</code>):',
    QUIET_CUSTOM_ERROR:
      '⚠️ Por favor, indica las horas en formato <code>23-8</code>, <code>23:35-07:00</code> o <code>22:00-07:00</code>:',
    QUIET_RANGE_ERROR:
      '⚠️ Las horas deben estar entre 0 y 23, los minutos entre 0 y 59 y no coincidir:',
    QUIET_CUSTOM_SUCCESS: (start, end, startMinute = 0, endMinute = 0) => {
      const formattedStartHour = String(start).padStart(2, '0');
      const formattedStartMinute = String(startMinute).padStart(2, '0');
      const formattedEndHour = String(end).padStart(2, '0');
      const formattedEndMinute = String(endMinute).padStart(2, '0');
      return `✅ Horas de silencio configuradas: <b>${formattedStartHour}:${formattedStartMinute} - ${formattedEndHour}:${formattedEndMinute}</b>`;
    },
    QUIET_PRESETS: {
      early: '🌅 22:00 – 07:00 (Temprano)',
      standard: '🌙 23:00 – 08:00 (Estándar)',
      nightOwl: '🦉 00:00 – 09:00 (Noctámbulo)',
      late: '🌌 01:00 – 10:00 (Tardío)',
      custom: '✍️ Horario personalizado'
    },
    QUIET_STATUS: (enabled, range) =>
      enabled ? `🔕 Activado (${range})` : `🔔 Desactivado (${range})`,
    BIRTHDAY_NOT_SET:
      'No hay cumpleaños indicado. Añádelo y ese día enviaré hasta ocho felicitaciones con dos horas de intervalo.',
    BIRTHDAY_SET_VALUE: (formattedDate) => `Tu cumpleaños: <b>${formattedDate}</b>`,
    BIRTHDAY_SCHEDULE_INFO: (quietText) =>
      `En tu cumpleaños enviaré hasta 8 felicitaciones con 2 horas de intervalo respetando tus horas de silencio (${quietText}).`,
    BIRTHDAY_PROMPT: 'Escribe el día y el mes, por ejemplo 05.09. El año no hace falta',
    BIRTHDAY_ERROR: '⚠️ Revisa la fecha: usa una fecha válida en formato DD.MM, por ejemplo 05.09',
    BIRTHDAY_SAVED: (formattedDate) => `🎂 Entendido, tu cumpleaños es el ${formattedDate}`,
    BIRTHDAY_FEB29_NOTE: 'En los años no bisiestos celebraremos el 28 de febrero.',
    BIRTHDAY_DELETED: '🎂 Cumpleaños eliminado. Ya no se enviarán felicitaciones.'
  },

  SUPPORT: `🛠 Soporte técnico, comentarios y sugerencias:
👉 @pirial_mersus

Comunidad en Telegram: @dzenline

Si deseas agradecer por el bot o apoyar el proyecto económicamente - escribe a @Streamline6 ❤️`,

  SUPPORT_DIRECT: '💬 Soporte (@pirial_mersus)',
  SUPPORT_COMMUNITY: '👥 Comunidad de Telegram (@dzenline)',
  SUPPORT_THANKS: '❤️ Dar gracias (@Streamline6)',

  AUTH: {
    USER_NOT_FOUND: '❌ Error: usuario no encontrado',
    CODE_MESSAGE: (code) =>
      `🔐 Tu código para iniciar sesión en la aplicación:\n\n<code>${code}</code>\n\n⏱ El código es válido durante 10 minutos.\nIntrodúcelo en la aplicación para iniciar sesión.`,
    GET_NEW_CODE_BUTTON: '🔄 Obtener nuevo código',
    GENERIC_ERROR: '❌ Ocurrió un error. Inténtalo más tarde.'
  },

  FALLBACK: {
    UNKNOWN_MESSAGE: 'No entendí este mensaje. Por favor, utiliza el menú de abajo 👇',
    OFFER_CREATE_REMINDER: '💡 ¿Quieres crear un recordatorio a partir de este texto?',
    BUTTON_CREATE_REMINDER: '➕ Crear recordatorio con este texto'
  },

  ADMIN: {
    CANCEL_BROADCAST: '❌ Creación de difusión cancelada.',
    BROADCAST_NOT_PENDING: 'La difusión no está esperando confirmación',
    SOURCE_MESSAGE_NOT_FOUND: 'Mensaje de origen no encontrado',
    BROADCAST_STARTING: 'Iniciando difusión...',
    BROADCAST_STARTED: '🚀 La difusión ha comenzado. Al finalizar llegará un informe.',
    REPLY_CANCELLED: 'Envío de respuesta cancelado.',
    SPECIFY_POINTER_NUMBER: '⚠️ Indica el número de puntero. Ejemplo: /p 42 o get pointer 42',
    POINTER_NOT_FOUND: (number, lang) =>
      `❌ Puntero #${number} (${lang.toUpperCase()}) no encontrado en la base.`
  },

  FEEDBACK_SUCCESS:
    '✅ Tu mensaje ha sido enviado al administrador. ¡Muchas gracias por tus comentarios!',

  INTERVALS: {
    OPTIONS: ['10 seg', '30 seg', '1 min', 'No eliminar'],
    MAP: { '10 seg': 10, '30 seg': 30, '1 min': 60 }
  }
};

export const TEXTS = {
  ...RUSSIAN_TEXTS,
  ru: RUSSIAN_TEXTS,
  en: ENGLISH_TEXTS,
  uk: UKRAINIAN_TEXTS,
  es: SPANISH_TEXTS
};

export const getTexts = (language = 'ru') => {
  if (language === 'en') return ENGLISH_TEXTS;
  if (language === 'uk') return UKRAINIAN_TEXTS;
  if (language === 'es') return SPANISH_TEXTS;
  return RUSSIAN_TEXTS;
};

export const DO_NOT_DELETE_TEXTS = [
  RUSSIAN_TEXTS.INTERVALS.OPTIONS[3],
  ENGLISH_TEXTS.INTERVALS.OPTIONS[3],
  UKRAINIAN_TEXTS.INTERVALS.OPTIONS[3],
  SPANISH_TEXTS.INTERVALS.OPTIONS[3]
];

export const isDoNotDeleteText = (textValue) =>
  DO_NOT_DELETE_TEXTS.includes(typeof textValue === 'string' ? textValue.trim() : '');

export const COMBINED_AUTO_DELETE_MAP = {
  ...RUSSIAN_TEXTS.INTERVALS.MAP,
  ...ENGLISH_TEXTS.INTERVALS.MAP,
  ...UKRAINIAN_TEXTS.INTERVALS.MAP,
  ...SPANISH_TEXTS.INTERVALS.MAP
};
