import type { Message } from './core';
import type enSite from './catalog/en/site';
import type enDashboard from './catalog/en/dashboard';

/** Strings used by the site widgets, editor components, panels, emails and API errors. */
export type SiteKey = keyof typeof enSite;
/** Strings used only by the dashboard page. */
export type DashboardKey = keyof typeof enDashboard;
export type MessageKey = SiteKey | DashboardKey;

/** A translation file. Missing keys fall back to English. */
export type SiteCatalog = { [K in SiteKey]?: Message };
export type DashboardCatalog = { [K in DashboardKey]?: Message };
