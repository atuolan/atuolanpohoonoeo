import { describe, expect, it } from "vitest";
import { ACTS } from "./houseData";
import { addTicket, BEAT_LINES, emptyMovie, GENRES, hisNote, hisStars, parseMovie, pickBeat, REACTIONS, SYNC_LINES, TICKETS_MAX, type Ticket } from "./houseMovie";
import { MOVIE_ACT } from "./useHouseMovie";

const NOW = 1_800_000_000_000;
const ticket = (id: string): Ticket => ({ id, title: "片", genre: "action", at: NOW, charId: "a", mine: 4, his: 3, note: "", sync: 2 });

describe("一起看電影", () => {
  it("他有地方坐", () => expect(ACTS[MOVIE_ACT]?.on).toBe("sofa"));

  it("每種類型的瞬間都有按鈕可以一起反應、有碎念、有推薦的片子", () => {
    const ids = REACTIONS.map((r) => r.id);
    for (const g of GENRES) {
      for (const k of Object.keys(g.beats)) expect(ids).toContain(k);
      expect(g.talk.length).toBeGreaterThan(1);
      expect(g.picks.length).toBeGreaterThan(1);
    }
    for (const k of Object.keys(BEAT_LINES)) expect(SYNC_LINES[k as "laugh"].length).toBeGreaterThan(0);
    for (const l of [...Object.values(BEAT_LINES).flat(), ...Object.values(SYNC_LINES).flat(), ...GENRES.flatMap((g) => g.talk)]) expect(l.length, l).toBeLessThanOrEqual(14);
  });

  it("恐怖片多半是嚇到；白天、剛開始不會打瞌睡", () => {
    let i = 0;
    const rand = () => (i++ % 100) / 100;
    const got = Array.from({ length: 100 }, () => pickBeat("horror", 0.1, true, rand));
    expect(got.filter((k) => k === "scare").length).toBeGreaterThan(35);
    expect(got).not.toContain("doze");
    expect(Array.from({ length: 100 }, () => pickBeat("action", 0.8, false, rand))).not.toContain("doze");
    expect(Array.from({ length: 100 }, () => pickBeat("action", 0.8, true, rand))).toContain("doze");
  });

  it("他的分數在一到五之間，同一部片不會亂跳，同步越多越高", () => {
    for (const g of GENRES) for (const t of g.picks) for (const c of ["a", "bob", "陸"]) {
      const s = hisStars(t, g.id, c, 0);
      expect(s).toBeGreaterThanOrEqual(1);
      expect(hisStars(t, g.id, c, 0)).toBe(s);
      expect(hisStars(t, g.id, c, 5)).toBeGreaterThanOrEqual(s);
      expect(hisStars(t, g.id, c, 99)).toBeLessThanOrEqual(5);
      expect(hisNote(s, 0)).toBeTruthy();
    }
  });

  it("讀存檔：壞掉的不收，時間在未來的當成現在開始", () => {
    expect(parseMovie(undefined, NOW)).toEqual(emptyMovie());
    expect(parseMovie({ now: { title: " ", genre: "action", at: 1, ms: 1, charId: "a" } }, NOW).now).toBeNull();
    const s = parseMovie({ now: { title: "龍貓", genre: "anime", at: NOW + 9e9, ms: 9e9, charId: "a", sync: 3 }, tickets: [ticket("a"), ticket("a"), { id: "b" }, null] }, NOW);
    expect(s.now).toEqual({ title: "龍貓", genre: "anime", at: NOW, ms: 4 * 3600_000, charId: "a", sync: 3 });
    expect(s.tickets).toHaveLength(1);
  });

  it("票根有上限，新的在前面", () => {
    let l: Ticket[] = [];
    for (let i = 0; i < TICKETS_MAX + 5; i++) l = addTicket(l, ticket(`${i}`));
    expect(l).toHaveLength(TICKETS_MAX);
    expect(l[0].id).toBe(`${TICKETS_MAX + 4}`);
  });
});
