import { useState, useRef, useEffect, useCallback } from "react";
import ReactMarkdown from "react-markdown";
import { motion, AnimatePresence } from "framer-motion";
import "./App.css";

// ─── Live Background ──────────────────────────────────────────────────────
const BUBBLES = [
  { size: 320, x: 15, y: 12, dur: 18, delay: 0, opacity: 0.13 },
  { size: 180, x: 72, y: 8, dur: 22, delay: 3, opacity: 0.10 },
  { size: 240, x: 85, y: 55, dur: 26, delay: 1.5, opacity: 0.09 },
  { size: 140, x: 5, y: 70, dur: 20, delay: 5, opacity: 0.12 },
  { size: 200, x: 45, y: 85, dur: 24, delay: 2, opacity: 0.08 },
  { size: 100, x: 60, y: 30, dur: 16, delay: 4, opacity: 0.11 },
  { size: 260, x: 30, y: 45, dur: 30, delay: 7, opacity: 0.07 },
  { size: 120, x: 90, y: 20, dur: 19, delay: 6, opacity: 0.10 },
];

function LiveBackground() {
  const spotlightRef = useRef(null);
  const posRef = useRef({ x: -999, y: -999 });
  const targetRef = useRef({ x: -999, y: -999 });
  const rafRef = useRef(null);

  useEffect(() => {
    const onMove = (e) => {
      targetRef.current = { x: e.clientX, y: e.clientY };
    };
    window.addEventListener('mousemove', onMove, { passive: true });

    const lerp = (a, b, t) => a + (b - a) * t;
    const tick = () => {
      posRef.current.x = lerp(posRef.current.x, targetRef.current.x, 0.07);
      posRef.current.y = lerp(posRef.current.y, targetRef.current.y, 0.07);
      if (spotlightRef.current) {
        spotlightRef.current.style.transform =
          `translate(${posRef.current.x - 200}px, ${posRef.current.y - 200}px)`;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('mousemove', onMove);
      cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return (
    <div className="live-bg" aria-hidden>
      {/* Cursor spotlight */}
      <div className="cursor-spotlight" ref={spotlightRef} />

      {/* Floating bubbles */}
      {BUBBLES.map((b, i) => (
        <div
          key={i}
          className="bg-bubble"
          style={{
            width: b.size,
            height: b.size,
            left: `${b.x}%`,
            top: `${b.y}%`,
            opacity: b.opacity,
            animationDuration: `${b.dur}s`,
            animationDelay: `${b.delay}s`,
          }}
        />
      ))}
    </div>
  );
}

// ─── System Prompt ────────────────────────────────────────────────────────
const SYSTEM_PROMPT = `You are DeenVerify — a strict Islamic knowledge assistant that provides verified answers sourced ONLY from the Quran and authenticated Hadith collections.

ABSOLUTE RULES:
1. NEVER fabricate, invent, or guess Quran verses or Hadith. Only cite sources you are highly confident actually exist.
2. If you are not confident in the sources, set "insufficient": true.
3. Always cite chapter (Surah) and verse for Quran. For Hadith: collection name + book/number + narrator.
4. Use respectful, neutral, scholarly tone. Do not issue personal fatwas.
5. Authenticity: Sahih = highest grade, Hasan = good chain, Weak = note clearly, N/A = Quran verses.
6. YOU MUST INCLUDE the original Arabic text for the source if applicable.

Respond ONLY with a valid JSON object — no extra text, no markdown fences, no preamble.

JSON FORMAT:
{"answer":"Clear scholarly answer. You may use markdown for formatting like bolding or lists.","sources":[{"type":"Quran","reference":"Surah Al-Baqarah 2:286","text":"Brief translation or paraphrase","arabicText":"لَا يُكَلِّفُ ٱللَّهُ نَفْسًا إِلَّا وُسْعَهَا","authenticity":"N/A","narrator":"N/A"},{"type":"Hadith","reference":"Sahih Bukhari, Book of Faith, Hadith 8","text":"Brief paraphrase of hadith meaning","arabicText":"بُنِيَ الإِسْلاَمُ عَلَى خَمْسٍ","authenticity":"Sahih","narrator":"Narrated by Abdullah ibn Umar (RA)"}],"confidence":"High","disclaimer":"For personal rulings, consult a qualified Islamic scholar (Alim).","insufficient":false}

If unsure: {"answer":"Not enough verified information available to answer this with confidence.","sources":[],"confidence":"Low","disclaimer":"Please consult a qualified Islamic scholar directly for this matter.","insufficient":true}`;

const CATEGORIES = [
  { title: "Aqeedah (Belief)", query: "What are the core beliefs of Islam?" },
  { title: "Fiqh (Rulings)", query: "What are the rules of Wudu (ablution)?" },
  { title: "Seerah (Prophet's Life)", query: "Tell me about the Prophet's character." },
  { title: "Akhlaq (Character)", query: "What does Islam say about patience and anger?" },
];

const DAILY_QUESTIONS = [
  "What does Islam say about the importance of Salah?",
  "What is the significance of Ramadan and fasting?",
  "What does the Quran say about patience?",
  "What are the five pillars of Islam?",
  "What does Islam teach about honoring parents?",
  "What is the Islamic view on charity (Sadaqah)?",
  "What does the Quran say about gratitude?",
];

const MOTION_EASE = [0.22, 1, 0.36, 1];
const RESPONSE_REVEAL_DELAY_MS = 180;

// ─── Gemini API ───────────────────────────────────────────────────────────
async function askGemini(question, apiKey) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent?key=${apiKey}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: [{ role: "user", parts: [{ text: question }] }],
      generationConfig: { temperature: 0.2, maxOutputTokens: 8192, responseMimeType: "application/json" },
    }),
  });
  if (!res.ok) {
    const e = await res.json().catch(() => ({}));
    throw new Error(e?.error?.message || `HTTP ${res.status}`);
  }
  const data = await res.json();
  const raw = data.candidates?.[0]?.content?.parts?.[0]?.text || "";
  const cleaned = raw.replace(/^```json\s*/i, "").replace(/\s*```$/i, "").trim();
  return JSON.parse(cleaned);
}

