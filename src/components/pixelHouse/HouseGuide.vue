<script setup lang="ts">
/**
 * 小屋怎麼玩：第一次打開小屋時自動出現，之後從下面的「小屋 › 小屋怎麼玩」再看。
 * 每一條是一個常見的問題；有「試試看」的，按了直接帶去做那件事。
 */
export type GuideAction = "cook" | "movie" | "laundry" | "ledger" | "show-spots" | "open-dial" | "find-resident" | "wardrobe" | "cat" | "edit-layout" | "settings";

defineProps<{
  open: boolean;
  /** 他或她 */
  pronoun: string;
  /** 有沒有人住（沒有就不能換外觀） */
  hasResident: boolean;
  /** 他現在在家（出門了就不能去找他） */
  atHome: boolean;
}>();
const emit = defineEmits<{
  (e: "close"): void;
  (e: "try", action: GuideAction): void;
}>();

interface GuideItem {
  q: string;
  /** {p} 會換成他或她 */
  a: string;
  action?: GuideAction;
  actionLabel?: string;
  /** 要有人住（resident）或他在家（home）才能試 */
  needs?: "resident" | "home";
}

const GROUPS: { title: string; items: GuideItem[] }[] = [
  {
    title: "基本",
    items: [
      {
        q: "想開 App：點右下角的小按鈕",
        a: "點右下角的小按鈕，最下面會展開一排常用 App（一開始是訊息、角色、世界書、提示詞，可以在「小屋 › 常用 App」換）；最右邊的箭頭收回去，開著還是收著會記住。「全部」裡是每一個功能；「小屋」裡是小屋自己的東西（換外觀、擺件商店、移動家具、常用 App、這份說明）。",
      },
      {
        q: "家具也可以點",
        a: "右上角有小亮點的家具點了會打開對應的功能，例如電視是遊戲中心、月曆是行事曆、窗戶是天氣。不記得也沒關係，右下角的小按鈕裡都找得到。",
      },
      {
        q: "不知道哪些可以點？",
        a: "有小亮點的都可以點。想知道會打開什麼，按右上角的「？」，旁邊會寫出來；再按一次收起來。",
        action: "show-spots",
        actionLabel: "顯示給我看",
      },
      {
        q: "右上角的彩色轉盤是什麼？",
        a: "小屋待辦：寫著{p}現在在做什麼、今天在小屋賺了多少花了多少，還有現在要處理的事（寵物生病、想上廁所、用品快沒了、地上的便便、可以打掃的地方、信箱的信…），點一項就帶你過去。轉盤上的紅點是要處理的件數。往右滑或點旁邊就收起來。App 都在右下角的小按鈕裡。",
        action: "open-dial",
        actionLabel: "打開看看",
      },
      {
        q: "怎麼換房間？",
        a: "左右滑，或點上面的「廚房／客廳／臥室／浴室」。一打開在客廳，廚房在左邊、臥室在右邊，浴室在臥室的右邊（點臥室的門也會過去）。",
      },
    ],
  },
  {
    title: "住在小屋的{p}",
    items: [
      {
        q: "{p}在做什麼？",
        a: "{p}會自己在屋裡走動、做事，房間名字下面那一列寫著{p}現在在哪裡、做什麼。{p}在聊天裡睡了、在忙或出門了，小屋裡也會跟著。",
      },
      {
        q: "{p}不在畫面上？",
        a: "上面房間名字旁邊的紅色小牌子，是{p}在的那一間。點房間名字下面那一列，畫面會滑過去找{p}。",
        action: "find-resident",
        actionLabel: "去找{p}",
        needs: "home",
      },
      {
        q: "怎麼看訊息、跟{p}聊天？",
        a: "點客廳大門旁的紅色信箱，打開所有訊息；有未讀的時候，信箱會露出一封信，{p}頭上也會出現泡泡和未讀數。點{p}一下，頭上會冒出「聊天」和「摸頭」。",
      },
      {
        q: "可以哄{p}睡覺、幫{p}放洗澡水嗎？",
        a: "點臥室的床：晚上哄{p}睡，會睡到早上七點；白天是睡一下午覺；{p}睡著時再點一次就叫{p}起床。這只是小屋裡的睡覺，聊天裡{p}還是會回你；{p}在聊天裡真的睡著的話，點床會帶你去聊天叫{p}。點浴室的浴缸：放水叫{p}來泡澡，{p}洗澡時會把浴簾拉上。清水免費，沐浴球一顆 60 金幣，有櫻花、柚子、薄荷、薰衣草；有養貓狗雪貂時，幫牠洗澡也在這裡。",
      },
      {
        q: "小屋裡怎麼賺金幣？",
        a: "房間放久了會髒（水槽的碗、沙發後面的灰塵球、床邊的衣服、打翻的牛奶…），點一下就清掉，有金幣；{p}在家時也會自己拿掃把拖把去清，白天和黃昏大約一小時清一處，只是賺得比你點的少，寵物的便便{p}也會清。寵物踩過水會留下一串濕腳印；貓和雪貂喜歡窩在脫下來的衣服上，收掉衣服牠就醒了。客廳的信箱每天有一封信，點了收下，連續七天那封特別多。{p}煮完飯有時會在餐桌留一盤菜、在書桌留紙條，點了收下。{p}在聊天裡忙完回來、你今天完成番茄鐘或健身打卡，回到小屋也會有金幣。",
      },
      {
        q: "可以養寵物嗎？",
        a: "可以養貓、狗、雪貂、倉鼠、天竺鼠、蜜袋鼯、蛇。點客廳的大門 ›「領養寵物」，或右下角的小按鈕 ›「小屋 › 寵物」。第一隻免費，之後貓、狗 32,000、雪貂 20,000（這三種會在家裡走，加起來最多三隻）；蜜袋鼯 12,000、蛇 8,000、天竺鼠 3,000、倉鼠 1,500（住在客廳角落的籠子，加起來最多三隻）。吃的和用品要買（寵物的面板 ›「用品」），用完就會餓、會在地上上廁所。想上廁所時頭上冒驚嘆號：先點牠、再點浴室的貓砂盆（狗是尿布墊）。狗一天要散步兩次（{p}會帶牠出門半小時）。雪貂醒著會偷東西藏起來（沙發底下、床底下、洗衣籃後面），找到有金幣。倉鼠晚上跑滾輪，不熟會咬人。點籠子牠會先看看你，再選「摸摸」或「餵點心」。天竺鼠每天要一份蔬菜，{p}開冰箱時會嗶嗶叫討菜，這時點籠子就直接餵。蜜袋鼯白天窩在睡袋，晚上會爬到{p}肩上，熟了白天也會躲在口袋。蛇一週吃一隻冷凍鼠，要保溫燈泡，飼養箱太乾會蛻皮蛻不乾淨。照顧不好會生病，點大門帶去看醫生（要錢，有保險打對折），不會死也不會跑。",
        actionLabel: "看看寵物",
      },
      {
        q: "怎麼跟寵物玩？",
        a: "手指在牠身上慢慢滑就是摸牠：貓喜歡臉頰和下巴，不熟的時候摸尾巴、肚子會不高興，尾巴開始甩就先停一下；狗摸哪裡都開心，熟了會翻肚子。按住不放可以抱起來，拖到想放的地方放手；抱到碗、浴缸、貓砂盆旁邊，可以直接叫牠吃飯、洗澡、上廁所。點牠一下牠會叫一聲回你（睡著的先抬頭看你，再點一次才起床），頭上會出現「照顧、玩、過來、把戲」：貓和雪貂玩逗貓棒（拖一拖、停一下，牠就會撲），狗玩丟球（往上甩，牠會撿回來），還可以一起玩躲貓貓。把戲要親密度夠了才學得會。寵物之間也會互相聞聞、追來追去；你打開小屋時，牠們可能會跑來迎接。",
      },
      {
        q: "寵物不見了？躲貓貓怎麼玩？",
        a: "點牠 ›「玩」›「躲貓貓」：你閉上眼睛數三下，牠跑去躲在某件家具後面，只露出耳朵或尾巴。可以左右滑去別的房間找，點你覺得牠躲著的家具；等一下牠會忍不住動，家具會沙沙晃。猜錯五次牠就自己跳出來。平常貓和雪貂也會自己躲起來，看到沙發後面有兩隻耳朵就點點看。",
      },
      {
        q: "怎麼換髮型、換衣服？",
        a: "點浴室的鏡子（換髮型）或洗衣籃（換衣服），也可以從右下角的小按鈕 ›「小屋 › 換外觀」進去。款式用金幣買，顏色免費換，還可以上傳自己畫的。",
        action: "wardrobe",
        actionLabel: "打開衣櫃",
        needs: "resident",
      },
    ],
  },
  {
    title: "可以玩的",
    items: [
      {
        q: "怎麼做菜給{p}吃？",
        a: "點廚房的爐子，挑一道菜，跟著做三個步驟（切、炒、煎、煮、調味…），一到三顆星。做好可以端上餐桌，{p}會走過去吃、說感想；也可以賣給鄰居換金幣，或留一口給寵物。{p}每天有一道特別想吃的，做到了多給金幣。小心寵物伸手偷吃，看到爪子就點牠。",
        action: "cook",
        actionLabel: "去做菜",
      },
      {
        q: "食材用完了、購物清單怎麼用？",
        a: "點廚房的調味料架。食材寫進清單後，叫{p}出門買（便宜，幾分鐘後拎著袋子回來），或叫外送馬上到。你自己要買的東西也可以寫在同一張清單上，買好打勾；{p}有時候會自己加一樣。",
      },
      {
        q: "怎麼跟{p}一起看電影？",
        a: "點客廳的沙發，寫片名（或交給{p}選）、選類型和多長，關燈開始，手機旁邊可以放真的片子。放到一半{p}會嚇到、大笑、想哭，跟著按一樣的反應就是同步；{p}偷看你的時候點{p}；點茶几的爆米花丟給{p}吃。看完兩個人各打分數，留一張票根，也可以寫進書影記錄。",
        action: "movie",
        actionLabel: "去沙發",
        needs: "resident",
      },
      {
        q: "{p}的日記在哪裡？",
        a: "在臥室的相框後面，是聊天裡寫的那些日記。有新的一篇時，相框旁邊會露出一角。{p}醒著在家的話可以偷看：按住慢慢把相框推開，{p}「嗯？」的時候趕快放手；被抓到三次{p}就會自己拿給你看。也可以直接問{p}。",
      },
      {
        q: "洗衣服和換季怎麼玩？",
        a: "點浴室的毛巾。丟進盆裡時把不能洗的點掉（漏掉紅襪子的話，整盆會變粉紅色）、來回搓掉髒污、左右拉著擰乾；{p}的口袋裡可能有小紙條。洗好掛在浴室牆上，幾個小時後乾了點一下就收，有金幣；太久沒收{p}會自己收。另一頁可以把現在穿的存成春夏秋冬的衣服，換季那天自動換上。窗外的風景也會跟著季節變。",
        action: "laundry",
        actionLabel: "去洗衣服",
        needs: "resident",
      },
      {
        q: "怎麼記帳？",
        a: "點廚房的餐桌：按金額，再點花在哪裡，就記好了。預算是一罐餅乾，花掉就少幾片，還會算照這個速度幾號吃完。想存錢可以養一隻小豬，存滿了敲開。這是你自己真的錢，不會自動給 AI 看；按「讓{p}知道」才會寫進小屋的事，要不要傳給{p}還是你決定。",
        action: "ledger",
        actionLabel: "記一筆",
      },
    ],
  },
  {
    title: "佈置和設定",
    items: [
      {
        q: "怎麼移動家具？",
        a: "右下角的小按鈕 ›「小屋 › 移動家具」，或長按房間空的地方，進入編輯後拖動家具，好了按「完成」。牆上的只能放牆上，地上的只能放地上；拖窗戶時窗簾會一起動。擺亂了可以按「還原這間」。",
        action: "edit-layout",
        actionLabel: "開始移動",
      },
      {
        q: "想換住在小屋的人、覺得太耗電？",
        a: "到「設定 › 主頁」：可以換住的人、打開「少走動」（比較省電）、關掉晚上變暗，或切回原本的畫布主頁。",
        action: "settings",
        actionLabel: "去設定",
      },
    ],
  },
];
</script>

