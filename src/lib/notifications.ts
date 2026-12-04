import crypto from "crypto";
import { get, list, put } from "@vercel/blob";
import type { NotificationItem } from "./api";
import { isBlobStorageConfigured } from "./blob";
import { getStore } from "./store";

const NOTIFICATION_PREFIX = "notifications/by-user/";

function getNotificationPath(userId: string, notificationId: string): string {
  return `${NOTIFICATION_PREFIX}${userId}/${notificationId}.json`;
}

function isNotification(value: unknown): value is NotificationItem {
  if (!value || typeof value !== "object") return false;
  const notification = value as Partial<NotificationItem>;
  return (
    typeof notification.id === "string" &&
    typeof notification.user_id === "string" &&
    typeof notification.message === "string" &&
    typeof notification.read === "boolean" &&
    typeof notification.created_at === "string"
  );
}

export async function createNotification(
  userId: string,
  message: string
): Promise<NotificationItem> {
  const notification: NotificationItem = {
    id: `ntf-${crypto.randomUUID()}`,
    user_id: userId,
    message,
    read: false,
    created_at: new Date().toISOString(),
  };

  if (isBlobStorageConfigured()) {
    await put(
      getNotificationPath(userId, notification.id),
      JSON.stringify(notification),
      {
        access: "private",
        addRandomSuffix: false,
        contentType: "application/json",
      }
    );
  }

  getStore().notifications.unshift(notification);
  return notification;
}

export async function listNotificationsForUser(
  userId: string
): Promise<NotificationItem[]> {
  const storeNotifications = getStore().notifications.filter(
    (notification) => notification.user_id === userId
  );
  if (!isBlobStorageConfigured()) return storeNotifications;

  const prefix = `${NOTIFICATION_PREFIX}${userId}/`;
  const blobs: { pathname: string }[] = [];
  let cursor: string | undefined;

  do {
    const page = await list({ prefix, cursor });
    blobs.push(...page.blobs);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);

  const storedNotifications = await Promise.all(
    blobs.map(async ({ pathname }) => {
      const result = await get(pathname, {
        access: "private",
        useCache: false,
      });
      if (!result || result.statusCode !== 200 || !result.stream) {
        throw new Error(`Notifikasi tidak dapat dibaca: ${pathname}`);
      }

      const notification: unknown = await new Response(result.stream).json();
      if (!isNotification(notification) || notification.user_id !== userId) {
        throw new Error(`Format notifikasi tidak valid: ${pathname}`);
      }
      return notification;
    })
  );
  const notificationsById = new Map(
    storeNotifications.map((notification) => [notification.id, notification])
  );
  for (const notification of storedNotifications) {
    notificationsById.set(notification.id, notification);
  }

  return Array.from(notificationsById.values()).sort(
    (left, right) =>
      Date.parse(right.created_at || "") - Date.parse(left.created_at || "")
  );
}

export async function markNotificationRead(
  userId: string,
  notificationId: string
): Promise<NotificationItem | null> {
  const store = getStore();
  let notification = store.notifications.find(
    (item) => item.id === notificationId && item.user_id === userId
  );

  if (isBlobStorageConfigured()) {
    const path = getNotificationPath(userId, notificationId);
    const result = await get(path, { access: "private", useCache: false });
    if (result) {
      if (result.statusCode !== 200 || !result.stream) {
        throw new Error(`Notifikasi tidak dapat dibaca: ${path}`);
      }
      const storedNotification: unknown = await new Response(
        result.stream
      ).json();
      if (
        !isNotification(storedNotification) ||
        storedNotification.user_id !== userId
      ) {
        throw new Error(`Format notifikasi tidak valid: ${path}`);
      }
      notification = storedNotification;
    }
  }

  if (!notification) return null;

  notification.read = true;
  if (isBlobStorageConfigured()) {
    await put(
      getNotificationPath(userId, notificationId),
      JSON.stringify(notification),
      {
        access: "private",
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: "application/json",
      }
    );
  }

  const existingIndex = store.notifications.findIndex(
    (item) => item.id === notificationId && item.user_id === userId
  );
  if (existingIndex >= 0) {
    store.notifications[existingIndex] = notification;
  } else {
    store.notifications.unshift(notification);
  }
  return notification;
}
