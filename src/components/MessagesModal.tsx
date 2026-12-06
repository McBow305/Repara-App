import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { X, Search } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { backend } from '../services/backend';
import { Message } from '../services/types';
import { useDebouncedValue } from '../utils/usePerformance';
import { MessagesSkeleton } from './Skeletons';
import { VirtualList } from './VirtualList';
import { OptimizedImage } from './OptimizedImage';

interface ConversationSummary {
  id: string;
  name: string;
  pic?: string;
  lastMsg: string;
  time: string;
  unread: boolean;
}

const ConversationRow = React.memo(({ msg }: { msg: ConversationSummary }) => (
  <div className="p-4 border-b border-coffee/5 hover:bg-cream-alt transition-colors cursor-pointer flex gap-3">
    <OptimizedImage
      src={msg.pic}
      fallbackName={msg.name}
      alt={msg.name}
      className="w-12 h-12 rounded-full object-cover flex-shrink-0 border border-coffee/10"
      width={48}
      height={48}
    />
    <div className="flex-1 overflow-hidden">
      <div className="flex items-center justify-between mb-1">
        <h4 className={`text-sm truncate ${msg.unread ? 'font-bold text-coffee' : 'font-semibold text-coffee/80'}`}>
          {msg.name}
        </h4>
        <span className={`text-[10px] ${msg.unread ? 'text-coffee font-bold' : 'text-coffee/40'}`}>
          {msg.time}
        </span>
      </div>
      <p className={`text-xs truncate ${msg.unread ? 'font-medium text-coffee/80' : 'text-coffee/60'}`}>
        {msg.lastMsg}
      </p>
    </div>
    {msg.unread && (
      <div className="h-full flex items-center">
        <div className="w-2.5 h-2.5 bg-gold rounded-full" />
      </div>
    )}
  </div>
));

export const MessagesModal = ({ onClose }: { onClose: () => void }) => {
  const { locale } = useLanguage();
  const { user } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebouncedValue(searchQuery, 200);
  const [rawMessages, setRawMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const loadMessages = useCallback(async (targetPage: number, append: boolean) => {
    if (!user) return;
    const res = await backend.getMessagesPage(user.id, targetPage, 30);
    setRawMessages((prev) => (append ? [...prev, ...res.items] : res.items));
    setPage(targetPage);
    setHasMore(res.hasMore);
  }, [user]);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    loadMessages(1, false).finally(() => setLoading(false));
  }, [user, loadMessages]);

  const conversations = useMemo<ConversationSummary[]>(() => {
    if (!user) return [];
    const convMap = new Map<string, Message>();

    rawMessages.forEach((m) => {
      const otherId = m.senderId === user.id ? m.receiverId : m.senderId;
      const existing = convMap.get(otherId);
      if (!existing || new Date(m.timestamp) > new Date(existing.timestamp)) {
        convMap.set(otherId, m);
      }
    });

    const formatted: ConversationSummary[] = Array.from(convMap.values()).map((m) => {
      const isSelfSender = m.senderId === user.id;
      const otherId = isSelfSender ? m.receiverId : m.senderId;
      const otherName = (isSelfSender ? m.receiverName : m.senderName) || 'Repara User';
      const otherPic = isSelfSender ? m.receiverPic : m.senderPic;
      return {
        id: otherId,
        name: otherName,
        pic: otherPic,
        lastMsg: m.text || '',
        time: new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        unread: m.receiverId === user.id && !m.isRead,
      };
    });

    if (formatted.length === 0 && !loading) {
      formatted.push({
        id: 'welcome_bot',
        name: 'Octopus Support',
        lastMsg:
          locale === 'en'
            ? 'Welcome to Repara App! Start chatting with specialists here.'
            : 'Bienvenue sur Repara App! Discutez avec les spécialistes ici.',
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        unread: true,
      });
    }

    return formatted;
  }, [rawMessages, user, locale, loading]);

  const filteredConversations = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) => c.name.toLowerCase().includes(q) || c.lastMsg.toLowerCase().includes(q)
    );
  }, [conversations, debouncedSearch]);

  const handleLoadMore = async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      await loadMessages(page + 1, true);
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <div className="fixed inset-y-0 right-0 z-50 w-full sm:w-[400px] bg-white shadow-[-10px_0_30px_rgba(0,0,0,0.1)] flex flex-col font-sans border-l border-coffee/10 animate-slide-in">
      <div className="flex items-center justify-between p-4 bg-coffee text-cream shadow-md">
        <h2 className="font-bold font-display">{locale === 'en' ? 'Messages' : 'Messages'}</h2>
        <button onClick={onClose} className="p-2 hover:bg-white/10 rounded-full transition-colors text-cream focus:outline-none">
          <X size={20} />
        </button>
      </div>

      <div className="p-4 border-b border-coffee/10 bg-cream-alt">
        <div className="relative">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={locale === 'en' ? 'Search messages...' : 'Recherche...'}
            className="w-full bg-white border border-coffee/20 rounded-full py-2.5 px-4 pr-10 text-sm focus:outline-none focus:border-coffee focus:ring-1 focus:ring-coffee transition-shadow text-coffee shadow-sm"
          />
          <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-coffee/40" />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <MessagesSkeleton />
        ) : (
          <>
            <VirtualList
              items={filteredConversations}
              estimateRowHeight={80}
              threshold={15}
              maxHeightClass="max-h-full"
              className=""
              getKey={(msg) => msg.id}
              renderItem={(msg) => <ConversationRow msg={msg} />}
            />
            {hasMore && (
              <div className="p-3 text-center">
                <button
                  type="button"
                  onClick={handleLoadMore}
                  disabled={loadingMore}
                  className="px-4 py-1.5 text-xs font-bold rounded-lg bg-cream-alt hover:bg-cream text-coffee border border-coffee/15 disabled:opacity-50"
                >
                  {loadingMore
                    ? locale === 'en' ? 'Loading...' : 'Chargement...'
                    : locale === 'en' ? 'Load Older Messages' : 'Charger plus'}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
