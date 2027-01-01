const Notification = require('../models/Notification');
const Subscription = require('../models/Subscription');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');

/*List notifications for a user*/
const listNotifications = async (userId, { unreadOnly = false } = {}) => {
  const query = { userId };
  if (unreadOnly) query.isRead = false;

  return Notification.find(query)
    .populate('subscriptionId', 'name')
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
};

/*to Get unread count*/
const getUnreadCount = async (userId) => {
  return Notification.countDocuments({ userId, isRead: false });
};

/*to Mark notification as read*/
const markAsRead = async (id, userId) => {
  const notification = await Notification.findOneAndUpdate(
    { _id: id, userId },
    { isRead: true },
    { new: true }
  );
  if (!notification) throw ApiError.notFound('Notification not found');
  return notification;
};

/*toMark all as read*/
const markAllAsRead = async (userId) => {
  await Notification.updateMany({ userId, isRead: false }, { isRead: true });
};

/*Normalize triggerDate to start of UTC day for consistent deduplication*/
function normalizeTriggerDate(value) {
  const date = value ? new Date(value) : new Date();
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

/*Atomically create a notification if one does not already exist for the same key*/
const createNotificationWithStatus = async (data) => {
  const triggerDate = normalizeTriggerDate(data.triggerDate);
  const subscriptionId = data.subscriptionId ?? null;
  const filter = {
    userId: data.userId,
    subscriptionId,
    type: data.type,
    triggerDate,
  };

  try {
    const result = await Notification.findOneAndUpdate(
      filter,
      {
        $setOnInsert: {
          userId: data.userId,
          subscriptionId,
          title: data.title,
          message: data.message,
          type: data.type,
          triggerDate,
          isRead: false,
        },
      },
      {
        upsert: true,
        new: true,
        runValidators: true,
        includeResultMetadata: true,
      }
    );

    const created = !result.lastErrorObject?.updatedExisting;
    return { notification: result.value, created };
  } catch (error) {
    // Concurrent upsert hit the unique index — return the winning document
    if (error.code === 11000) {
      const existing = await Notification.findOne(filter);
      return { notification: existing, created: false };
    }
    throw error;
  }
};

/*Create a notification (used by cron jobs and reminder triggers)*/
const createNotification = async (data) => {
  const { notification } = await createNotificationWithStatus(data);
  return notification;
};

module.exports = {
  listNotifications,
  getUnreadCount,
  markAsRead,
  markAllAsRead,
  createNotification,
  createNotificationWithStatus,
  normalizeTriggerDate,
};
