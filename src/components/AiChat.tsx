import React, { useState, useRef, useEffect } from 'react';
import { X, Send, Bot, User } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useSpamGuard, HoneypotField } from '../utils/spamProtection';
import { getCsrfHeaders } from '../services/backend';

export const AiChat = ({ onClose }: { onClose: () => void }) => {
  const { locale } = useLanguage();
  const [messages, setMessages] = useState<{role: 'user' | 'model', text: string}[]>([
    { role: 'model', text: locale === 'en' ? "Hi! I'm Repara Bot. How can I help you today? E.g., 'How do I hire a plumber?'" : "Bonjour! Je suis le Bot Repara. Comment puis-je vous aider aujourd'hui ?" }
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const spam = useSpamGuard({ minDwellMs: 250, cooldownMs: 700, maxUrls: 2 });

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;
    
    const userMsg = input.trim();
    const spamCheck = spam.validateBeforeSubmit([userMsg], locale as 'en' | 'fr');
    if (!spamCheck.ok) {
      setMessages(prev => [...prev, { role: 'model', text: spamCheck.reason }]);
      return;
    }

    setInput('');
    const currentHistory = [...messages];
    setMessages(prev => [...prev, { role: 'user', text: userMsg }]);
    setIsLoading(true);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...getCsrfHeaders() },
        body: JSON.stringify({ message: userMsg, history: currentHistory, _spam: spamCheck.spamMeta })
      });
      
      if (!response.ok) {
        throw new Error('Chat API unavailable or rate limited.');
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error('No stream supported');
      
      const decoder = new TextDecoder();
      let botResponse = '';
      setMessages(prev => [...prev, { role: 'model', text: '' }]);
      
      let done = false;
      while (!done) {
        const { value, done: readerDone } = await reader.read();
        done = readerDone;
        if (value) {
          const chunkStr = decoder.decode(value, { stream: true });
          const lines = chunkStr.split('\n');
          for (const line of lines) {
            if (line.startsWith('data: ')) {
              const dataStr = line.substring(6).trim();
              if (dataStr === '[DONE]') {
                done = true;
                break;
              }
              if (dataStr) {
                try {
                  const data = JSON.parse(dataStr);
                  if (data.error) {
                    throw new Error(data.error);
                  }
                  if (data.text) {
                    botResponse += data.text;
                    setMessages(prev => {
                      const newMessages = [...prev];
                      newMessages[newMessages.length - 1] = { role: 'model', text: botResponse };
                      return newMessages;
                    });
                  }
                } catch (e) {
                  // ignore parse error for partial chunks
                }
              }
            }
          }
        }
      }
    } catch (err) {
      console.error(err);
      setMessages(prev => [...prev, { role: 'model', text: "Sorry, I encountered an error. Please try again." }]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-y-0 right-0 z-50 w-full max-w-[100vw] sm:w-[400px] bg-cream shadow-[-10px_0_30px_rgba(0,0,0,0.1)] flex flex-col font-sans border-l border-coffee/10 animate-slide-in">
      <div className="flex items-center justify-between p-4 bg-coffee text-cream shadow-md">
        <div className="flex items-center gap-2">
          <Bot size={24} className="text-gold" />
          <h2 className="font-bold font-display">Ask Repara</h2>
        </div>
        <button onClick={onClose} className="p-2 hover:bg-white/10 rounded-full transition-colors text-cream focus:outline-none">
          <X size={20} />
        </button>
      </div>
      
      <div className="flex-1 overflow-y-auto p-4 space-y-4" ref={scrollRef}>
        {messages.map((msg, i) => (
          <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[85%] rounded-2xl px-4 py-2 ${msg.role === 'user' ? 'bg-coffee text-cream rounded-tr-sm' : 'bg-white border border-coffee/10 text-coffee shadow-sm rounded-tl-sm'}`}>
              <p className="text-sm font-medium leading-relaxed whitespace-pre-wrap">{msg.text}</p>
            </div>
          </div>
        ))}
        {isLoading && (
          <div className="flex justify-start">
            <div className="max-w-[80%] rounded-2xl px-4 py-3 bg-white border border-coffee/10 text-coffee shadow-sm rounded-tl-sm flex gap-1">
              <span className="w-1.5 h-1.5 bg-coffee/40 rounded-full animate-bounce"></span>
              <span className="w-1.5 h-1.5 bg-coffee/40 rounded-full animate-bounce" style={{animationDelay: '0.2s'}}></span>
              <span className="w-1.5 h-1.5 bg-coffee/40 rounded-full animate-bounce" style={{animationDelay: '0.4s'}}></span>
            </div>
          </div>
        )}
      </div>

      <div className="p-4 bg-cream-alt border-t border-coffee/10">
        <form onSubmit={handleSend} className="relative">
          <HoneypotField value={spam.honeypot} onChange={spam.setHoneypot} fieldName="chat_hp" />
          <input 
            type="text" 
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={isLoading}
            placeholder="Type your message..."
            className="w-full bg-white border border-coffee/20 rounded-full py-3 px-4 pr-12 text-sm focus:outline-none focus:border-coffee focus:ring-1 focus:ring-coffee transition-shadow disabled:opacity-50 text-coffee shadow-sm"
          />
          <button 
            type="submit" 
            disabled={!input.trim() || isLoading}
            className="absolute right-2 top-1/2 -translate-y-1/2 p-2 bg-coffee text-cream rounded-full disabled:opacity-50 hover:bg-espresso transition-colors focus:outline-none"
          >
            <Send size={16} />
          </button>
        </form>
        <p className="text-[10px] text-center text-coffee/40 mt-2">AI-generated responses. Verifying facts is recommended.</p>
      </div>
    </div>
  );
};
