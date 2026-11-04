"use client";

import { useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { Capacitor } from "@capacitor/core";
import { PushNotifications, type PushNotificationSchema, type ActionPerformed } from "@capacitor/push-notifications";
import { getCurrentUser, registerPushToken, PUSH_TOKEN_STORAGE_KEY } from "@/lib/api";
import { ROUTE_BY_ROLE_AND_TYPE } from "./NotificationBell";

/** Registers this device for real Firebase push notifications (shown even when the app is
 * closed), mounted once at the app root. Fully inert on web — only the native Android/iOS
 * shells have the plugin backing it, so this no-ops in a browser tab. Mirrors in-app
 * NotificationBell navigation when a push is tapped while the app is backgrounded. */
export default function PushRegistration() {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let cancelled = false;

    async function setup() {
      // Only register once someone is actually logged in — an anonymous device registering a
      // token has nowhere to attach it server-side.
      const user = await getCurrentUser();
      if (cancelled || !user) return;

      const permission = await PushNotifications.checkPermissions();
      let granted = permission.receive === "granted";
      if (permission.receive === "prompt") {
        const requested = await PushNotifications.requestPermissions();
        granted = requested.receive === "granted";
      }
      if (!granted) return;

      await PushNotifications.register();
    }

    const registrationListener = PushNotifications.addListener("registration", async (token) => {
      // The backend treats a re-registered token as "move it to whichever account registers it
      // now" — safe to call every launch without tracking whether it actually changed, but we
      // skip the network call when it plainly hasn't, to avoid hitting the API on every app open.
      try {
        const last = localStorage.getItem(PUSH_TOKEN_STORAGE_KEY);
        if (last === token.value) return;
        await registerPushToken(token.value);
        localStorage.setItem(PUSH_TOKEN_STORAGE_KEY, token.value);
      } catch {
        // Non-critical — in-app notifications still work without push.
      }
    });

    const errorListener = PushNotifications.addListener("registrationError", (err) => {
      console.error("Push registration failed:", err);
    });

    const tapListener = PushNotifications.addListener("pushNotificationActionPerformed", (action: ActionPerformed) => {
      const type = action.notification.data?.type as string | undefined;
      const roleBase = pathname.split("/")[1];
      const routesForRole = ROUTE_BY_ROLE_AND_TYPE[roleBase] as Record<string, string> | undefined;
      const target = type ? routesForRole?.[type] : undefined;
      if (target) router.push(`/${roleBase}/${target}`);
    });

    const receivedListener = PushNotifications.addListener("pushNotificationReceived", (_notification: PushNotificationSchema) => {
      // Foreground delivery — the in-app NotificationBell's own polling already picks this up
      // within its next cycle, so nothing extra is needed here.
    });

    setup();

    return () => {
      cancelled = true;
      registrationListener.then((l) => l.remove());
      errorListener.then((l) => l.remove());
      tapListener.then((l) => l.remove());
      receivedListener.then((l) => l.remove());
    };
  }, [router, pathname]);

  return null;
}
