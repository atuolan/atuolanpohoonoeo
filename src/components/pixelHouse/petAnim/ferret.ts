/** 雪貂的圖怎麼切（petArt.ts 的 FERRET_ART，56×34） */
import { spans } from "./raster";
import type { RigDef } from "./rig";

export const FERRET_RIG: RigDef = {
  fur: { back: "b", belly: "w", paw: "d" },
  side: {
    body: spans([13, 13, 20, 28], [14, 14, 19, 29], [15, 15, 17, 31], [16, 16, 17, 32], [17, 17, 16, 33], [18, 18, 15, 35], [19, 20, 15, 42], [21, 22, 14, 41], [23, 24, 13, 40], [25, 25, 14, 23], [25, 25, 33, 40]),
    neck: spans([14, 18, 30, 40]),
    neckFrom: "l",
    hip: [19, 24],
    shoulder: [36, 24],
    footH: 18,
    footF: 36,
    farDx: 3,
    ground: 32,
    legR: [3.4, 2],
    near: "d",
    far: "d",
    paw: 2,
    headApart: true,
    tail: { at: [15, 24], stripe: "sssdddddddddd", r: [1.6, 2.3, 1.5], rest: [196, 12, 0] },
  },
  sideHead: {
    pose: "walk-a",
    mask: spans([5, 14, 29, 55], [15, 15, 32, 55], [16, 16, 33, 55], [17, 17, 34, 55], [18, 18, 36, 55]),
    pivot: [34, 18],
    jaw: [0, 15],
    eyes: [{ x: 41, y: 12, w: 3, h: 3, from: "r", shut: [40, 13, 4] }],
    mouth: [45, 16],
    ears: [
      { x0: 29, x1: 35, y0: 7, y1: 11 },
      { x0: 38, x1: 42, y0: 5, y1: 6 },
    ],
  },
  sit: {
    pose: "sit",
    head: {
      pose: "sit",
      mask: spans([8, 17, 35, 55], [18, 18, 37, 55], [19, 19, 38, 55], [20, 20, 39, 55], [21, 21, 42, 55]),
      pivot: [40, 20],
      jaw: [0, 17],
      eyes: [{ x: 47, y: 15, w: 3, h: 3, from: "r", shut: [46, 16, 4] }],
      mouth: [51, 19],
      ears: [
        { x0: 35, x1: 41, y0: 10, y1: 14 },
        { x0: 44, x1: 48, y0: 8, y1: 9 },
      ],
    },
    headApart: true,
    neck: spans([14, 21, 35, 44]),
    rise: { y: 20, x0: 14, x1: 33 },
    tailBend: 14,
  },
  lie: { pose: "sleep", rise: { y: 20, x0: 2, x1: 28 }, ears: [{ x0: 32, x1: 36, y0: 7, y1: 9 }] },
  eat: {
    pose: "eat",
    head: {
      pose: "eat",
      mask: spans([17, 17, 31, 55], [18, 18, 30, 55], [19, 19, 27, 55], [20, 20, 26, 55], [21, 24, 25, 55], [25, 28, 26, 41], [25, 26, 40, 41], [29, 29, 28, 40], [30, 30, 31, 37]),
      pivot: [28, 21],
      eyes: [{ x: 33, y: 25, w: 3, h: 4, from: "l", shut: [32, 27, 4] }],
      mouth: [38, 28],
      ears: [],
    },
    neck: spans([19, 28, 25, 30]),
    neckFrom: "l",
    rise: { y: 18, x0: 0, x1: 55 },
  },
};
