import React, { useEffect, useState, useMemo } from 'react';
import { X, Search } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { backend } from '../services/backend';

export const MessagesModal = ({ onClose }: { onClose: () => void }) => {
  const { locale } = useLanguage();
  const { user } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const [conversations, setConversations] = useState<
    { id: string; name: string; pic?: string; lastMsg: string; time: string; unread: boolean }[]
  >([]);

  useEffect(() => {
    const fetchMessages = async () => {
      if (!user) return;
      const msgs = await backend.getMessagesForUser(user.id);

      const convMap = new Map<string, typeof msgs[number]>();

      // Group by remote user using server-joined sender/receiver fields
      msgs.forEach((m) => {
        const otherId = m.senderId === user.id ? m.receiverId : m.senderId;
        const existing = convMap.get(otherId);
        if (!existing || new Date(m.timestamp) > new Date(existing.timestamp)) {
          convMap.set(otherId, m);
        }
      });

      const formatted: {
        id: string;
        name: string;
        pic?: string;
        lastMsg: string;
        time: string;
        unread: boolean;
      }[] = Array.from(convMap.values()).map((m) => {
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

      if (formatted.length === 0) {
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

      setConversations(formatted);
    };

    fetchMessages();
  }, [user, locale]);

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) => c.name.toLowerCase().includes(q) || c.lastMsg.toLowerCase().includes(q)
    );
  }, [conversations, searchQuery]);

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
        {filteredConversations.map((msg) => (
          <div key={msg.id} className="p-4 border-b border-coffee/5 hover:bg-cream-alt transition-colors cursor-pointer flex gap-3">
            {msg.pic ? (
              <img src={msg.pic} alt={msg.name} className="w-12 h-12 rounded-full object-cover flex-shrink-0 border border-coffee/10" />
            ) : (
              <div className="w-12 h-12 rounded-full bg-coffee/10 flex items-center justify-center font-bold text-coffee flex-shrink-0">
                {msg.name.charAt(0).toUpperCase()}
              </div>
            )}
            <div className="flex-1 overflow-hidden">
              <div className="flex items-center justify-between mb-1">
                <h4 className={`text-sm truncate ${msg.unread ? 'font-bold text-coffee' : 'font-semibold text-coffee/80'}`}>{msg.name}</h4>
                <span className={`text-[10px] ${msg.unread ? 'text-coffee font-bold' : 'text-coffee/40'}`}>{msg.time}</span>
              </div>
              <p className={`text-xs truncate ${msg.unread ? 'font-medium text-coffee/80' : 'text-coffee/60'}`}>{msg.lastMsg}</p>
            </div>
            {msg.unread && (
              <div className="h-full flex items-center">
                <div className="w-2.5 h-2.5 bg-gold rounded-full"></div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
