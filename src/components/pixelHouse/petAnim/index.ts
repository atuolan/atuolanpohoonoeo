/** 哪一隻用哪一套骨架（種類＋花色），做好的留著重複用 */
import { FERRET_RUN, walkerArt } from "../petArt";
import { CAT_RIG } from "./cat";
import type { Traits } from "./clips";
import { DOG_RIG, DOG_RIGS } from "./dog";
import { FERRET_RIG } from "./ferret";
import { makeRig, type Rig } from "./rig";

export type RiggedSpecies = "cat" | "dog" | "ferret";

const cache = new Map<string, Rig>();

export function rigOf(species: RiggedSpecies, color: string): Rig {
  // 貓、雪貂的圖每種花色都一樣；狗照品種
  const key = species === "dog" && DOG_RIGS[color] ? `dog:${color}` : species;
  let rig = cache.get(key);
  if (!rig) {
    const def = species === "cat" ? CAT_RIG : species === "ferret" ? FERRET_RIG : (DOG_RIGS[color] ?? DOG_RIG);
    rig = makeRig(walkerArt(species, color).art, def, species === "ferret" ? FERRET_RUN : []);
    cache.set(key, rig);
  }
  return rig;
}

/** 立耳的狗（其他是垂耳） */
const PRICK = new Set(["husky", "redShiba", "blackShiba", "corgi"]);

export function traitsOf(species: RiggedSpecies, color: string): Traits {
  if (species === "cat") return { kind: "cat", drop: 6, floppy: false, stride: 5 };
  if (species === "ferret") return { kind: "ferret", drop: 7, floppy: false, stride: 4 };
  if (color === "corgi") return { kind: "dog", drop: 6, floppy: false, stride: 4 };
  return { kind: "dog", drop: 7, floppy: !PRICK.has(color), stride: 5 };
}

/** 畫面上每一種字母的顏色：花色的調色盤，加上所有動物共用的（大寫：嘴巴裡面、舌頭、球） */
export const SHARED_INK: Record<string, string> = { M: "#7A2E3A", T: "#F08A94", W: "#FFFFFF", R: "#E8627A", B: "#4F8DB8", Y: "#F2C24E" };

/** 字母 → 畫布上的一格（ABGR，一次寫一格），查表用 */
export function inkTable(palette: Record<string, string>): Uint32Array {
  const lut = new Uint32Array(256);
  for (const [k, hex] of Object.entries({ ...SHARED_INK, ...palette })) {
    const n = parseInt(hex.slice(1), 16);
    lut[k.charCodeAt(0)] = (0xff000000 | ((n & 0xff) << 16) | (n & 0xff00) | (n >> 16)) >>> 0;
  }
  return lut;
}
