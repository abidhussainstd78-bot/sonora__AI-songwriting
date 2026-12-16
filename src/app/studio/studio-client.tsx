"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AudioLines,
  ArrowDownRight,
  ArrowRight,
  Check,
  ChevronDown,
  CircleHelp,
  Clock3,
  Copy,
  Disc3,
  FileMusic,
  Headphones,
  History as HistoryIcon,
  LayoutDashboard,
  LoaderCircle,
  LogOut,
  Menu,
  Music2,
  Plus,
  Sparkles,
  WandSparkles,
  X,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

type Panel = "overview" | "lyrics" | "prompt" | "history";
type Generation = {
  id: string;
  type: "lyrics" | "music_prompt";
  input_data: Record<string, unknown>;
  generated_content: string;
  credits_used: number;
  created_at: string;
};
type Notice = { kind: "success" | "error"; text: string };

const genres = ["Pop", "Rap", "Rock", "R&B", "Hip-Hop", "Jazz", "Country", "Electronic"];
const moods = ["Happy", "Sad", "Romantic", "Energetic", "Calm", "Dark", "Inspirational"];
const instruments = ["Piano", "Acoustic guitar", "Electric guitar", "Synth", "Drums", "Strings", "Bass", "Saxophone"];
const navItems: { id: Panel; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "lyrics", label: "Lyric studio", icon: FileMusic },
  { id: "prompt", label: "Music prompts", icon: AudioLines },
  { id: "history", label: "Your library", icon: HistoryIcon },
];

