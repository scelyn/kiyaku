import { askWeek3, week3Enabled } from '../services/week3';
import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  MessageSquare,
  X,
  Send,
  Sparkles,
  Calculator,
  ChevronRight,
  Check,
  RotateCcw,
  Bot,
  ArrowRight,
} from 'lucide-react';
import { aiRecommendationBridge, HppRecommendation } from '../data/aiRecommendationBridge';
import { useProfileStore } from '../hooks/useProfileStore';

interface FloatingAiAssistantProps {
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  initialPrompt?: string | null;
  onConsumeInitialPrompt?: () => void;
}

interface ChatMessage {
  id: string;
  sender: 'ai' | 'user';
  text: string;
  suggestions?: string[];
  recommendation?: HppRecommendation;
}

// Curated realistic mock recommendations for Kiyaku menu prototype
const MOCK_RECOMMENDATIONS: Record<string, HppRecommendation> = {
  dimsum: {
    productName: 'Dimsum Mentai Keju Lumer',
    category: 'Makanan',
    hpp: 5200,
    recommendedPrice: 14000,
    profit: 8800,
    margin: 62.8,
    suggestedOnlinePrice: 17500,
    recipeNote: 'Kulit Dimsum, Daging Ayam & Udang Olahan, Saus Mentai, Keju Quick Melt.',
  },
  udang: {
    productName: 'Udang Keju Crispy Kiyaku',
    category: 'Makanan',
    hpp: 6100,
    recommendedPrice: 15000,
    profit: 8900,
    margin: 59.3,
    suggestedOnlinePrice: 19000,
    recipeNote: 'Udang Kupas Segar, Keju Quick Melt, Tepung Roti Crispy, Bumbu Marinasi.',
  },
  takoyaki: {
    productName: 'Takoyaki Gurita Spesial (isi 5)',
    category: 'Makanan',
    hpp: 4500,
    recommendedPrice: 12000,
    profit: 7500,
    margin: 62.5,
    suggestedOnlinePrice: 15000,
    recipeNote: 'Adonan Takoyaki, Potongan Gurita, Saus Takoyaki, Katsuobushi, Mayones.',
  },
  matcha: {
    productName: 'Es Matcha Latte Kiyaku 16oz',
    category: 'Minuman',
    hpp: 3800,
    recommendedPrice: 10000,
    profit: 6200,
    margin: 62.0,
    suggestedOnlinePrice: 12500,
    recipeNote: 'Bubuk Matcha Premium, Susu Kental Manis & Fresh Milk, Es Batu, Cup 16oz.',
  },
  cireng: {
    productName: 'Cireng Salju Bumbu Rujak',
    category: 'Makanan',
    hpp: 3200,
    recommendedPrice: 9000,
    profit: 5800,
    margin: 64.4,
    suggestedOnlinePrice: 11500,
    recipeNote: 'Tepung Tapioka, Daun Bawang, Minyak Goreng, Gula Merah & Bumbu Rujak.',
  },
};

