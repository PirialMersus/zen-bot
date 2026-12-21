const RUSSIAN_BUTTONS = {
  POINTER: '🧘‍♀️ Указатели 🧘‍♂️',
  REMINDERS: '⏳ Напоминания',
  SUPPORT: '🛠 Техподдержка',
  TIMEZONE: '🌍 Часовой пояс',
  SETTINGS: '⚙️ Настройки',
  QUIET_ON: '🔕 Не беспокоить ночью',
  QUIET_OFF: '🔔 Получать ночью',
  BACK: '⬅️ Назад',
  CANCEL: '❌ Отмена',
  LANGUAGE: '🌐 Язык',
  QUIET_HOURS_SCHEDULE: '⏰ Время тихих часов',
  BIRTHDAY: '🎂 День рождения',
  BIRTHDAY_CHANGE: '✏️ Изменить дату',
  BIRTHDAY_DELETE: '🗑 Удалить дату'
};

const ENGLISH_BUTTONS = {
  POINTER: '🧘‍♀️ Pointers 🧘‍♂️',
  REMINDERS: '⏳ Reminders',
  SUPPORT: '🛠 Support',
  TIMEZONE: '🌍 Timezone',
  SETTINGS: '⚙️ Settings',
  QUIET_ON: '🔕 Do not disturb at night',
  QUIET_OFF: '🔔 Receive at night',
  BACK: '⬅️ Back',
  CANCEL: '❌ Cancel',
  LANGUAGE: '🌐 Language',
  QUIET_HOURS_SCHEDULE: '⏰ Quiet hours',
  BIRTHDAY: '🎂 Birthday',
  BIRTHDAY_CHANGE: '✏️ Change date',
  BIRTHDAY_DELETE: '🗑 Delete date'
};

const UKRAINIAN_BUTTONS = {
  POINTER: '🧘‍♀️ Вказівники 🧘‍♂️',
  REMINDERS: '⏳ Нагадування',
  SUPPORT: '🛠 Техпідтримка',
  TIMEZONE: '🌍 Часовий пояс',
  SETTINGS: '⚙️ Налаштування',
  QUIET_ON: '🔕 Не турбувати вночі',
  QUIET_OFF: '🔔 Отримувати вночі',
  BACK: '⬅️ Назад',
  CANCEL: '❌ Скасувати',
  LANGUAGE: '🌐 Мова',
  QUIET_HOURS_SCHEDULE: '⏰ Час тихих годин',
  BIRTHDAY: '🎂 День народження',
  BIRTHDAY_CHANGE: '✏️ Змінити дату',
  BIRTHDAY_DELETE: '🗑 Видалити дату'
};

const SPANISH_BUTTONS = {
  POINTER: '🧘‍♀️ Punteros 🧘‍♂️',
  REMINDERS: '⏳ Recordatorios',
  SUPPORT: '🛠 Soporte',
  TIMEZONE: '🌍 Zona horaria',
  SETTINGS: '⚙️ Ajustes',
  QUIET_ON: '🔕 No molestar de noche',
  QUIET_OFF: '🔔 Recibir de noche',
  BACK: '⬅️ Atrás',
  CANCEL: '❌ Cancelar',
  LANGUAGE: '🌐 Idioma',
  QUIET_HOURS_SCHEDULE: '⏰ Horas de silencio',
  BIRTHDAY: '🎂 Cumpleaños',
  BIRTHDAY_CHANGE: '✏️ Cambiar fecha',
  BIRTHDAY_DELETE: '🗑 Eliminar fecha'
};

export const BUTTONS = {
  ...RUSSIAN_BUTTONS,
  ru: RUSSIAN_BUTTONS,
  en: ENGLISH_BUTTONS,
  uk: UKRAINIAN_BUTTONS,
  es: SPANISH_BUTTONS
};

export const getButtons = (language = 'ru') => {
  if (language === 'en') return ENGLISH_BUTTONS;
  if (language === 'uk') return UKRAINIAN_BUTTONS;
  if (language === 'es') return SPANISH_BUTTONS;
  return RUSSIAN_BUTTONS;
};

export const getButtonVariants = (buttonKey) =>
  [
    BUTTONS.ru[buttonKey],
    BUTTONS.en[buttonKey],
    BUTTONS.uk[buttonKey],
    BUTTONS.es[buttonKey]
  ].filter(Boolean);
