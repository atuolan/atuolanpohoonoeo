# 像素小屋的圖

## 房間和家具：全部用程式畫

四間房（客廳、臥室、廚房、浴室）都是 130×282。先畫空房間（牆、護牆板、地板），家具再一件一件畫好放上去：

```
python3 -I scripts/pixel-house/draw_rooms.py                    # 畫好寫進 public/pixel-house/<房間>/
python3 -I scripts/pixel-house/draw_rooms.py --preview <資料夾>  # 只出預覽圖（空房間、白天、晚上），不動 public
python3 -I scripts/pixel-house/draw_rooms.py --preview <資料夾> kitchen   # 只看一間
```

- `draw/kit.py`：畫布、色票（四間共用）、形狀、自動描外框、空房間的牆和地板
- `draw/common.py`：幾間都用到的家具（窗戶、窗簾、掛鐘、門、電視、盆栽、杯子…）
- `draw/living.py`、`bedroom.py`、`kitchen.py`、`bath.py`：每間的家具和擺在哪
- 輸出：`wall.png`、`wainscot.png`（護牆板；浴室是下半的磁磚牆）、`floor.png`、`items/<id>.png`、`layout.json`
- 晚上的窗戶（`items/window-night.png`）、有信的信箱（`items/mailbox-full.png`）、他睡覺時的床（`items/bed-sleep.png`）也是這支一起畫的

改一件家具：改那個函式，跑一次預覽看看，再跑一次不帶 `--preview` 的寫進去。

加一件家具：在那間的 `build()` 裡 `r.add("<id>", "<名字>", <圖>, <x>, bottom=<底部那列>)`。
掛在牆上的要把 id 加進 `houseData.ts` 的 `WALL_ITEMS`；點了要打開 App 的加進 `FURNITURE_ACTIONS`。
已經有的 id 不要改名（使用者搬過的位置、他做事時站哪，都是跟著 id 走）。

### 窗外的風景、房間中間的隔牆

`draw/view.py`：跟四間房一起畫，輸出 `public/pixel-house/view/`。

- `day.png`、`dusk.png`、`night.png` 是夏天，`<時間>-spring／autumn／winter.png` 是另外三季（只改 `SEASONS` 裡的顏色）：160×144，由上往下三層（天空、遠山、近處的小鎮），每層 160×48，左右要接得起來。滑動房間時三層各走各的速度（`roomView.ts` 的 `VIEW_FOLLOW`）
- `post-1.png`～`post-3.png`：26×282，廚房｜客廳、客廳｜臥室、臥室｜浴室中間的隔牆，滑動時從最前面掠過
- 窗戶的玻璃要是空的（透明），風景墊在後面；玻璃的位置在 `draw/common.py` 的 `glass_of` 和 `roomView.ts` 的 `glassOf`，兩邊要一起改
- 他洗澡時拉上的浴簾是 `bath/items/curtain-closed.png`（款式：`skins/bath/curtain/<款式>-closed.png`），要跟沒拉的一樣大

### 髒亂和打掃的工具

`draw/mess.py`：跟四間房一起畫，輸出 `public/pixel-house/mess/`。

- `<id>.png`：一處一張（id 是 `houseChores.ts` 的 `DIRT`），看得出是怎麼弄髒的，不要共用。`pee.png`、`poop.png` 是寵物的。立體的東西影子直接畫在圖裡（`ground()`）
- `tool-*.png`：掃把、拖把、抹布、海綿（打掃的那一下才出現）
- 改了圖的大小，`DIRT` 的 `w`、`h`（便便是 `petHome.ts` 的 `MESS_SIZE`）要一起改，`houseMess.test.ts` 會檢查
- 位置跟著旁邊那件家具（`anchor`）：平貼地上（`lies: "flat"`）、疊在家具上（`"on"`）、站在地上照底部排前後（不寫）。被家具蓋住也點得到，點的地方是另外一個透明按鈕

### 小遊戲和面板的圖

跟四間房一起畫，都收成大圖，位置寫進程式旁邊的 `.json`（不要手改）。

- `draw/food.py`、`draw/ledger.py` → `cook/food.png`：食材、菜、鍋具、爆米花、日記本、記帳的分類和小豬。畫面上用 `<FoodIcon name="…">`
- `draw/laundry.py` → `laundry/laundry.png`：洗衣服的圖。衣服畫成四階灰（`#e4e4e4 #c0c0c0 #9c9c9c #7e7e7e`），顯示時換成他衣服的顏色（`laundry/sheet.ts` 的 `tone`）；其他東西不要用到這四個灰

- `draw/tv.py` → `living/tv-shows.png`：電視上播的，一列一個節目、一格 24×14、一列 8 格照順序播。列的順序跟 `houseTv.ts` 的 `TV_SHOWS` 一樣，要一起改

