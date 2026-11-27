import { useEffect, useMemo, useRef, useState } from "react";
import { ME_ID } from "@/lib/krona/data";
import { juezBoard } from "@/lib/krona/juez";
import { notificationEvents, notificationIcons, NATIVE_NOTIFICATION_COLOR, type NotificationKind, type NotifyCounts } from "@/lib/krona/notify-rules";
import { useKrona } from "@/lib/krona/store";

const SETTLE_MS = 8000;
let nextId = 1;

async function showSystem(body: string, kind: NotificationKind) {
  try {
    const { Capacitor } = await import("@capacitor/core");
    if (Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("LocalNotifications")) {
      const { LocalNotifications } = await import("@capacitor/local-notifications");
      const perm = await LocalNotifications.checkPermissions();
      if (perm.display !== "granted") return;
      await LocalNotifications.schedule({ notifications: [{ id: nextId++, title: "KRONA", body, smallIcon: notificationIcons[kind], iconColor: NATIVE_NOTIFICATION_COLOR }] });
      return;
    }
    if ("Notification" in window && Notification.permission === "granted" && document.hidden)
      new Notification("KRONA", { body, icon: `/notification-${kind}.svg` });
  } catch {
    /* notifications are best-effort */
  }
}

async function askPermission() {
  try {
    const { Capacitor } = await import("@capacitor/core");
    if (Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("LocalNotifications")) {
      const { LocalNotifications } = await import("@capacitor/local-notifications");
      const perm = await LocalNotifications.checkPermissions();
      if (perm.display === "prompt" || perm.display === "prompt-with-rationale")
        await LocalNotifications.requestPermissions();
    } else if ("Notification" in window && Notification.permission === "default") {
      await Notification.requestPermission();
    }
  } catch {
    /* ignore */
  }
}

/** Watches followers, likes, messages and Juez reactions and notifies when they grow. */
export function Notifications() {
  const { user, followers, songs, chats, arenaMessages, toast } = useKrona();
  const uid = user?.uid;
  const counts = useMemo<NotifyCounts>(() => {
    const board = juezBoard(arenaMessages);
    const mine = board.entries.find((e) => e.uid === uid)?.songId;
    return {
      followers: followers.length,
      likes: songs.filter((s) => s.artistId === ME_ID).reduce((n, s) => n + Math.max(0, s.likes), 0),
      messages: chats.reduce((n, c) => n + c.unread, 0),
      juez: mine ? (board.likes[mine]?.length ?? 0) + (board.comments[mine]?.length ?? 0) : 0,
    };
  }, [followers, songs, chats, arenaMessages, uid]);
  const [ready, setReady] = useState(false);
  const latest = useRef(counts);
  latest.current = counts;

  useEffect(() => {
    if (!uid) return;
    setReady(false);
    void askPermission();
    const t = setTimeout(() => {
      const key = `krona_notify_${uid}`;
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(latest.current));
      setReady(true);
    }, SETTLE_MS);
    return () => clearTimeout(t);
  }, [uid]);

  useEffect(() => {
    if (!uid || !ready) return;
    const key = `krona_notify_${uid}`;
    let prev: NotifyCounts;
    try {
      prev = { followers: 0, likes: 0, messages: 0, juez: 0, ...JSON.parse(localStorage.getItem(key) ?? "{}") };
    } catch {
      prev = counts;
    }
    const events = notificationEvents(prev, counts);
    localStorage.setItem(key, JSON.stringify(counts));
    for (const { body, kind } of events) {
      toast(body, kind);
      void showSystem(body, kind);
    }
  }, [counts, uid, toast, ready]);
  return null;
}
