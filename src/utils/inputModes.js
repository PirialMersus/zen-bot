const INPUT_MODE_SESSION_KEYS = [
  'isSettingBirthday',
  'isSettingCustomQuietHours',
  'feedbackAwaiting',
  'adminBroadcastStep',
  'isWaitingForSearchQuery',
  'reminderStep',
  'creatingReminder'
];

const INACTIVE_VALUE_BY_KEY = {
  isSettingBirthday: null,
  isSettingCustomQuietHours: null,
  feedbackAwaiting: false,
  adminBroadcastStep: null,
  isWaitingForSearchQuery: false,
  reminderStep: null,
  creatingReminder: null
};

/**
 * Text-input modes are mutually exclusive: entering one scenario must clear
 * every other pending input mode, otherwise the next message can be routed
 * into the wrong handler (e.g. a birthday typed as feedback to the admin).
 */
export const clearConflictingInputModes = (ctx, keepKey = null) => {
  if (!ctx?.session) return;

  for (const sessionKey of INPUT_MODE_SESSION_KEYS) {
    if (sessionKey === keepKey || (keepKey === 'reminderStep' && sessionKey === 'creatingReminder')) continue;
    ctx.session[sessionKey] = INACTIVE_VALUE_BY_KEY[sessionKey];
  }

  if (keepKey !== 'adminBroadcastStep') {
    ctx.session.broadcastSourceChatId = null;
    ctx.session.broadcastSourceMessageId = null;
  }

  if (keepKey !== 'isWaitingForSearchQuery') {
    delete ctx.session.searchState;
    ctx.session.searchLanguage = null;
    ctx.session.lastFailedSearchQuery = null;
  }
};

export const hasConflictingBirthdayInput = (ctx) => Boolean(ctx?.session?.isSettingBirthday);
