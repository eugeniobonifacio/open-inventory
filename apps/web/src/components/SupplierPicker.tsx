import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, X } from 'lucide-react';
import { useSaveSupplier, useSuppliers } from '../api/suppliers';
import { errorMessage } from '../lib/errors';
import { Button, inputClass } from './ui';

const NEW = '__new';

/** Tendina nativa (comoda su telefono) con creazione al volo di un nuovo fornitore. */
export function SupplierPicker({
  value,
  onChange,
  emptyLabel,
  id,
}: {
  value: number | null;
  onChange: (id: number | null) => void;
  emptyLabel: string;
  id?: string;
}) {
  const { t } = useTranslation();
  const suppliers = useSuppliers();
  const save = useSaveSupplier();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');

  const create = async () => {
    if (!name.trim()) return;
    const s = await save.mutateAsync({ data: { name } });
    onChange(s.id);
    setCreating(false);
    setName('');
  };

  if (creating) {
    return (
      <div className="space-y-1">
        <div className="flex gap-2">
          <input
            className={inputClass}
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void create();
              }
            }}
            placeholder={t('suppliers.namePlaceholder')}
            aria-label={t('suppliers.name')}
            autoFocus
          />
          <Button
            variant="primary"
            onClick={() => void create()}
            loading={save.isPending}
            aria-label={t('tree.add')}
          >
            <Check className="size-4" aria-hidden />
          </Button>
          <Button onClick={() => setCreating(false)} aria-label={t('common.cancel')}>
            <X className="size-4" aria-hidden />
          </Button>
        </div>
        {save.isError && <p className="text-xs text-red-600">{errorMessage(t, save.error)}</p>}
      </div>
    );
  }

  return (
    <select
      id={id}
      className={inputClass}
      value={value ?? ''}
      onChange={(e) => {
        if (e.target.value === NEW) setCreating(true);
        else onChange(e.target.value ? Number(e.target.value) : null);
      }}
    >
      <option value="">{emptyLabel}</option>
      {suppliers.data?.map((s) => (
        <option key={s.id} value={s.id}>
          {s.name}
        </option>
      ))}
      <option value={NEW}>{t('suppliers.new')}…</option>
    </select>
  );
}