### 誰在前、誰在後

程式照「腳踩在第幾列」排，不用在圖上處理（`src/components/pixelHouse/houseDepth.ts`）。畫家具時只要注意：圖的最下面一列就是它站的地方。

- 佔地（走路要繞開的那塊）是 `housePath.ts` 的 `footOf`，新家具比較特別（中間空的、很薄的）要在那裡加
- 可以跳上去、坐上去的地方在 `houseSpots.ts` 的 `SUPPORTS`
- **房間的橫條裡不要放 `<canvas>`**（寵物除外）：瀏覽器會讓畫布自成一個圖層，疊在它上面的家具全部跟著被拆開。要畫的東西先轉成圖片（`roomShade.ts`）
- 晚上的燈在 `roomLight.ts` 的 `lampsOf`，跟著家具的位置走

### 擺件（擺件商店賣的）

`draw/decor.py` 的 `DECOR` 清單：id、名字、畫的函式、價錢、預設放哪間的哪裡、是不是掛在牆上。
跑 `draw_rooms.py` 會輸出 `public/pixel-house/decor/<id>.png` 和 `decor.json`（程式讀這份）。
加一件新擺件只要畫一個函式、在 `DECOR` 加一行，商店就會出現，不用改程式。
id 不能跟房間原本的家具一樣，已經上架的 id 不要改（使用者買過的是記 id）。

### 家具的款式（換色、換花樣）

`draw/skins.py`：擺件商店「換款式」賣的。換色是拿已經畫好的家具圖，把某一組顏色（例如沙發的綠色那組）整組換成別的色調，
其他顏色（抱枕、木頭、外框）不動；原本有睡覺、有信、晚上的圖的，那幾張也一起換。換花樣是重新畫（床的條紋、點點被子）。

- 加一個換色：在 `add(...)` 那幾行加一個 `(色調, 名字)`；色調在 `TONES`
- 加一件家具的換色：`add(房間, 家具 id, 顏色組, 價錢, [...])`，顏色組是那件家具「要換的那些顏色」
- 款式一定要跟原本一樣大（不一樣大會直接報錯），換了才不會影響擺放
- 輸出 `public/pixel-house/skins/<房間>/<家具>/<款式>.png` 和 `skins/skins.json`；已經上架的款式 id 不要改（使用者買過的是記 id）

### 他睡覺時的床

`items/bed-sleep.png`：被子中間鼓起來的版本（`bedroom.py` 的 `bed(sleep=True)`）。
小人只留頭（正面、閉眼，程式自動做的）放在枕頭上，位置是 `houseData.ts` 的 `ACTS.sleep.lie`；
床的枕頭或被子位置有改，要一起調 `bulge()` 和 `lie`。

改完跑 `npx vitest run src/components/pixelHouse/houseLogic.test.ts`。

`source/living.png` 等四張是最早那版設計稿的原圖，只留著參考。

## 寵物

寵物的圖不是圖檔，是寫在程式裡的字串（一個字母一格，字母是「部位」，顏色由花色決定）：貓在 `houseCat.ts` 的 `CAT_ART`，其他在 `petArt.ts`。

貓的原稿：`source/cat-sheet.png`，使用者畫的灰白貓，一排五張（坐著｜走路 1｜走路 2｜睡覺｜吃飯），每格 49×42，照原樣存（走路朝右，坐著、睡覺、吃飯**朝左**）。
換回 `houseCat.ts` 的 `CAT_ART` 時：顏色換成字母（灰毛 b、白毛 w、粉紅 p/r/n、遠的腳 g、外框 o、反光 i），朝左的三張左右翻，
再分部位（尾巴 t/y、近的腳 f、耳朵外圈 k、睜開的眼睛 e），補上虎斑紋（s、尾巴 u），五張一起裁成 43×35。睡覺那張往下一格貼地。
睡覺的 zZ（純黑、左上角）從沒翻過的原稿拿出來成 `CAT_ZZZ`，疊在貓上面、不跟著翻。畫面上一格 6/11 點，跟狗一樣。

狗的原稿：`source/dog-sheet.png`，使用者畫的，一排五張（坐著｜走路 1｜走路 2｜睡覺｜吃飯），每格 49×42，**朝左**（照原樣存）。
換回 `petArt.ts` 的 `DOG_ART` 時：照顏色換成字母（外框 o、奶油 w、花斑 s、耳朵 k、遠的腳 g、眼睛反光 i），五張一起裁掉空白，再左右翻成朝右。
原稿沒有腮紅，遊戲裡的腮紅（r）是後來加的：坐著、吃飯兩邊各 2 格，走路、睡覺眼睛下面 2 格；換新原稿時要再補上。

