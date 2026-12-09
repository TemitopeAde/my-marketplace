import { useEffect, useMemo, useState } from 'react';
import { MessagesSquareIcon, Trash2Icon } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { COLLECTIONS, errorMessage, formatDate, loadMessages, type AdminConversation, type AdminListing, type AdminMessage } from '../data';
import { ConfirmButton, Empty, Panel, Section, Select, SortOrderButton, TableSkeleton, TablePager, TextInput, useServerTable } from '../ui';
import { cn } from '@/lib/utils';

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
  const [error, setError] = useState<string | null>(null);
  const [searchField, setSearchField] = useState('listingTitle');
  const [sortOrder, setSortOrder] = useState<'ASC' | 'DESC'>('DESC');
  const [page, setPage] = useState(0);

  const listingTitle = useMemo(() => new Map(listings.map((listing) => [listing._id, listing.title])), [listings]);
  const titleOf = (conversation: AdminConversation) => conversation.listingTitle || (conversation.listingId && listingTitle.get(conversation.listingId)) || 'Listing';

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
      .catch((reason: unknown) => { if (active) setError(errorMessage(reason, 'Unable to load messages')); })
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
    if (!selected || !id) return 'Member';
    if (id === selected.buyerId) return selected.buyerName || 'Buyer';
    if (id === selected.sellerId) return selected.sellerName || 'Seller';
    return 'Member';
  };

  return (
    <Section description="Review buyer–seller conversations and remove messages that break marketplace rules." title="Conversations">
      <div className="grid items-start gap-4 xl:grid-cols-[360px_minmax(0,1fr)]">
        <Panel padded={false}>
          <div className="border-b p-3">
            <TextInput aria-label="Search conversations" onChange={(event) => { setSearch(event.target.value); setPage(0); }} placeholder="Search conversations" type="search" value={search} />
            <div className="mt-2 flex gap-2"><Select aria-label="Search field" className="w-auto" onValueChange={(value) => { setSearchField(value); setPage(0); }} options={[{ value: 'listingTitle', label: 'Listing' }, { value: 'buyerName', label: 'Buyer' }, { value: 'sellerName', label: 'Seller' }, { value: 'lastMessage', label: 'Last message' }]} value={searchField} /><SortOrderButton ascLabel="Oldest" descLabel="Newest" onToggle={() => setSortOrder(sortOrder === 'ASC' ? 'DESC' : 'ASC')} order={sortOrder} /></div>
          </div>
          {queryLoading ? <TableSkeleton rows={5} /> : visible.length === 0 ? (
            <Empty icon={MessagesSquareIcon}>{conversations.length === 0 ? 'No conversations yet.' : 'No conversations match.'}</Empty>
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

        <Panel
          actions={selected ? (
            <ConfirmButton
              confirmLabel="Delete conversation"
              description={`This permanently deletes the conversation between ${selected.buyerName || 'the buyer'} and ${selected.sellerName || 'the seller'} and all ${messages.length} message${messages.length === 1 ? '' : 's'} in it. Neither member will be able to see it again.`}
              disabled={busyId === selected._id || loading}
              icon={Trash2Icon}
              label="Delete conversation"
              onConfirm={() => void removeConversation()}
              title="Delete this conversation?"
              variant="ghost"
            />
          ) : null}
          description={selected ? `${selected.buyerName || 'Buyer'} → ${selected.sellerName || 'Seller'}` : undefined}
          icon={MessagesSquareIcon}
          title={selected ? titleOf(selected) : 'Messages'}
        >
          {!selected ? (
            <Empty icon={MessagesSquareIcon}>Select a conversation to read its messages.</Empty>
          ) : error ? (
            <p className="text-sm text-destructive" role="alert">{error}</p>
          ) : loading ? (
            <div className="space-y-3">{[60, 45, 70].map((width, index) => <Skeleton className={cn('h-12 rounded-2xl', index % 2 && 'ml-auto')} key={index} style={{ width: `${width}%` }} />)}</div>
          ) : messages.length === 0 ? (
            <Empty>No messages in this conversation.</Empty>
          ) : (
            <ol className="max-h-[520px] space-y-3 overflow-y-auto pr-1">
              {messages.map((message) => {
                const fromSeller = message.senderId === selected.sellerId;
                const busy = busyId === message._id;
                return (
                  <li className={cn('group flex items-center gap-1.5', fromSeller ? 'flex-row-reverse' : 'flex-row', busy && 'opacity-50')} key={message._id}>
                    <div className={cn('max-w-[75%] rounded-2xl px-3.5 py-2 text-sm shadow-xs', fromSeller ? 'rounded-br-md bg-primary text-primary-foreground' : 'rounded-bl-md bg-muted')}>
                      <span className="block text-xs opacity-70">{nameOf(message.senderId)} · {formatDate(message.createdAt ?? message._createdDate)}</span>
                      <span className="break-words whitespace-pre-wrap">{message.message}</span>
                    </div>
                    <ConfirmButton
                      className="text-muted-foreground opacity-0 transition group-hover:opacity-100 focus-visible:opacity-100 hover:text-destructive"
                      confirmLabel="Delete message"
                      description={`This permanently removes the message from ${nameOf(message.senderId)} for both members. If it was the latest message, the conversation preview updates to the one before it.`}
                      disabled={busy}
                      icon={Trash2Icon}
                      iconOnly
                      label="Delete message"
                      onConfirm={() => void removeMessage(message)}
                      title="Delete this message?"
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
