import { useEffect, useState, type FC } from 'react';
import { dashboard } from '@wix/dashboard';
import { WixDesignSystemProvider, Box, Button, CustomModalLayout, FormField, Input, Dropdown } from '@wix/design-system';
import '@wix/design-system/styles.global.css';
import config from './marketplace-action.config.ts';

type Filters = { status?: string; categoryId?: string; fromDate?: string; toDate?: string; sortBy?: string; sortOrder?: 'ASC' | 'DESC' };
const emptyFilters: Filters = { status: 'ALL', categoryId: '', fromDate: '', toDate: '', sortBy: '_createdDate', sortOrder: 'DESC' };

const Modal: FC = () => {
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  useEffect(() => {
    const { disconnect } = dashboard.observeState<{ filters?: Filters }>((params) => setFilters({ ...emptyFilters, ...params.filters }));
    return disconnect;
  }, []);
  const set = (key: keyof Filters, value: string) => setFilters((current) => ({ ...current, [key]: value }));

  return (
    <WixDesignSystemProvider>
      <CustomModalLayout
        width={config.width}
        maxHeight={config.height}
        primaryButtonText="Apply filters"
        primaryButtonOnClick={() => dashboard.closeModal(filters)}
        secondaryButtonText="Clear all"
        secondaryButtonOnClick={() => dashboard.closeModal({ ...emptyFilters, clear: true })}
        title={config.title}
        subtitle="Choose listing status, category, dates, and sort order."
        content={
          <Box direction="vertical" gap="SP3">
            <FormField label="Status"><Dropdown selectedId={filters.status ?? 'ALL'} options={['ALL', 'PENDING', 'ACTIVE', 'SOLD', 'DRAFT', 'ARCHIVED', 'REJECTED'].map((id) => ({ id, value: id === 'ALL' ? 'All statuses' : id[0] + id.slice(1).toLowerCase() }))} onSelect={(option) => set('status', String(option.id))} /></FormField>
            <FormField label="Category"><Input value={filters.categoryId ?? ''} onChange={(event) => set('categoryId', event.target.value)} placeholder="Category slug (leave blank for all)" /></FormField>
            <FormField label="Created after"><Input type="date" value={filters.fromDate ?? ''} onChange={(event) => set('fromDate', event.target.value)} /></FormField>
            <FormField label="Created before"><Input type="date" value={filters.toDate ?? ''} onChange={(event) => set('toDate', event.target.value)} /></FormField>
            <FormField label="Sort by"><Dropdown selectedId={filters.sortBy ?? '_createdDate'} options={[{ id: '_createdDate', value: 'Created date' }, { id: 'title', value: 'Title' }, { id: 'price', value: 'Price' }, { id: 'views', value: 'Views' }]} onSelect={(option) => set('sortBy', String(option.id))} /></FormField>
            <FormField label="Direction"><Dropdown selectedId={filters.sortOrder ?? 'DESC'} options={[{ id: 'DESC', value: 'Descending' }, { id: 'ASC', value: 'Ascending' }]} onSelect={(option) => set('sortOrder', String(option.id))} /></FormField>
          </Box>
        }
      />
    </WixDesignSystemProvider>
  );
};

export default Modal;