export const FloatingAiAssistant: React.FC<FloatingAiAssistantProps> = ({
  isOpen,
  setIsOpen,
  initialPrompt,
  onConsumeInitialPrompt,
}) => {
  const navigate = useNavigate();
  const { profile } = useProfileStore();

  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: 'welcome',
      sender: 'ai',
      text: `Halo ${profile.name}! Ada yang bisa saya bantu untuk cek HPP atau rekomendasi harga jual menu?`,
      suggestions: [
        'Rekomendasi HPP Dimsum Mentai',
        'Rekomendasi HPP Udang Keju',
        'Rekomendasi HPP Takoyaki',
        'Rekomendasi HPP Es Matcha',
      ],
    },
  ]);

  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
    }
  }, [messages, isOpen, isTyping]);

  useEffect(() => {
    if (isOpen && initialPrompt && initialPrompt.trim()) {
      handleSendMessage(initialPrompt);
      onConsumeInitialPrompt?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialPrompt]);

  // Handle User Applying AI Recommendation
  const handleApplyRecommendation = (rec: HppRecommendation) => {
    aiRecommendationBridge.setRecommendation(rec);
    setIsOpen(false);
    navigate('/produk-hpp');
  };

  const handleSendMessage = (userText: string) => {
    if (!userText.trim()) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text: userText,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setIsTyping(true);

    // Preserve the existing HPP recommendations; all other messages use the finance route.
    if (week3Enabled && !/^rekomendasi hpp\s+(dimsum|udang|takoyaki|matcha|cireng)\b/i.test(userText.trim())) {
      void askWeek3(userText.trim())
        .catch((err: unknown) => err instanceof Error ? err.message : 'Asisten sedang tidak tersedia.')
        .then((answer) => setMessages((prev) => [...prev, { id: `ai-${Date.now()}`, sender: 'ai', text: answer }]))
        .finally(() => setIsTyping(false));
      return;
    }

    setTimeout(() => {
      let aiResponse: ChatMessage;
      const lower = userText.toLowerCase();

      // Operational & financial analytics queries (not yet connected to live analytics engine)
      const isAnalyticsQuery =
        lower.includes('penjualan') ||
        lower.includes('terlaris') ||
        lower.includes('banyak terjual') ||
        lower.includes('pengeluaran') ||
        lower.includes('outlet') ||
        lower.includes('cabang') ||
        lower.includes('omzet');

      // Check for HPP Recommendation triggers (only when not an operational analytics query)
      const isHppQuery =
        !isAnalyticsQuery &&
        (lower.includes('hpp') ||
          lower.includes('rekomendasi') ||
          lower.includes('harga') ||
          lower.includes('hitung') ||
          lower.includes('dimsum') ||
          lower.includes('udang') ||
          lower.includes('takoyaki') ||
          lower.includes('matcha') ||
          lower.includes('cireng'));

      if (isAnalyticsQuery) {
        aiResponse = {
          id: `ai-${Date.now()}`,
          sender: 'ai',
          text: 'Asisten Usaha belum terhubung ke analisis data penjualan, pengeluaran, produk terlaris, maupun performa outlet secara langsung. Untuk melihat data aktual saat ini, silakan periksa ringkasan di Dashboard, halaman Transaksi, Keuangan, atau Laporan.',
          suggestions: [
            'Rekomendasi HPP Dimsum Mentai',
            'Rekomendasi HPP Udang Keju',
          ],
        };
      } else if (isHppQuery) {
        let matchedRec: HppRecommendation = MOCK_RECOMMENDATIONS.dimsum;

        if (lower.includes('udang')) {
          matchedRec = MOCK_RECOMMENDATIONS.udang;
        } else if (lower.includes('takoyaki')) {
          matchedRec = MOCK_RECOMMENDATIONS.takoyaki;
        } else if (lower.includes('matcha') || lower.includes('minum') || lower.includes('cokelat')) {
          matchedRec = MOCK_RECOMMENDATIONS.matcha;
        } else if (lower.includes('cireng')) {
          matchedRec = MOCK_RECOMMENDATIONS.cireng;
        } else if (lower.includes('dimsum')) {
          matchedRec = MOCK_RECOMMENDATIONS.dimsum;
        } else {
          // Dynamic fallback for custom product queries
          const cleanName = userText
            .replace(/rekomendasi|hpp|harga jual|hitung|tolong|berapa/gi, '')
            .trim();
          const customName = cleanName.length > 2 ? cleanName : 'Menu Camilan Spesial';

          matchedRec = {
            productName: customName,
            category: lower.includes('es') || lower.includes('minum') ? 'Minuman' : 'Makanan',
            hpp: 4800,
            recommendedPrice: 13000,
            profit: 8200,
            margin: 63.1,
            suggestedOnlinePrice: 16500,
            recipeNote: 'Kalkulasi simulasi modal bahan per porsi dengan target margin 60%.',
          };
        }

        aiResponse = {
          id: `ai-${Date.now()}`,
          sender: 'ai',
          text: `Berikut simulasi rekomendasi harga jual berbasis HPP resep untuk target margin 55% - 63%:`,
          recommendation: matchedRec,
          suggestions: [
            'Rekomendasi HPP Udang Keju',
            'Rekomendasi HPP Takoyaki',
            'Simulasi HPP Bahan Baku',
          ],
        };
      } else if (lower.includes('stok') || lower.includes('bahan') || lower.includes('resep') || lower.includes('komposisi')) {
        aiResponse = {
          id: `ai-${Date.now()}`,
          sender: 'ai',
          text: 'Perhitungan komposisi bahan dan resep dikelola di modul Produk & HPP. Perbarui harga beli bahan utama secara berkala agar estimasi HPP tetap sesuai.',
          suggestions: [
            'Rekomendasi HPP Udang Keju',
            'Rekomendasi HPP Dimsum Mentai',
          ],
        };
      } else {
        aiResponse = {
          id: `ai-${Date.now()}`,
          sender: 'ai',
          text: 'Pertanyaan Anda telah diterima. Saat ini asisten baru mendukung simulasi rekomendasi HPP dan harga jual menu:',
          suggestions: [
            'Rekomendasi HPP Dimsum Mentai',
            'Rekomendasi HPP Udang Keju',
            'Rekomendasi HPP Takoyaki',
          ],
        };
      }

      setMessages((prev) => [...prev, aiResponse]);
      setIsTyping(false);
    }, 450);
  };

  return (
    <>
      {/* 1. Floating Circular Trigger Button */}
      <div className="fixed bottom-20 md:bottom-6 right-4 sm:right-6 z-50">
        <button
          onClick={() => setIsOpen(!isOpen)}
          aria-label="Buka Asisten Usaha"
          className="relative w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-gradient-to-tr from-[#3C21B7] via-[#8B63DA] to-[#CB98ED] text-white shadow-xl shadow-[#8B63DA]/45 ring-4 ring-white/60 hover:scale-105 active:scale-95 transition-all flex items-center justify-center cursor-pointer group"
        >
          <span className="absolute inset-0 rounded-full bg-[#8B63DA]/30 animate-ping pointer-events-none" />

          {isOpen ? (
            <X className="w-5 h-5 sm:w-6 sm:h-6 transition-transform group-hover:rotate-90 duration-200" />
          ) : (
            <MessageSquare className="w-5 h-5 sm:w-6 sm:h-6 drop-shadow-xs" />
          )}

          {!isOpen && (
            <span className="absolute -top-1 -right-1 w-4 h-4 bg-emerald-400 border-2 border-white rounded-full flex items-center justify-center text-[9px] font-bold text-white shadow-xs">
              ✦
            </span>
          )}
        </button>
      </div>

      {/* 2. Compact Chat Panel */}
      {isOpen && (
        <div className="fixed bottom-36 md:bottom-24 right-3 sm:right-6 w-[390px] max-w-[calc(100vw-1.5rem)] h-[540px] max-h-[calc(100vh-10rem)] bg-white rounded-[28px] shadow-2xl border border-purple-100 flex flex-col z-50 overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-200 font-['Plus_Jakarta_Sans']">
          
          {/* Header */}
          <div className="px-4 sm:px-5 py-3.5 bg-gradient-to-r from-[#1C1635] via-[#2A1E4F] to-[#3C21B7] text-white flex items-center justify-between shadow-xs shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-[#CB98ED] to-[#8B63DA] flex items-center justify-center text-white shadow-xs">
                <Sparkles className="w-4 h-4 text-white" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <h3 className="text-xs font-bold text-white tracking-tight">
                    Asisten Usaha Kiyaku
                  </h3>
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                </div>
              </div>
            </div>

            <button
              onClick={() => setIsOpen(false)}
              className="p-1.5 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              title="Tutup Obrolan"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Messages Body */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3.5 bg-slate-50/50">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${
                  m.sender === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                    m.sender === 'user'
                      ? 'bg-[#6C47FF] text-white font-medium rounded-br-xs'
                      : 'bg-white border border-purple-100/80 text-slate-800 shadow-xs rounded-bl-xs'
                  }`}
                >
                  <p className="whitespace-pre-line">{m.text}</p>

                  {/* ============================================================== */}
                  {/* COMPACT CARD PREVIEW REKOMENDASI HPP                           */}
                  {/* ============================================================== */}
                  {m.recommendation && (
                    <div className="mt-2.5 p-3.5 rounded-2xl bg-white border border-[#DECDF6] shadow-xs text-xs space-y-2.5">
                      {/* Header kecil dengan ikon AI */}
                      <div className="flex items-center justify-between pb-1.5 border-b border-purple-100/70">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#6C47FF]">
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Rekomendasi HPP</span>
                        </div>
                      </div>

                      {/* Nama Produk */}
                      <h4 className="text-sm font-bold text-[#1C1635] leading-snug">
                        {m.recommendation.productName}
                      </h4>

                      {/* Modal per Porsi & Rekomendasi Harga Jual (Paling Menonjol) */}
                      <div className="flex items-end justify-between pt-0.5">
                        <div>
                          <span className="text-[10px] text-slate-500 block font-medium">
                            Total Modal:
                          </span>
                          <span className="text-xs font-semibold text-slate-700">
                            Rp {m.recommendation.hpp.toLocaleString('id-ID')}
                          </span>
                        </div>

                        <div className="text-right">
                          <span className="text-[10px] text-[#6C47FF] font-bold block uppercase tracking-wider">
                            Rekomendasi Harga
                          </span>
                          <span className="text-xl font-extrabold text-[#6C47FF] tracking-tight">
                            Rp {m.recommendation.recommendedPrice.toLocaleString('id-ID')}
                          </span>
                        </div>
                      </div>

                      {/* Estimasi Keuntungan & Margin */}
                      <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px]">
                        <span className="text-slate-600">
                          Laba:{' '}
                          <strong className="text-emerald-600">
                            +Rp {m.recommendation.profit.toLocaleString('id-ID')}
                          </strong>
                        </span>
                        <span className="font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200/60">
                          Margin {m.recommendation.margin}%
                        </span>
                      </div>

                      {/* Tombol Gunakan Rekomendasi */}
                      <button
                        type="button"
                        onClick={() => handleApplyRecommendation(m.recommendation!)}
                        className="w-full mt-1 py-2 px-3 rounded-xl bg-[#6C47FF] hover:bg-[#5835E5] active:scale-98 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Gunakan Rekomendasi</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Quick Suggestion Pills */}
                {m.suggestions && m.suggestions.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {m.suggestions.map((sug, sIdx) => (
                      <button
                        key={sIdx}
                        onClick={() => handleSendMessage(sug)}
                        className="px-2.5 py-1 rounded-full bg-white hover:bg-[#EDE7F6] border border-purple-100 text-[#3C21B7] text-[10px] font-medium transition-colors shadow-2xs cursor-pointer"
                      >
                        {sug}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {isTyping && (
              <div className="flex items-center gap-1.5 p-2 bg-white rounded-2xl w-fit border border-purple-100 shadow-xs">
                <span className="w-1.5 h-1.5 rounded-full bg-[#8B63DA] animate-bounce" />
                <span className="w-1.5 h-1.5 rounded-full bg-[#8B63DA] animate-bounce [animation-delay:0.2s]" />
                <span className="w-1.5 h-1.5 rounded-full bg-[#8B63DA] animate-bounce [animation-delay:0.4s]" />
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Message Input Footer */}
          <div className="p-3 bg-white border-t border-slate-100 flex items-center gap-2 shrink-0">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  handleSendMessage(input);
                }
              }}
              placeholder="Ketik permintaan rekomendasi HPP..."
              className="flex-1 px-3.5 py-2 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#8B63DA] transition-all"
            />
            <button
              onClick={() => handleSendMessage(input)}
              disabled={!input.trim()}
              className="w-8 h-8 rounded-xl bg-[#6C47FF] hover:bg-[#5835E5] disabled:opacity-40 text-white flex items-center justify-center transition-all cursor-pointer shadow-xs shrink-0"
              title="Kirim Pesan"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </div>

        </div>
      )}
    </>
  );
};
