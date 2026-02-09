"use client";

import { useEffect, useMemo, useState } from "react";
import {
  hexToRgb,
  hsvToHex,
  isValidHex,
  normalizeHex,
  randomHex,
  rgbToHsv,
} from "../lib/color";

const DEFAULT_PALETTE = {
  name: "Aurora Ember",
  description: "A warm dusk glow balanced by oceanic calm.",
  colors: ["#FF6B6B", "#F9C74F", "#F9844A", "#90BE6D", "#577590"],
};

const PALETTE_SIZE = 5;
const HISTORY_LIMIT = 8;

type Palette = {
  name: string;
  description: string;
  colors: string[];
};

type StoredPalette = Palette & {
  id: string;
  createdAt: number;
  favorite?: boolean;
};

const buildId = () => Math.random().toString(36).slice(2, 10);

const normalizePalette = (palette: Palette): Palette => ({
  ...palette,
  colors: palette.colors.map((color) => normalizeHex(color)),
});

const paletteToParam = (palette: Palette) =>
  palette.colors.map((color) => color.replace("#", "")).join(",");

const parsePaletteFromUrl = (): Palette | null => {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  const colorsParam = params.get("p");
  if (!colorsParam) return null;
  const colors = colorsParam
    .split(",")
    .map((value) => `#${value}`)
    .filter(isValidHex)
    .map(normalizeHex);
  if (colors.length !== PALETTE_SIZE) return null;
  return {
    name: params.get("n") || "Shared Palette",
    description: params.get("d") || "Shared from Palette Muse.",
    colors,
  };
};

const createRandomPalette = (): Palette => ({
  name: "Random Bloom",
  description: "A spontaneous mix for quick exploration.",
  colors: Array.from({ length: PALETTE_SIZE }, () => randomHex()),
});

const createCanvasPng = (palette: Palette) => {
  const width = 1600;
  const height = 900;
  const swatchWidth = width / PALETTE_SIZE;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#111111";
  ctx.fillRect(0, 0, width, height);

  palette.colors.forEach((color, index) => {
    ctx.fillStyle = color;
    ctx.fillRect(index * swatchWidth, 0, swatchWidth, height * 0.7);
  });

  ctx.fillStyle = "#F9FAFB";
  ctx.font = "600 42px Space Grotesk, sans-serif";
  ctx.fillText(palette.name, 60, height * 0.8);

  ctx.font = "400 26px Space Grotesk, sans-serif";
  ctx.fillText(palette.description, 60, height * 0.86);

  ctx.font = "500 24px Space Grotesk, sans-serif";
  palette.colors.forEach((color, index) => {
    ctx.fillText(color, 60 + index * 300, height * 0.95);
  });

  return canvas.toDataURL("image/png");
};

