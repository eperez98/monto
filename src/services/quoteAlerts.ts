import type { Engine } from '../db/engine';
import { isTauri } from '../db/adapters';
import type { Actor } from '../db/types';
import { getPrefs, getProfile, getSetting, setSetting } from '../db/repo/core';
import { quoteDeadline, quotes } from '../db/repo/quotes';
import { addDays, today } from '../lib/dates';
import { tr } from '../lib/i18n';

export async function notifyQuoteDeadlines(e: Engine, actor: Actor): Promise<void> {
  if (!isTauri() || (getProfile(e).country ?? 'PA') !== 'PA' || getPrefs(e).billAlerts === false) return;
  const day = today();
  const key = `quoteAlertDay:${actor.id}`;
  if (getSetting(e, key, { day: '' }).day === day) return;
  const horizon = addDays(day, 3);
  const due = quotes(e, actor).map(quoteDeadline).filter((deadline) => deadline && deadline.date <= horizon);
  if (!due.length) return;
  const notification = await import('@tauri-apps/plugin-notification');
  if (!(await notification.isPermissionGranted()) && (await notification.requestPermission()) !== 'granted') return;
  if (getSetting(e, key, { day: '' }).day === day) return;
  const approvals = due.filter((deadline) => deadline?.kind === 'confirmation').length;
  const collections = due.length - approvals;
  notification.sendNotification({
    title: tr('Plazos de El Cotizador'),
    body: [
      approvals ? tr('Por confirmar pronto o vencidas: {n}', { n: approvals }) : '',
      collections ? tr('Por cobrar pronto o vencidas: {n}', { n: collections }) : '',
    ].filter(Boolean).join('\n'),
  });
  setSetting(e, key, { day });
}
