import type { Match, MatchEvent, Side } from '../types';

export const normalize = (value = '') => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
export const textContains = (text: string | undefined, value: string) => normalize(text).includes(normalize(value));
export const formatNumber = (value: number, digits = 0) => new Intl.NumberFormat('es-AR', { maximumFractionDigits: digits }).format(value);
export const eventLabels = { goal: 'Gol', shot: 'Tiro', yellow: 'Amarilla', red: 'Roja', substitution: 'Cambio' };
export const periodLabels: Record<number, string> = { 1: 'Primer tiempo', 2: 'Segundo tiempo', 3: 'Prórroga 1', 4: 'Prórroga 2', 5: 'Tanda de penales' };

export function formatDate(date?: string) {
  if (!date) return 'Fecha sin confirmar';
  return date.split('-').reverse().join('/');
}

export function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds)) return '0:00';
  const whole = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(whole / 60);
  const tail = String(whole % 60).padStart(2, '0');
  return minutes < 60 ? minutes + ':' + tail : Math.floor(minutes / 60) + ':' + String(minutes % 60).padStart(2, '0') + ':' + tail;
}

export function parseClock(value: string): number | undefined {
  if (!/^\d+(?::[0-5]\d){0,2}$/.test(value.trim())) return undefined;
  return value.split(':').reduce((total, part) => total * 60 + Number(part), 0);
}

export function matchMinute(event: MatchEvent): string {
  if (event.period === 5) return 'Tanda';
  const nominal = [0, 45, 90, 105, 120][event.period] ?? 120;
  const minute = event.minute + 1;
  return minute > nominal ? nominal + '+' + (minute - nominal) + '′' : minute + '′';
}

export const goals = (match: Match) => match.events.filter(event => event.type === 'goal' && event.period !== 5);
export const shots = (match: Match) => match.events.filter(event => (event.type === 'shot' || event.type === 'goal') && event.location && event.period !== 5);

export function playerSide(match: Match, name: string): Side | undefined {
  if (!name) return undefined;
  return (['home', 'away'] as const).find(side => match[side].players.some(player => (player.starter ?? Boolean(player.position)) && textContains(player.name, name)) ||
    match.events.some(event => event.side === side && (textContains(event.player, name) || (event.assist && textContains(event.assist, name)) ||
      (event.type === 'substitution' && textContains(event.detail, name)))));
}

export function outcomeFor(match: Match, side: Side) {
  if (!match.score) return undefined;
  const [home, away] = match.score;
  const diff = side === 'home' ? home - away : away - home;
  return diff > 0 ? 'Victoria' : diff < 0 ? 'Derrota' : 'Empate';
}

export function videoWindowName(matchId: string) {
  return 'archivo-video-' + matchId;
}

export function openVideo(match: Match, event?: MatchEvent) {
  const params = new URLSearchParams({ match: match.id });
  if (event) params.set('event', event.id);
  const url = new URL(window.location.href);
  url.hash = 'video?' + params;

  try {
    const child = window.open(url.href, videoWindowName(match.id), 'popup,width=1120,height=790');
    if (child && !child.closed) {
      child.focus();
      return;
    }
  } catch {
    // Some browsers block window creation or prevent the new window from receiving focus.
  }
  window.location.hash = url.hash;
}
