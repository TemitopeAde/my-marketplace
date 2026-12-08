import { useEffect, useMemo, useState } from 'react';
import { COLLECTIONS, errorMessage, formatDate, loadMessages, type AdminConversation, type AdminListing, type AdminMessage } from '../data';
import { Empty, Panel, Section, TablePager, TextInput, useServerTable } from '../ui';
import { cn } from '@/lib/utils';

type Props = { conversations: AdminConversation[]; listings: AdminListing[] };

export function ConversationsSection({ conversations, listings }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [messages, setMessages] = useState<AdminMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchField, setSearchField] = useState('listingTitle');
  const [sortOrder, setSortOrder] = useState<'ASC' | 'DESC'>('DESC');
  const [page, setPage] = useState(0);

  const listingTitle = useMemo(() => new Map(listings.map((listing) => [listing._id, listing.title])), [listings]);
  const titleOf = (conversation: AdminConversation) => conversation.listingTitle || (conversation.listingId && listingTitle.get(conversation.listingId)) || 'Listing';

  const { items: visible, loading: queryLoading, hasMore } = useServerTable<AdminConversation>(COLLECTIONS.conversations, {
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
      .catch((reason: unknown) => { if (active) setError(errorMessage(reason, 'Unable to load messages')); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [selectedId]);

  const nameOf = (id?: string) => {
    if (!selected || !id) return 'Member';
    if (id === selected.buyerId) return selected.buyerName || 'Buyer';
    if (id === selected.sellerId) return selected.sellerName || 'Seller';
    return 'Member';
  };

  return (
    <Section description="Read-only view of buyer–seller conversations, for resolving disputes and reports." title="Conversations">
      <div className="grid items-start gap-4 xl:grid-cols-[360px_minmax(0,1fr)]">
        <Panel padded={false}>
          <div className="border-b p-3">
            <TextInput aria-label="Search conversations" onChange={(event) => { setSearch(event.target.value); setPage(0); }} placeholder="Search conversations" type="search" value={search} />
            <div className="mt-2 flex gap-2"><select aria-label="Search field" className="w-full rounded-lg border border-input bg-background px-2 py-2 text-sm" onChange={(event) => { setSearchField(event.target.value); setPage(0); }} value={searchField}><option value="listingTitle">Listing</option><option value="buyerName">Buyer</option><option value="sellerName">Seller</option><option value="lastMessage">Last message</option></select><button className="cursor-pointer rounded-lg border px-3 text-sm" onClick={() => setSortOrder(sortOrder === 'ASC' ? 'DESC' : 'ASC')} type="button">{sortOrder === 'ASC' ? 'Oldest' : 'Newest'}</button></div>
          </div>
          {queryLoading ? <p className="p-6 text-center text-sm text-muted-foreground">Searching conversations…</p> : visible.length === 0 ? (
            <Empty>{conversations.length === 0 ? 'No conversations yet.' : 'No conversations match.'}</Empty>
          ) : (
            <ul className="max-h-[560px] overflow-y-auto">
              {visible.map((conversation) => (
                <li key={conversation._id}>
                  <button
                    className={cn('block w-full cursor-pointer border-b px-4 py-3 text-left transition last:border-0 hover:bg-muted/50', selectedId === conversation._id && 'bg-muted')}
                    onClick={() => setSelectedId(conversation._id)}
                    type="button"
                  >
                    <span className="flex justify-between gap-2">
                      <span className="truncate font-medium">{titleOf(conversation)}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">{formatDate(conversation.lastMessageAt ?? conversation.updatedAt ?? conversation._updatedDate)}</span>
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">{conversation.buyerName || 'Buyer'} → {conversation.sellerName || 'Seller'}</span>
                    <span className="block truncate text-sm text-muted-foreground">{conversation.lastMessage || 'No messages yet'}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <TablePager hasMore={hasMore} loading={queryLoading} onPage={setPage} page={page} />
        </Panel>

        <Panel title={selected ? titleOf(selected) : 'Messages'}>
          {!selected ? (
            <Empty>Select a conversation to read its messages.</Empty>
          ) : error ? (
            <p className="text-sm text-destructive" role="alert">{error}</p>
          ) : loading ? (
            <p className="text-sm text-muted-foreground">Loading messages…</p>
          ) : messages.length === 0 ? (
            <Empty>No messages in this conversation.</Empty>
          ) : (
            <ol className="max-h-[520px] space-y-3 overflow-y-auto">
              {messages.map((message) => {
                const fromSeller = message.senderId === selected.sellerId;
                return (
                  <li className={cn('flex', fromSeller ? 'justify-end' : 'justify-start')} key={message._id}>
                    <div className={cn('max-w-[75%] rounded-xl px-3 py-2 text-sm', fromSeller ? 'bg-primary text-primary-foreground' : 'bg-muted')}>
                      <span className="block text-xs opacity-70">{nameOf(message.senderId)} · {formatDate(message.createdAt ?? message._createdDate)}</span>
                      {message.message}
                    </div>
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