export default function Home() {
  const [prompt, setPrompt] = useState("warm sunset vibes");
  const [palette, setPalette] = useState<Palette>(DEFAULT_PALETTE);
  const [locked, setLocked] = useState<boolean[]>(
    Array.from({ length: PALETTE_SIZE }, () => false)
  );
  const [activeIndex, setActiveIndex] = useState(0);
  const [history, setHistory] = useState<StoredPalette[]>([]);
  const [favorites, setFavorites] = useState<StoredPalette[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [undoStack, setUndoStack] = useState<Palette[]>([]);
  const [redoStack, setRedoStack] = useState<Palette[]>([]);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);
  const year = new Date().getFullYear();

  const hsv = useMemo(() => {
    const color = palette.colors[activeIndex] ?? palette.colors[0];
    return rgbToHsv(hexToRgb(color));
  }, [palette.colors, activeIndex]);

  useEffect(() => {
    const shared = parsePaletteFromUrl();
    if (shared) {
      setPalette(normalizePalette(shared));
    }

    const storedHistory = window.localStorage.getItem("palette-muse-history");
    if (storedHistory) {
      try {
        setHistory(JSON.parse(storedHistory));
      } catch {
        setHistory([]);
      }
    }

    const storedFavorites = window.localStorage.getItem("palette-muse-favorites");
    if (storedFavorites) {
      try {
        setFavorites(JSON.parse(storedFavorites));
      } catch {
        setFavorites([]);
      }
    }
  }, []);

  useEffect(() => {
    window.localStorage.setItem("palette-muse-history", JSON.stringify(history));
  }, [history]);

  useEffect(() => {
    window.localStorage.setItem("palette-muse-favorites", JSON.stringify(favorites));
  }, [favorites]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    params.set("p", paletteToParam(palette));
    params.set("n", palette.name);
    params.set("d", palette.description);
    const newUrl = `${window.location.pathname}?${params.toString()}`;
    window.history.replaceState({}, "", newUrl);
  }, [palette]);

  const pushHistory = (next: Palette) => {
    const normalized = normalizePalette(next);
    setHistory((prev) => {
      const entry: StoredPalette = {
        ...normalized,
        id: buildId(),
        createdAt: Date.now(),
      };
      const deduped = [entry, ...prev.filter((item) => item.colors.join() !== normalized.colors.join())];
      return deduped.slice(0, HISTORY_LIMIT);
    });
  };

  const commitPalette = (next: Palette, withHistory = true) => {
    setUndoStack((prev) => [palette, ...prev].slice(0, 30));
    setRedoStack([]);
    setPalette(next);
    if (withHistory) {
      pushHistory(next);
    }
  };

  const updateColor = (index: number, hex: string) => {
    setPalette((prev) => {
      const colors = [...prev.colors];
      colors[index] = normalizeHex(hex);
      return { ...prev, colors };
    });
  };

  const refineColor = (index: number) => {
    const current = palette.colors[index];
    const hsv = rgbToHsv(hexToRgb(current));
    const tweak = (value: number, amount: number, min: number, max: number) =>
      Math.min(Math.max(value + (Math.random() * 2 - 1) * amount, min), max);
    const next = {
      h: tweak(hsv.h, 14, 0, 360),
      s: tweak(hsv.s, 8, 10, 100),
      v: tweak(hsv.v, 8, 10, 100),
    };
    commitPalette(
      {
        ...palette,
        colors: palette.colors.map((color, idx) =>
          idx === index ? hsvToHex(next) : color
        ),
      },
      true
    );
  };

  const moveColor = (from: number, to: number) => {
    if (to < 0 || to >= PALETTE_SIZE) return;
    setUndoStack((prev) => [palette, ...prev].slice(0, 30));
    setRedoStack([]);
    setPalette((prev) => {
      const colors = [...prev.colors];
      [colors[from], colors[to]] = [colors[to], colors[from]];
      return { ...prev, colors };
    });
    setLocked((prev) => {
      const next = [...prev];
      [next[from], next[to]] = [next[to], next[from]];
      return next;
    });
    setActiveIndex(to);
  };

  const shuffleOne = (index: number) => {
    commitPalette(
      {
        ...palette,
        colors: palette.colors.map((color, idx) =>
          idx === index ? randomHex() : color
        ),
      },
      true
    );
  };

  const handleSliderChange = (key: "h" | "s" | "v", value: number) => {
    const next = { ...hsv, [key]: value };
    updateColor(activeIndex, hsvToHex(next));
  };

  const handleRandomize = () => {
    const nextColors = palette.colors.map((color, index) =>
      locked[index] ? color : randomHex()
    );
    const nextPalette = {
      name: "Random Bloom",
      description: "A spontaneous mix for quick exploration.",
      colors: nextColors,
    };
    commitPalette(nextPalette, true);
  };

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      const isMeta = event.metaKey || event.ctrlKey;
      if (isMeta && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        return;
      }
      if (isMeta && event.key.toLowerCase() === "y") {
        event.preventDefault();
        handleRedo();
        return;
      }
      if (event.code !== "Space") return;
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA"].includes(target.tagName)) return;
      event.preventDefault();
      handleRandomize();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [palette.colors, locked, undoStack, redoStack]);

  const handleGenerate = async () => {
    if (!prompt.trim()) return;
    setIsLoading(true);
    setStatus("Generating palette...");
    try {
      const lockedColors = palette.colors
        .map((color, index) => (locked[index] ? color : null))
        .filter(Boolean);

      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, locked: lockedColors }),
      });

      if (!response.ok) {
        throw new Error("Generation failed");
      }

      const data = (await response.json()) as Palette;
      const nextPalette = normalizePalette({
        name: data.name,
        description: data.description,
        colors: data.colors,
      });
      commitPalette(nextPalette, true);
      setStatus("Palette ready.");
    } catch (error) {
      setStatus("Something went wrong. Try again.");
    } finally {
      setIsLoading(false);
      setTimeout(() => setStatus(null), 2000);
    }
  };

  const handleCopy = async (text: string, message: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setStatus(message);
      setTimeout(() => setStatus(null), 1500);
    } catch {
      setStatus("Copy failed.");
    }
  };

  const handleDownloadPng = () => {
    const dataUrl = createCanvasPng(palette);
    if (!dataUrl) return;
    const link = document.createElement("a");
    link.href = dataUrl;
    link.download = `${palette.name.replace(/\s+/g, "-").toLowerCase()}.png`;
    link.click();
  };

  const handleUndo = () => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const [last, ...rest] = prev;
      setRedoStack((redo) => [palette, ...redo].slice(0, 30));
      setPalette(last);
      return rest;
    });
  };

  const handleRedo = () => {
    setRedoStack((prev) => {
      if (prev.length === 0) return prev;
      const [next, ...rest] = prev;
      setUndoStack((undo) => [palette, ...undo].slice(0, 30));
      setPalette(next);
      return rest;
    });
  };

  const handleToggleFavorite = () => {
    const existing = favorites.find((item) => item.colors.join() === palette.colors.join());
    if (existing) {
      setFavorites((prev) => prev.filter((item) => item.id !== existing.id));
      return;
    }
    const entry: StoredPalette = {
      ...palette,
      id: buildId(),
      createdAt: Date.now(),
      favorite: true,
    };
    setFavorites((prev) => [entry, ...prev]);
  };

  const isFavorite = favorites.some((item) => item.colors.join() === palette.colors.join());

  const cssVariables = palette.colors
    .map((color, index) => `  --color-${index + 1}: ${color};`)
    .join("\n");

  const tailwindConfig = `module.exports = {\n  theme: {\n    extend: {\n      colors: {\n        palette: {\n${palette.colors
          .map((color, index) => `          ${index + 1}: \"${color}\",`)
          .join("\n")}\n        }\n      }\n    }\n  }\n}`;

  const previewStyles = {
    "--p1": palette.colors[0],
    "--p2": palette.colors[1],
    "--p3": palette.colors[2],
    "--p4": palette.colors[3],
    "--p5": palette.colors[4],
  } as React.CSSProperties;

  return (
    <main className="min-h-screen px-6 py-14 text-base md:px-12 lg:px-20">
      <section className="mx-auto flex w-full max-w-6xl flex-col gap-10">
        <header className="flex flex-col gap-5 rounded-3xl bg-white p-10 shadow-glow animate-float-in">
          <div className="flex flex-wrap items-center justify-between gap-6">
            <div className="flex flex-col gap-3">
              <span className="text-xs uppercase tracking-[0.3em] text-neutral-500">
                Palette Muse Studio
              </span>
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-neutral-900 text-white shadow-glow">
                  <svg viewBox="0 0 64 64" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M32 10c-12.2 0-22 8.4-22 18.8 0 6.6 4 12.6 10.4 15.8 1.3.7 2.2 2 2.2 3.5V54a4 4 0 0 0 4 4h3.8c2.2 0 4-1.8 4-4v-3.2c0-1.6.8-3.1 2.1-3.9C44.5 43.3 54 36.6 54 28.8 54 18.4 44.2 10 32 10Z" />
                    <circle cx="22" cy="28" r="3" />
                    <circle cx="32" cy="24" r="3" />
                    <circle cx="42" cy="28" r="3" />
                  </svg>
                </div>
                <h1 className="font-serif text-3xl font-semibold text-neutral-900 md:text-4xl">
                  AI Color Palette Generator
                </h1>
              </div>
              <p className="max-w-2xl text-neutral-700">
                Generate cohesive palettes with Groq, fine-tune hues by hand, and export for design systems.
              </p>
            </div>
            <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-center">
              <button
                onClick={handleToggleFavorite}
                className="w-full rounded-full border border-neutral-200 px-4 py-2 text-xs uppercase tracking-wide text-neutral-700 transition-all duration-200 hover:-translate-y-0.5 hover:bg-neutral-900 hover:text-white sm:w-auto"
              >
                {isFavorite ? "Saved" : "Save"}
              </button>
              <button
                onClick={handleDownloadPng}
                className="w-full rounded-full bg-neutral-900 px-4 py-2 text-xs uppercase tracking-wide text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-neutral-700 sm:w-auto"
              >
                Download PNG
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <input
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              placeholder="Describe a mood or style"
              className="flex-1 rounded-2xl border border-neutral-200 bg-white/80 px-5 py-4 text-base focus:border-neutral-800 focus:outline-none"
            />
            <div className="flex flex-wrap gap-3">
              <div className="flex w-full items-center gap-2 sm:w-auto">
                <button
                  onClick={handleUndo}
                  disabled={undoStack.length === 0}
                  className="flex h-11 w-11 items-center justify-center rounded-2xl border border-neutral-300 text-neutral-600 transition-all duration-200 hover:-translate-y-0.5 hover:border-neutral-900 disabled:cursor-not-allowed disabled:opacity-50"
                  aria-label="Undo"
                >
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M3 7h7a7 7 0 1 1 0 14h-3" />
                    <path d="M3 7l4 4" />
                    <path d="M3 7l4-4" />
                  </svg>
                </button>
                <button
                  onClick={handleRedo}
                  disabled={redoStack.length === 0}
                  className="flex h-11 w-11 items-center justify-center rounded-2xl border border-neutral-300 text-neutral-600 transition-all duration-200 hover:-translate-y-0.5 hover:border-neutral-900 disabled:cursor-not-allowed disabled:opacity-50"
                  aria-label="Redo"
                >
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M21 7h-7a7 7 0 1 0 0 14h3" />
                    <path d="M21 7l-4 4" />
                    <path d="M21 7l-4-4" />
                  </svg>
                </button>
              </div>
              <button
                onClick={handleGenerate}
                disabled={isLoading}
                className="w-full rounded-2xl bg-neutral-900 px-6 py-4 text-xs uppercase tracking-[0.25em] text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-neutral-700 disabled:cursor-not-allowed sm:w-auto"
              >
                {isLoading ? "Generating" : "Generate"}
              </button>
              <button
                onClick={handleRandomize}
                className="w-full rounded-2xl border border-neutral-300 px-6 py-4 text-xs uppercase tracking-[0.25em] text-neutral-700 transition-all duration-200 hover:-translate-y-0.5 hover:border-neutral-900 sm:w-auto"
              >
                Randomize
              </button>
            </div>
          </div>

          {status && (
            <p className="text-xs uppercase tracking-[0.2em] text-neutral-600 animate-soft-pulse">{status}</p>
          )}
        </header>

        <section className="grid gap-6 lg:grid-cols-[2fr,1fr]">
          <div className="flex flex-col gap-6">
            <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
              {palette.colors.map((color, index) => (
                <div
                  key={`${color}-${index}`}
                  draggable
                  onDragStart={() => setDragIndex(index)}
                  onDragOver={(event) => {
                    event.preventDefault();
                    setOverIndex(index);
                  }}
                  onDragLeave={() => setOverIndex(null)}
                  onDrop={(event) => {
                    event.preventDefault();
                    if (dragIndex === null || dragIndex === index) return;
                    moveColor(dragIndex, index);
                    setDragIndex(null);
                    setOverIndex(null);
                  }}
                  onDragEnd={() => {
                    setDragIndex(null);
                    setOverIndex(null);
                  }}
                  className={`group flex flex-col gap-3 rounded-2xl border bg-white p-4 shadow-glow transition-all duration-300 hover:-translate-y-1 ${
                    activeIndex === index ? "ring-2 ring-neutral-900" : ""
                  } ${overIndex === index ? "border-neutral-900" : "border-neutral-200"}`}
                >
                  <button
                    onClick={() => setActiveIndex(index)}
                    className="relative h-44 w-full rounded-xl transition-transform duration-300 group-hover:scale-[1.02]"
                    style={{ background: color }}
                  >
                    <span className="absolute right-3 top-3 rounded-full bg-white/90 px-2 py-1 text-[10px] uppercase tracking-wide text-neutral-800">
                      {locked[index] ? (
                        <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2">
                          <rect x="5" y="11" width="14" height="9" rx="2" />
                          <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                        </svg>
                      ) : (
                        "Edit"
                      )}
                    </span>
                  </button>
                  <div className="flex items-center justify-between gap-2 text-xs uppercase tracking-[0.2em] text-neutral-700">
                    <input
                      value={color}
                      onChange={(event) => {
                        const value = event.target.value;
                        if (isValidHex(value)) {
                          updateColor(index, value);
                        } else {
                          setPalette((prev) => {
                            const colors = [...prev.colors];
                            colors[index] = value.toUpperCase();
                            return { ...prev, colors };
                          });
                        }
                      }}
                      onBlur={(event) => {
                        const value = event.target.value;
                        if (isValidHex(value)) {
                          commitPalette(
                            {
                              ...palette,
                              colors: palette.colors.map((c, idx) =>
                                idx === index ? normalizeHex(value) : c
                              ),
                            },
                            true
                          );
                        } else {
                          shuffleOne(index);
                        }
                      }}
                      onKeyDown={(event) => {
                        if (event.key !== "Enter") return;
                        event.currentTarget.blur();
                      }}
                      className="w-full rounded-md border border-neutral-200 bg-neutral-50 px-2 py-1 text-[10px] uppercase tracking-[0.2em] text-neutral-700"
                    />
                    <button
                      onClick={() => handleCopy(color, "Hex copied")}
                      className="text-neutral-500 transition-colors duration-200 hover:text-neutral-900"
                      aria-label="Copy hex"
                    >
                      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                        <rect x="9" y="9" width="11" height="11" rx="2" />
                        <rect x="4" y="4" width="11" height="11" rx="2" />
                      </svg>
                    </button>
                  </div>
                  <div className="flex items-center justify-between">
                    <button
                      onClick={() =>
                        setLocked((prev) =>
                          prev.map((value, idx) => (idx === index ? !value : value))
                        )
                      }
                      className="rounded-full border border-neutral-200 px-3 py-1 text-[11px] uppercase tracking-wide text-neutral-600 transition-all duration-200 hover:-translate-y-0.5 hover:border-neutral-900"
                      aria-label={locked[index] ? "Unlock color" : "Lock color"}
                    >
                      {locked[index] ? (
                        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2">
                          <rect x="5" y="11" width="14" height="9" rx="2" />
                          <path d="M8 11V7a4 4 0 0 1 8 0" />
                          <path d="M12 15v2" />
                        </svg>
                      ) : (
                        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2">
                          <rect x="5" y="11" width="14" height="9" rx="2" />
                          <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                        </svg>
                      )}
                    </button>
                    <button
                      onClick={() => shuffleOne(index)}
                      className="rounded-full border border-neutral-200 px-3 py-1 text-[11px] uppercase tracking-wide text-neutral-600 transition-all duration-200 hover:-translate-y-0.5 hover:border-neutral-900"
                    >
                      Shuffle
                    </button>
                  </div>
                  <div className="flex items-center justify-between">
                    <button
                      onClick={() => refineColor(index)}
                      className="rounded-full border border-neutral-200 px-3 py-1 text-[11px] uppercase tracking-wide text-neutral-600 transition-all duration-200 hover:-translate-y-0.5 hover:border-neutral-900"
                    >
                      Refine
                    </button>
                    <span className="text-[10px] uppercase tracking-[0.2em] text-neutral-400">
                      Drag to reorder
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-3xl bg-white p-8 shadow-glow animate-float-in">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-neutral-900">Manual Tweaking</h2>
                  <p className="text-sm text-neutral-700">
                    Adjust hue, saturation, and brightness for the selected swatch.
                  </p>
                </div>
                <span className="rounded-full border border-neutral-200 px-3 py-1 text-xs uppercase tracking-wide text-neutral-600">
                  Swatch {activeIndex + 1}
                </span>
              </div>

              <div className="mt-6 grid gap-4">
                {([
                  { key: "h", label: "Hue", max: 360, value: hsv.h },
                  { key: "s", label: "Saturation", max: 100, value: hsv.s },
                  { key: "v", label: "Brightness", max: 100, value: hsv.v },
                ] as const).map((control) => (
                  <label key={control.key} className="flex flex-col gap-2 text-xs uppercase tracking-[0.2em] text-neutral-500">
                    <span>
                      {control.label} <span className="text-neutral-900">{Math.round(control.value)}</span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={control.max}
                      value={Math.round(control.value)}
                      onChange={(event) =>
                        handleSliderChange(control.key, Number(event.target.value))
                      }
                      className="w-full accent-neutral-900"
                    />
                  </label>
                ))}
              </div>
            </div>

            <div className="rounded-3xl bg-white p-8 shadow-glow animate-float-in">
              <h2 className="text-lg font-semibold text-neutral-900">Preview</h2>
              <p className="text-sm text-neutral-700">
                See the palette in a quick UI composition.
              </p>
              <div
                className="mt-6 grid gap-4 rounded-2xl border border-neutral-200 bg-white p-5"
                style={previewStyles}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs uppercase tracking-[0.2em] text-neutral-500">Dashboard</p>
                    <h3 className="text-lg font-semibold" style={{ color: "var(--p5)" }}>
                      Aurora Workspace
                    </h3>
                  </div>
                  <button
                    className="rounded-full px-4 py-2 text-xs uppercase tracking-[0.2em] text-white"
                    style={{ background: "var(--p1)" }}
                  >
                    Action
                  </button>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
                  {["Insights", "Launch", "Pulse"].map((label, index) => (
                    <div
                      key={label}
                      className="rounded-2xl border border-neutral-200 bg-white p-3"
                    >
                      <p className="text-xs uppercase tracking-[0.2em] text-neutral-500">{label}</p>
                      <p className="mt-2 text-sm text-neutral-700">
                        Balanced highlights with confident accents.
                      </p>
                      <div
                        className="mt-3 h-2 rounded-full"
                        style={{ background: index === 0 ? "var(--p2)" : index === 1 ? "var(--p3)" : "var(--p4)" }}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <aside className="flex flex-col gap-6">
            <div className="rounded-3xl bg-white p-8 shadow-glow animate-float-in">
              <h2 className="text-lg font-semibold text-neutral-900">Palette</h2>
              <p className="text-sm text-neutral-700">{palette.description}</p>

              <div className="mt-4 grid gap-3">
                {palette.colors.map((color, index) => (
                  <div key={`${color}-bar-${index}`} className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span
                        className="h-6 w-6 rounded-full"
                        style={{ background: color }}
                      />
                      <span className="text-xs uppercase tracking-[0.2em] text-neutral-600">{color}</span>
                    </div>
                    <button
                      onClick={() => handleCopy(color, "Hex copied")}
                      className="text-neutral-500 transition-colors duration-200 hover:text-neutral-900"
                      aria-label="Copy hex"
                    >
                      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                        <rect x="9" y="9" width="11" height="11" rx="2" />
                        <rect x="4" y="4" width="11" height="11" rx="2" />
                      </svg>
                    </button>
                  </div>
                ))}
              </div>

              <div className="mt-6 grid gap-3">
                <button
                  onClick={() => handleCopy(`:root {\n${cssVariables}\n}`, "CSS copied")}
                  className="rounded-2xl border border-neutral-300 px-4 py-4 text-xs uppercase tracking-[0.25em] text-neutral-600 transition-all duration-200 hover:-translate-y-0.5 hover:border-neutral-900"
                >
                  Copy CSS Variables
                </button>
                <button
                  onClick={() => handleCopy(tailwindConfig, "Tailwind config copied")}
                  className="rounded-2xl border border-neutral-300 px-4 py-4 text-xs uppercase tracking-[0.25em] text-neutral-600 transition-all duration-200 hover:-translate-y-0.5 hover:border-neutral-900"
                >
                  Copy Tailwind Config
                </button>
                <button
                  onClick={() =>
                    handleCopy(window.location.href, "Share link copied")
                  }
                  className="rounded-2xl bg-neutral-900 px-4 py-4 text-xs uppercase tracking-[0.25em] text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-neutral-700"
                >
                  Copy Share Link
                </button>
              </div>
            </div>

            <div className="rounded-3xl bg-white p-8 shadow-glow animate-float-in">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-neutral-900">History</h2>
                <span className="text-xs uppercase tracking-[0.2em] text-neutral-600">Last {HISTORY_LIMIT}</span>
              </div>
              <div className="mt-4 grid gap-3">
                {history.length === 0 && (
                  <p className="text-sm text-neutral-600">Generate a palette to start tracking history.</p>
                )}
                {history.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => setPalette(normalizePalette(item))}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-neutral-200 bg-white p-3 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-neutral-900"
                  >
                    <div>
                      <p className="text-xs uppercase tracking-[0.2em] text-neutral-600">{item.name}</p>
                      <div className="mt-2 flex items-center gap-2">
                        {item.colors.map((color) => (
                          <span
                            key={`${item.id}-${color}`}
                            className="h-4 w-4 rounded-full"
                            style={{ background: color }}
                          />
                        ))}
                      </div>
                    </div>
                    <span className="text-[10px] uppercase tracking-[0.2em] text-neutral-500">
                      {new Date(item.createdAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-3xl bg-white p-8 shadow-glow animate-float-in">
              <h2 className="text-lg font-semibold text-neutral-900">Favorites</h2>
              <div className="mt-4 grid gap-3">
                {favorites.length === 0 && (
                  <p className="text-sm text-neutral-600">Save a palette to keep it here.</p>
                )}
                {favorites.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-neutral-200 bg-white p-3 transition-all duration-200 hover:-translate-y-0.5"
                  >
                    <button
                      onClick={() => setPalette(normalizePalette(item))}
                      className="flex flex-1 items-center gap-2"
                    >
                      {item.colors.map((color) => (
                        <span
                          key={`${item.id}-fav-${color}`}
                          className="h-4 w-4 rounded-full"
                          style={{ background: color }}
                        />
                      ))}
                    </button>
                    <button
                      onClick={() =>
                        setFavorites((prev) => prev.filter((fav) => fav.id !== item.id))
                      }
                      className="text-[11px] uppercase tracking-[0.2em] text-neutral-500 hover:text-neutral-900"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </aside>
        </section>

        <footer className="flex flex-col items-start justify-between gap-4 rounded-3xl bg-white px-8 py-6 shadow-glow animate-float-in sm:flex-row sm:items-center">
          <p className="text-xs uppercase tracking-[0.25em] text-neutral-600">
            © {year} Jeremy Boulerice. All rights reserved.
          </p>
          <a
            href="https://x.com/jeremyboulerice"
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-2 text-xs uppercase tracking-[0.25em] text-neutral-700 transition hover:text-neutral-900"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-4 w-4"
              fill="currentColor"
            >
              <path d="M18.9 2H22l-6.7 7.7L23 22h-6.5l-5-6.1L6.3 22H3.2l7.2-8.3L1 2h6.6l4.5 5.6L18.9 2Zm-1.1 18h1.8L7.2 4H5.3l12.5 16Z" />
            </svg>
            @jeremyboulerice
          </a>
        </footer>
      </section>
    </main>
  );
}
