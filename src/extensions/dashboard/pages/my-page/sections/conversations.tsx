import { useEffect, useMemo, useState } from 'react';
import { MessagesSquareIcon, Trash2Icon } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { COLLECTIONS, errorMessage, formatDate, loadMessages, type AdminConversation, type AdminListing, type AdminMessage } from '../data';
import { ConfirmButton, Empty, Panel, Section, Select, SortOrderButton, TableSkeleton, TablePager, TextInput, useServerTable } from '../ui';
import { cn } from '@/lib/utils';
import { t } from '@/lib/i18n';

type Props = {
  conversations: AdminConversation[];
  listings: AdminListing[];
  busyId: string | null;
  /** Resolve to true when the message was deleted. */
  onDeleteMessage: (conversation: AdminConversation, message: AdminMessage) => Promise<boolean>;
  onDeleteConversation: (conversation: AdminConversation) => Promise<boolean>;
};

export function ConversationsSection({ conversations, listings, busyId, onDeleteMessage, onDeleteConversation }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [messages, setMessages] = useState<AdminMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ reason: unknown } | null>(null);
  const [searchField, setSearchField] = useState('listingTitle');
  const [sortOrder, setSortOrder] = useState<'ASC' | 'DESC'>('DESC');
  const [page, setPage] = useState(0);

  const listingTitle = useMemo(() => new Map(listings.map((listing) => [listing._id, listing.title])), [listings]);
  const titleOf = (conversation: AdminConversation) => conversation.listingTitle || (conversation.listingId && listingTitle.get(conversation.listingId)) || t('common.listing');

  const { items: visible, loading: queryLoading, hasMore, refresh } = useServerTable<AdminConversation>(COLLECTIONS.conversations, {
    search, searchField, sortBy: '_updatedDate', sortOrder, page, pageSize: 25,
  });

  const selected = visible.find((conversation) => conversation._id === selectedId) ?? null;

  useEffect(() => {
    if (!selectedId) return;
    let active = true;
    setLoading(true);
    setError(null);
    loadMessages(selectedId)
      .then((result) => { if (active) setMessages(result); })
      .catch((reason: unknown) => { if (active) setError({ reason }); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [selectedId]);

  async function removeMessage(message: AdminMessage) {
    if (!selected) return;
    if (await onDeleteMessage(selected, message)) {
      setMessages((current) => current.filter((item) => item._id !== message._id));
      refresh(); // the list shows each conversation's last-message preview
    }
  }

  async function removeConversation() {
    if (!selected) return;
    if (await onDeleteConversation(selected)) {
      setSelectedId(null);
      setMessages([]);
      refresh();
    }
  }

  const nameOf = (id?: string) => {
    if (!selected || !id) return t('common.member');
    if (id === selected.buyerId) return selected.buyerName || t('dash.conversations.buyer');
    if (id === selected.sellerId) return selected.sellerName || t('common.seller');
    return t('common.member');
  };
  const between = (conversation: AdminConversation) => t('dash.conversations.between', { buyer: conversation.buyerName || t('dash.conversations.buyer'), seller: conversation.sellerName || t('common.seller') });

  return (
    <Section description={t('dash.conversations.description')} title={t('dash.nav.conversations')}>
      <div className="grid items-start gap-4 xl:grid-cols-[360px_minmax(0,1fr)]">
        <Panel padded={false}>
          <div className="border-b p-3">
            <TextInput aria-label={t('dash.conversations.search')} onChange={(event) => { setSearch(event.target.value); setPage(0); }} placeholder={t('dash.conversations.search')} type="search" value={search} />
            <div className="mt-2 flex gap-2"><Select aria-label={t('dash.searchField')} className="w-auto" onValueChange={(value) => { setSearchField(value); setPage(0); }} options={[{ value: 'listingTitle', label: t('common.listing') }, { value: 'buyerName', label: t('dash.conversations.buyer') }, { value: 'sellerName', label: t('common.seller') }, { value: 'lastMessage', label: t('dash.conversations.lastMessage') }]} value={searchField} /><SortOrderButton ascLabel={t('dash.sort.oldestShort')} descLabel={t('dash.sort.newestShort')} onToggle={() => setSortOrder(sortOrder === 'ASC' ? 'DESC' : 'ASC')} order={sortOrder} /></div>
          </div>
          {queryLoading ? <TableSkeleton rows={5} /> : visible.length === 0 ? (
            <Empty icon={MessagesSquareIcon}>{conversations.length === 0 ? t('dash.conversations.empty') : t('dash.conversations.noMatch')}</Empty>
          ) : (
            <ul className="max-h-[560px] overflow-y-auto">
              {visible.map((conversation) => (
                <li key={conversation._id}>
                  <button
                    className={cn('block w-full cursor-pointer border-b px-4 py-3 text-start transition last:border-0 hover:bg-muted/50', selectedId === conversation._id && 'bg-muted')}
                    onClick={() => setSelectedId(conversation._id)}
                    type="button"
                  >
                    <span className="flex justify-between gap-2">
                      <span className="truncate font-medium">{titleOf(conversation)}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">{formatDate(conversation.lastMessageAt ?? conversation.updatedAt ?? conversation._updatedDate)}</span>
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">{between(conversation)}</span>
                    <span className="block truncate text-sm text-muted-foreground">{conversation.lastMessage || t('dash.conversations.noMessagesYet')}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <TablePager hasMore={hasMore} loading={queryLoading} onPage={setPage} page={page} />
        </Panel>

        <Panel
          actions={selected ? (
            <ConfirmButton
              confirmLabel={t('dash.conversations.delete')}
              description={t('dash.conversations.deleteDescription', { buyer: selected.buyerName || t('dash.conversations.theBuyer'), seller: selected.sellerName || t('dash.conversations.theSeller'), messages: t('dash.conversations.messageCount', { count: messages.length }) })}
              disabled={busyId === selected._id || loading}
              icon={Trash2Icon}
              label={t('dash.conversations.delete')}
              onConfirm={() => void removeConversation()}
              title={t('dash.conversations.deleteTitle')}
              variant="ghost"
            />
          ) : null}
          description={selected ? between(selected) : undefined}
          icon={MessagesSquareIcon}
          title={selected ? titleOf(selected) : t('dash.metric.messages')}
        >
          {!selected ? (
            <Empty icon={MessagesSquareIcon}>{t('dash.conversations.selectHint')}</Empty>
          ) : error ? (
            <p className="text-sm text-destructive" role="alert">{errorMessage(error.reason, t('dash.conversations.loadFailed'))}</p>
          ) : loading ? (
            <div className="space-y-3">{[60, 45, 70].map((width, index) => <Skeleton className={cn('h-12 rounded-2xl', index % 2 && 'ms-auto')} key={index} style={{ width: `${width}%` }} />)}</div>
          ) : messages.length === 0 ? (
            <Empty>{t('dash.conversations.noMessages')}</Empty>
          ) : (
            <ol className="max-h-[520px] space-y-3 overflow-y-auto pe-1">
              {messages.map((message) => {
                const fromSeller = message.senderId === selected.sellerId;
                const busy = busyId === message._id;
                return (
                  <li className={cn('group flex items-center gap-1.5', fromSeller ? 'flex-row-reverse' : 'flex-row', busy && 'opacity-50')} key={message._id}>
                    <div className={cn('max-w-[75%] rounded-2xl px-3.5 py-2 text-sm shadow-xs', fromSeller ? 'rounded-ee-md bg-primary text-primary-foreground' : 'rounded-es-md bg-muted')}>
                      <span className="block text-xs opacity-70">{nameOf(message.senderId)} · {formatDate(message.createdAt ?? message._createdDate)}</span>
                      <span className="break-words whitespace-pre-wrap">{message.message}</span>
                    </div>
                    <ConfirmButton
                      className="text-muted-foreground opacity-0 transition group-hover:opacity-100 focus-visible:opacity-100 hover:text-destructive"
                      confirmLabel={t('dash.conversations.deleteMessage')}
                      description={t('dash.conversations.deleteMessageDescription', { name: nameOf(message.senderId) })}
                      disabled={busy}
                      icon={Trash2Icon}
                      iconOnly
                      label={t('dash.conversations.deleteMessage')}
                      onConfirm={() => void removeMessage(message)}
                      title={t('dash.conversations.deleteMessageTitle')}
                      variant="ghost"
                    />
                  </li>
                );
              })}
            </ol>
          )}
        </Panel>
      </div>
    </Section>
  );
}
