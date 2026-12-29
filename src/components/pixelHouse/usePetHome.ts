/**
 * 養寵物的家（貓、狗、倉鼠共用）：存檔、買東西、照顧、看醫生、散步、清便便、補算關著小屋那段時間。
 * 每隻貓狗自己怎麼走、做什麼在 useHouseCat.ts；倉鼠在籠子裡，畫面上照時間換姿勢就好。
 *
 * 省電：存檔只在「發生事情」時寫（買了、照顧了、生病了、上廁所了），不照時間寫。
 */
import { ref, type Ref } from "vue";
import {
  awayUntil,
  careCat,
  catStat,
  CAT_WASH_BELOW,
  eatKibble,
  hamsterBites,
  hungryBelow,
  SPECIES_NAMES,
  walkDog,
  WALK_MS,
  type CatCare,
  type CatState,
  type PetColor,
  type PetSpecies,
} from "./houseCat";
import { ROOM_NAMES } from "./houseData";
import { loadHouseLifeState, saveHouseLifeState } from "./houseLife";
import { logHouseNews } from "./houseNews";
import {
  addCat,
  adoptPrice,
  boxLimit,
  checkupPrice,
  COVER_DAYS,
  doToilet,
  INSURANCE_PRICE,
  hideStash,
  MESS_BY_ID,
  STASH_BY_ID,
  roams,
  roomFor,
  simulatePets,
  SPECIES_INFO,
  speciesMax,
  SUPPLIES,
  treatCat,
  updateCat,
  vetCost,
  type PetEvent,
  type PetHome,
  type SupplyId,
  type ToiletResult,
} from "./petHome";
import { earnCoins, payCoins } from "./wardrobeShop";

const DAY = 24 * 3_600_000;

export type PetHomeStore = ReturnType<typeof usePetHome>;

