import { addToast } from "@heroui/react";

import { getAdminNotificationDisplay } from "./utils/notificationDisplay";

const TOAST_COLOR_BY_NOTIFICATION_STATUS = {
  failed: "danger",
  warning: "warning",
};

export function getAdminNotificationToastColor(notification) {
  return TOAST_COLOR_BY_NOTIFICATION_STATUS[notification?.status] ?? "success";
}

export function showAdminNotificationToast(notification, notificationsTranslations) {
  const notificationDisplay = getAdminNotificationDisplay(notification, notificationsTranslations);

  addToast({
    color: getAdminNotificationToastColor(notification),
    title: notificationDisplay.title || notificationsTranslations("toast.title"),
    description: notificationDisplay.description || notificationsTranslations("toast.description"),
  });
}