export default function StudioClient({ email }: { email: string }) {
  const router = useRouter();
  const [panel, setPanel] = useState<Panel>("overview");
  const [credits, setCredits] = useState<number | null>(null);
  const [history, setHistory] = useState<Generation[]>([]);
  const [busy, setBusy] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [result, setResult] = useState<Generation | null>(null);
  const [topic, setTopic] = useState("");
  const [lyricsGenre, setLyricsGenre] = useState("Pop");
  const [lyricsMood, setLyricsMood] = useState("Romantic");
  const [language, setLanguage] = useState("English");
  const [idea, setIdea] = useState("");
  const [promptGenre, setPromptGenre] = useState("Pop");
  const [promptMood, setPromptMood] = useState("Romantic");
  const [selectedInstruments, setSelectedInstruments] = useState<string[]>(["Piano", "Strings"]);
  const [vocalStyle, setVocalStyle] = useState("Female");
  const [tempo, setTempo] = useState("Medium");

  const firstName = useMemo(() => email.split("@")[0] || "songwriter", [email]);

  const loadData = useCallback(async () => {
    const [creditResponse, historyResponse] = await Promise.all([
      fetch("/api/credits", { cache: "no-store" }),
      fetch("/api/generations", { cache: "no-store" }),
    ]);

    if (!creditResponse.ok || !historyResponse.ok) {
      const failedResponse = !creditResponse.ok ? creditResponse : historyResponse;
      const payload = (await failedResponse.json()) as { error?: string };
      throw new Error(payload.error ?? "Could not load your studio data.");
    }

    const creditData = (await creditResponse.json()) as { credits: number };
    const historyData = (await historyResponse.json()) as { generations: Generation[] };
    return { credits: creditData.credits, generations: historyData.generations };
  }, []);

  useEffect(() => {
    let active = true;
    void loadData()
      .then(({ credits: initialCredits, generations }) => {
        if (active) {
          setCredits(initialCredits);
          setHistory(generations);
        }
      })
      .catch((loadError: unknown) => {
        if (active) {
          setNotice({
            kind: "error",
            text: loadError instanceof Error ? loadError.message : "Could not load your studio data.",
          });
        }
      });
    return () => { active = false; };
  }, [loadData]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  function navigate(nextPanel: Panel) {
    setPanel(nextPanel);
    setResult(null);
    setMobileNavOpen(false);
  }

  async function generate(kind: "lyrics" | "music-prompt", payload: Record<string, unknown>) {
    setBusy(true);
    setResult(null);
    try {
      const response = await fetch(`/api/generate/${kind}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": crypto.randomUUID(),
        },
        body: JSON.stringify(payload),
      });
      const data = (await response.json()) as {
        error?: string;
        credits?: number;
        generation?: Generation;
      };

      const generated = data.generation;
      if (!response.ok || !generated) {
        if (typeof data.credits === "number") setCredits(data.credits);
        throw new Error(data.error ?? "Generation failed. Please try again.");
      }

      setResult(generated);
      setCredits(typeof data.credits === "number" ? data.credits : credits);
      setHistory((previous) => [generated, ...previous].slice(0, 50));
      setNotice({
        kind: "success",
        text: kind === "lyrics" ? "Your lyrics are ready." : "Your music prompt is ready.",
      });
    } catch (generationError) {
      setNotice({
        kind: "error",
        text: generationError instanceof Error ? generationError.message : "Generation failed.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function copyContent(content: string) {
    try {
      await navigator.clipboard.writeText(content);
      setNotice({ kind: "success", text: "Copied to clipboard." });
    } catch {
      setNotice({ kind: "error", text: "Clipboard access was denied by your browser." });
    }
  }

  async function logout() {
    const supabase = createSupabaseBrowserClient();
    const { error } = await supabase.auth.signOut();
    if (error) {
      setNotice({ kind: "error", text: "Could not sign out. Please try again." });
      return;
    }
    router.replace("/");
  }

  function submitLyrics(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void generate("lyrics", { topic, genre: lyricsGenre, mood: lyricsMood, language });
  }

  function submitPrompt(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void generate("music-prompt", {
      idea,
      genre: promptGenre,
      mood: promptMood,
      instruments: selectedInstruments,
      vocalStyle,
      tempo,
    });
  }

  return (
    <div className="studio-shell">
      <aside className={`sidebar ${mobileNavOpen ? "sidebar-open" : ""}`}>
        <div className="sidebar-top">
          <a className="brand brand-sidebar" href="/studio" onClick={(event) => { event.preventDefault(); navigate("overview"); }}>
            <span className="brand-mark"><Music2 size={19} /></span>
            <span>sonora<span className="brand-dot">.</span></span>
          </a>
          <button className="icon-button mobile-close" onClick={() => setMobileNavOpen(false)} aria-label="Close navigation">
            <X size={20} />
          </button>
        </div>

        <div className="workspace-label">WORKSPACE</div>
        <nav className="side-nav" aria-label="Main navigation">
          {navItems.map(({ id, label, icon: Icon }) => (
            <button key={id} className={`nav-link ${panel === id ? "selected" : ""}`} onClick={() => navigate(id)}>
              <Icon size={18} strokeWidth={1.8} />
              <span>{label}</span>
              {id === "history" && history.length > 0 && <span className="nav-count">{history.length}</span>}
            </button>
          ))}
        </nav>

        <div className="sidebar-credit">
          <div className="credit-heading">
            <span className="credit-spark"><Sparkles size={15} /></span>
            <span>Creative credits</span>
          </div>
          <div className="credit-amount">{credits ?? "--"} <span>remaining</span></div>
          <div className="credit-track"><span style={{ width: `${Math.min(100, ((credits ?? 0) / 10) * 100)}%` }} /></div>
          <p>Every great song starts with a first draft.</p>
        </div>

        <div className="sidebar-bottom">
          <div className="user-chip">
            <span className="avatar">{firstName.slice(0, 1).toUpperCase()}</span>
            <span className="user-info"><strong>{firstName}</strong><small>Free plan</small></span>
            <button className="icon-button logout-button" onClick={() => void logout()} aria-label="Sign out" title="Sign out">
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </aside>

      <div className="studio-main">
        <header className="topbar">
          <button className="icon-button mobile-menu" onClick={() => setMobileNavOpen(true)} aria-label="Open navigation">
            <Menu size={21} />
          </button>
          <div className="breadcrumb"><span>Studio</span><span className="breadcrumb-slash">/</span><strong>{navItems.find((item) => item.id === panel)?.label}</strong></div>
          <div className="topbar-actions">
            <span className="credits-pill"><Sparkles size={14} /> {credits ?? "--"} credits</span>
            <button className="avatar avatar-small" title={email}>{firstName.slice(0, 1).toUpperCase()}</button>
          </div>
        </header>

        <main className="studio-content">
          {panel === "overview" && (
            <Overview
              firstName={firstName}
              credits={credits}
              history={history}
              onNavigate={navigate}
              onCopy={copyContent}
            />
          )}
          {panel === "lyrics" && (
            <GeneratorPage
              kicker="LYRIC WORKSHOP"
              title={<>Find the words<br /><em>that feel like you.</em></>}
              description="Start with a feeling, a moment, or a melody you cannot shake. We will help shape it into a song."
              cost={5}
              icon={<FileMusic size={19} />}
              result={result}
              busy={busy}
              onCopy={copyContent}
            >
              <form className="generator-form" onSubmit={submitLyrics}>
                <label className="field-label" htmlFor="song-topic">What is your song about?</label>
                <textarea id="song-topic" className="text-area" value={topic} onChange={(event) => setTopic(event.target.value)} placeholder="A late-night drive through the city after saying goodbye..." minLength={5} maxLength={500} required />
                <div className="field-row">
                  <SelectField id="lyrics-genre" label="Genre" value={lyricsGenre} onChange={setLyricsGenre} options={genres} />
                  <SelectField id="lyrics-mood" label="Mood" value={lyricsMood} onChange={setLyricsMood} options={moods} />
                  <label className="field-label" htmlFor="lyrics-language">
                    Language
                    <span className="select-wrap">
                      <select id="lyrics-language" value={language} onChange={(event) => setLanguage(event.target.value)}>
                        {["English", "Urdu", "Spanish", "French", "Arabic", "Hindi", "Portuguese", "Other"].map((item) => <option key={item}>{item}</option>)}
                      </select>
                      <ChevronDown size={15} />
                    </span>
                  </label>
                </div>
                <button className="button button-dark generate-button" disabled={busy || (credits ?? 0) < 5}>
                  {busy ? <><LoaderCircle className="spin" size={17} /> Writing your lyrics...</> : <><WandSparkles size={17} /> Generate lyrics <span className="button-cost">5 credits</span></>}
                </button>
                {(credits ?? 0) < 5 && <p className="form-hint">You need 5 credits to generate lyrics.</p>}
              </form>
            </GeneratorPage>
          )}
          {panel === "prompt" && (
            <GeneratorPage
              kicker="PRODUCTION PROMPT LAB"
              title={<>Build a world<br /><em>around your sound.</em></>}
              description="Describe the feeling you are chasing. Get a detailed production prompt ready for your favorite music generator."
              cost={2}
              icon={<AudioLines size={19} />}
              result={result}
              busy={busy}
              onCopy={copyContent}
            >
              <form className="generator-form" onSubmit={submitPrompt}>
                <label className="field-label" htmlFor="music-idea">Describe your music idea</label>
                <textarea id="music-idea" className="text-area" value={idea} onChange={(event) => setIdea(event.target.value)} placeholder="A warm, slow-burn track for the moment the sun comes up..." minLength={5} maxLength={500} required />
                <div className="field-row">
                  <SelectField id="prompt-genre" label="Genre" value={promptGenre} onChange={setPromptGenre} options={genres} />
                  <SelectField id="prompt-mood" label="Mood" value={promptMood} onChange={setPromptMood} options={moods} />
                  <SelectField id="prompt-tempo" label="Tempo / energy" value={tempo} onChange={setTempo} options={["Slow", "Medium", "Fast", "High energy"]} />
                </div>
                <fieldset className="instrument-fieldset">
                  <legend className="field-label">Instruments <span className="optional-note">Choose a few</span></legend>
                  <div className="instrument-grid">
                    {instruments.map((instrument) => (
                      <label key={instrument} className={`instrument-option ${selectedInstruments.includes(instrument) ? "checked" : ""}`}>
                        <input
                          type="checkbox"
                          checked={selectedInstruments.includes(instrument)}
                          onChange={(event) => setSelectedInstruments((current) =>
                            event.target.checked
                              ? [...current, instrument]
                              : current.filter((item) => item !== instrument),
                          )}
                        />
                        {selectedInstruments.includes(instrument) && <Check size={13} />}
                        {instrument}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <SelectField id="vocal-style" label="Vocal style" value={vocalStyle} onChange={setVocalStyle} options={["Male", "Female", "Duet", "Instrumental"]} />
                <button className="button button-dark generate-button" disabled={busy || (credits ?? 0) < 2 || selectedInstruments.length === 0}>
                  {busy ? <><LoaderCircle className="spin" size={17} /> Crafting your prompt...</> : <><WandSparkles size={17} /> Generate prompt <span className="button-cost">2 credits</span></>}
                </button>
                {(credits ?? 0) < 2 && <p className="form-hint">You need 2 credits to generate a music prompt.</p>}
              </form>
            </GeneratorPage>
          )}
          {panel === "history" && <HistoryPage history={history} onCopy={copyContent} onNavigate={navigate} />}
        </main>
      </div>

      {mobileNavOpen && <button className="mobile-backdrop" onClick={() => setMobileNavOpen(false)} aria-label="Close navigation" />}
      {notice && <div className={`toast toast-${notice.kind}`} role={notice.kind === "error" ? "alert" : "status"}>{notice.kind === "success" ? <Check size={17} /> : <CircleHelp size={17} />}{notice.text}<button onClick={() => setNotice(null)} aria-label="Dismiss notification"><X size={16} /></button></div>}
    </div>
  );
}

function SelectField({ id, label, value, onChange, options }: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
}) {
  return (
    <label className="field-label" htmlFor={id}>
      {label}
      <span className="select-wrap">
        <select id={id} value={value} onChange={(event) => onChange(event.target.value)}>
          {options.map((option) => <option key={option}>{option}</option>)}
        </select>
        <ChevronDown size={15} />
      </span>
    </label>
  );
}

function Overview({ firstName, credits, history, onNavigate, onCopy }: {
  firstName: string;
  credits: number | null;
  history: Generation[];
  onNavigate: (panel: Panel) => void;
  onCopy: (content: string) => void;
}) {
  const latest = history[0];
  return (
    <div className="overview-page">
      <section className="welcome-row">
        <div>
          <div className="eyebrow muted-eyebrow">YOUR CREATIVE SPACE</div>
          <h1>Good things start<br />with an <em>idea, {firstName}.</em></h1>
          <p>Follow the thread. See where the song takes you.</p>
        </div>
        <div className="welcome-art" aria-hidden="true">
          <div className="art-disc"><Disc3 size={66} strokeWidth={0.85} /><span /></div>
          <div className="art-spark art-spark-a">*</div>
          <div className="art-spark art-spark-b">*</div>
          <div className="art-caption">a sound<br />of your own</div>
        </div>
      </section>

      <section className="stat-row" aria-label="Studio summary">
        <article className="stat-card stat-card-lilac">
          <span className="stat-icon"><Sparkles size={17} /></span>
          <span className="stat-label">Available credits</span>
          <strong>{credits ?? "--"}</strong>
          <span className="stat-foot">5 for lyrics / 2 for prompts</span>
        </article>
        <article className="stat-card stat-card-mint">
          <span className="stat-icon"><Headphones size={17} /></span>
          <span className="stat-label">Songs in progress</span>
          <strong>{history.length}</strong>
          <span className="stat-foot">Your ideas, all in one place</span>
        </article>
        <article className="stat-card stat-card-peach">
          <span className="stat-icon"><Clock3 size={17} /></span>
          <span className="stat-label">Ready when you are</span>
          <strong className="stat-word">Let us make</strong>
          <span className="stat-foot">Something only you could write</span>
        </article>
      </section>

      <div className="section-heading">
        <div><span className="eyebrow muted-eyebrow">PICK YOUR STARTING POINT</span><h2>Make something new</h2></div>
      </div>
      <section className="creation-grid">
        <button className="creation-card creation-lyrics" onClick={() => onNavigate("lyrics")}>
          <span className="creation-icon"><FileMusic size={20} /></span>
          <span className="creation-cost">5 credits</span>
          <strong>Write some lyrics</strong>
          <span className="creation-copy">Turn a thought, a memory, or a feeling into a song.</span>
          <span className="creation-link">Open lyric studio <ArrowRight size={16} /></span>
          <span className="creation-decor creation-decor-lines" aria-hidden="true" />
        </button>
        <button className="creation-card creation-prompt" onClick={() => onNavigate("prompt")}>
          <span className="creation-icon"><AudioLines size={20} /></span>
          <span className="creation-cost">2 credits</span>
          <strong>Build a music prompt</strong>
          <span className="creation-copy">Shape the sound, mood, and energy of your next track.</span>
          <span className="creation-link">Open prompt lab <ArrowRight size={16} /></span>
          <span className="creation-decor creation-decor-wave" aria-hidden="true">~</span>
        </button>
      </section>

      <section className="recent-section">
        <div className="section-heading recent-heading">
          <div><span className="eyebrow muted-eyebrow">YOUR LATEST IDEAS</span><h2>Recently created</h2></div>
          {history.length > 0 && <button className="text-link" onClick={() => onNavigate("history")}>View all <ArrowRight size={15} /></button>}
        </div>
        {latest ? (
          <article className="recent-card">
            <div className={`recent-type ${latest.type === "lyrics" ? "type-lyrics" : "type-prompt"}`}>
              {latest.type === "lyrics" ? <FileMusic size={18} /> : <AudioLines size={18} />}
            </div>
            <div className="recent-copy">
              <strong>{latest.type === "lyrics" ? "Lyrics" : "Music prompt"}</strong>
              <span>{latest.generated_content.slice(0, 132)}{latest.generated_content.length > 132 ? "..." : ""}</span>
              <small>{new Date(latest.created_at).toLocaleString()}</small>
            </div>
            <button className="icon-button recent-copy-button" onClick={() => onCopy(latest.generated_content)} aria-label="Copy latest generation"><Copy size={17} /></button>
          </article>
        ) : (
          <div className="empty-recent"><span><ArrowDownRight size={18} /></span>Your first idea is waiting to happen.</div>
        )}
      </section>
    </div>
  );
}

function GeneratorPage({ kicker, title, description, cost, icon, result, busy, onCopy, children }: {
  kicker: string;
  title: React.ReactNode;
  description: string;
  cost: number;
  icon: React.ReactNode;
  result: Generation | null;
  busy: boolean;
  onCopy: (content: string) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="generator-page">
      <div className="generator-intro">
        <span className="eyebrow muted-eyebrow">{kicker}</span>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      <div className="generator-layout">
        <section className="form-card">
          <div className="form-card-heading"><span className="form-heading-icon">{icon}</span><div><strong>Your starting point</strong><small>A few details help us find the right sound.</small></div></div>
          {children}
          <div className="privacy-note"><Sparkles size={14} /> You only spend credits when your generation is ready.</div>
        </section>
        <section className={`result-card ${result ? "has-result" : ""}`}>
          <div className="result-topline"><span className="result-icon">{result ? <Check size={18} /> : <WandSparkles size={18} />}</span><span>{result ? "YOUR CREATION" : "THE CANVAS"}</span></div>
          {result ? (
            <div className="result-body">
              <div className="result-header"><div><span className="eyebrow muted-eyebrow">{result.type === "lyrics" ? "FRESHLY WRITTEN" : "READY FOR THE STUDIO"}</span><h2>{result.type === "lyrics" ? "Your lyrics" : "Your music prompt"}</h2></div><button className="icon-button result-copy" onClick={() => onCopy(result.generated_content)} aria-label="Copy generation"><Copy size={17} /></button></div>
              <div className="result-content">{result.generated_content}</div>
              <div className="result-footer"><span><Check size={14} /> Saved to your library</span><span>{result.credits_used} credits used</span></div>
            </div>
          ) : busy ? (
            <div className="result-placeholder loading-placeholder"><span className="loading-orb"><LoaderCircle className="spin" size={28} /></span><strong>Following the melody...</strong><span>Your creation will show up here.</span></div>
          ) : (
            <div className="result-placeholder"><span className="placeholder-wave">~</span><strong>A little room for possibility.</strong><span>Your new creation will appear here. It will also be saved to your library.</span><span className="placeholder-credit"><Sparkles size={13} /> {cost} credits per creation</span></div>
          )}
          <span className="result-decoration" aria-hidden="true">*</span>
        </section>
      </div>
    </div>
  );
}

function HistoryPage({ history, onCopy, onNavigate }: {
  history: Generation[];
  onCopy: (content: string) => void;
  onNavigate: (panel: Panel) => void;
}) {
  return (
    <div className="history-page">
      <div className="history-intro">
        <span className="eyebrow muted-eyebrow">YOUR CREATIVE ARCHIVE</span>
        <h1>Ideas worth <em>keeping.</em></h1>
        <p>Every lyric and prompt you have made, ready when inspiration comes back.</p>
      </div>
      {history.length === 0 ? (
        <div className="history-empty">
          <span className="empty-icon"><Music2 size={24} /></span>
          <h2>This is where your songs will live.</h2>
          <p>Start with lyrics or a music prompt. We will keep each creation right here.</p>
          <button className="button button-dark" onClick={() => onNavigate("lyrics")}><Plus size={16} /> Create your first idea</button>
        </div>
      ) : (
        <div className="history-list">
          {history.map((item) => (
            <article key={item.id} className="history-card">
              <div className={`recent-type ${item.type === "lyrics" ? "type-lyrics" : "type-prompt"}`}>
                {item.type === "lyrics" ? <FileMusic size={18} /> : <AudioLines size={18} />}
              </div>
              <div className="history-card-body">
                <div className="history-card-meta">
                  <span>{item.type === "lyrics" ? "LYRICS" : "MUSIC PROMPT"}</span>
                  <span>{new Date(item.created_at).toLocaleString()}</span>
                </div>
                <pre>{item.generated_content}</pre>
                <div className="history-card-footer">
                  <span><Sparkles size={13} /> {item.credits_used} credits</span>
                  <button className="text-link" onClick={() => onCopy(item.generated_content)}><Copy size={14} /> Copy</button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
