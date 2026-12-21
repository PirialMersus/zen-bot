import { Markup } from 'telegraf';
import { getButtons } from '../constants/buttons.js';

export const birthdayKeyboard = (hasBirthday, language = 'ru') => {
  const buttons = getButtons(language);
  const rows = [[Markup.button.callback(buttons.BIRTHDAY_CHANGE, 'settings:birthday:set')]];

  if (hasBirthday) {
    rows.push([Markup.button.callback(buttons.BIRTHDAY_DELETE, 'settings:birthday:delete')]);
  }

  rows.push([Markup.button.callback(buttons.BACK, 'settings:menu')]);

  return Markup.inlineKeyboard(rows);
};
