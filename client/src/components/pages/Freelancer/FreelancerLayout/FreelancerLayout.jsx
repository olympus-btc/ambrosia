"use client";

import { useState } from "react";

import { usePathname } from "next/navigation";

import { useLocale, useTranslations } from "next-intl";

import { useSeedTour } from "@/hooks/tour/useSeedTour";
import { useSecretsLockSignal } from "@/hooks/useSecretsLockSignal";
import { BusinessLayout } from "@components/shared/BusinessLayout";
import { useAdminNotificationSignals } from "@components/shared/Notifications";
import { SecretsUnlockModal } from "@components/shared/SecretsUnlockModal";
import { useNavigation } from "@hooks/useNavigation";

import {
  FREELANCER_HOME_ROUTE,
  FREELANCER_NOTIFICATIONS_ROUTE,
  FREELANCER_SETTINGS_ROUTE,
  FREELANCER_WALLET_ROUTE,
} from "../routes";

export function FreelancerLayout({ children }) {
  const pathname = usePathname();
  const locale = useLocale();
  const navbarTranslations = useTranslations("freelancerNavbar");
  const notificationsTranslations = useTranslations("notifications");
  const { isAuth, isAdmin } = useNavigation();
  const [isSecretsUnlockModalOpen, setIsSecretsUnlockModalOpen] = useState(false);
  const { notificationUnreadCount } = useAdminNotificationSignals({
    enabled: isAuth && isAdmin,
    locale,
    pathname,
    notificationsRoute: FREELANCER_NOTIFICATIONS_ROUTE,
    notificationsTranslations,
  });
  const { secretsLocked } = useSecretsLockSignal({ enabled: isAuth });

  useSeedTour({ isAuth, homeRoute: FREELANCER_HOME_ROUTE, settingsRoute: FREELANCER_SETTINGS_ROUTE });

  return (
    <>
      <BusinessLayout
        navbarTranslations={navbarTranslations}
        badgeCountsByPath={{ [FREELANCER_NOTIFICATIONS_ROUTE]: notificationUnreadCount }}
        lockedPaths={secretsLocked ? [FREELANCER_WALLET_ROUTE] : []}
        onLockedClick={() => setIsSecretsUnlockModalOpen(true)}
        withTourIds
      >
        {children}
      </BusinessLayout>

      {isSecretsUnlockModalOpen && <SecretsUnlockModal onClose={() => setIsSecretsUnlockModalOpen(false)} />}
    </>
  );
}
