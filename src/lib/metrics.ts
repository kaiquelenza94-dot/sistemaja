/** Métricas no estilo do painel da KRI, usadas pelo dono (assinantes) e pelo assinante (clientes). */
export type Rec = {
  group: string;          // plano (dono) ou sistema (assinante)
  created: string;        // data de entrada
  expires: string | null; // até quando tem acesso (null = sem data)
  canceled: boolean;
  revenue: number;        // centavos por mês, se está pagando
};

const DAY = 86400000;
export const MONTHS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

export function daysLeft(expires: string | null, now = Date.now()) {
  return expires ? Math.floor((new Date(expires).getTime() - now) / DAY) : null;
}
export const isExpired = (r: Rec, now = Date.now()) => r.canceled || (r.expires !== null && new Date(r.expires).getTime() < now);

export function statusCards(list: Rec[], now = Date.now()) {
  const expired = list.filter((r) => isExpired(r, now)).length;
  const exp7 = list.filter((r) => { const d = daysLeft(r.expires, now); return !isExpired(r, now) && d !== null && d <= 7; }).length;
  return { total: list.length, active: list.length - expired, exp7, expired };
}

export function analytics(list: Rec[], year: number, now = Date.now()) {
  const alive = list.filter((r) => !isExpired(r, now));
  const exp30 = alive.filter((r) => { const d = daysLeft(r.expires, now); return d !== null && d <= 30; }).length;
  const new30 = list.filter((r) => now - new Date(r.created).getTime() <= 30 * DAY).length;
  const growth = MONTHS.map((_, m) => list.filter((r) => { const d = new Date(r.created); return d.getFullYear() === year && d.getMonth() === m; }).length);
  const older = list.filter((r) => now - new Date(r.created).getTime() > 30 * DAY);
  const olderActive = older.filter((r) => !isExpired(r, now)).length;
  const churn30 = list.filter((r) => r.expires && !r.canceled && new Date(r.expires).getTime() < now && now - new Date(r.expires).getTime() <= 30 * DAY).length
    + list.filter((r) => r.canceled && r.expires && now - new Date(r.expires).getTime() <= 30 * DAY).length;
  const groups = new Map<string, { label: string; clients: number; revenue: number }>();
  for (const r of list) {
    const g = groups.get(r.group) ?? { label: r.group, clients: 0, revenue: 0 };
    if (!isExpired(r, now)) { g.clients++; g.revenue += r.revenue; }
    groups.set(r.group, g);
  }
  return {
    active: alive.length, exp30, expired: list.length - alive.length, new30, growth,
    retention: older.length ? Math.round((olderActive / older.length) * 100) : 100,
    churn30, olderActive, expiredTotal: list.length - alive.length,
    perf: [...groups.values()].sort((a, b) => b.revenue - a.revenue),
  };
}

/** Relatório de um mês: quem entrou, quem seguiu ativo (renovou), total e receita. */
export function monthReport(list: Rec[], year: number, month: number) {
  const start = new Date(year, month, 1).getTime(), end = new Date(year, month + 1, 1).getTime();
  const covers = (r: Rec) => new Date(r.created).getTime() < end && (!r.expires || new Date(r.expires).getTime() >= start) && !(r.canceled && (!r.expires || new Date(r.expires).getTime() < start));
  const entered = list.filter((r) => { const t = new Date(r.created).getTime(); return t >= start && t < end; });
  const renewed = list.filter((r) => new Date(r.created).getTime() < start && covers(r)).length;
  const total = list.filter(covers);
  return { entered, renewed, total: total.length, revenue: total.reduce((t, r) => t + r.revenue, 0) };
}
