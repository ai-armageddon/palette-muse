export type RGB = { r: number; g: number; b: number };
export type HSV = { h: number; s: number; v: number };

export const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

export const normalizeHex = (hex: string) => {
  let clean = hex.trim().replace("#", "");
  if (clean.length === 3) {
    clean = clean
      .split("")
      .map((c) => c + c)
      .join("");
  }
  return `#${clean.toUpperCase()}`;
};

export const isValidHex = (hex: string) =>
  /^#?([0-9A-Fa-f]{6}|[0-9A-Fa-f]{3})$/.test(hex.trim());

export const hexToRgb = (hex: string): RGB => {
  const clean = normalizeHex(hex).replace("#", "");
  const value = parseInt(clean, 16);
  return {
    r: (value >> 16) & 255,
    g: (value >> 8) & 255,
    b: value & 255,
  };
};

export const rgbToHex = ({ r, g, b }: RGB) =>
  `#${[r, g, b]
    .map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, "0"))
    .join("")}`.toUpperCase();

export const rgbToHsv = ({ r, g, b }: RGB): HSV => {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;

  let h = 0;
  if (delta !== 0) {
    if (max === rn) {
      h = ((gn - bn) / delta) % 6;
    } else if (max === gn) {
      h = (bn - rn) / delta + 2;
    } else {
      h = (rn - gn) / delta + 4;
    }
    h *= 60;
    if (h < 0) h += 360;
  }

  const s = max === 0 ? 0 : delta / max;
  const v = max;

  return { h, s: s * 100, v: v * 100 };
};

export const hsvToRgb = ({ h, s, v }: HSV): RGB => {
  const sat = clamp(s, 0, 100) / 100;
  const val = clamp(v, 0, 100) / 100;
  const c = val * sat;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = val - c;

  let rn = 0;
  let gn = 0;
  let bn = 0;

  if (h >= 0 && h < 60) {
    rn = c;
    gn = x;
    bn = 0;
  } else if (h >= 60 && h < 120) {
    rn = x;
    gn = c;
    bn = 0;
  } else if (h >= 120 && h < 180) {
    rn = 0;
    gn = c;
    bn = x;
  } else if (h >= 180 && h < 240) {
    rn = 0;
    gn = x;
    bn = c;
  } else if (h >= 240 && h < 300) {
    rn = x;
    gn = 0;
    bn = c;
  } else {
    rn = c;
    gn = 0;
    bn = x;
  }

  return {
    r: (rn + m) * 255,
    g: (gn + m) * 255,
    b: (bn + m) * 255,
  };
};

export const hsvToHex = (hsv: HSV) => rgbToHex(hsvToRgb(hsv));

export const randomHex = () => {
  const hsv = {
    h: Math.random() * 360,
    s: 40 + Math.random() * 55,
    v: 45 + Math.random() * 50,
  };
  return hsvToHex(hsv);
};
