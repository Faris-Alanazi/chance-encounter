"use client";

/* Steam artwork is already served as optimized catalogue thumbnails. */
/* eslint-disable @next/next/no-img-element */

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
} from "react";
import { STEAM_TAGS, type SteamTag } from "./steam-tags";

type RunStatus = "Unplayed" | "Playing" | "Finished" | "Dropped";

type SteamGame = {
  appId: number;
  name: string;
  url: string;
  image: string | null;
  description: string;
  price: string | null;
  discountPercent: number;
  releaseDate: string | null;
  genres: string[];
  platforms: string[];
  reviewPercent: number | null;
  reviewLabel: string | null;
  reviewCount: number | null;
};

type PreviewGame = Pick<SteamGame, "appId" | "name" | "url" | "image">;

type GameRun = {
  id: string;
  createdAt: string;
  tags: Array<{ id: number; name: string }>;
  total: number;
  position: number;
  game: SteamGame | null;
  gameName: string;
  status: RunStatus;
  rating: number | null;
};

type GamePool = {
  total: number;
  preview: PreviewGame[];
};

const STORAGE_KEY = "chance-encounter-journal-v1";
const statusOptions: RunStatus[] = ["Unplayed", "Playing", "Finished", "Dropped"];

function randomInteger(maxExclusive: number) {
  if (!Number.isSafeInteger(maxExclusive) || maxExclusive < 1 || maxExclusive > 0x1_0000_0000) {
    throw new Error("Random range must be a positive integer.");
  }

  const range = 0x1_0000_0000;
  const limit = range - (range % maxExclusive);
  const values = new Uint32Array(1);
  let value = 0;

  do {
    crypto.getRandomValues(values);
    value = values[0];
  } while (value >= limit);

  return value % maxExclusive;
}

function randomTags(count: number) {
  const pool = [...STEAM_TAGS];
  const picks: SteamTag[] = [];

  while (picks.length < count) {
    const index = randomInteger(pool.length);
    picks.push(pool[index]);
    pool.splice(index, 1);
  }

  return picks;
}