<template>
  <Transition name="ph-guide">
    <div v-if="open" class="ph-sheet-wrap ph-guide-wrap" @click.self="emit('close')">
      <section class="ph-guide" role="dialog" aria-label="小屋怎麼玩">
        <header class="ph-guide-head">
          <h2>小屋怎麼玩</h2>
          <button class="ph-guide-close" aria-label="關閉" @click="emit('close')">×</button>
        </header>

        <div class="ph-guide-body">
          <template v-for="g in GROUPS" :key="g.title">
            <h3 class="ph-guide-sub">{{ g.title.replace(/\{p\}/g, pronoun) }}</h3>
            <ul class="ph-guide-list">
              <li v-for="it in g.items" :key="it.q" class="ph-guide-item">
                <div class="ph-guide-q">{{ it.q.replace(/\{p\}/g, pronoun) }}</div>
                <div class="ph-guide-a">{{ it.a.replace(/\{p\}/g, pronoun) }}</div>
                <button
                  v-if="it.action && it.actionLabel && (!it.needs || (it.needs === 'home' ? atHome : hasResident))"
                  class="ph-guide-try"
                  @click="emit('try', it.action)"
                >
                  {{ it.actionLabel.replace(/\{p\}/g, pronoun) }}
                </button>
              </li>
            </ul>
          </template>
          <p class="ph-guide-foot">之後想再看：右下角的小按鈕 ›「小屋」› 小屋怎麼玩</p>
        </div>

        <footer class="ph-guide-actions">
          <button class="ph-guide-ok" @click="emit('close')">知道了</button>
        </footer>
      </section>
    </div>
  </Transition>