第二隻狗（立耳、捲尾巴，花色「灰灰」）：`source/dog2-sheet.png`，使用者畫的，排法跟上面一樣（每格 49×42、**朝左**）。
換回 `petArt.ts` 的 `PRICK_DOG_ART`：字母跟垂耳的一樣（耳朵外框的純黑也當外框 o），左右裁 x 1～47（跟垂耳的同一段，腳底中間才對得齊），上下 8～41，再左右翻。
睡覺左上角的三個 Z（純黑）拿出來成 `PRICK_DOG_ZZZ`。哪些花色用哪套圖：`petArt.ts` 的 `DOG_ART_BY_COLOR`（沒寫的用垂耳那套）。

更多品種：只換顏色的（柴柴）直接在 `DOG_COLORS` 加調色盤、`DOG_ART_BY_COLOR` 寫用哪套圖。
要改花紋或形狀的（米格魯、黑柴、巴哥、柯基）寫在 `dog-breeds.py`：從上面兩套照規則換字母，產生 `src/components/pixelHouse/dogBreedArt.ts`（不要手改）。
原稿換了（`DOG_ART` 或 `PRICK_DOG_ART` 改過）要再跑一次 `python3 scripts/pixel-house/dog-breeds.py`。
睡覺那張的 zZ（純黑）另外拿出來成 `DOG_ZZZ`，疊在狗上面、不跟著翻。畫面上一格 6/11 點（高 18）。

## 小人

```
# 自己畫的分層小人（Aseprite 匯出 Sprite Sheet → 分割圖層，直排或橫排都可以；圖層名由底往上）
python3 -I scripts/pixel-house/split_doll.py scripts/pixel-house/source/boy-front-layers-fixed.png boy front body,eyes,blush,brows,hair,underwear,shoes,pants,shirt,jacket 01
# （boy-front-layers.png 是使用者畫的原稿，-fixed 是修過的版本）
python3 -I scripts/pixel-house/split_doll.py scripts/pixel-house/source/boy-back-layers.png boy back body,underwear,pants,shoes,shirt,jacket,hair 01
# 側面走路：格子圖（一列一層、一欄一格），畫的是往左走，往右程式左右翻
# （褲子、衣服、外套的 1~3 格是照第 0 格補畫的）
python3 -I scripts/pixel-house/split_doll.py scripts/pixel-house/source/boy-walk-layers.png boy walk body,eyes,hair,pants,shirt,jacket 01 --frames 4 --ms 150 --faces left

# 小人走路圖（暫用；女生／男生 × 向左／向右 × 6 格）
python3 -I scripts/pixel-house/extract_walk.py scripts/pixel-house/source/walk-sheet.webp public/pixel-house/chars
```

## 加一個新款式（一張長條圖）

畫一張 150×41：正面｜背面｜走路 1～4，每格 25×41（跟用戶上傳的格式一樣；只畫到走路 1 的 75×41 也可以，可以整數倍匯出）：

```
python3 -I scripts/pixel-house/add_style.py <長條圖> boy shirt 05 --name 毛衣 --price 2000
```

會切好放進 `doll/`、寫進 `doll.json` 和 `wardrobe.json`。同一個款式重跑會覆蓋。

`source/boy-styles/` 是我（Claude）畫的那幾套的長條圖，想改就在 Aseprite 裡改，再用上面的指令放回去。
`shoes_01.png` 只有走路那 4 格是新的（原本走路沒穿鞋）。

加完之後跑 `npx vitest run src/components/pixelHouse/dollAssets.test.ts`：會檢查檔案在不在、尺寸對不對、清單上的款式每個角度都有畫。

## 女生（chars/girl）

- 跟男生同一個人胚：`doll.json` 裡的身體、腮紅、眉毛、內褲直接指到 `../boy/doll/...`；男生的衣服也換個編號放進來（改男生那張，女生也會跟著變）。
- 女生自己的款式長條圖在 `source/girl-styles/`，一樣用 `add_style.py ... girl <部位> <款式>` 放回去。
- `doll.json` 的 `defaults`：沒選的部位預設穿什麼，`null` = 不穿（女生預設不穿外套）。

## 長頭髮：hairBack

垂到肩膀以下的頭髮要畫在身體後面，不然會被衣服蓋住：另外畫一張 `hairBack` 長條圖（正面｜背面｜走路，背面通常空著），
跟著同一個髮型編號、同一個髮色：

```
python3 -I scripts/pixel-house/add_style.py source/girl-styles/hairBack_01.png girl hairBack 01
```

注意：換色是拿每一層「最多的那個顏色」當主色，所以 hairBack 的主色要跟前面的頭髮一樣，外框和陰影不要比主色多。
