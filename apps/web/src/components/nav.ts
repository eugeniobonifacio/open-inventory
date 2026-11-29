import type { LucideIcon } from 'lucide-react';
import {
  ArrowLeftRight,
  Boxes,
  Hash,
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
  /** Entry that switches mode: rendered with a distinct style. */
  switchesMode?: boolean;
  /** Other pages where the entry is shown as active (path prefixes). */
  match?: string[];
}

/** Same entries, same names and icons in both modes where the concept is the same. */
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
      match: ['/manage/categories', '/manage/locations', '/manage/suppliers', '/manage/tags'],
    },
    { to: '/', labelKey: 'mode.browse', icon: Eye, switchesMode: true },
  ],
};

/** Lists grouped under a single entry in Manage mode. */
export const REGISTRY: NavItem[] = [
  { to: '/manage/categories', labelKey: 'nav.categories', icon: Shapes },
  { to: '/manage/locations', labelKey: 'nav.locations', icon: MapPin },
  { to: '/manage/suppliers', labelKey: 'nav.suppliers', icon: Truck },
  { to: '/manage/tags', labelKey: 'tags.title', icon: Hash },
];

export const isNavActive = (item: NavItem, pathname: string) =>
  pathname === item.to || (item.match ?? []).some((p) => pathname.startsWith(p));
