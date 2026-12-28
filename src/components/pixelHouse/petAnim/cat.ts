/** 貓的圖怎麼切（houseCat.ts 的 CAT_ART，43×35） */
import { spans } from "./raster";
import type { RigDef, TailDef } from "./rig";

const TAIL: Pick<TailDef, "stripe" | "r"> = { stripe: "ttuttuttutyyyyy", r: [1.7, 2.1, 2.5] };

export const CAT_RIG: RigDef = {
  fur: { back: "b", belly: "w", paw: "f" },
  side: {
    body: spans([17, 17, 11, 19], [18, 18, 11, 20], [19, 19, 11, 22], [20, 20, 10, 23], [21, 21, 10, 24], [22, 23, 10, 28], [24, 24, 9, 31], [25, 26, 9, 31], [27, 27, 8, 31]),
    neck: spans([13, 14, 22, 29], [15, 18, 21, 31], [19, 21, 22, 31], [22, 23, 26, 31]),
    neckFrom: "l",
    hip: [12, 25],
    shoulder: [28, 25],
    footH: 11,
    footF: 28,
    farDx: 3,
    ground: 33,
    legR: [3.4, 1.7],
    near: "f",
    far: "g",
    paw: 2,
    tail: { ...TAIL, at: [10, 20], rest: [118, 45, 20] },
  },
  sideHead: {
    pose: "walk-a",
    mask: spans([3, 17, 20, 42], [18, 18, 21, 42], [19, 19, 23, 42], [20, 20, 24, 42], [21, 21, 25, 42], [22, 23, 29, 42]),
    pivot: [27, 21],
    eyes: [
      { x: 32, y: 18, w: 2, h: 3, from: "r", shut: [31, 19, 3] },
      { x: 38, y: 18, w: 1, h: 3, from: "l", shut: [38, 19, 2] },
    ],
    mouth: [35, 22],
    ears: [
      { x0: 20, x1: 28, y0: 3, y1: 8 },
      { x0: 31, x1: 38, y0: 3, y1: 8 },
    ],
  },
  sit: {
    pose: "sit",
    head: {
      pose: "sit",
      mask: spans([0, 20, 13, 42], [21, 21, 19, 35]),
      pivot: [25, 21],
      faceTop: 10,
      eyes: [
        { x: 21, y: 14, w: 3, h: 3, from: "l", shut: [20, 15, 4] },
        { x: 30, y: 14, w: 3, h: 3, from: "r", shut: [30, 15, 4] },
      ],
      mouth: [27, 19],
      ears: [
        { x0: 15, x1: 24, y0: 0, y1: 8 },
        { x0: 28, x1: 37, y0: 2, y1: 9 },
      ],
    },
    tailMask: spans([21, 26, 0, 14], [27, 28, 0, 13], [29, 30, 0, 12], [31, 32, 0, 12]),
    neck: spans([17, 21, 20, 31]),
    tail: { ...TAIL, stripe: "tuuttuttyyyyy", at: [15, 31], rest: [165, 85, 30] },
    rise: { y: 26, x0: 0, x1: 42 },
    legs: {
      l: spans([28, 33, 20, 24]),
      r: spans([28, 33, 26, 30]),
      back: "b",
      shoulder: [28, 26],
      paw: "f",
      hip: [17, 29],
      foot: spans([33, 33, 15, 19]),
    },
  },
  lie: {
    pose: "sleep",
    rise: { y: 25, x0: 2, x1: 17 },
    ears: [
      { x0: 18, x1: 26, y0: 12, y1: 17 },
      { x0: 37, x1: 42, y0: 19, y1: 23 },
    ],
  },
  eat: {
    pose: "eat",
    head: {
      pose: "eat",
      mask: spans([8, 11, 19, 42], [12, 15, 19, 42], [16, 17, 18, 42], [18, 19, 17, 42], [20, 22, 16, 42], [23, 24, 17, 42], [25, 26, 18, 42], [27, 27, 19, 42], [28, 28, 20, 42], [29, 29, 21, 42], [30, 30, 24, 42]),
      pivot: [24, 20],
      eyes: [],
      mouth: [29, 28],
      ears: [
        { x0: 19, x1: 26, y0: 8, y1: 13 },
        { x0: 34, x1: 41, y0: 9, y1: 14 },
      ],
    },
    headApart: true,
    tailMask: spans([3, 11, 0, 11], [12, 14, 0, 6], [15, 16, 0, 5], [17, 18, 0, 4], [19, 19, 0, 3]),
    neck: spans([13, 28, 15, 27]),
    neckFrom: "l",
    tail: { ...TAIL, at: [5, 18], rest: [125, 70, 10] },
    rise: { y: 24, x0: 0, x1: 18 },
  },
};