function steamBrowseUrl(tags: readonly SteamTag[]) {
  const params = new URLSearchParams({
    sort_by: "Name_ASC",
    category1: "998",
    tags: tags.map((tag) => tag.id).join(","),
  });
  return `https://store.steampowered.com/search/?${params.toString()}`;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

function compactNumber(value: number) {
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

function delay(milliseconds: number) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function RunFields({
  run,
  onChange,
  compact = false,
}: {
  run: GameRun;
  onChange: (patch: Partial<GameRun>) => void;
  compact?: boolean;
}) {
  return (
    <div className={compact ? "run-fields compact" : "run-fields"}>
      <label>
        <span>Game name</span>
        <input
          value={run.gameName}
          onChange={(event) => onChange({ gameName: event.target.value })}
          placeholder="Add the game name"
        />
      </label>
      <label>
        <span>Status</span>
        <select
          value={run.status}
          onChange={(event) => onChange({ status: event.target.value as RunStatus })}
        >
          {statusOptions.map((status) => <option key={status}>{status}</option>)}
        </select>
      </label>
      <label className="rating-field">
        <span>Your rating</span>
        <div>
          <input
            aria-label="Rating out of ten"
            type="number"
            min="0"
            max="10"
            step="0.1"
            value={run.rating ?? ""}
            onChange={(event) => {
              const value = event.target.value;
              const rating = value === "" ? null : Math.min(10, Math.max(0, Number(value)));
              onChange({ rating: Number.isFinite(rating) ? rating : null });
            }}
            placeholder="—"
          />
          <strong>/ 10</strong>
        </div>
      </label>
    </div>
  );
}

export default function Home() {
  const [selectedTags, setSelectedTags] = useState<SteamTag[]>([]);
  const [randomTagCount, setRandomTagCount] = useState(2);
  const [tagQuery, setTagQuery] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pool, setPool] = useState<GamePool | null>(null);
  const [poolLoading, setPoolLoading] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [shuffleIndex, setShuffleIndex] = useState(0);
  const [runs, setRuns] = useState<GameRun[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [journalFilter, setJournalFilter] = useState("All");
  const [notice, setNotice] = useState("");
  const [steamError, setSteamError] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const current = runs.find((run) => run.id === currentId) ?? null;

  useEffect(() => {
    let storedRuns: GameRun[] = [];
    let storageNotice = "";
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as GameRun[];
        if (Array.isArray(parsed)) storedRuns = parsed;
      }
    } catch {
      storageNotice = "Your saved journal could not be read on this device.";
    }

    const timer = window.setTimeout(() => {
      setRuns(storedRuns);
      setCurrentId(storedRuns[0]?.id ?? null);
      if (storageNotice) setNotice(storageNotice);
      setHydrated(true);
    }, 0);

    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (hydrated) localStorage.setItem(STORAGE_KEY, JSON.stringify(runs));
  }, [hydrated, runs]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 3200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const availableTags = useMemo(() => {
    const selectedIds = new Set(selectedTags.map((tag) => tag.id));
    const query = tagQuery.trim().toLowerCase();
    return STEAM_TAGS.filter((tag) =>
      !selectedIds.has(tag.id) && (!query || tag.name.toLowerCase().includes(query)),
    ).slice(0, 10);
  }, [selectedTags, tagQuery]);

  const filteredRuns = useMemo(() => {
    if (journalFilter === "All") return runs;
    if (journalFilter === "Unrated") return runs.filter((run) => run.rating === null);
    return runs.filter((run) => run.status === journalFilter);
  }, [journalFilter, runs]);

  const ratedRuns = runs.filter((run) => run.rating !== null);
  const averageRating = ratedRuns.length
    ? ratedRuns.reduce((sum, run) => sum + (run.rating ?? 0), 0) / ratedRuns.length
    : null;

  function resetPool() {
    setPool(null);
    setSteamError("");
    setShuffleIndex(0);
  }

  function addTag(tag: SteamTag) {
    if (selectedTags.length >= 3) {
      setNotice("Three tags is the maximum for one filter.");
      return;
    }
    setSelectedTags((tags) => [...tags, tag]);
    setTagQuery("");
    setPickerOpen(false);
    resetPool();
  }

  function removeTag(tagId: number) {
    setSelectedTags((tags) => tags.filter((tag) => tag.id !== tagId));
    resetPool();
  }

  function surpriseTags() {
    const count = Math.min(3, Math.max(1, Math.floor(randomTagCount)));
    setSelectedTags(randomTags(count));
    resetPool();
    setNotice(`${count} tags selected with Web Crypto.`);
  }

  async function fetchPool() {
    if (selectedTags.length === 0) {
      setNotice("Choose at least one tag first.");
      return;
    }

    setPoolLoading(true);
    setSteamError("");
    setPool(null);

    try {
      const response = await fetch("/api/steam-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "fetch", tags: selectedTags.map((tag) => tag.id) }),
      });
      const data = await response.json() as GamePool & { error?: string };
      if (!response.ok) throw new Error(data.error || "Steam could not build this pool.");
      setPool({ total: data.total, preview: data.preview ?? [] });
      if (data.total === 0) setSteamError("No games use every selected tag. Try removing one tag.");
    } catch (error) {
      setSteamError(error instanceof Error ? error.message : "Steam could not be reached.");
    } finally {
      setPoolLoading(false);
    }
  }

  async function selectRandomGame() {
    if (!pool || pool.total < 1 || selecting) return;

    setSelecting(true);
    setSteamError("");
    const timer = window.setInterval(() => {
      setShuffleIndex((index) => index + 1);
    }, 90);

    try {
      const [response] = await Promise.all([
        fetch("/api/steam-search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode: "select", tags: selectedTags.map((tag) => tag.id) }),
        }),
        delay(window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 150 : 2300),
      ]);
      const data = await response.json() as {
        total: number;
        position: number;
        game: SteamGame | null;
        error?: string;
      };
      if (!response.ok || !data.game) throw new Error(data.error || "Steam could not select a game.");

      const run: GameRun = {
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
        tags: selectedTags.map(({ id, name }) => ({ id, name })),
        total: data.total,
        position: data.position,
        game: data.game,
        gameName: data.game.name,
        status: "Unplayed",
        rating: null,
      };

      setPool((currentPool) => currentPool ? { ...currentPool, total: data.total } : currentPool);
      setRuns((history) => [run, ...history]);
      setCurrentId(run.id);
      setNotice("Encounter saved. You can rate it whenever you finish.");
      window.setTimeout(() => document.querySelector("#result")?.scrollIntoView({ behavior: "smooth", block: "center" }), 80);
    } catch (error) {
      setSteamError(error instanceof Error ? error.message : "Steam could not be reached.");
    } finally {
      window.clearInterval(timer);
      setSelecting(false);
    }
  }

  function updateRun(id: string, patch: Partial<GameRun>) {
    setRuns((history) => history.map((run) => run.id === id ? { ...run, ...patch } : run));
  }

  function deleteRun(id: string) {
    if (!window.confirm("Remove this encounter from your journal?")) return;
    setRuns((history) => history.filter((run) => run.id !== id));
    if (currentId === id) setCurrentId(null);
  }

  function exportJournal() {
    const blob = new Blob([JSON.stringify(runs, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `chance-encounter-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function importJournal(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as GameRun[];
      if (!Array.isArray(parsed)) throw new Error("Not a Chance Encounter journal.");
      const valid = parsed.filter((run) =>
        run && typeof run.id === "string" && Array.isArray(run.tags) && typeof run.createdAt === "string",
      );
      const merged = new Map(runs.map((run) => [run.id, run]));
      valid.forEach((run) => merged.set(run.id, run));
      const nextRuns = Array.from(merged.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      setRuns(nextRuns);
      setNotice(`${valid.length} journal entries imported.`);
    } catch {
      setNotice("That file is not a valid Chance Encounter journal.");
    } finally {
      event.target.value = "";
    }
  }

  const carouselGames = pool?.preview.length
    ? Array.from({ length: Math.min(5, Math.max(3, pool.preview.length)) }, (_, offset) =>
        pool.preview[(shuffleIndex + offset) % pool.preview.length])
    : [];
  const rollingRank = pool?.total
    ? ((shuffleIndex * 7919 + 104729) % pool.total) + 1
    : 0;

  return (
    <main className="site-shell">
      <header className="topbar">
        <a className="brand" href="#top" aria-label="Chance Encounter home">
          <span className="brand-mark">CE</span>
          <span>CHANCE ENCOUNTER</span>
        </a>
        <nav aria-label="Main navigation">
          <a href="#filter">Filter</a>
          <a href="#selection">Selection</a>
          <a href="#journal">Journal <span>{runs.length}</span></a>
        </nav>
        <span className="tag-total">429 Steam tags · live catalogue</span>
      </header>

      <section className="hero" id="top">
        <div className="hero-copy">
          <p className="eyebrow"><span /> LIVE STEAM CATALOGUE</p>
          <h1>Choose the vibe.<br /><em>Chance picks the game.</em></h1>
          <p className="intro">
            Build the exact mood you want, fetch every matching Steam game,
            then let a cryptographically fair draw end the debate.
          </p>

          <div className="tag-picker" id="filter">
            <div className="picker-heading">
              <span>Choose 1–3 tags</span>
              <button type="button" onClick={() => { setSelectedTags([]); resetPool(); }} disabled={!selectedTags.length}>Clear</button>
            </div>
            <div className="randomizer-config">
              <div>
                <span>Random tag count</span>
                <div className="random-count-controls">
                  {[1, 2, 3].map((count) => (
                    <button
                      className={randomTagCount === count ? "active" : ""}
                      key={count}
                      type="button"
                      onClick={() => setRandomTagCount(count)}
                    >
                      {count}
                    </button>
                  ))}
                  <label>
                    <small>NUMBER</small>
                    <input
                      aria-label="Number of random tags"
                      type="number"
                      min="1"
                      max="3"
                      value={randomTagCount}
                      onChange={(event) => {
                        const value = Number(event.target.value);
                        if (Number.isFinite(value)) setRandomTagCount(Math.min(3, Math.max(1, Math.floor(value))));
                      }}
                    />
                  </label>
                </div>
              </div>
              <button className="randomize-button" type="button" onClick={surpriseTags}>
                <span>✦</span><strong>RANDOMIZE TAGS</strong><i>↻</i>
              </button>
            </div>
            <div className="manual-divider"><span>OR SELECT YOUR OWN</span></div>
            <div className="selected-tags">
              {selectedTags.map((tag, index) => (
                <button type="button" className="selected-tag" key={tag.id} onClick={() => removeTag(tag.id)}>
                  <span>0{index + 1}</span>{tag.name}<i>×</i>
                </button>
              ))}
              {selectedTags.length === 0 && <span className="empty-tags">No tags selected yet</span>}
            </div>
            <div className="tag-search-wrap">
              <span className="search-symbol">⌕</span>
              <input
                aria-label="Search Steam tags"
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={pickerOpen}
                aria-controls="steam-tag-options"
                value={tagQuery}
                onChange={(event) => { setTagQuery(event.target.value); setPickerOpen(true); }}
                onFocus={() => setPickerOpen(true)}
                placeholder={selectedTags.length >= 3 ? "Maximum selected" : "Search all 429 tags…"}
                disabled={selectedTags.length >= 3}
              />
              {pickerOpen && selectedTags.length < 3 && (
                <div className="tag-menu" id="steam-tag-options" role="listbox">
                  {availableTags.map((tag) => (
                    <button
                      key={tag.id}
                      role="option"
                      aria-selected="false"
                      type="button"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => addTag(tag)}
                    >
                      <span>{tag.name}</span><small>+ add</small>
                    </button>
                  ))}
                  {availableTags.length === 0 && <p>No matching tags.</p>}
                </div>
              )}
            </div>
            <div className="picker-actions">
              <button className="roll-button" type="button" onClick={fetchPool} disabled={!selectedTags.length || poolLoading}>
                <span>{poolLoading ? "◌" : "↳"}</span>
                {poolLoading ? "FETCHING STEAM…" : "FETCH GAMES"}
                <i>LIVE</i>
              </button>
            </div>
          </div>
        </div>

        <div className={poolLoading ? "result-panel loading" : "result-panel"} aria-live="polite">
          <div className="panel-topline">
            <span>MATCHING POOL</span>
            <span className="fair-dot">STEAM LIVE</span>
          </div>
          <div className="pool-total">
            <strong>{pool ? compactNumber(pool.total) : "—"}</strong>
            <span>{pool?.total === 1 ? "GAME" : "GAMES"}</span>
          </div>
          <div className="tag-stack">
            {(selectedTags.length ? selectedTags : [null, null]).map((tag, index) => (
              <div
                className={tag ? "tag-card" : "tag-card placeholder"}
                key={tag?.id ?? index}
                style={{ "--delay": `${index * 70}ms` } as CSSProperties}
              >
                <span>0{index + 1}</span>
                <strong>{tag?.name ?? (index === 0 ? "Pick a tag" : "Build a mood")}</strong>
                <i>{tag ? "✓" : "+"}</i>
              </div>
            ))}
          </div>
          <p className="panel-note">
            {poolLoading && "Asking Steam for the live intersection…"}
            {!poolLoading && pool && pool.total > 0 && `Pool ready. Every one of ${pool.total.toLocaleString()} games has an equal chance.`}
            {!poolLoading && !pool && "Select tags, then fetch the live result set from Steam."}
            {!poolLoading && pool?.total === 0 && "This combination has no matching games."}
          </p>
        </div>
      </section>

      <section className="selection-section" id="selection">
        <div className="section-heading">
          <p>02 / THE DRAW</p>
          <h2>One pool.<br /><em>One encounter.</em></h2>
          <span>{pool ? `${pool.total.toLocaleString()} eligible games` : "Fetch a pool to unlock the draw"}</span>
        </div>

        <div className={selecting ? "shuffle-stage is-shuffling" : "shuffle-stage"}>
          <div className="chamber-hud" aria-hidden="true">
            <div>
              <span className="hud-light" />
              <small>{selecting ? "ENTROPY STREAM ACTIVE" : pool ? "POOL LOCKED" : "CHAMBER IDLE"}</small>
            </div>
            <div className="rolling-rank">
              <small>{selecting ? "SCANNING RANK" : "TARGET RANK"}</small>
              <strong>{selecting ? `#${rollingRank.toLocaleString()}` : "#—"}</strong>
            </div>
          </div>
          <div className="chamber-grid" aria-hidden="true" />
          {carouselGames.length ? (
            <div className="chamber-viewport">
              <div className="selection-beam" aria-hidden="true"><span /></div>
              <div className="shuffle-strip" aria-hidden="true">
                {carouselGames.map((game, index) => (
                  <article className={`shuffle-card slot-${index}${index === 2 ? " active" : ""}`} key={`${game.appId}-${index}-${shuffleIndex}`}>
                    <small>{String((shuffleIndex + index) % Math.max(1, pool?.preview.length ?? 1) + 1).padStart(2, "0")}</small>
                    {game.image ? <img src={game.image} alt="" /> : <div className="image-fallback">CE</div>}
                    <span>{game.name}</span>
                  </article>
                ))}
              </div>
            </div>
          ) : (
            <div className="locked-stage">
              <span>✦</span>
              <strong>The selection chamber is waiting.</strong>
              <p>Your matching games will shuffle here.</p>
            </div>
          )}

          <div className="draw-controls">
            <div>
              <span>SELECTION METHOD</span>
              <strong>{selecting ? `Shuffling ${pool?.total.toLocaleString()} live matches` : "Web Crypto · unbiased rank"}</strong>
            </div>
            <button type="button" onClick={selectRandomGame} disabled={!pool?.total || selecting}>
              <span>{selecting ? "SHUFFLING" : current && pool ? "SELECT ANOTHER" : "SELECT ONE"}</span>
              <i>{selecting ? "•••" : "↗"}</i>
            </button>
          </div>
        </div>

        {steamError && (
          <div className="steam-error" role="alert">
            <div><strong>Steam didn’t complete that request.</strong><span>{steamError}</span></div>
            {selectedTags.length > 0 && <a href={steamBrowseUrl(selectedTags)} target="_blank" rel="noreferrer">Open this filter on Steam ↗</a>}
          </div>
        )}
      </section>

      {current && (
        <section className="encounter-section" id="result">
          <div className="encounter-visual">
            {current.game?.image ? <img src={current.game.image} alt={`${current.game.name} cover artwork`} /> : <div className="image-fallback large">CE</div>}
            <div className="rank-stamp"><span>RANDOM RANK</span><strong>#{current.position.toLocaleString()}</strong><small>OF {current.total.toLocaleString()}</small></div>
          </div>
          <div className="encounter-copy">
            <p className="eyebrow"><span /> YOUR ENCOUNTER</p>
            <h2>{current.gameName || current.game?.name || "Unnamed game"}</h2>
            <div className="game-meta">
              {current.game?.price && <span>{current.game.price}</span>}
              {current.game?.reviewPercent !== null && current.game?.reviewPercent !== undefined && <span>{current.game.reviewPercent}% positive</span>}
              {current.game?.releaseDate && <span>{current.game.releaseDate}</span>}
            </div>
            {current.game?.description && <p className="game-description">{current.game.description}</p>}
            <div className="result-tags">
              {current.tags.map((tag) => <span key={tag.id}>{tag.name}</span>)}
              {current.game?.genres.map((genre) => <span className="genre" key={genre}>{genre}</span>)}
            </div>
            {current.game && <a className="steam-button" href={current.game.url} target="_blank" rel="noreferrer">OPEN ON STEAM <span>↗</span></a>}
            <div className="save-card">
              <div><strong>Name it now. Rate it later.</strong><span>Changes save automatically on this device.</span></div>
              <RunFields run={current} onChange={(patch) => updateRun(current.id, patch)} />
            </div>
          </div>
        </section>
      )}

      <section className="journal-section" id="journal">
        <div className="journal-header">
          <div>
            <p>03 / YOUR HISTORY</p>
            <h2>Game journal.</h2>
          </div>
          <div className="journal-stats">
            <span><strong>{runs.length}</strong> encounters</span>
            <span><strong>{runs.filter((run) => run.status === "Finished").length}</strong> finished</span>
            <span><strong>{averageRating === null ? "—" : averageRating.toFixed(1)}</strong> avg. rating</span>
          </div>
        </div>

        <div className="journal-toolbar">
          <div className="filter-tabs" aria-label="Filter journal">
            {["All", "Playing", "Finished", "Unrated"].map((filter) => (
              <button className={journalFilter === filter ? "active" : ""} type="button" key={filter} onClick={() => setJournalFilter(filter)}>{filter}</button>
            ))}
          </div>
          <div className="data-actions">
            <button type="button" onClick={exportJournal} disabled={!runs.length}>Export</button>
            <button type="button" onClick={() => fileInputRef.current?.click()}>Import</button>
            <input ref={fileInputRef} type="file" accept="application/json" onChange={importJournal} hidden />
          </div>
        </div>

        <div className="journal-list">
          {filteredRuns.map((run) => (
            <article className="journal-row" key={run.id}>
              <div className="journal-index">{String(runs.indexOf(run) + 1).padStart(2, "0")}</div>
              <div className="journal-thumb">
                {run.game?.image ? <img src={run.game.image} alt="" /> : <span>CE</span>}
              </div>
              <div className="journal-main">
                <div className="journal-titleline">
                  <div>
                    <small>{formatDate(run.createdAt)} · #{run.position.toLocaleString()} of {run.total.toLocaleString()}</small>
                    <strong>{run.gameName || run.game?.name || "Unnamed encounter"}</strong>
                  </div>
                  <button className="delete-button" type="button" onClick={() => deleteRun(run.id)} aria-label={`Delete ${run.gameName || "encounter"}`}>×</button>
                </div>
                <div className="journal-tags">{run.tags.map((tag) => <span key={tag.id}>{tag.name}</span>)}</div>
                <RunFields compact run={run} onChange={(patch) => updateRun(run.id, patch)} />
              </div>
            </article>
          ))}
          {filteredRuns.length === 0 && (
            <div className="empty-journal">
              <span>✦</span>
              <strong>{runs.length ? "No entries match this filter." : "Your first encounter will appear here."}</strong>
              <p>Choose tags, fetch the pool, and let chance do the rest.</p>
            </div>
          )}
        </div>
      </section>

      <section className="fairness-section">
        <span>FAIRNESS NOTE</span>
        <p>
          Tags create the pool. Steam reports its live size. Web Crypto chooses
          one unbiased position from 1–N using rejection sampling—so every game
          in that result set has exactly the same chance.
        </p>
        <strong>NO PERSONALIZATION<br />NO RECOMMENDATION ENGINE</strong>
      </section>

      <footer className="site-footer">
        <a className="brand" href="#top"><span className="brand-mark">CE</span><span>CHANCE ENCOUNTER</span></a>
        <p>Built for indecisive nights. Not affiliated with Valve or Steam.</p>
        <a href="#top">Back to top ↑</a>
      </footer>

      {notice && <div className="toast" role="status">{notice}</div>}
    </main>
  );
}