export function usePetHome(deps: { notify: (text: string) => void; pronoun?: Ref<string>; charId?: Ref<string | null> }) {
  const home = ref<PetHome>(loadHouseLifeState().pets);

  function save() {
    saveHouseLifeState({ ...loadHouseLifeState(), pets: home.value });
  }

  function set(next: PetHome) {
    home.value = next;
    save();
  }

  const catById = (id: string): CatState | undefined => home.value.cats.find((c) => c.id === id);
  const nameOf = (id: string) => catById(id)?.name ?? "牠";
  const insured = (now = Date.now()) => home.value.insuranceUntil > now;

  /** 付錢；不夠或失敗回傳原因 */
  async function pay(amount: number, what: string, itemId: string): Promise<string | null> {
    if (amount <= 0) return null;
    const r = await payCoins(amount, `小屋：${what}`, itemId);
    if (r.ok) return null;
    return r.error === "insufficient_funds" ? `金幣不夠（${what}要 ${amount.toLocaleString()} 金幣）` : "付款失敗，再試一次";
  }

  // ===== 補算 =====

  /** 把補算出來的事整理成一兩句話（很久沒開時不會一次跳出一堆） */
  function tellEvents(events: PetEvent[]) {
    const sick = [...new Set(events.filter((e) => e.kind === "sick").map((e) => (e as { catId: string }).catId))];
    const floor = events.filter((e) => e.kind === "floor").length;
    for (const e of events) {
      if (e.kind === "shed") {
        deps.notify(e.ok ? `${nameOf(e.catId)}蛻皮了，蛻得很完整` : `${nameOf(e.catId)}蛻皮蛻不乾淨（飼養箱太乾），生病了`);
        logHouseNews(e.ok ? `${nameOf(e.catId)}蛻皮了` : `${nameOf(e.catId)}蛻皮蛻不乾淨，生病了`, "pet");
      }
    }
    if (sick.length) {
      deps.notify(`${sick.map(nameOf).join("、")}生病了，點牠看看要不要帶去看醫生`);
      logHouseNews(`${sick.map(nameOf).join("、")}生病了`, "pet");
    }
    if (floor) {
      deps.notify(`你不在的時候，地上多了 ${floor} 灘便便`);
      const who = [...new Set(events.flatMap((e) => (e.kind === "floor" ? [nameOf(e.catId)] : [])))];
      logHouseNews(`${who.join("、")}沒去廁所，地上多了 ${floor} 灘便便`, "pet");
    }
    const out = [...new Set(events.flatMap((e) => (e.kind === "out" ? [SUPPLIES[e.supply].name] : [])))];
    if (out.length) {
      deps.notify(`${out.join("、")}用完了，點寵物的面板 ›「用品」補貨`);
      logHouseNews(`${out.join("、")}用完了`, "house");
    }
  }

  /** 打開小屋、回到前景：把關著的那段時間補算完（牠們自己吃、自己上廁所、可能生病） */
  function catchUp(now = Date.now()) {
    if (!home.value.cats.length) {
      home.value = { ...home.value, simAt: now };
      return;
    }
    const r = simulatePets(home.value, now, { live: false });
    set(r.home);
    tellEvents(r.events);
  }

  /** 小屋開著：只判斷有沒有生病（牠們換一件事時叫）。沒事就不存檔 */
  function liveTick(now = Date.now()) {
    const r = simulatePets(home.value, now, { live: true });
    if (r.events.length) {
      set(r.home);
      tellEvents(r.events);
    } else home.value = r.home;
  }

  /** 離開小屋：記下算到哪裡 */
  function flush() {
    if (home.value.cats.length) save();
  }

  // ===== 領養、買東西 =====

  const fullMsg = (species: PetSpecies) =>
    SPECIES_INFO[species].roams ? `貓、狗、雪貂加起來最多養 ${speciesMax(species)} 隻` : `倉鼠、天竺鼠、蜜袋鼯、蛇加起來最多養 ${speciesMax(species)} 隻`;

  async function adopt(name: string, color: PetColor, species: PetSpecies = "cat"): Promise<string | null> {
    if (!roomFor(home.value, species)) return fullMsg(species);
    const price = adoptPrice(home.value.cats.length, species);
    const why = await pay(price, `買一隻${SPECIES_NAMES[species]}`, `pixel-house:${species}:adopt`);
    if (why) return why;
    const now = Date.now();
    // 第一隻：從現在開始算（之前沒有寵物，不用補算）
    const base = home.value.cats.length ? home.value : { ...home.value, simAt: now };
    const next = addCat(base, name, color, now, Math.random, species);
    if (!next) return fullMsg(species);
    set(next);
    const cat = next.cats[next.cats.length - 1];
    const gifts = Object.keys(SPECIES_INFO[species].starter).map((id) => SUPPLIES[id as SupplyId].name);
    deps.notify(`${cat.name}來了！送你一份新手包（${gifts.join("、")}）`);
    logHouseNews(`{user}${home.value.cats.length > 1 ? "又" : ""}養了一隻${SPECIES_NAMES[species]}，叫${cat.name}`, "user");
    return null;
  }

  async function buy(id: SupplyId): Promise<string | null> {
    const s = SUPPLIES[id];
    const why = await pay(s.price, `${s.name} ${s.pack} ${s.unit}`, `pixel-house:${s.users[0]}:${id}`);
    if (why) return why;
    set({ ...home.value, stock: { ...home.value.stock, [id]: home.value.stock[id] + s.pack } });
    return null;
  }

  async function buyInsurance(): Promise<string | null> {
    const why = await pay(INSURANCE_PRICE, `寵物保險 ${COVER_DAYS} 天`, "pixel-house:cat:insurance");
    if (why) return why;
    const now = Date.now();
    set({ ...home.value, insuranceUntil: Math.max(home.value.insuranceUntil, now) + COVER_DAYS * DAY });
    return null;
  }

  async function checkup(id: string): Promise<string | null> {
    const cat = catById(id);
    if (!cat) return null;
    const why = await pay(checkupPrice(cat.species), `${cat.name}的健康檢查`, `pixel-house:${cat.species}:checkup`);
    if (why) return why;
    const now = Date.now();
    set(updateCat(home.value, id, (c) => ({ ...c, checkupUntil: Math.max(c.checkupUntil, now) + COVER_DAYS * DAY })));
    deps.notify(`${cat.name}做完健康檢查了，${COVER_DAYS} 天內比較不會生病`);
    logHouseNews(`{user}帶${cat.name}去做了健康檢查`, "user");
    return null;
  }

  async function goVet(id: string): Promise<string | null> {
    const cat = catById(id);
    if (!cat || !cat.sickSince) return null;
    const now = Date.now();
    const cost = vetCost(cat, now, insured(now));
    const why = await pay(cost, `${cat.name}看醫生`, `pixel-house:${cat.species}:vet`);
    if (why) return why;
    set(treatCat(home.value, id, now));
    logHouseNews(`{user}帶生病的${cat.name}去看醫生`, "user");
    deps.notify(`${cat.name}去看醫生了（${cost.toLocaleString()} 金幣${insured(now) ? "，保險付了一半" : ""}），大約 30 分鐘後回家`);
    return null;
  }

  // ===== 照顧 =====

  /** 這種照顧要用掉哪樣用品（摸、玩不用）：零食照種類；倉鼠「洗」是換木屑 */
  function careSupply(cat: CatState, kind: CatCare): SupplyId | null {
    if (kind === "can") return "can";
    if (kind === "treat") return SPECIES_INFO[cat.species].snack;
    if (kind === "wash") return SPECIES_INFO[cat.species].cleanSupply;
    return null;
  }

  /**
   * 摸、玩、洗（倉鼠：換木屑）、罐頭、零食。做了回傳 null；沒做回傳原因。
   * 倉鼠還不熟的時候摸牠可能會被咬：回傳 "bite"（親密度照樣加一點，慢慢就熟了）
   */
  function care(id: string, kind: CatCare): string | null {
    const cat = catById(id);
    if (!cat) return null;
    const now = Date.now();
    if (kind === "wash" && catStat(cat, "clean", now) >= CAT_WASH_BELOW)
      return cat.species === "snake" ? "飼養箱還很濕潤" : roams(cat) ? `${cat.name}還很乾淨` : "籠子還很乾淨";
    if (kind === "treat" && !SPECIES_INFO[cat.species].snack) return `${cat.name}不吃零食`;
    const supply = careSupply(cat, kind);
    if (supply && home.value.stock[supply] <= 0) return `沒有${SUPPLIES[supply].name}了，到「用品」買`;
    if (kind === "pet" && hamsterBites(cat)) {
      set(updateCat(home.value, id, (c) => ({ ...c, affinity: Math.min(100, c.affinity + 1) })));
      logHouseNews(`{user}摸${cat.name}的時候被咬了一口`, "pet");
      return "bite";
    }
    let next = updateCat(home.value, id, (c) => careCat(c, kind, now));
    if (supply) next = { ...next, stock: { ...next.stock, [supply]: next.stock[supply] - 1 } };
    set(next);
    if (kind === "wash")
      logHouseNews(cat.species === "snake" ? `{user}幫${cat.name}的飼養箱噴了水` : roams(cat) ? `{user}幫${cat.name}洗了澡` : `{user}幫${cat.name}清了籠子`, "user");
    return null;
  }

  /** 你做菜時留給牠的一口：不用買、不扣用品 */
  function taste(id: string, dish: string) {
    const cat = catById(id);
    if (!cat) return;
    set(updateCat(home.value, id, (c) => careCat(c, "treat", Date.now())));
    deps.notify(`留了一口沒調味的給${cat.name}`);
    logHouseNews(`{user}做${dish}的時候，留了一口給${cat.name}`, "user");
  }

  /** 牠走到碗那邊吃了一份飯（貓糧、狗糧） */
  function eat(id: string): boolean {
    const cat = catById(id);
    if (!cat) return false;
    const food = SPECIES_INFO[cat.species].food;
    if (home.value.stock[food] <= 0 || catStat(cat, "food", Date.now()) >= hungryBelow(cat.species)) return false;
    set({ ...updateCat(home.value, id, (c) => eatKibble(c, Date.now())), stock: { ...home.value.stock, [food]: home.value.stock[food] - 1 } });
    return true;
  }

  /** 最需要洗澡的那隻（點浴缸用；倉鼠不算）；沒有回傳 null */
  function dirtiest(now = Date.now()): CatState | null {
    const list = home.value.cats.filter((c) => roams(c) && awayUntil(c) <= now).sort((a, b) => catStat(a, "clean", now) - catStat(b, "clean", now));
    return list[0] ?? null;
  }

  // ===== 雪貂藏東西 =====

  /** 雪貂叼走東西藏起來（已經有一處就不藏）。藏了回傳 true */
  function hide(by: string, coins: number): boolean {
    if (home.value.stash) return false;
    set(hideStash(home.value, by, coins));
    if (home.value.stash) logHouseNews(`${by || "雪貂"}叼走了東西，不知道藏到哪裡去了`, "pet");
    return !!home.value.stash;
  }

  /** 找到藏起來的東西：拿到裡面的金幣 */
  async function findStash() {
    const st = home.value.stash;
    if (!st) return;
    set({ ...home.value, stash: null });
    const where = STASH_BY_ID[st.spot]?.where ?? "角落";
    await earnCoins(st.coins, `小屋：在${where}找到${st.by}藏的東西`, "pixel-house:ferret:stash");
    deps.notify(`在${where}找到${st.by || "雪貂"}藏的東西　＋${st.coins} 金幣`);
    logHouseNews(`{user}在${where}找到${st.by || "雪貂"}藏的東西`, "user");
  }

  /** 帶狗出門散步（他在不在家外面先檢查）。做了回傳 null */
  function walk(id: string, charId?: string): string | null {
    const cat = catById(id);
    if (!cat || cat.species !== "dog") return null;
    const now = Date.now();
    if (cat.sickSince) return `${cat.name}生病了，先帶去看醫生`;
    if (awayUntil(cat) > now) return `${cat.name}不在家`;
    set(updateCat(home.value, id, (c) => walkDog(c, now)));
    logHouseNews(`{char}帶${cat.name}出門散步`, "char", charId);
    deps.notify(`帶${cat.name}出門散步了，大約 ${Math.round(WALK_MS / 60_000)} 分鐘後回來`);
    return null;
  }

  // ===== 上廁所、貓砂盆、地上的便便 =====

  /** 牠上了一次廁所（guided：小遊戲帶去的）。回傳去哪裡上、訓練度加了多少 */
  function toilet(id: string, guided = false): { result: ToiletResult; trained: number } {
    const before = home.value.messes;
    const r = doToilet(home.value, id, Date.now(), Math.random, { guided, useTreat: true });
    set(r.home);
    const spot = Object.keys(r.home.messes).find((m) => !(m in before));
    if (spot && MESS_BY_ID[spot])
      logHouseNews(`${nameOf(id)}在${ROOM_NAMES[MESS_BY_ID[spot].room]}地上${r.home.messes[spot] === "pee" ? "尿尿" : "大便"}了`, "pet");
    return { result: r.result, trained: r.trained };
  }

  /** 貓砂盆（狗：尿布墊）現在能不能用；不能的話回傳原因 */
  function boxProblem(id?: string): string | null {
    const cat = id ? catById(id) : undefined;
    if (cat?.species === "dog") return home.value.stock.pad <= 0 ? "沒有尿布墊了，到寵物的面板 ›「用品」買" : null;
    if (home.value.stock.litter <= 0) return "沒有貓砂了，到寵物的面板 ›「用品」買";
    if (home.value.box >= boxLimit(cat ?? { personality: "glutton" })) return `貓砂盆太髒了${cat ? `，${cat.name}不想用` : ""}，先點貓砂盆鏟一鏟`;
    return null;
  }

  function scoop() {
    if (home.value.box <= 0) return;
    set({ ...home.value, box: 0 });
    deps.notify("貓砂盆鏟乾淨了");
    logHouseNews("{user}把貓砂盆鏟乾淨了", "user");
  }

  function cleanMess(id: string, by: "user" | "resident" = "user") {
    if (!(id in home.value.messes) || !MESS_BY_ID[id]) return;
    const { [id]: _gone, ...rest } = home.value.messes;
    set({ ...home.value, messes: rest });
    const where = ROOM_NAMES[MESS_BY_ID[id].room];
    deps.notify(by === "user" ? "清乾淨了" : `${deps.pronoun?.value ?? "他"}把${where}地上的便便清掉了`);
    logHouseNews(`${by === "user" ? "{user}" : "{char}"}把${where}地上的便便清乾淨了`, by === "user" ? "user" : "char", deps.charId?.value ?? undefined);
  }

  function rename(id: string, name: string) {
    const clean = name.trim();
    if (clean) set(updateCat(home.value, id, (c) => ({ ...c, name: [...clean].slice(0, 8).join("") })));
  }

  /** 要牠現在上廁所（訓練用） */
  function urgeNow(id: string) {
    set(updateCat(home.value, id, (c) => ({ ...c, toiletAt: Date.now() })));
  }

  return {
    home,
    catById,
    insured,
    catchUp,
    liveTick,
    flush,
    adopt,
    buy,
    buyInsurance,
    checkup,
    goVet,
    care,
    taste,
    eat,
    dirtiest,
    walk,
    hide,
    findStash,
    toilet,
    boxProblem,
    scoop,
    cleanMess,
    rename,
    urgeNow,
    set,
  };
}
