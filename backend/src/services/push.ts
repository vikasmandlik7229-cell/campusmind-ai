import { initializeApp, cert, type App } from "firebase-admin/app";
import { getMessaging, type SendResponse } from "firebase-admin/messaging";
import { prisma } from "../db/prisma";

let firebaseApp: App | null | undefined;

/** Lazily initializes Firebase Admin from FIREBASE_SERVICE_ACCOUNT_JSON (the full service-account
 * JSON, as one env var). Returns null — and push notifications silently no-op — if it isn't set,
 * so the rest of the app works identically whether or not push is configured. */
function getApp(): App | null {
  if (firebaseApp !== undefined) return firebaseApp;

  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw) {
    firebaseApp = null;
    return firebaseApp;
  }

  try {
    firebaseApp = initializeApp({ credential: cert(JSON.parse(raw)) });
  } catch (err) {
    console.error("Firebase Admin init failed — push notifications disabled:", err);
    firebaseApp = null;
  }
  return firebaseApp;
}

/** Sends a real push notification (shown on the device even if the app is closed) to every
 * registered device of these users, on top of the in-app Notification row the caller already
 * created. Tokens Firebase reports as dead (app uninstalled, token rotated) are pruned so the
 * roster doesn't grow stale. Never throws — a push failure must not break the feature that
 * triggered it. */
export async function sendPush(userIds: string[], title: string, body: string, data?: Record<string, string>) {
  try {
    const app = getApp();
    if (!app || userIds.length === 0) return;

    const tokens = await prisma.pushToken.findMany({ where: { userId: { in: userIds } }, select: { token: true } });
    if (tokens.length === 0) return;

    const response = await getMessaging(app).sendEachForMulticast({
      tokens: tokens.map((t) => t.token),
      notification: { title, body },
      data,
      android: { priority: "high", notification: { channelId: "default" } },
    });

    const deadTokens = response.responses
      .map((r: SendResponse, i: number) =>
        !r.success &&
        (r.error?.code === "messaging/registration-token-not-registered" || r.error?.code === "messaging/invalid-registration-token")
          ? tokens[i].token
          : null,
      )
      .filter((t): t is string => t !== null);

    if (deadTokens.length > 0) {
      await prisma.pushToken.deleteMany({ where: { token: { in: deadTokens } } });
    }
  } catch (err) {
    console.error("sendPush failed:", err);
  }
}