// ─── Theme Toggle ─────────────────────────────────────────────────────────
function ThemeToggle({ isDark, onToggle }) {
  return (
    <button
      className="theme-toggle"
      onClick={onToggle}
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
    >
      {isDark ? "☀" : "☾"}
    </button>
  );
}

// ─── Header ───────────────────────────────────────────────────────────────
function Header({ count, onReset, isDark, onToggleTheme, showBookmarks, onToggleBookmarks }) {
  return (
    <header className="app-header">
      <div className="layout app-header-inner">
        <div className="header-brand">
          <span className="header-brand-mark">☽</span>
          <span className="header-brand-name">DeenVerify</span>
          <span className="header-brand-meta">Gemini 3 Flash · Verified</span>
        </div>

        <div className="header-actions">
          {count > 0 && (
            <span className="header-count">
              {count} question{count !== 1 ? "s" : ""}
            </span>
          )}
          {count > 0 && !showBookmarks && (
            <button className="ghost-button" onClick={onReset}>
              New session
            </button>
          )}
          <button
            className={`ghost-button ${showBookmarks ? 'active' : ''}`}
            onClick={onToggleBookmarks}
          >
            {showBookmarks ? "Close Bookmarks" : "Bookmarks"}
          </button>
          <ThemeToggle isDark={isDark} onToggle={onToggleTheme} />
        </div>
      </div>
    </header>
  );
}

// ─── Setup Screen ─────────────────────────────────────────────────────────
function SetupScreen({ onSave, isDark, onToggleTheme }) {
  const [key, setKey] = useState("");
  const [show, setShow] = useState(false);

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="layout app-header-inner">
          <div className="header-brand">
            <span className="header-brand-mark">☽</span>
            <span className="header-brand-name">DeenVerify</span>
          </div>
          <ThemeToggle isDark={isDark} onToggle={onToggleTheme} />
        </div>
      </header>

      <main className="layout setup-main">
        <header className="setup-hero">
          <div className="setup-icon">☽</div>
          <h1>Connect your API key</h1>
          <p>Uses Google Gemini, free forever with no credit card required.</p>
        </header>

        <div className="api-input-card">
          <div className="api-input-body">
            <label>GEMINI API KEY</label>
            <div className="api-input-row">
              <input
                type={show ? "text" : "password"}
                value={key}
                onChange={e => setKey(e.target.value)}
                onKeyDown={e => e.key === "Enter" && key.trim() && onSave(key.trim())}
                placeholder="AIzaSy…"
              />
              <button onClick={() => setShow(s => !s)} className="inline-button">
                {show ? "hide" : "show"}
              </button>
            </div>
          </div>
          <div className="api-input-foot">
            <p>
              Get free key at <span>aistudio.google.com</span>
            </p>
          </div>
        </div>

        <button
          className="primary-button"
          onClick={() => key.trim() && onSave(key.trim())}
          disabled={!key.trim()}
        >
          Continue →
        </button>
        <p className="setup-note">
          Key stays in session only — never stored
        </p>
      </main>
    </div>
  );
}

