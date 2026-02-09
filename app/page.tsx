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

const MIN_PALETTE_SIZE = 3;
const MAX_PALETTE_SIZE = 8;
const DEFAULT_PALETTE_SIZE = 5;
const HISTORY_LIMIT = 8;
const STORAGE_HISTORY_KEY = "palette-muse-history";
const STORAGE_FAVORITES_KEY = "palette-muse-favorites";
const WATERMARK_LINK = "https://jeremyboulerice.com/paletteMuse";
const BEAUTY_SCHEME_ANGLES = [0, 180, 30, -30, 150, -150, 60, -60];
const BEAUTY_SAT_TARGETS = [74, 62, 78, 66, 72, 64, 76, 68];
const BEAUTY_VAL_TARGETS = [90, 74, 84, 70, 86, 72, 82, 68];

const DEFAULT_PALETTE = {
  name: "Aurora Ember",
  description: "A warm dusk glow balanced by oceanic calm.",
  colors: ["#FF6B6B", "#F9C74F", "#F9844A", "#90BE6D", "#577590"],
};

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

type PaletteSnapshot = {
  palette: Palette;
  locked: boolean[];
  activeIndex: number;
};

const buildId = () => Math.random().toString(36).slice(2, 10);

const isPaletteSizeValid = (count: number) =>
  count >= MIN_PALETTE_SIZE && count <= MAX_PALETTE_SIZE;

const createLockState = (size: number, source: boolean[] = []) =>
  Array.from({ length: size }, (_, index) => Boolean(source[index]));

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
  if (!isPaletteSizeValid(colors.length)) return null;
  return {
    name: params.get("n") || "Shared Palette",
    description: params.get("d") || "Shared from Palette Muse.",
    colors,
  };
};

const sanitizeStoredPalette = (value: unknown): StoredPalette | null => {
  if (!value || typeof value !== "object") return null;
  const input = value as Partial<StoredPalette>;
  if (!Array.isArray(input.colors)) return null;
  const colors = input.colors.filter(isValidHex).map(normalizeHex);
  if (!isPaletteSizeValid(colors.length)) return null;
  return {
    id: typeof input.id === "string" && input.id ? input.id : buildId(),
    createdAt:
      typeof input.createdAt === "number" ? input.createdAt : Date.now(),
    name: typeof input.name === "string" ? input.name : "Saved Palette",
    description:
      typeof input.description === "string"
        ? input.description
        : "Saved in Palette Muse.",
    colors,
    favorite: Boolean(input.favorite),
  };
};

const parseStoredPalettes = (raw: string | null): StoredPalette[] => {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => sanitizeStoredPalette(item))
      .filter((item): item is StoredPalette => Boolean(item));
  } catch {
    return [];
  }
};

const clampNumber = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

const wrapHue = (hue: number) => ((hue % 360) + 360) % 360;

const beautifyPaletteColors = (colors: string[], lockedState: boolean[]) => {
  if (colors.length === 0) return colors;

  const unlockedIndices = colors
    .map((_, index) => index)
    .filter((index) => !lockedState[index]);

  if (unlockedIndices.length === 0) {
    return colors.map((color) => normalizeHex(color));
  }

  const slotByIndex = Array.from({ length: colors.length }, () => -1);
  unlockedIndices.forEach((index, slot) => {
    slotByIndex[index] = slot;
  });

  const firstLocked = colors.findIndex((_, index) => lockedState[index]);
  const anchorIndex = firstLocked === -1 ? unlockedIndices[0] : firstLocked;
  const anchorHue = wrapHue(rgbToHsv(hexToRgb(colors[anchorIndex])).h);

  return colors.map((color, index) => {
    if (lockedState[index]) return normalizeHex(color);
    const slot = slotByIndex[index];
    if (slot < 0) return normalizeHex(color);

    const original = rgbToHsv(hexToRgb(color));
    const targetHue =
      wrapHue(anchorHue + BEAUTY_SCHEME_ANGLES[slot % BEAUTY_SCHEME_ANGLES.length]);
    const harmonized = {
      h: targetHue,
      s: clampNumber(
        original.s * 0.2 + BEAUTY_SAT_TARGETS[slot % BEAUTY_SAT_TARGETS.length] * 0.8,
        52,
        88
      ),
      v: clampNumber(
        original.v * 0.2 + BEAUTY_VAL_TARGETS[slot % BEAUTY_VAL_TARGETS.length] * 0.8,
        58,
        96
      ),
    };

    return hsvToHex(harmonized);
  });
};

const createCanvasPng = (palette: Palette) => {
  const width = 1600;
  const height = 900;
  const colorCount = palette.colors.length;
  const swatchWidth = width / colorCount;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  palette.colors.forEach((color, index) => {
    ctx.fillStyle = color;
    ctx.fillRect(index * swatchWidth, 0, swatchWidth, height * 0.72);
  });

  ctx.fillStyle = "rgba(17, 17, 17, 0.88)";
  ctx.fillRect(0, height * 0.72, width, height * 0.28);

  ctx.fillStyle = "#F9FAFB";
  ctx.textAlign = "left";
  ctx.font = "700 46px Manrope, sans-serif";
  ctx.fillText(palette.name, 56, height * 0.81);

  ctx.font = "400 28px Atkinson Hyperlegible, sans-serif";
  ctx.fillText(palette.description, 56, height * 0.87);

  ctx.textAlign = "center";
  ctx.font = "600 23px Manrope, sans-serif";
  palette.colors.forEach((color, index) => {
    const x = index * swatchWidth + swatchWidth / 2;
    ctx.fillText(color, x, height * 0.94);
  });

  ctx.textAlign = "right";
  ctx.fillStyle = "rgba(249, 250, 251, 0.82)";
  ctx.font = "500 22px Inter, sans-serif";
  ctx.fillText(`Palette Muse - ${WATERMARK_LINK}`, width - 48, height - 24);

  return canvas.toDataURL("image/png");
};

