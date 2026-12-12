import { useRef, useState } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  Flag,
  Mic,
  MicOff,
  Send,
  Square,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { apiFetch, saveChatMessage, updateChatFeedback } from '../lib/firestoreRepo';
import { t } from '../lib/i18n';
import { calculateFlockAgeDays } from '../lib/poultryMath';
import type {
  ChatMessageRecord,
  DailyRecord,
  Farm,
  Flock,
  Language,
  SourceCitation,
  UrgencyLevel,
} from '../types/domain';

interface AssistantTabProps {
  uid: string;
  lang: Language;
  selectedFarm: Farm | null;
  selectedFlock: Flock | null;
  dailyRecords: DailyRecord[];
  messages: ChatMessageRecord[];
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function AssistantTab({
  uid,
  lang,
  selectedFarm,
  selectedFlock,
  dailyRecords,
  messages,
}: AssistantTabProps) {
  const strings = t(lang);
  const [input, setInput] = useState('');
  const [inputType, setInputType] = useState<'text' | 'voice_transcript'>('text');
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [ttsEnabled, setTtsEnabled] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const speakBengaliOrEnglish = (text: string) => {
    if (!ttsEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text.slice(0, 800));
    utter.lang = lang === 'bn' ? 'bn-BD' : 'en-US';
    window.speechSynthesis.speak(utter);
  };

  const toggleVoiceInput = () => {
    setVoiceError('');
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceError(
        lang === 'bn'
          ? 'এই ব্রাউজারে সরাসরি ভয়েস রেকর্ডিং সমর্থিত নয়। অনুগ্রহ করে টাইপ করে প্রশ্ন করুন।'
          : 'Browser speech recognition is unavailable here. Please type your question.',
      );
      return;
    }

    const rec = new SpeechRec();
    rec.lang = lang === 'bn' ? 'bn-BD' : 'en-US';
    rec.interimResults = true;
    rec.continuous = false;
    rec.onresult = (ev) => {
      const parts: string[] = [];
      for (let i = 0; i < ev.results.length; i++) {
        parts.push(ev.results[i][0].transcript);
      }
      setInput(parts.join(' '));
      setInputType('voice_transcript');
    };
    rec.onerror = (ev) => {
      setVoiceError(ev.error === 'not-allowed' ? 'Microphone permission denied.' : `Voice error: ${ev.error}`);
      setListening(false);
    };
    rec.onend = () => {
      setListening(false);
    };
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const handleSend = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text || loading) return;
    setErrorMsg('');

    const channel = overrideText ? 'text' : inputType;
    setInput('');
    setInputType('text');

    if (selectedFarm) {
      await saveChatMessage(uid, selectedFarm.id, {
        flockId: selectedFlock?.id,
        role: 'user',
        content: text,
        inputType: channel,
      });
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);

