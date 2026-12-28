/**
 * 狗的圖怎麼切：三種輪廓（垂耳、立耳、柯基），每個品種再換尾巴的顏色。
 * 三種輪廓是同一張稿上下移幾列，所以座標用立耳的，垂耳往上一列、柯基往下兩列。
 */
import { spans, type Span } from "./raster";
import type { HeadDef, RigDef, TailDef } from "./rig";

type Shape = "floppy" | "prick" | "corgi";

const down = (list: Span[], dy: number): Span[] => list.map(([y, a, b]) => [y + dy, a, b]);

interface Coat {
  stripe: string;
  shade: string;
  /** 背的顏色（沒寫 = s） */
  back?: string;
}
const TAIL_N = 14;
const PLAIN: Coat = { stripe: "w".repeat(TAIL_N), shade: "s" };

function tail(coat: Coat, at: [number, number], rest: TailDef["rest"], n = TAIL_N, r: TailDef["r"] = [1.9, 2.9, 1]): TailDef {
  return {
    at,
    rest,
    r,
    stripe: coat.stripe.slice(0, n),
    shade: { c: coat.shade, from: 0.12, to: 0.72, side: -1.3, r: 1.5 },
  };
}

function dogRig(shape: Shape, coat: Coat = PLAIN): RigDef {
  const floppy = shape === "floppy";
  const dy = floppy ? -1 : shape === "corgi" ? 2 : 0;
  const ground = floppy ? 31 : 32;
  const sideHead: HeadDef = floppy
    ? {
        pose: "walk-a",
        mask: spans([2, 12, 20, 46], [13, 14, 21, 46], [15, 16, 22, 46], [17, 17, 23, 46], [18, 18, 25, 46], [19, 19, 27, 46], [20, 20, 33, 46]),
        pivot: [27, 19],
        eyes: [{ x: 32, y: 13, w: 3, h: 3, from: "r", shut: [31, 14, 4] }],
        mouth: [36, 18],
        ears: [
          { x0: 20, x1: 27, y0: 6, y1: 16, hang: true },
          { x0: 38, x1: 44, y0: 5, y1: 12, hang: true },
        ],
      }
    : {
        pose: "walk-a",
        mask: down(spans([1, 11, 22, 46], [12, 14, 21, 46], [15, 15, 22, 46], [16, 16, 24, 46], [17, 18, 25, 46], [19, 19, 26, 46], [20, 20, 28, 46], [21, 21, 33, 46]), dy),
        pivot: [27, 20 + dy],
        jaw: [17 + dy, 99],
        eyes: [{ x: 32, y: 14 + dy, w: 3, h: 3, from: "r", shut: [31, 15 + dy, 4] }],
        mouth: [36, 19 + dy],
        ears: [
          { x0: 23, x1: 31, y0: 1 + dy, y1: 7 + dy },
          { x0: 35, x1: 40, y0: 1 + dy, y1: 7 + dy },
        ],
      };
  const sitDy = floppy ? -1 : shape === "corgi" ? 2 : 0;
  const legDy = floppy ? -1 : 0;
  const eatDy = floppy ? -1 : shape === "corgi" ? 2 : 0;
  return {
    fur: { back: coat.back ?? "s", belly: "w", paw: "w" },
    side: {
      body: floppy
        ? spans([14, 14, 12, 19], [15, 15, 11, 21], [16, 16, 11, 21], [17, 17, 11, 22], [18, 18, 10, 24], [19, 19, 10, 26], [20, 20, 10, 28], [21, 24, 10, 33])
        : down(spans([15, 15, 13, 19], [16, 16, 12, 23], [17, 18, 11, 24], [19, 19, 10, 24], [20, 20, 10, 26], [21, 21, 10, 28], [22, shape === "corgi" ? 24 : 25, 10, 33]), dy),
      neck: floppy ? spans([12, 14, 22, 30], [15, 20, 21, 33]) : down(spans([13, 15, 22, 31], [16, 21, 23, 33]), dy),
      neckFrom: "l",
      hip: [13, ground - (shape === "corgi" ? 6 : 8)],
      shoulder: [29, ground - (shape === "corgi" ? 6 : 8)],
      footH: 12,
      footF: 29,
      farDx: 3,
      ground,
      legR: [3.7, 2.4],
      near: "w",
      far: "g",
      paw: 2,
      headApart: true,
      tail: tail(coat, [10, 19 + dy], [168, 150, 0]),
    },
    sideHead,
    sit: {
      pose: "sit",
      head: floppy
        ? {
            pose: "sit",
            mask: spans([0, 14, 11, 42], [15, 15, 18, 36], [16, 16, 21, 33]),
            pivot: [26, 16],
            faceTop: 5,
            eyes: [
              { x: 24, y: 9, w: 2, h: 3, from: "r", shut: [23, 10, 4] },
              { x: 32, y: 9, w: 2, h: 3, from: "l", shut: [31, 10, 4] },
            ],
            mouth: [29, 15],
            ears: [
              { x0: 12, x1: 19, y0: 4, y1: 14, hang: true },
              { x0: 35, x1: 40, y0: 4, y1: 11, hang: true },
            ],
          }
        : {
            pose: "sit",
            mask: down(spans([0, 15, 16, 42], [16, 16, 18, 36], [17, 17, 21, 33]), sitDy),
            pivot: [26, 17 + sitDy],
            faceTop: 8 + sitDy,
            eyes: [
              { x: 24, y: 10 + sitDy, w: 2, h: 3, from: "r", shut: [23, 11 + sitDy, 4] },
              { x: 32, y: 10 + sitDy, w: 2, h: 3, from: "l", shut: [31, 11 + sitDy, 4] },
            ],
            mouth: [29, 16 + sitDy],
            ears: [
              { x0: 18, x1: 24, y0: sitDy, y1: 5 + sitDy },
              { x0: 31, x1: 37, y0: sitDy, y1: 5 + sitDy },
            ],
          },
      tailMask: down(spans([18, 28, 0, 13], [29, 30, 0, 13]), sitDy === 2 ? 2 : legDy),
      neck: down(spans([13, 17, 23, 31]), sitDy),
      tail: tail(coat, [14, 30 + legDy], [152, 85, 0], 12, [1.4, 2.4, 1.3]),
      rise: { y: 24 + legDy, x0: 0, x1: 46 },
      legs: {
        l: down(spans([28, 32, 24, 28]), legDy),
        r: down(spans([26, 32, 30, 34]), legDy),
        back: "",
        shoulder: [30, 26 + legDy],
        paw: "w",
        hip: [18, 28 + legDy],
        foot: down(spans([32, 32, 15, 22]), legDy),
      },
    },
    lie: {
      pose: "sleep",
      rise: floppy ? { y: 22, x0: 1, x1: 19 } : { y: 22 + (shape === "corgi" ? 0 : 0), x0: 3, x1: 27 },
      ears: floppy ? [] : [{ x0: 28, x1: 34, y0: 11, y1: 15 }],
    },
    eat: {
      pose: "eat",
      head: floppy
        ? {
            pose: "eat",
            mask: spans([8, 9, 22, 46], [10, 10, 22, 46], [11, 11, 21, 46], [12, 12, 20, 46], [13, 14, 19, 46], [15, 18, 18, 46], [19, 20, 19, 46], [21, 22, 20, 46], [23, 23, 21, 46], [24, 25, 24, 46], [26, 26, 26, 46], [27, 27, 28, 46], [28, 28, 30, 46]),
            pivot: [26, 20],
            eyes: [],
            mouth: [31, 26],
            ears: [
              { x0: 19, x1: 25, y0: 11, y1: 23, hang: true },
              { x0: 40, x1: 43, y0: 12, y1: 22, hang: true },
            ],
          }
        : {
            pose: "eat",
            mask: down(spans([7, 24, 22, 46], [25, 26, 24, 46], [27, 27, 26, 46], [28, 28, 28, 46]), eatDy),
            pivot: [26, 20 + eatDy],
            jaw: [25 + eatDy, 99],
            eyes: [],
            mouth: [31, 27 + eatDy],
            ears: [
              { x0: 22, x1: 29, y0: 7 + eatDy, y1: 11 + eatDy },
              { x0: 35, x1: 40, y0: 8 + eatDy, y1: 12 + eatDy },
            ],
          },
      headApart: true,
      tailMask: down(spans([4, 14, 0, 10], [15, 15, 0, 9], [16, 16, 0, 7], [17, 17, 0, 5]), eatDy),
      neck: down(spans([13, 27, 19, 30]), eatDy),
      neckFrom: "l",
      tail: tail(coat, [8, 17 + eatDy], [168, 150, 0], 14),
      rise: { y: 21 + eatDy, x0: 0, x1: 21 },
    },
  };
}

/** 每種花色用哪一套（沒寫的都是垂耳、白尾巴） */
export const DOG_RIGS: Record<string, RigDef> = {
  husky: dogRig("prick"),
  redShiba: dogRig("prick"),
  blackShiba: dogRig("prick"),
  corgi: dogRig("corgi"),
  beagle: dogRig("floppy", { stripe: "bbbbttwwwwwwww", shade: "b", back: "t" }),
  pug: dogRig("floppy", { stripe: "w".repeat(TAIL_N), shade: "d", back: "d" }),
};
export const DOG_RIG = dogRig("floppy");
