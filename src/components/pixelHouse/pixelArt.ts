/** 用程式畫的小像素圖（轉盤、轉盤選單的圖示），輸出 SVG data URI */

/** 一行一行把 # 畫成方塊，連在一起的合成一條 */
export function glyphSvg(rows: string[], color: string): string {
  let r = "";
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      if (row[x] === "#") {
        let w = 1;
        while (row[x + w] === "#") w++;
        r += `<rect x="${x}" y="${y}" width="${w}" height="1" fill="${color}"/>`;
        x += w;
      } else x++;
    }
  });
  const size = rows.length;
  return (
    "data:image/svg+xml," +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges">${r}</svg>`,
    )
  );
}

/** 多色的小像素圖：每個字元照 palette 上色，"." 或 palette 沒有的字元是透明。寬高照 rows */
export function pixelSvg(rows: string[], palette: Record<string, string>): string {
  let r = "";
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const c = palette[row[x]];
      if (c) {
        let w = 1;
        while (row[x + w] === row[x]) w++;
        r += `<rect x="${x}" y="${y}" width="${w}" height="1" fill="${c}"/>`;
        x += w;
      } else x++;
    }
  });
  const w = Math.max(...rows.map((row) => row.length));
  return (
    "data:image/svg+xml," +
    encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${rows.length}" shape-rendering="crispEdges">${r}</svg>`)
  );
}

/** 站在地上的小東西加影子：往右下挪一點，跟家具的影子同一個顏色（roomShade.ts）。圖會多 dx 欄、dy 列 */
export function shadedSvg(rows: string[], palette: Record<string, string>, dx = SHADE_DX, dy = SHADE_DY): string {
  const w = rows[0].length;
  const solid = (x: number, y: number) => !!rows[y] && !!palette[rows[y][x]];
  // 只有靠近地面的那幾列有影子
  const from = Math.max(0, rows.length - 4);
  const out = Array.from({ length: rows.length + dy }, (_, y) =>
    Array.from({ length: w + dx }, (_, x) => (x < w && solid(x, y) ? rows[y][x] : y - dy >= from && x >= dx && solid(x - dx, y - dy) ? "~" : ".")).join(""),
  );
  return pixelSvg(out, { ...palette, "~": "rgba(74,44,32,0.2)" });
}
export const SHADE_DX = 2;
export const SHADE_DY = 1;

/** 踩過水的濕腳印（寵物的） */
export const PAW_ROWS = [".w.w.", "w.w.w", ".www.", "wwwww", ".www."];
/** 清乾淨的那一下冒出來的亮晶晶 */
export const STAR_ROWS = ["...w...", "...w...", "..yyy..", "wwyyyww", "..yyy..", "...w...", "...w..."];