// ─── Welcome Screen ───────────────────────────────────────────────────────
function WelcomeScreen({ onAsk, isLoading }) {
  const today = DAILY_QUESTIONS[new Date().getDay() % DAILY_QUESTIONS.length];
  return (
    <section className="welcome">
      <header className="welcome-hero">
        <motion.p
          initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.24, ease: MOTION_EASE }}
          className="eyebrow"
        >
          VERIFIED ISLAMIC KNOWLEDGE
        </motion.p>
        <motion.h2
          initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.24, ease: MOTION_EASE, delay: 0.08 }}
        >
          Ask anything about the Quran and authentic Hadith
        </motion.h2>
        <motion.p
          initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.24, ease: MOTION_EASE, delay: 0.16 }}
        >
          Every answer cites its source — Surah and verse for Quran,
          collection and narrator for Hadith — with an authenticity grade.
        </motion.p>
      </header>

      <section className="welcome-today">
        <p className="card-eyebrow">TODAY'S QUESTION</p>
        <button
          className="question-card"
          onClick={() => !isLoading && onAsk(today)}
          disabled={isLoading}
        >
          <p>{today}</p>
          <span>Tap to ask →</span>
        </button>
      </section>

      <section className="categories-grid">
        <p className="card-eyebrow">DISCOVER TOPICS</p>
        <div className="categories-wrapper">
          {CATEGORIES.map((c, i) => (
            <motion.button
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              whileTap={{ scale: 0.99 }}
              transition={{ delay: i * 0.05, duration: 0.22, ease: MOTION_EASE }}
              key={c.title}
              onClick={() => !isLoading && onAsk(c.query)}
              disabled={isLoading}
              className="category-card"
            >
              <span>{c.title}</span>
              <p>{c.query}</p>
            </motion.button>
          ))}
        </div>
      </section>
    </section>
  );
}

// ─── Skeleton Loader ────────────────────────────────────────────────────────
function SkeletonLoader() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.22, ease: MOTION_EASE }}
      className="skeleton-loader"
    >
      <div className="skeleton-meta">
        <span className="skeleton-mark">☽</span>
        <div className="skeleton-line short shimmer"></div>
      </div>
      <div className="skeleton-content">
        <div className="skeleton-line shimmer"></div>
        <div className="skeleton-line shimmer"></div>
        <div className="skeleton-line medium shimmer"></div>
      </div>
      <div className="skeleton-sources-box shimmer"></div>
    </motion.div>
  );
}

// ─── Source Row ───────────────────────────────────────────────────────────
function SourceRow({ source }) {
  const isQuran = source.type === "Quran";
  const authenticityClass =
    source.authenticity === "Sahih"
      ? "auth-high"
      : source.authenticity === "Hasan"
        ? "auth-medium"
        : source.authenticity === "Weak"
          ? "auth-low"
          : "";

  return (
    <li className="source-row">
      <div className="source-head">
        <span className={`source-type ${isQuran ? "source-quran" : "source-hadith"}`}>
          {isQuran ? "QURAN" : "HADITH"}
        </span>
        <span className="source-reference">{source.reference}</span>
        {source.authenticity && source.authenticity !== "N/A" && (
          <span className={`source-auth ${authenticityClass}`}>
            {source.authenticity}
          </span>
        )}
      </div>
      {source.arabicText && source.arabicText !== "N/A" && (
        <p className="source-arabic" dir="rtl" lang="ar">
          {source.arabicText}
        </p>
      )}
      {source.text && (
        <p className="source-text">
          "{source.text}"
        </p>
      )}
      {source.narrator && source.narrator !== "N/A" && (
        <p className="source-narrator">
          {source.narrator}
        </p>
      )}
    </li>
  );
}