</template>

<style scoped>
.ph-guide-wrap {
  position: absolute;
  inset: 0;
  z-index: 32;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  background: rgba(30, 20, 18, 0.4);
  -webkit-backdrop-filter: blur(2px);
  backdrop-filter: blur(2px);
}

.ph-guide {
  position: relative;
  width: min(100%, 480px);
  max-height: 84%;
  display: flex;
  flex-direction: column;
  background: #fffbf5;
  border-radius: 24px 24px 0 0;
  box-shadow: 0 -10px 40px rgba(30, 20, 18, 0.25);
  color: #3b2a26;
  padding-bottom: env(safe-area-inset-bottom);
}

/* 上面的小把手 */
.ph-guide::before {
  content: "";
  position: absolute;
  left: 50%;
  top: 7px;
  width: 38px;
  height: 5px;
  margin-left: -19px;
  border-radius: 999px;
  background: rgba(59, 42, 38, 0.18);
}

.ph-guide-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 18px 14px 4px 20px;
}

.ph-guide-head h2 {
  margin: 0;
  font-size: 19px;
  font-weight: 700;
}

.ph-guide-close {
  width: 34px;
  height: 34px;
  border: 0;
  border-radius: 50%;
  background: rgba(59, 42, 38, 0.08);
  color: #3b2a26;
  font-family: inherit;
  font-size: 20px;
  line-height: 1;
  cursor: pointer;
}