    try {
      const recentDaily = selectedFlock
        ? dailyRecords.find((d) => d.flockId === selectedFlock.id)
        : dailyRecords[0];

      const res = await apiFetch<{
        answer: string;
        intent: string;
        urgency: UrgencyLevel;
        safetyNotice?: string;
        sources: SourceCitation[];
      }>('/api/v1/ai/chat', {
        method: 'POST',
        signal: controller.signal,
        body: JSON.stringify({
          message: text,
          language: lang,
          inputType: channel,
          flockContext: selectedFlock
            ? {
                farmName: selectedFarm?.name,
                flockName: selectedFlock.name,
                species: selectedFlock.species,
                purpose: selectedFlock.purpose,
                ageDays: calculateFlockAgeDays(selectedFlock.startDate) ?? undefined,
                currentCount: selectedFlock.currentCount,
                recentMortality: recentDaily?.mortality,
                recentFeedKg: recentDaily?.feedKg,
              }
            : selectedFarm
              ? { farmName: selectedFarm.name }
              : undefined,
          history: messages.slice(-6).map((m) => ({ role: m.role, content: m.content })),
        }),
      });

      const fullAnswer = res.safetyNotice ? `${res.safetyNotice}\n\n${res.answer}` : res.answer;

      if (selectedFarm) {
        await saveChatMessage(uid, selectedFarm.id, {
          flockId: selectedFlock?.id,
          role: 'assistant',
          content: fullAnswer,
          inputType: 'text',
          intent: res.intent,
          sources: res.sources,
          feedback: 'none',
        });
      }
      speakBengaliOrEnglish(res.answer);
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : lang === 'bn'
              ? 'উত্তর পেতে সমস্যা হয়েছে। আবার চেষ্টা করুন।'
              : 'Failed to get AI response. Please retry.',
        );
      }
    } finally {
      setLoading(false);
      abortRef.current = null;
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-11rem)] min-h-[480px] rounded-2xl border border-[var(--border-outline)] bg-[var(--bg-surface)] overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 border-b border-[var(--border-outline)] flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">{strings.assistant.title}</h2>
          <p className="text-xs text-[var(--text-secondary)]">
            {selectedFarm
              ? `${selectedFarm.name}${selectedFlock ? ` · ${selectedFlock.name}` : ''}`
              : lang === 'bn'
                ? 'সাধারণ পোল্ট্রি সহায়তা (খামার যোগ করলে ঝাঁকের তথ্য সংরক্ষিত হবে)'
                : 'General poultry guidance (add a farm to save chat history)'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (ttsEnabled && 'speechSynthesis' in window) window.speechSynthesis.cancel();
            setTtsEnabled(!ttsEnabled);
          }}
          className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl border border-[var(--border-outline)] text-xs font-medium hover:bg-[var(--bg-surface-variant)]"
        >
          {ttsEnabled ? <Volume2 className="w-4 h-4 text-[var(--brand-primary)]" /> : <VolumeX className="w-4 h-4" />}
          <span>{lang === 'bn' ? (ttsEnabled ? 'ভয়েস চালু' : 'ভয়েস বন্ধ') : ttsEnabled ? 'TTS On' : 'TTS Off'}</span>
        </button>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.length === 0 ? (
          <div className="max-w-xl mx-auto py-8 space-y-4">
            <div className="text-center space-y-1">
              <h3 className="text-lg font-semibold">{strings.assistant.emptyTitle}</h3>
              <p className="text-xs text-[var(--text-secondary)]">{strings.assistant.voiceNotice}</p>
            </div>
            <div className="space-y-2">
              {strings.assistant.emptySuggestions.map((s, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSend(s)}
                  className="w-full text-left p-3.5 rounded-xl border border-[var(--border-outline)] hover:bg-[var(--bg-surface-variant)] text-sm transition-colors"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages
            .slice()
            .reverse()
            .map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-4 py-3 text-sm leading-relaxed space-y-2 ${
                    msg.role === 'user'
                      ? 'bg-[var(--brand-primary)] text-[var(--brand-on-primary)]'
                      : 'bg-[var(--bg-surface-variant)] text-[var(--text-primary)]'
                  }`}
                >
                  <div className="whitespace-pre-wrap">{msg.content}</div>
                  {msg.role === 'assistant' && msg.sources && msg.sources.length > 0 && (
                    <div className="pt-2 border-t border-[var(--border-outline)] space-y-1">
                      <p className="text-xs font-semibold text-[var(--text-secondary)]">
                        {strings.assistant.sources}
                      </p>
                      <ul className="space-y-1">
                        {msg.sources.map((src, i) => (
                          <li key={i}>
                            <a
                              href={src.uri}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs text-[var(--brand-tertiary)] hover:underline break-all"
                            >
                              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                {src.title} {src.publisher ? `(${src.publisher})` : ''}
                              </span>
                            </a>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {msg.role === 'assistant' && selectedFarm && (
                    <div className="pt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                      <button
                        type="button"
                        onClick={() => updateChatFeedback(uid, selectedFarm.id, msg.id, 'helpful')}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-[var(--bg-surface)] ${
                          msg.feedback === 'helpful' ? 'text-[var(--status-success)] font-semibold' : ''
                        }`}
                      >
                        <ThumbsUp className="w-3.5 h-3.5" /> {strings.assistant.helpful}
                      </button>
                      <button
                        type="button"
                        onClick={() => updateChatFeedback(uid, selectedFarm.id, msg.id, 'not_helpful')}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-[var(--bg-surface)] ${
                          msg.feedback === 'not_helpful' ? 'text-[var(--status-warning)] font-semibold' : ''
                        }`}
                      >
                        <ThumbsDown className="w-3.5 h-3.5" /> {strings.assistant.notHelpful}
                      </button>
                      <button
                        type="button"
                        onClick={() => updateChatFeedback(uid, selectedFarm.id, msg.id, 'reported_unsafe')}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-[var(--bg-surface)] ${
                          msg.feedback === 'reported_unsafe' ? 'text-[var(--status-error)] font-semibold' : ''
                        }`}
                      >
                        <Flag className="w-3.5 h-3.5" /> {strings.assistant.reportUnsafe}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))
        )}
        {loading && (
          <div className="text-sm text-[var(--text-secondary)]">
            {lang === 'bn' ? 'চিন্তা ও যাচাই করা হচ্ছে...' : 'Thinking and verifying guidance...'}
          </div>
        )}
      </div>

      {/* Composer */}
      <div className="p-3 border-t border-[var(--border-outline)] bg-[var(--bg-surface)] space-y-2">
        {(voiceError || errorMsg) && (
          <div className="flex items-center gap-2 text-xs text-[var(--status-error)]">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{voiceError || errorMsg}</span>
          </div>
        )}
        {inputType === 'voice_transcript' && input && (
          <p className="text-xs text-[var(--brand-primary)]">{strings.assistant.editTranscriptHint}</p>
        )}
        <div className="flex items-end gap-2">
          <button
            type="button"
            onClick={toggleVoiceInput}
            aria-label={listening ? strings.assistant.voiceStop : strings.assistant.voiceStart}
            className={`min-h-[48px] min-w-[48px] rounded-xl border flex items-center justify-center shrink-0 transition-colors ${
              listening
                ? 'border-[var(--status-error)] text-[var(--status-error)] bg-red-500/10'
                : 'border-[var(--border-outline)] hover:bg-[var(--bg-surface-variant)]'
            }`}
          >
            {listening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>

          <textarea
            rows={2}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              if (e.target.value.trim() === '') setInputType('text');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder={strings.assistant.placeholder}
            className="flex-1 min-h-[48px] max-h-32 px-3 py-2.5 rounded-xl border border-[var(--border-outline)] bg-[var(--bg-canvas)] text-sm resize-none focus:outline-none focus:ring-2 focus:ring-[var(--brand-primary)]"
          />

          {loading ? (
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              className="min-h-[48px] px-4 rounded-xl bg-[var(--status-error)] text-white text-sm font-medium inline-flex items-center gap-1.5 shrink-0"
            >
              <Square className="w-4 h-4" />
              {strings.assistant.stop}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleSend()}
              disabled={!input.trim()}
              className="min-h-[48px] px-4 rounded-xl bg-[var(--brand-primary)] text-[var(--brand-on-primary)] text-sm font-medium inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">{strings.assistant.send}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