// ─── Message Pair ─────────────────────────────────────────────────────────
function MessagePair({ question, response, isBookmarked, onBookmark }) {
  const [showSources, setShowSources] = useState(true);
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    const textToCopy = `Q: ${question}\n\nA: ${response.answer}\n\nSources:\n${response.sources.map(s => `- ${s.reference}`).join('\n')}`;
    navigator.clipboard.writeText(textToCopy);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <motion.article
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: MOTION_EASE }}
      className="message-pair"
    >
      <div className="message-user-wrap">
        <p className="message-label">You</p>
        <p className="message-user">{question}</p>
      </div>

      <div className="message-ai-meta">
        <span className="message-ai-mark">☽</span>
        <span>DeenVerify</span>
        <span className="message-confidence">{response.confidence} confidence</span>
      </div>

      {response.insufficient && (
        <div className="insufficient-warning">
          <span>⚠</span>
          <p>
            Insufficient verified sources. Please consult a qualified Islamic scholar.
          </p>
        </div>
      )}

      <div className="message-answer">
        <ReactMarkdown>{response.answer}</ReactMarkdown>
      </div>

      {response.sources?.length > 0 && (
        <div className="sources-wrap">
          <div className="message-actions-bar">
            <button onClick={() => setShowSources(s => !s)} className="sources-toggle">
              <span>{showSources ? "▾" : "▸"}</span>
              <span>{response.sources.length} SOURCE{response.sources.length !== 1 ? "S" : ""}</span>
            </button>
            <div className="message-actions-right">
              {onBookmark && (
                <button onClick={onBookmark} className={`action-icon ${isBookmarked ? 'is-bookmarked' : ''}`} title="Bookmark">
                  {isBookmarked ? '★' : '☆'}
                </button>
              )}
              <button onClick={handleCopy} className="action-icon" title="Copy">
                {copied ? '✓' : '⎘'}
              </button>
            </div>
          </div>

          <AnimatePresence>
            {showSources && (
              <motion.ul
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.22, ease: "easeOut" }}
                className="sources-list"
                style={{ overflow: 'hidden' }}
              >
                {response.sources.map((s, i) => (
                  <SourceRow key={i} source={s} />
                ))}
              </motion.ul>
            )}
          </AnimatePresence>
        </div>
      )}

      {response.disclaimer && (
        <p className="message-disclaimer">
          {response.disclaimer}
        </p>
      )}
    </motion.article>
  );
}

// ─── Error Banner ─────────────────────────────────────────────────────────
function ErrorBanner({ message, onDismiss }) {
  return (
    <div className="error-banner">
      <span className="error-mark">✕</span>
      <div className="error-content">
        <p>Request failed</p>
        <p>{message}</p>
      </div>
      <button onClick={onDismiss}>✕</button>
    </div>
  );
}

// ─── Chat Input ───────────────────────────────────────────────────────────
function ChatInput({ onSend, isLoading }) {
  const [value, setValue] = useState("");
  const [focused, setFocused] = useState(false);
  const [isListening, setIsListening] = useState(false);

  const handleSubmit = useCallback(() => {
    const v = value.trim();
    if (!v || isLoading) return;
    onSend(v);
    setValue("");
  }, [value, isLoading, onSend]);

  const toggleListen = useCallback(() => {
    if (isListening) return;
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert("Voice recognition not supported in this browser.");
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.interimResults = false;

    recognition.onstart = () => setIsListening(true);
    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      setValue(prev => prev + (prev ? " " : "") + transcript);
    };
    recognition.onend = () => setIsListening(false);
    recognition.onerror = () => setIsListening(false);

    recognition.start();
  }, [isListening]);

  const canSend = value.trim().length > 0 && !isLoading;

  return (
    <div className={`chat-input ${focused ? "is-focused" : ""} ${isListening ? "siri-glow" : ""}`}>
      <textarea
        className="chat-textarea"
        value={value}
        onChange={e => setValue(e.target.value)}
        onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSubmit(); } }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder="Ask an Islamic question…"
        disabled={isLoading}
        rows={1}
      />
      <div className="input-actions">
        <motion.button
          whileTap={{ scale: 0.92 }}
          className={`mic-button ${isListening ? 'is-listening' : ''}`}
          onClick={toggleListen}
          title="Voice input"
        >
          {isListening ? (
            <svg className="pulse-icon" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3z" /><path d="M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z" /></svg>
          ) : (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3z" /><path strokeLinecap="round" strokeLinejoin="round" d="M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z" /></svg>
          )}
        </motion.button>
        <motion.button
          whileTap={{ scale: 0.92 }}
          className="send-button"
          onClick={handleSubmit}
          disabled={!canSend}
          data-ready={canSend}
        >
          {isLoading
            ? <svg className="spin" width="14" height="14" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="3" opacity="0.25" />
              <path d="M4 12a8 8 0 018-8" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            </svg>
            : <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14M12 5l7 7-7 7" />
            </svg>
          }
        </motion.button>
      </div>
    </div>
  );
}