.ph-guide-body {
  overflow-y: auto;
  overscroll-behavior: contain;
  touch-action: pan-y;
  padding: 0 16px 8px;
  -webkit-overflow-scrolling: touch;
}

.ph-guide-sub {
  margin: 18px 4px 8px;
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.04em;
  opacity: 0.55;
}

.ph-guide-list {
  list-style: none;
  margin: 0;
  padding: 0;
  overflow: hidden;
  border-radius: 16px;
  background: #fff;
  box-shadow: 0 1px 3px rgba(59, 42, 38, 0.1);
}

.ph-guide-item {
  padding: 13px 16px;
  border-bottom: 1px solid rgba(59, 42, 38, 0.08);
}

.ph-guide-item:last-child {
  border-bottom: 0;
}

.ph-guide-q {
  font-size: 15px;
  font-weight: 600;
  line-height: 21px;
}

.ph-guide-a {
  margin-top: 3px;
  font-size: 13.5px;
  line-height: 20px;
  opacity: 0.72;
}

.ph-guide-try {
  margin-top: 9px;
  min-height: 32px;
  padding: 0 14px;
  border: 0;
  border-radius: 999px;
  background: rgba(232, 163, 61, 0.2);
  color: #7a4d0d;
  font-family: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.ph-guide-try:active {
  background: rgba(232, 163, 61, 0.34);
}

.ph-guide-foot {
  margin: 14px 4px 4px;
  font-size: 12px;
  text-align: center;
  opacity: 0.5;
}

.ph-guide-actions {
  padding: 10px 16px 14px;
}

.ph-guide-ok {
  width: 100%;
  min-height: 46px;
  border: 0;
  border-radius: 14px;
  background: #3b2a26;
  color: #fffbf5;
  font-family: inherit;
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
}

.ph-guide-enter-active,
.ph-guide-leave-active {
  transition: opacity 220ms ease;
}

.ph-guide-enter-active .ph-guide,
.ph-guide-leave-active .ph-guide {
  transition: transform 260ms cubic-bezier(0.3, 0.9, 0.3, 1);
}

.ph-guide-enter-from,
.ph-guide-leave-to {
  opacity: 0;
}

.ph-guide-enter-from .ph-guide,
.ph-guide-leave-to .ph-guide {
  transform: translateY(40px);
}
</style>
