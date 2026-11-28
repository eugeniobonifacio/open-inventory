import type { LucideIcon } from 'lucide-react';
import {
  ArrowLeftRight,
  Boxes,
  ClipboardList,
  Eye,
  Library,
  MapPin,
  Shapes,
  Truck,
  Wrench,
} from 'lucide-react';
import type { Mode } from './mode';

export interface NavItem {
  to: string;
  labelKey: string;
  icon: LucideIcon;
  /** Voce che cambia modalità: resa con stile distinto. */
  switchesMode?: boolean;
  /** Altre pagine in cui la voce risulta attiva (prefissi del percorso). */
  match?: string[];
}

/** Stesse voci, stessi nomi e icone nelle due modalità dove il concetto è lo stesso. */
export const NAV: Record<Mode, NavItem[]> = {
  browse: [
    { to: '/', labelKey: 'nav.items', icon: Boxes, match: ['/items/'] },
    { to: '/locations', labelKey: 'nav.locations', icon: MapPin },
    { to: '/movements', labelKey: 'nav.movements', icon: ArrowLeftRight },
    { to: '/projects', labelKey: 'nav.projects', icon: ClipboardList, match: ['/projects/'] },
    { to: '/manage', labelKey: 'nav.manage', icon: Wrench, switchesMode: true },
  ],
  manage: [
    { to: '/manage', labelKey: 'nav.items', icon: Boxes, match: ['/manage/items/'] },
    { to: '/manage/movements', labelKey: 'nav.movements', icon: ArrowLeftRight },
    {
      to: '/manage/projects',
      labelKey: 'nav.projects',
      icon: ClipboardList,
      match: ['/manage/projects/'],
    },
    {
      to: '/manage/registry',
      labelKey: 'nav.registry',
      icon: Library,
      match: ['/manage/categories', '/manage/locations', '/manage/suppliers'],
    },
    { to: '/', labelKey: 'mode.browse', icon: Eye, switchesMode: true },
  ],
};

/** Anagrafiche raggruppate sotto un'unica voce in Gestione. */
export const REGISTRY: NavItem[] = [
  { to: '/manage/categories', labelKey: 'nav.categories', icon: Shapes },
  { to: '/manage/locations', labelKey: 'nav.locations', icon: MapPin },
  { to: '/manage/suppliers', labelKey: 'nav.suppliers', icon: Truck },
];

export const isNavActive = (item: NavItem, pathname: string) =>
  pathname === item.to || (item.match ?? []).some((p) => pathname.startsWith(p));
