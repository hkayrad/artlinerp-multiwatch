/**
 * Single source of truth for village metadata: labels and village color classes.
 *
 * Surfaces must not re-declare village labels or emerald/amber/orange class
 * strings; they consume the fields below instead. Not every field applies to
 * every entry — `genel` and `all` are filter pseudo-villages, `diger` has no
 * village color of its own (each surface styles "other/custom" rows itself).
 */

export type VillageId = 'konoha' | 'suna' | 'diger' | 'genel' | 'all';

export interface VillageMeta {
  /** Short label used in filters, tabs and presets (e.g. "Konoha") */
  label: string;
  /** Full village name used in forms and selects (e.g. "Konohagakure") */
  fullName?: string;
  /** Soft-tinted icon chip: background + border + text color */
  chipClass?: string;
  /** Chip hover background (pairs with chipClass on tinted buttons) */
  chipHoverClass?: string;
  /** Fanart badge chip style */
  badgeClass?: string;
  /** Idle count-chip colors for preset buttons (CountChip in Toolbar):
   * solid village color + dark numerals so the chip reads at 10px on the
   * dark idle button (2026-12-09 readability follow-up) */
  countClass?: string;
  /** Solid active state for filter pills, tabs and presets */
  activeClass?: string;
  /** Hover text color for inactive tab/preset buttons */
  hoverTextClass?: string;
  /** Accent text color for emblems and icons */
  accentTextClass?: string;
}

/** Active state shared by villages without a dedicated color (orange accent). */
const orangeActiveClass = 'bg-orange-500 text-white font-bold border-orange-400';

export const VILLAGE_META: Record<VillageId, VillageMeta> = {
  konoha: {
    label: 'Konoha',
    fullName: 'Konohagakure',
    chipClass: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400',
    chipHoverClass: 'hover:bg-emerald-500/20',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
    countClass: 'bg-emerald-500 text-slate-950',
    activeClass: 'bg-emerald-500 text-slate-950 font-bold border-emerald-400',
    hoverTextClass: 'hover:text-emerald-400',
    accentTextClass: 'text-emerald-400',
  },
  suna: {
    label: 'Suna',
    fullName: 'Sunagakure',
    chipClass: 'bg-amber-500/10 border-amber-500/30 text-amber-400',
    chipHoverClass: 'hover:bg-amber-500/20',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    countClass: 'bg-amber-500 text-slate-950',
    activeClass: 'bg-amber-500 text-slate-950 font-bold border-amber-400',
    hoverTextClass: 'hover:text-amber-400',
    accentTextClass: 'text-amber-400',
  },
  diger: {
    label: 'Diğer',
    activeClass: orangeActiveClass,
  },
  genel: {
    label: 'Genel',
    badgeClass: 'bg-orange-500/15 text-orange-300 border-orange-500/40',
    activeClass: orangeActiveClass,
  },
  all: {
    label: 'Tümü',
    activeClass: orangeActiveClass,
    hoverTextClass: 'hover:text-orange-400',
    countClass: 'bg-orange-500 text-slate-950',
  },
};
