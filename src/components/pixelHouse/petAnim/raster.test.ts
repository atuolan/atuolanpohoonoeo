import { describe, expect, it } from "vitest";
import { code, fillHoles, fromRows, grid, O, outline, toRows, type Grid } from "./raster";

/** 慢但是一看就懂的寫法，拿來對答案 */
function slowOutline(g: Grid) {
  const src = g.d.slice();
  for (let y = 0; y < g.h; y++)
    for (let x = 0; x < g.w; x++) {
      const fur = (a: number, b: number) => a >= 0 && b >= 0 && a < g.w && b < g.h && src[b * g.w + a] !== 0;
      if (!src[y * g.w + x] && (fur(x - 1, y) || fur(x + 1, y) || fur(x, y - 1) || fur(x, y + 1))) g.d[y * g.w + x] = O;
    }
}
function slowFill(g: Grid, max: number, c: number) {
  const seen = new Set<number>();
  const src = g.d.slice();
  for (let s = 0; s < src.length; s++) {
    if (src[s] || seen.has(s)) continue;
    const list = [s];
    seen.add(s);
    let open = false;
    for (const i of list) {
      const x = i % g.w;
      const y = Math.floor(i / g.w);
      if (x === 0 || y === 0 || x === g.w - 1 || y === g.h - 1) open = true;
      for (const [a, b] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
        const j = b * g.w + a;
        if (a < 0 || b < 0 || a >= g.w || b >= g.h || src[j] || seen.has(j)) continue;
        seen.add(j);
        list.push(j);
      }
    }
    if (!open && list.length <= max) for (const i of list) g.d[i] = c;
  }
}

describe("像素動畫的畫布", () => {
  it("補外框、補小洞：跟慢的寫法一格都不差", () => {
    let n = 12345;
    const rnd = () => (n = (n * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    for (let k = 0; k < 300; k++) {
      const make = () => grid(5 + Math.floor(k / 12), 4 + (k % 17));
      const a = make();
      const fill = 0.15 + rnd() * 0.7;
      for (let i = 0; i < a.d.length; i++) a.d[i] = rnd() < fill ? code("b") : 0;
      for (const [fast, slow] of [
        [(g: Grid) => outline(g), slowOutline],
        [(g: Grid) => fillHoles(g, k % 9, code("d")), (g: Grid) => slowFill(g, k % 9, code("d"))],
      ] as const) {
        const x = make();
        const y = make();
        x.d.set(a.d);
        y.d.set(a.d);
        fast(x);
        slow(y);
        expect(toRows(x), `第 ${k} 組`).toEqual(toRows(y));
      }
    }
  });

  it("兩隻腳中間圍起來的小洞補起來，通到外面的不補", () => {
    const g = fromRows(["bbbbbb.", "b..b.b.", "bbbb.b."]);
    fillHoles(g, 5, code("d"));
    expect(toRows(g)).toEqual(["bbbbbb.", "bddb.b.", "bbbb.b."]);
  });
});
