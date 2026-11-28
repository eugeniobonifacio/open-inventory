import { getRouteApi, Link } from '@tanstack/react-router';
import { Catalog } from '../../components/Catalog';

const route = getRouteApi('/');

export function SearchPage() {
  const filters = route.useSearch();
  const navigate = route.useNavigate();
  return (
    <Catalog
      filters={filters}
      onFiltersChange={(f) => void navigate({ search: f, replace: true })}
      itemLink={(item, card) => (
        <Link to="/items/$id" params={{ id: String(item.id) }} className="block h-full">
          {card}
        </Link>
      )}
    />
  );
}
