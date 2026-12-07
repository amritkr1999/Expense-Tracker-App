import * as Notifications from 'expo-notifications';
import { Commitment, IouRecord } from '../db/schema';
import { formatInrPaise } from '../utils/currency';

export interface ScheduledReminderItem {
  identifierKey: string;
  title: string;
  body: string;
  triggerDate: Date;
}

export function buildDueReminderItems(params: {
  commitments: Commitment[];
  ious: IouRecord[];
  nowMs?: number;
}): ScheduledReminderItem[] {
  const nowMs = params.nowMs ?? Date.now();
  const items: ScheduledReminderItem[] = [];

  for (const c of params.commitments) {
    if (c.status !== 'PENDING') continue;
    const dueMorning = new Date(`${c.dueDate}T09:00:00`);
    if (Number.isNaN(dueMorning.getTime())) continue;

    const dayBefore = new Date(dueMorning.getTime() - 86_400_000);
    if (dayBefore.getTime() > nowMs) {
      items.push({
        identifierKey: `commitment_prev_${c.id}`,
        title: `Upcoming Bill Tomorrow: ${c.title}`,
        body: `${formatInrPaise(c.amountPaise)} is due on ${c.dueDate}.`,
        triggerDate: dayBefore,
      });
    }
    if (dueMorning.getTime() > nowMs) {
      items.push({
        identifierKey: `commitment_due_${c.id}`,
        title: `Bill Due Today: ${c.title}`,
        body: `Tap to settle ${formatInrPaise(c.amountPaise)} without affecting your daily spendable pool.`,
        triggerDate: dueMorning,
      });
    }
  }

  for (const iou of params.ious) {
    if (iou.status === 'SETTLED' || !iou.dueDate) continue;
    const remaining = Math.max(0, iou.totalAmountPaise - iou.paidAmountPaise);
    if (remaining <= 0) continue;

    const dueMorning = new Date(`${iou.dueDate}T09:30:00`);
    if (Number.isNaN(dueMorning.getTime()) || dueMorning.getTime() <= nowMs) {
      continue;
    }

    const actionWord =
      iou.direction === 'OWED_BY_ME' ? 'Pay back' : 'Follow up with';
    items.push({
      identifierKey: `iou_${iou.id}`,
      title: `IOU Reminder: ${iou.personName}`,
      body: `${actionWord} ${iou.personName} (${formatInrPaise(remaining)}) — ${iou.reason}.`,
      triggerDate: dueMorning,
    });
  }

  return items;
}

export async function syncLocalDueNotifications(params: {
  commitments: Commitment[];
  ious: IouRecord[];
}): Promise<{ scheduledCount: number; granted: boolean }> {
  try {
    const perm = await Notifications.getPermissionsAsync();
    let granted = perm.granted;
    if (!granted) {
      const req = await Notifications.requestPermissionsAsync();
      granted = req.granted;
    }
    if (!granted) {
      return { scheduledCount: 0, granted: false };
    }

    await Notifications.cancelAllScheduledNotificationsAsync();
    const reminders = buildDueReminderItems({
      commitments: params.commitments,
      ious: params.ious,
    });

    for (const r of reminders) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: r.title,
          body: r.body,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: r.triggerDate,
        },
      });
    }

    return { scheduledCount: reminders.length, granted: true };
  } catch {
    return { scheduledCount: 0, granted: false };
  }
}