export default function Home() {
  const [prompt, setPrompt] = useState("warm sunset vibes");
  const [beautyMode, setBeautyMode] = useState(false);
  const [palette, setPalette] = useState<Palette>(DEFAULT_PALETTE);
  const [locked, setLocked] = useState<boolean[]>(
    createLockState(DEFAULT_PALETTE_SIZE)
  );
  const [activeIndex, setActiveIndex] = useState(0);
  const [history, setHistory] = useState<StoredPalette[]>([]);
  const [favorites, setFavorites] = useState<StoredPalette[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [undoStack, setUndoStack] = useState<PaletteSnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<PaletteSnapshot[]>([]);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);
  const [swatchPickerIndex, setSwatchPickerIndex] = useState<number | null>(null);
  const [swatchPickerDraft, setSwatchPickerDraft] = useState("#000000");
  const [manualPickerDraft, setManualPickerDraft] = useState("#000000");
  const [hasHydrated, setHasHydrated] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const year = new Date().getFullYear();

  const paletteSize = palette.colors.length;
  const safeActiveIndex = Math.min(activeIndex, paletteSize - 1);

  const hsv = useMemo(() => {
    const color = palette.colors[safeActiveIndex] ?? palette.colors[0];
    return rgbToHsv(hexToRgb(color));
  }, [palette.colors, safeActiveIndex]);

  const getPickerColor = (index: number) => {
    const value = palette.colors[index];
    return isValidHex(value) ? normalizeHex(value) : "#000000";
  };

  const pushHistory = (next: Palette) => {
    const normalized = normalizePalette(next);
    setHistory((prev) => {
      const entry: StoredPalette = {
        ...normalized,
        id: buildId(),
        createdAt: Date.now(),
      };
      const signature = normalized.colors.join("|");
      const deduped = [
        entry,
        ...prev.filter((item) => item.colors.join("|") !== signature),
      ];
      return deduped.slice(0, HISTORY_LIMIT);
    });
  };

  const currentSnapshot = (): PaletteSnapshot => ({
    palette: normalizePalette(palette),
    locked: createLockState(paletteSize, locked),
    activeIndex: safeActiveIndex,
  });

  const applyPaletteChange = (
    nextPalette: Palette,
    options: {
      withHistory?: boolean;
      lockState?: boolean[];
      active?: number;
    } = {}
  ) => {
    const normalized = normalizePalette(nextPalette);
    const nextSize = normalized.colors.length;
    const nextLocked = createLockState(nextSize, options.lockState ?? locked);
    const nextActive = Math.max(
      0,
      Math.min(options.active ?? safeActiveIndex, nextSize - 1)
    );

    setUndoStack((prev) => [currentSnapshot(), ...prev].slice(0, 30));
    setRedoStack([]);
    setPalette(normalized);
    setLocked(nextLocked);
    setActiveIndex(nextActive);

    if (options.withHistory !== false) {
      pushHistory(normalized);
    }
  };

  const restoreSnapshot = (snapshot: PaletteSnapshot) => {
    const normalized = normalizePalette(snapshot.palette);
    setPalette(normalized);
    setLocked(createLockState(normalized.colors.length, snapshot.locked));
    setActiveIndex(
      Math.max(0, Math.min(snapshot.activeIndex, normalized.colors.length - 1))
    );
  };

  useEffect(() => {
    const shared = parsePaletteFromUrl();
    if (shared) {
      const normalized = normalizePalette(shared);
      setPalette(normalized);
      setLocked(createLockState(normalized.colors.length));
      setActiveIndex(0);
    }

    setHistory(parseStoredPalettes(window.localStorage.getItem(STORAGE_HISTORY_KEY)));
    setFavorites(
      parseStoredPalettes(window.localStorage.getItem(STORAGE_FAVORITES_KEY))
    );

    setHasHydrated(true);
    const timer = window.setTimeout(() => setIsReady(true), 120);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!hasHydrated) return;
    window.localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(history));
  }, [history, hasHydrated]);

  useEffect(() => {
    if (!hasHydrated) return;
    window.localStorage.setItem(STORAGE_FAVORITES_KEY, JSON.stringify(favorites));
  }, [favorites, hasHydrated]);

  useEffect(() => {
    if (!hasHydrated || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    params.set("p", paletteToParam(palette));
    params.set("n", palette.name);
    params.set("d", palette.description);
    const newUrl = `${window.location.pathname}?${params.toString()}`;
    window.history.replaceState({}, "", newUrl);
  }, [palette, hasHydrated]);

  useEffect(() => {
    setManualPickerDraft(getPickerColor(safeActiveIndex));
    if (swatchPickerIndex !== null && swatchPickerIndex >= palette.colors.length) {
      setSwatchPickerIndex(null);
    }
  }, [safeActiveIndex, palette.colors, swatchPickerIndex]);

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
  }, [palette.colors, locked, undoStack.length, redoStack.length]);

  const updateColor = (index: number, hex: string) => {
    setPalette((prev) => {
      if (index < 0 || index >= prev.colors.length) return prev;
      const colors = [...prev.colors];
      colors[index] = normalizeHex(hex);
      return { ...prev, colors };
    });
  };

  const commitSingleColor = (index: number, hex: string) => {
    const nextHex = normalizeHex(hex);
    applyPaletteChange(
      {
        ...palette,
        colors: palette.colors.map((color, idx) =>
          idx === index ? nextHex : color
        ),
      },
      { withHistory: true }
    );
  };

  const openSwatchPicker = (index: number) => {
    setSwatchPickerIndex(index);
    setSwatchPickerDraft(getPickerColor(index));
  };

  const applySwatchPicker = () => {
    if (swatchPickerIndex === null) return;
    commitSingleColor(swatchPickerIndex, swatchPickerDraft);
    setSwatchPickerIndex(null);
  };

  const refineColor = (index: number) => {
    const current = palette.colors[index];
    const currentHsv = rgbToHsv(hexToRgb(current));
    const tweak = (value: number, amount: number, min: number, max: number) =>
      Math.min(Math.max(value + (Math.random() * 2 - 1) * amount, min), max);
    const next = {
      h: tweak(currentHsv.h, 14, 0, 360),
      s: tweak(currentHsv.s, 8, 10, 100),
      v: tweak(currentHsv.v, 8, 10, 100),
    };

    applyPaletteChange(
      {
        ...palette,
        colors: palette.colors.map((color, idx) =>
          idx === index ? hsvToHex(next) : color
        ),
      },
      { withHistory: true }
    );
  };

  const moveColor = (from: number, to: number) => {
    if (
      from < 0 ||
      to < 0 ||
      from >= paletteSize ||
      to >= paletteSize ||
      from === to
    ) {
      return;
    }

    const nextColors = [...palette.colors];
    [nextColors[from], nextColors[to]] = [nextColors[to], nextColors[from]];

    const nextLocked = [...locked];
    [nextLocked[from], nextLocked[to]] = [nextLocked[to], nextLocked[from]];

    const remappedActive =
      safeActiveIndex === from
        ? to
        : safeActiveIndex === to
          ? from
          : safeActiveIndex;

    applyPaletteChange(
      { ...palette, colors: nextColors },
      {
        lockState: nextLocked,
        active: remappedActive,
        withHistory: true,
      }
    );
  };

  const shuffleOne = (index: number) => {
    applyPaletteChange(
      {
        ...palette,
        colors: palette.colors.map((color, idx) =>
          idx === index ? randomHex() : color
        ),
      },
      { withHistory: true }
    );
  };

  const handleSliderChange = (key: "h" | "s" | "v", value: number) => {
    const next = { ...hsv, [key]: value };
    updateColor(safeActiveIndex, hsvToHex(next));
  };

  const handleRandomize = () => {
    const randomColors = palette.colors.map((color, index) =>
      locked[index] ? color : randomHex()
    );
    const nextColors = beautyMode
      ? beautifyPaletteColors(randomColors, locked)
      : randomColors;

    applyPaletteChange(
      {
        name: beautyMode ? "Beautiful Harmony" : "Random Bloom",
        description: beautyMode
          ? "Complementary and split-complementary harmony for polished palettes."
          : "A spontaneous mix for quick exploration.",
        colors: nextColors,
      },
      { withHistory: true }
    );
  };

  const handleAddColor = () => {
    if (paletteSize >= MAX_PALETTE_SIZE) return;
    const nextPalette = {
      ...palette,
      colors: [...palette.colors, randomHex()],
    };
    const nextLocked = [...locked, false];

    applyPaletteChange(nextPalette, {
      lockState: nextLocked,
      active: nextPalette.colors.length - 1,
      withHistory: true,
    });
  };

  const handleRemoveColor = () => {
    if (paletteSize <= MIN_PALETTE_SIZE) return;

    const removeIndex = safeActiveIndex;
    const nextColors = palette.colors.filter((_, index) => index !== removeIndex);
    const nextLocked = locked.filter((_, index) => index !== removeIndex);
    const nextActive = Math.min(removeIndex, nextColors.length - 1);

    applyPaletteChange(
      {
        ...palette,
        colors: nextColors,
      },
      {
        lockState: nextLocked,
        active: nextActive,
        withHistory: true,
      }
    );
  };

  const handleGenerate = async () => {
    if (!prompt.trim()) return;

    setIsLoading(true);
    setStatus("Generating palette...");

    try {
      const lockedColors = palette.colors
        .map((color, index) => (locked[index] ? color : null))
        .filter((color): color is string => Boolean(color));

      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt,
          locked: lockedColors,
          colorCount: palette.colors.length,
          beautyMode,
        }),
      });

      if (!response.ok) {
        const errorData = (await response.json().catch(() => null)) as
          | { error?: string; details?: string }
          | null;
        const message =
          errorData?.error ||
          errorData?.details ||
          `Generation failed (${response.status})`;
        throw new Error(message);
      }

      const data = (await response.json()) as Palette;
      const generatedColors = Array.isArray(data.colors)
        ? data.colors.filter(isValidHex).map(normalizeHex)
        : [];

      if (generatedColors.length !== palette.colors.length) {
        throw new Error("Invalid generated colors");
      }

      const nextColors = generatedColors.map((color, index) =>
        locked[index] ? palette.colors[index] : color
      );

      const finalColors = beautyMode
        ? beautifyPaletteColors(nextColors, locked)
        : nextColors;

      applyPaletteChange(
        {
          name: data.name || (beautyMode ? "Beautiful Harmony" : "Generated Palette"),
          description: beautyMode
            ? "Complementary and split-complementary harmony tuned for visual balance."
            : data.description || "An AI-generated palette from your prompt.",
          colors: finalColors,
        },
        {
          lockState: locked,
          active: safeActiveIndex,
          withHistory: true,
        }
      );

      setStatus(beautyMode ? "Beautiful palette ready." : "Palette ready.");
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Something went wrong. Try again.";
      setStatus(message.length > 120 ? "Generation failed. Check terminal logs." : message);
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
      setRedoStack((redo) => [currentSnapshot(), ...redo].slice(0, 30));
      restoreSnapshot(last);
      return rest;
    });
  };

  const handleRedo = () => {
    setRedoStack((prev) => {
      if (prev.length === 0) return prev;
      const [next, ...rest] = prev;
      setUndoStack((undo) => [currentSnapshot(), ...undo].slice(0, 30));
      restoreSnapshot(next);
      return rest;
    });
  };

  const handleToggleFavorite = () => {
    const existing = favorites.find(
      (item) => item.colors.join("|") === palette.colors.join("|")
    );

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

  const isFavorite = favorites.some(
    (item) => item.colors.join("|") === palette.colors.join("|")
  );

  const cssVariables = palette.colors
    .map((color, index) => `  --color-${index + 1}: ${color};`)
    .join("\n");

  const tailwindConfig = `module.exports = {\n  theme: {\n    extend: {\n      colors: {\n        palette: {\n${palette.colors
    .map((color, index) => `          ${index + 1}: \"${color}\",`)
    .join("\n")}\n        }\n      }\n    }\n  }\n}`;

  const previewColor = (index: number) =>
    palette.colors[Math.min(index, palette.colors.length - 1)] ?? "#111111";

  const previewStyles = {
    "--p1": previewColor(0),
    "--p2": previewColor(1),
    "--p3": previewColor(2),
    "--p4": previewColor(3),
    "--p5": previewColor(4),
  } as React.CSSProperties;

  return (
    <main
      className={`min-h-screen px-4 py-8 text-base transition-opacity duration-500 sm:px-6 sm:py-10 md:px-10 lg:px-16 ${
        isReady ? "opacity-100" : "pointer-events-none opacity-0"
      }`}
    >
      <section className="mx-auto flex w-full max-w-7xl flex-col gap-8 md:gap-10">
        <header className="animate-float-in flex flex-col gap-5 rounded-3xl bg-white p-6 shadow-glow md:p-10">
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div className="flex flex-col gap-3">
              <span className="text-xs uppercase tracking-[0.3em] text-neutral-700">
                Palette Muse Studio
              </span>
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-neutral-900 text-white shadow-glow">
                  <svg
                    viewBox="0 0 64 64"
                    className="h-7 w-7"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path d="M32 10c-12.2 0-22 8.4-22 18.8 0 6.6 4 12.6 10.4 15.8 1.3.7 2.2 2 2.2 3.5V54a4 4 0 0 0 4 4h3.8c2.2 0 4-1.8 4-4v-3.2c0-1.6.8-3.1 2.1-3.9C44.5 43.3 54 36.6 54 28.8 54 18.4 44.2 10 32 10Z" />
                    <circle cx="22" cy="28" r="3" />
                    <circle cx="32" cy="24" r="3" />
                    <circle cx="42" cy="28" r="3" />
                  </svg>
                </div>
                <h1 className="font-display text-2xl font-semibold text-neutral-900 sm:text-3xl md:text-4xl">
                  AI Color Palette Generator
                </h1>
              </div>
              <p className="max-w-2xl text-neutral-700">
                Generate cohesive palettes with Groq, fine-tune each swatch by hand, and export for design systems.
              </p>
            </div>
            <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-center">
              <button
                onClick={handleToggleFavorite}
                className="w-full rounded-full border border-neutral-400 bg-neutral-100 px-4 py-2 text-xs uppercase tracking-wide text-neutral-900 transition-all duration-200 hover:-translate-y-0.5 hover:bg-neutral-900 hover:text-white sm:w-auto"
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

          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
              <input
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== "Enter") return;
                  event.preventDefault();
                  handleGenerate();
                }}
                placeholder="Describe a mood or style"
                className="w-full rounded-2xl border border-neutral-200 bg-white/80 px-5 py-3.5 text-base focus:border-neutral-800 focus:outline-none lg:flex-1"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={handleGenerate}
                  disabled={isLoading}
                  className="rounded-2xl bg-neutral-900 px-5 py-3 text-[11px] uppercase tracking-[0.14em] text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-neutral-700 disabled:cursor-not-allowed"
                >
                  {isLoading ? "Generating" : "Generate"}
                </button>
                <button
                  onClick={() => setBeautyMode((prev) => !prev)}
                  className={`rounded-2xl border px-5 py-3 text-[11px] uppercase tracking-[0.14em] transition-all duration-200 hover:-translate-y-0.5 ${
                    beautyMode
                      ? "border-neutral-900 bg-neutral-900 text-white"
                      : "border-neutral-400 bg-neutral-100 text-neutral-900 hover:border-neutral-900"
                  }`}
                >
                  Beautiful {beautyMode ? "On" : "Off"}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2">
                <button
                  onClick={handleUndo}
                  disabled={undoStack.length === 0}
                  className="flex h-10 w-10 items-center justify-center rounded-2xl border border-neutral-400 bg-neutral-100 text-neutral-900 transition-all duration-200 hover:-translate-y-0.5 hover:border-neutral-900 disabled:cursor-not-allowed disabled:opacity-50"
                  aria-label="Undo"
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="h-4 w-4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path d="M3 7h7a7 7 0 1 1 0 14h-3" />
                    <path d="M3 7l4 4" />
                    <path d="M3 7l4-4" />
                  </svg>
                </button>
                <button
                  onClick={handleRedo}
                  disabled={redoStack.length === 0}
                  className="flex h-10 w-10 items-center justify-center rounded-2xl border border-neutral-400 bg-neutral-100 text-neutral-900 transition-all duration-200 hover:-translate-y-0.5 hover:border-neutral-900 disabled:cursor-not-allowed disabled:opacity-50"
                  aria-label="Redo"
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="h-4 w-4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path d="M21 7h-7a7 7 0 1 0 0 14h3" />
                    <path d="M21 7l-4 4" />
                    <path d="M21 7l-4-4" />
                  </svg>
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 rounded-2xl border border-neutral-300 bg-white px-3 py-1.5">
                <button
                  onClick={handleRemoveColor}
                  disabled={paletteSize <= MIN_PALETTE_SIZE}
                  className="flex h-7 w-7 items-center justify-center rounded-full border border-neutral-300 text-sm text-neutral-700 disabled:cursor-not-allowed disabled:opacity-40"
                  aria-label="Remove color"
                >
                  -
                </button>
                <span className="min-w-24 text-center text-[11px] uppercase tracking-[0.14em] text-neutral-700">
                  {paletteSize} Colors
                </span>
                <button
                  onClick={handleAddColor}
                  disabled={paletteSize >= MAX_PALETTE_SIZE}
                  className="flex h-7 w-7 items-center justify-center rounded-full border border-neutral-300 text-sm text-neutral-700 disabled:cursor-not-allowed disabled:opacity-40"
                  aria-label="Add color"
                >
                  +
                </button>
              </div>

              <button
                onClick={handleRandomize}
                className="rounded-2xl border border-neutral-400 bg-neutral-100 px-5 py-3 text-[11px] uppercase tracking-[0.14em] text-neutral-900 transition-all duration-200 hover:-translate-y-0.5 hover:border-neutral-900"
              >
                Randomize
              </button>
            </div>
          </div>

          <p className="text-[11px] uppercase tracking-[0.2em] text-neutral-700">
            Palette size range: {MIN_PALETTE_SIZE} to {MAX_PALETTE_SIZE} colors.
          </p>
          <p className="text-[11px] uppercase tracking-[0.2em] text-neutral-700">
            Beautiful Mode favors complementary, high-harmony palettes.
          </p>

          {status && (
            <p className="animate-soft-pulse text-xs uppercase tracking-[0.2em] text-neutral-800">
              {status}
            </p>
          )}
        </header>

        <section className="grid gap-6 lg:grid-cols-[2.6fr,0.9fr]">
          <div className="flex flex-col gap-6">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {palette.colors.map((color, index) => (
                <div
                  key={`${index}-${color}`}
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
                  className={`group flex flex-col gap-3 rounded-2xl border bg-white p-4 shadow-glow transition-all duration-300 hover:-translate-y-1 ${
                    activeIndex === index ? "ring-2 ring-neutral-900" : ""
                  } ${
                    overIndex === index ? "border-neutral-900" : "border-neutral-200"
                  } ${locked[index] ? "shadow-[inset_0_0_0_2px_rgba(17,17,17,0.12)]" : ""}`}
                >
                  <div className="flex items-center justify-between">
                    <button
                      draggable
                      onDragStart={() => setDragIndex(index)}
                      onDragEnd={() => {
                        setDragIndex(null);
                        setOverIndex(null);
                      }}
                      className="flex items-center gap-2 rounded-full border border-neutral-400 bg-neutral-100 px-3 py-1 text-[11px] uppercase tracking-[0.2em] text-neutral-900 hover:border-neutral-900"
                      aria-label="Drag handle to reorder swatch"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        className="h-3.5 w-3.5"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <circle cx="8" cy="7" r="1" />
                        <circle cx="8" cy="12" r="1" />
                        <circle cx="8" cy="17" r="1" />
                        <circle cx="16" cy="7" r="1" />
                        <circle cx="16" cy="12" r="1" />
                        <circle cx="16" cy="17" r="1" />
                      </svg>
                      Drag
                    </button>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => moveColor(index, index - 1)}
                        disabled={index === 0}
                        className="flex h-7 w-7 items-center justify-center rounded-full border border-neutral-400 bg-neutral-100 text-xs text-neutral-900 transition-colors hover:bg-neutral-200 disabled:opacity-40"
                        aria-label="Move left"
                      >
                        <svg
                          viewBox="0 0 24 24"
                          className="h-3.5 w-3.5"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                        >
                          <path d="M15 18l-6-6 6-6" />
                        </svg>
                      </button>
                      <button
                        onClick={() => moveColor(index, index + 1)}
                        disabled={index === paletteSize - 1}
                        className="flex h-7 w-7 items-center justify-center rounded-full border border-neutral-400 bg-neutral-100 text-xs text-neutral-900 transition-colors hover:bg-neutral-200 disabled:opacity-40"
                        aria-label="Move right"
                      >
                        <svg
                          viewBox="0 0 24 24"
                          className="h-3.5 w-3.5"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                        >
                          <path d="M9 18l6-6-6-6" />
                        </svg>
                      </button>
                    </div>
                  </div>

                  <button
                    onClick={() => setActiveIndex(index)}
                    className="relative h-52 w-full rounded-xl transition-transform duration-300 group-hover:scale-[1.01]"
                    style={{ background: color }}
                  >
                    <span
                      className={`absolute left-3 top-3 rounded-full px-3 py-1 text-[10px] uppercase tracking-[0.2em] ${
                        locked[index]
                          ? "bg-neutral-900 text-white"
                          : "bg-white/95 text-neutral-900"
                      }`}
                    >
                      {locked[index] ? "Locked" : "Unlocked"}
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
                          commitSingleColor(index, value);
                        } else {
                          shuffleOne(index);
                        }
                      }}
                      onKeyDown={(event) => {
                        if (event.key !== "Enter") return;
                        event.currentTarget.blur();
                      }}
                      className="w-full rounded-md border border-neutral-300 bg-white px-2 py-1 text-[11px] uppercase tracking-[0.2em] text-neutral-900"
                    />
                    <button
                      onClick={() => openSwatchPicker(index)}
                      className="rounded-full border border-neutral-400 bg-neutral-100 px-2 py-1 text-[11px] uppercase tracking-[0.2em] text-neutral-900 hover:border-neutral-900"
                      aria-label="Open color picker"
                    >
                      Pick
                    </button>
                    <button
                      onClick={() => handleCopy(color, "Hex copied")}
                      className="text-neutral-700 transition-colors duration-200 hover:text-neutral-900"
                      aria-label="Copy hex"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        className="h-4 w-4"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <rect x="9" y="9" width="11" height="11" rx="2" />
                        <rect x="4" y="4" width="11" height="11" rx="2" />
                      </svg>
                    </button>
                  </div>

                  {swatchPickerIndex === index && (
                    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-neutral-300 bg-neutral-100 p-2">
                      <input
                        type="color"
                        value={swatchPickerDraft}
                        onChange={(event) =>
                          setSwatchPickerDraft(normalizeHex(event.target.value))
                        }
                        className="h-9 w-14 cursor-pointer rounded-md border border-neutral-300 bg-white"
                        aria-label={`Color picker for swatch ${index + 1}`}
                      />
                      <span className="text-[11px] uppercase tracking-[0.2em] text-neutral-800">
                        {swatchPickerDraft}
                      </span>
                      <button
                        onClick={applySwatchPicker}
                        className="rounded-full bg-neutral-900 px-3 py-1 text-[10px] uppercase tracking-[0.2em] text-white"
                      >
                        OK
                      </button>
                      <button
                        onClick={() => setSwatchPickerIndex(null)}
                        className="rounded-full border border-neutral-400 bg-white px-3 py-1 text-[11px] uppercase tracking-[0.2em] text-neutral-900"
                      >
                        Cancel
                      </button>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-3">
                    <button
                      onClick={() =>
                        setLocked((prev) =>
                          prev.map((value, idx) => (idx === index ? !value : value))
                        )
                      }
                      className={`rounded-full border px-3 py-1 text-[11px] uppercase tracking-wide transition-all duration-200 hover:-translate-y-0.5 ${
                        locked[index]
                          ? "border-neutral-900 bg-neutral-900 text-white"
                          : "border-neutral-400 bg-neutral-100 text-neutral-900 hover:border-neutral-900 hover:bg-neutral-200"
                      }`}
                      aria-label={locked[index] ? "Unlock color" : "Lock color"}
                    >
                      {locked[index] ? "Unlock" : "Lock"}
                    </button>
                    <button
                      onClick={() => shuffleOne(index)}
                      className="rounded-full border border-neutral-400 bg-neutral-100 px-3 py-1 text-[11px] uppercase tracking-wide text-neutral-900 transition-all duration-200 hover:-translate-y-0.5 hover:border-neutral-900 hover:bg-neutral-200"
                    >
                      Shuffle
                    </button>
                    <button
                      onClick={() => refineColor(index)}
                      className="rounded-full border border-neutral-400 bg-neutral-100 px-3 py-1 text-[11px] uppercase tracking-wide text-neutral-900 transition-all duration-200 hover:-translate-y-0.5 hover:border-neutral-900 hover:bg-neutral-200"
                    >
                      Refine
                    </button>
                  </div>
                  <span className="text-[11px] uppercase tracking-[0.2em] text-neutral-600">
                    Drag handle to reorder
                  </span>
                </div>
              ))}
            </div>

            <div className="animate-float-in rounded-3xl bg-white p-6 shadow-glow md:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-semibold text-neutral-900">
                    Manual Tweaking
                  </h2>
                  <p className="text-sm text-neutral-700">
                    Adjust hue, saturation, and brightness for the selected swatch.
                  </p>
                </div>
                <span className="rounded-full border border-neutral-300 bg-neutral-100 px-3 py-1 text-xs uppercase tracking-wide text-neutral-800">
                  Swatch {safeActiveIndex + 1}
                </span>
              </div>

              <div className="mt-4 flex items-center gap-3 rounded-2xl border border-neutral-300 bg-neutral-100 p-3">
                <label className="text-[11px] uppercase tracking-[0.2em] text-neutral-700">
                  Picker
                </label>
                <input
                  type="color"
                  value={manualPickerDraft}
                  onChange={(event) =>
                    setManualPickerDraft(normalizeHex(event.target.value))
                  }
                  className="h-9 w-12 cursor-pointer rounded-md border border-neutral-300"
                  aria-label="Selected color picker"
                />
                <span className="text-sm text-neutral-700">
                  {manualPickerDraft}
                </span>
                <button
                  onClick={() => commitSingleColor(safeActiveIndex, manualPickerDraft)}
                  className="rounded-full bg-neutral-900 px-3 py-1 text-[10px] uppercase tracking-[0.2em] text-white"
                >
                  OK
                </button>
                <button
                  onClick={() => setManualPickerDraft(getPickerColor(safeActiveIndex))}
                  className="rounded-full border border-neutral-400 bg-white px-3 py-1 text-[11px] uppercase tracking-[0.2em] text-neutral-900"
                >
                  Cancel
                </button>
              </div>

              <div className="mt-6 grid gap-4">
                {([
                  { key: "h", label: "Hue", max: 360, value: hsv.h },
                  { key: "s", label: "Saturation", max: 100, value: hsv.s },
                  { key: "v", label: "Brightness", max: 100, value: hsv.v },
                ] as const).map((control) => (
                  <label
                    key={control.key}
                    className="flex flex-col gap-2 text-xs uppercase tracking-[0.2em] text-neutral-700"
                  >
                    <span>
                      {control.label}{" "}
                      <span className="text-neutral-900">
                        {Math.round(control.value)}
                      </span>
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

            <div className="animate-float-in rounded-3xl bg-white p-6 shadow-glow md:p-8">
              <h2 className="font-display text-lg font-semibold text-neutral-900">Preview</h2>
              <p className="text-sm text-neutral-700">
                Test the palette in a richer UI scene before export.
              </p>
              <div
                className="mt-6 overflow-hidden rounded-2xl border border-neutral-200"
                style={previewStyles}
              >
                <div className="grid gap-0 lg:grid-cols-[1.2fr,0.8fr]">
                  <div
                    className="p-5 sm:p-6"
                    style={{
                      background:
                        "linear-gradient(140deg, var(--p5) 0%, var(--p3) 45%, var(--p2) 100%)",
                    }}
                  >
                    <p className="text-xs uppercase tracking-[0.25em] text-white/80">
                      Product Landing
                    </p>
                    <h3 className="mt-2 font-display text-2xl font-semibold text-white">
                      Build color-forward interfaces quickly
                    </h3>
                    <p className="mt-3 max-w-md text-sm text-white/90">
                      This sample blends accent, neutral, and surface tones to stress-test contrast and hierarchy.
                    </p>
                    <div className="mt-5 flex flex-wrap gap-3">
                      <button
                        className="rounded-full px-4 py-2 text-xs uppercase tracking-[0.2em] text-white"
                        style={{ background: "var(--p1)" }}
                      >
                        Primary
                      </button>
                      <button
                        className="rounded-full border px-4 py-2 text-xs uppercase tracking-[0.2em] text-white"
                        style={{ borderColor: "rgba(255,255,255,0.7)" }}
                      >
                        Secondary
                      </button>
                    </div>
                  </div>

                  <div className="grid gap-3 bg-white p-5 sm:p-6">
                    {["Traffic", "Engagement", "Conversion"].map((metric, index) => (
                      <div
                        key={metric}
                        className="rounded-xl border border-neutral-200 bg-white p-3"
                      >
                        <p className="text-xs uppercase tracking-[0.2em] text-neutral-700">
                          {metric}
                        </p>
                        <p className="mt-1 text-lg font-semibold text-neutral-900">
                          {index === 0 ? "+18%" : index === 1 ? "72.4" : "4.6%"}
                        </p>
                        <div className="mt-3 h-2 overflow-hidden rounded-full bg-neutral-100">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: index === 0 ? "72%" : index === 1 ? "58%" : "46%",
                              background:
                                index === 0
                                  ? "var(--p2)"
                                  : index === 1
                                    ? "var(--p3)"
                                    : "var(--p4)",
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid gap-3 border-t border-neutral-200 bg-white p-4 sm:grid-cols-2 xl:grid-cols-3">
                  {palette.colors.map((color, index) => (
                    <div
                      key={`${color}-preview-chip-${index}`}
                      className="flex items-center gap-3 rounded-xl border border-neutral-200 bg-neutral-50 p-3"
                    >
                      <span
                        className="h-8 w-8 rounded-full border border-white shadow-sm"
                        style={{ background: color }}
                      />
                      <div>
                        <p className="text-[11px] uppercase tracking-[0.2em] text-neutral-700">
                          Color {index + 1}
                        </p>
                        <p className="text-sm text-neutral-900">{color}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <aside className="flex flex-col gap-6">
            <div className="animate-float-in rounded-3xl bg-white p-6 shadow-glow md:p-7">
              <h2 className="font-display text-lg font-semibold text-neutral-900">Palette</h2>
              <p className="text-sm text-neutral-700">{palette.description}</p>

              <div className="mt-4 grid gap-3">
                {palette.colors.map((color, index) => (
                  <div key={`${color}-bar-${index}`} className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span className="h-6 w-6 rounded-full" style={{ background: color }} />
                      <span className="text-xs uppercase tracking-[0.2em] text-neutral-800">
                        {color}
                      </span>
                    </div>
                    <button
                      onClick={() => handleCopy(color, "Hex copied")}
                      className="text-neutral-700 transition-colors duration-200 hover:text-neutral-900"
                      aria-label="Copy hex"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        className="h-4 w-4"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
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
                  className="rounded-2xl border border-neutral-400 bg-neutral-100 px-4 py-3 text-xs uppercase tracking-[0.2em] text-neutral-900 transition-all duration-200 hover:-translate-y-0.5 hover:border-neutral-900 hover:bg-neutral-200"
                >
                  Copy CSS Variables
                </button>
                <button
                  onClick={() => handleCopy(tailwindConfig, "Tailwind config copied")}
                  className="rounded-2xl border border-neutral-400 bg-neutral-100 px-4 py-3 text-xs uppercase tracking-[0.2em] text-neutral-900 transition-all duration-200 hover:-translate-y-0.5 hover:border-neutral-900 hover:bg-neutral-200"
                >
                  Copy Tailwind Config
                </button>
                <button
                  onClick={() => handleCopy(window.location.href, "Share link copied")}
                  className="rounded-2xl bg-neutral-900 px-4 py-3 text-xs uppercase tracking-[0.2em] text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-neutral-700"
                >
                  Copy Share Link
                </button>
              </div>
            </div>

            <div className="animate-float-in rounded-3xl bg-white p-6 shadow-glow md:p-7">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold text-neutral-900">History</h2>
                <span className="text-xs uppercase tracking-[0.2em] text-neutral-800">
                  Last {HISTORY_LIMIT}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-neutral-700">
                Saved in this browser using local storage.
              </p>
              <div className="mt-4 grid gap-3">
                {history.length === 0 && (
                  <p className="text-sm text-neutral-600">
                    Generate a palette to start tracking history.
                  </p>
                )}
                {history.map((item) => (
                  <button
                    key={item.id}
                    onClick={() =>
                      applyPaletteChange(normalizePalette(item), {
                        lockState: createLockState(item.colors.length),
                        active: 0,
                        withHistory: false,
                      })
                    }
                    className="flex items-center justify-between gap-3 rounded-2xl border border-neutral-200 bg-white p-3 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-neutral-900"
                  >
                    <div>
                      <p className="text-xs uppercase tracking-[0.2em] text-neutral-800">
                        {item.name}
                      </p>
                      <div className="mt-2 flex items-center gap-2">
                        {item.colors.map((entryColor) => (
                          <span
                            key={`${item.id}-${entryColor}`}
                            className="h-4 w-4 rounded-full"
                            style={{ background: entryColor }}
                          />
                        ))}
                      </div>
                    </div>
                    <span className="text-[11px] uppercase tracking-[0.2em] text-neutral-700">
                      {new Date(item.createdAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="animate-float-in rounded-3xl bg-white p-6 shadow-glow md:p-7">
              <h2 className="font-display text-lg font-semibold text-neutral-900">Favorites</h2>
              <p className="mt-1 text-[11px] text-neutral-700">
                Favorites are saved locally on this device.
              </p>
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
                      onClick={() =>
                        applyPaletteChange(normalizePalette(item), {
                          lockState: createLockState(item.colors.length),
                          active: 0,
                          withHistory: false,
                        })
                      }
                      className="flex flex-1 items-center gap-2"
                    >
                      {item.colors.map((entryColor) => (
                        <span
                          key={`${item.id}-fav-${entryColor}`}
                          className="h-4 w-4 rounded-full"
                          style={{ background: entryColor }}
                        />
                      ))}
                    </button>
                    <button
                      onClick={() =>
                        setFavorites((prev) => prev.filter((fav) => fav.id !== item.id))
                      }
                      className="text-[11px] uppercase tracking-[0.2em] text-neutral-700 hover:text-neutral-900"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </aside>
        </section>

        <footer className="animate-float-in font-footer flex flex-col items-start justify-between gap-3 rounded-3xl bg-white px-6 py-5 shadow-glow sm:flex-row sm:items-center md:px-8 md:py-6">
          <p className="text-sm tracking-[0.04em] text-neutral-600">
            Copyright {year} Jeremy Boulerice. All rights reserved.
          </p>
          <a
            href="https://x.com/jeremyboulerice"
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-2 text-sm tracking-[0.04em] text-neutral-700 transition hover:text-neutral-900"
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
