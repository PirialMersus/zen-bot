import User from '../models/User.js';
import Reminder from '../models/Reminder.js';
import Activity from '../models/Activity.js';
import Session from '../models/Session.js';
import CleanupSummary from '../models/CleanupSummary.js';
import { invalidateUserCache } from '../middlewares/activity.js';
import { forgetUserSessions } from '../storage/sessionStore.js';

export const getBlockedPrivateChatId = (update) => {
  const id = update?.chat?.id;
  return update?.chat?.type === 'private' &&
    update?.new_chat_member?.status === 'kicked' &&
    Number.isSafeInteger(id) &&
    id > 0 &&
    update.from?.id === id
    ? id
    : null;
};

export const isBlockedPrivateDelivery = (error, userId, chatId) =>
  userId > 0 &&
  Number(chatId) === Number(userId) &&
  error?.response?.error_code === 403 &&
  /blocked by the user|user is deactivated/i.test(error.response.description || '');

export const cleanupUser = async (telegramId) => {
  const id = Number(telegramId);
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error('Invalid cleanup user id');
  invalidateUserCache(id);
  forgetUserSessions(id);
  const [user, reminders, activities, sessions] = await Promise.all([
    User.deleteOne({ telegramId: id }),
    Reminder.deleteMany({ userId: id }),
    Activity.deleteMany({ telegramId: id }),
    Session.deleteMany({ key: { $regex: '^' + id + ':' } })
  ]);
  if (
    !user.deletedCount &&
    !reminders.deletedCount &&
    !activities.deletedCount &&
    !sessions.deletedCount
  )
    return;
  const day = new Date().toISOString().slice(0, 10);
  await CleanupSummary.updateOne(
    { _id: day },
    {
      $setOnInsert: { expiresAt: new Date(Date.parse(day) + 7 * 86400000) },
      $inc: {
        users: user.deletedCount,
        reminders: reminders.deletedCount,
        activities: activities.deletedCount,
        sessions: sessions.deletedCount
      }
    },
    { upsert: true }
  );
};
