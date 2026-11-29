import { createRootRoute, createRoute, createRouter } from '@tanstack/react-router';
import { Layout } from './components/Layout';
import { validateCatalogSearch } from './routes/search-params';
import { SearchPage } from './routes/browse/SearchPage';
import { ItemPage } from './routes/browse/ItemPage';
import { LocationsPage } from './routes/browse/LocationsPage';
import { ManageItemsPage } from './routes/manage/ManageItemsPage';
import { EditItemPage, NewItemPage } from './routes/manage/ItemFormPage';
import { TreeManagerPage } from './routes/manage/TreeManagerPage';
import { SuppliersPage } from './routes/manage/SuppliersPage';
import { RegistryPage } from './routes/manage/RegistryPage';
import { TagsPage } from './routes/manage/TagsPage';
import { ProjectsPage } from './routes/ProjectsPage';
import { SettingsPage } from './routes/SettingsPage';
import { ProjectPage } from './routes/browse/ProjectPage';
import { ProjectEditPage } from './routes/manage/ProjectEditPage';
import { MovementsPage, validateMovementSearch } from './routes/MovementsPage';

const rootRoute = createRootRoute({ component: Layout });

// --- Browse mode ---
const searchRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  validateSearch: validateCatalogSearch,
  component: SearchPage,
});
const itemRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/items/$id',
  component: ItemPage,
});
const locationsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/locations',
  component: LocationsPage,
});
const projectsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/projects',
  component: ProjectsPage,
});
const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/settings',
  component: SettingsPage,
});
const projectRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/projects/$id',
  component: ProjectPage,
});

// --- Manage mode (/manage/*) ---
const manageRoute = createRoute({ getParentRoute: () => rootRoute, path: '/manage' });
const manageIndexRoute = createRoute({
  getParentRoute: () => manageRoute,
  path: '/',
  validateSearch: validateCatalogSearch,
  component: ManageItemsPage,
});
const newItemRoute = createRoute({
  getParentRoute: () => manageRoute,
  path: '/items/new',
  component: NewItemPage,
});
const editItemRoute = createRoute({
  getParentRoute: () => manageRoute,
  path: '/items/$id',
  component: EditItemPage,
});
const manageCategoriesRoute = createRoute({
  getParentRoute: () => manageRoute,
  path: '/categories',
  component: () => <TreeManagerPage kind="categories" />,
});
const manageLocationsRoute = createRoute({
  getParentRoute: () => manageRoute,
  path: '/locations',
  component: () => <TreeManagerPage kind="locations" />,
});

const movementsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/movements',
  validateSearch: validateMovementSearch,
  component: MovementsPage,
});
const manageMovementsRoute = createRoute({
  getParentRoute: () => manageRoute,
  path: '/movements',
  validateSearch: validateMovementSearch,
  component: MovementsPage,
});

const manageProjectsRoute = createRoute({
  getParentRoute: () => manageRoute,
  path: '/projects',
  component: ProjectsPage,
});
const manageProjectRoute = createRoute({
  getParentRoute: () => manageRoute,
  path: '/projects/$id',
  component: ProjectEditPage,
});

const manageTagsRoute = createRoute({
  getParentRoute: () => manageRoute,
  path: '/tags',
  component: TagsPage,
});

const manageRegistryRoute = createRoute({
  getParentRoute: () => manageRoute,
  path: '/registry',
  component: RegistryPage,
});

const manageSuppliersRoute = createRoute({
  getParentRoute: () => manageRoute,
  path: '/suppliers',
  component: SuppliersPage,
});

export const routeTree = rootRoute.addChildren([
  searchRoute,
  itemRoute,
  locationsRoute,
  projectsRoute,
  projectRoute,
  settingsRoute,
  movementsRoute,
  manageRoute.addChildren([
    manageIndexRoute,
    newItemRoute,
    editItemRoute,
    manageCategoriesRoute,
    manageLocationsRoute,
    manageSuppliersRoute,
    manageMovementsRoute,
    manageRegistryRoute,
    manageTagsRoute,
    manageProjectsRoute,
    manageProjectRoute,
  ]),
]);

export const router = createRouter({ routeTree, scrollRestoration: true });

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