// ─── Root App ─────────────────────────────────────────────────────────────
export default function DeenVerify() {
  const [isDark, setIsDark] = useState(() => {
    const savedTheme = localStorage.getItem("deenverify_theme");
    if (!savedTheme) return true;
    return savedTheme === "dark";
  });
  const [apiKey, setApiKey] = useState(process.env.REACT_APP_GEMINI_API_KEY || "");
  const [messages, setMessages] = useState([]);
  const [bookmarks, setBookmarks] = useState(() => {
    const saved = localStorage.getItem('deenverify_bookmarks');
    return saved ? JSON.parse(saved) : [];
  });
  const [showBookmarks, setShowBookmarks] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const bottomRef = useRef(null);

  useEffect(() => {
    localStorage.setItem('deenverify_bookmarks', JSON.stringify(bookmarks));
  }, [bookmarks]);

  useEffect(() => {
    const linkId = "inter-font-link";
    if (!document.getElementById(linkId)) {
      const link = document.createElement("link");
      link.id = linkId;
      link.rel = "stylesheet";
      link.href = "https://fonts.googleapis.com/css2?family=Amiri:ital,wght@0,400;0,700;1,400;1,700&family=Inter:wght@400;500;600&display=swap";
      document.head.appendChild(link);
    }
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", isDark);
    document.documentElement.classList.toggle("light", !isDark);
    localStorage.setItem("deenverify_theme", isDark ? "dark" : "light");
  }, [isDark]);

  useEffect(() => {
    if (messages.length > 0 || isLoading) {
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }), 100);
    }
  }, [messages, isLoading]);

  const handleSend = async (question) => {
    setIsLoading(true);
    setError(null);
    const startedAt = Date.now();
    try {
      const response = await askGemini(question, apiKey);
      const elapsed = Date.now() - startedAt;
      if (elapsed < RESPONSE_REVEAL_DELAY_MS) {
        await new Promise(resolve => setTimeout(resolve, RESPONSE_REVEAL_DELAY_MS - elapsed));
      }
      setMessages(prev => [...prev, { question, response }]);
    } catch (err) {
      setError(err.message || "Something went wrong. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const toggleTheme = () => setIsDark(d => !d);

  const toggleBookmark = (msg) => {
    setBookmarks(prev => {
      const isBookmarked = prev.some(b => b.question === msg.question);
      if (isBookmarked) return prev.filter(b => b.question !== msg.question);
      return [...prev, msg];
    });
  };

  if (!apiKey) {
    return (
      <SetupScreen onSave={setApiKey} isDark={isDark} onToggleTheme={toggleTheme} />
    );
  }

  const hasMessages = messages.length > 0;

  return (
    <div className="app-shell">
      <LiveBackground />
      <Header
        count={showBookmarks ? bookmarks.length : messages.length}
        onReset={() => { setMessages([]); setError(null); }}
        isDark={isDark}
        onToggleTheme={toggleTheme}
        showBookmarks={showBookmarks}
        onToggleBookmarks={() => setShowBookmarks(!showBookmarks)}
      />

      <main
        className={`layout app-main ${!hasMessages && !isLoading && !showBookmarks ? "app-main--welcome" : "app-main--thread"}`}
      >
        {showBookmarks ? (
          <div className="bookmarks-view">
            <h2 className="bookmarks-title">Saved Answers</h2>
            {bookmarks.length === 0 ? (
              <p className="bookmarks-empty">No bookmarks yet.</p>
            ) : (
              bookmarks.map((m, i) => (
                <MessagePair
                  key={`bm-${i}`}
                  question={m.question}
                  response={m.response}
                  isBookmarked={true}
                  onBookmark={() => toggleBookmark(m)}
                />
              ))
            )}
          </div>
        ) : !hasMessages && !isLoading
          ? <WelcomeScreen onAsk={handleSend} isLoading={isLoading} />
          : (
            <>
              {messages.map((m, i) => (
                <MessagePair
                  key={i}
                  question={m.question}
                  response={m.response}
                  isBookmarked={bookmarks.some(b => b.question === m.question)}
                  onBookmark={() => toggleBookmark(m)}
                />
              ))}
              {isLoading && <SkeletonLoader />}
              <div ref={bottomRef} className="bottom-anchor" aria-hidden />
            </>
          )
        }
        {!hasMessages && isLoading && (
          <div className="single-typing-wrap">
            <SkeletonLoader />
          </div>
        )}
      </main>

      <div className={`chat-footer ${!hasMessages ? "hero-input" : ""}`}>
        <div className="layout chat-footer-inner">
          {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}
          <ChatInput onSend={handleSend} isLoading={isLoading} />
          <p className="footer-note">
            Always consult a qualified scholar for personal religious rulings
          </p>
        </div>
      </div>
    </div>
  );
}
