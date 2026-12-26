# 翠鳥飛過景美溪｜3D 河川探索遊戲

垃圾漂進溪裡，小水滴快要忘記自己是誰了。陪小藍鳥從石碇的雙溪口出發，飛過深坑、木柵、景美，一路飛到新店溪匯流口，把景美溪的記憶找回來。沿途飛進光柱解鎖 9 則景美溪知識、低飛撿起 7 種垃圾並學會分類，最後挑戰 9 題小測驗。

## 故事與淨溪

- 小藍鳥、小水滴、河爺爺的對話放在 `js/story.js`。開場和結局要自己按下一句，途中的對話用氣泡出現，不打斷飛行。角色和情節是創作，提到的河川知識都來自有來源的知識卡。
- 撿起垃圾時會提示正確的處理方式。撿得越多，溪水顏色越清；這是遊戲的表現方式，實際水質還受生活污水、農業與養殖廢水影響（見「恆光橋・水質觀察」）。
- 左上「📖」或「🧹」可以打開河川筆記，重看找到的知識和垃圾圖鑑。
- 小藍鳥是原創角色，外形和真正的翠鳥不同。

由「志同道河」團隊製作，作為河川永續教育教材。

## 怎麼玩

| 動作 | 手機 | 電腦 |
| --- | --- | --- |
| 前進／轉彎 | 手指按住畫面左半邊任何地方（浮動搖桿） | WASD 或方向鍵 |
| 上升／下降 | 右下 ▲ ▼ 按鈕 | 空白鍵／Shift（或 E／Q） |
| 自動導航 | 左上「🧭 自動」切換 | 同左 |
| 設定、資料來源 | 左上「⚙️ 📚」 | 同左 |

- 自動導航開啟時，只要往前推，翠鳥就會自己轉向下一個知識光柱。
- 進度會自動存在瀏覽器裡，關掉再開可以「繼續飛行」；設定裡可清除進度。
- 結算有三顆星：完成知識收集 1 顆、測驗答對 6 題以上 1 顆、測驗全對且撿起八成以上垃圾 1 顆。

## 遊戲設計優化（參考的 skill 與指南）

| 參考來源 | 套用到遊戲的做法 |
| --- | --- |
| [game-feel skill](https://claudeskills.info/skills/gamedev-skills/awesome-gamedev-agent-skills/game-feel/)（gamedev-skills） | 回饋分級：撿垃圾是小回饋（水花粒子、擠壓回彈、輕震、音效、計數跳動），進光柱是大回饋（金色粒子爆發、0.1 秒頓幀、視角衝擊、震動、和弦）；擠壓伸展用 easeOutBack 回彈；頓幀用真實時間計時；提供「減少畫面晃動」 |
| [Apple HIG：Game controls](https://developer.apple.com/design/human-interface-guidelines/game-controls) | 浮動搖桿（拇指按哪裡就出現在哪裡）、左手移動右手動作、按鈕 ≥ 44pt 且有按下狀態、避開瀏海與 Home 條（safe-area）、次要選單放上方 |
| [Descenders 手機操作設計](https://www.gamedeveloper.com/game-platforms/deep-dive-creating-the-touch-controls-for-descenders-on-mobile)（Game Developer） | 畫面上的元件越少越好：只留一個搖桿和兩個高度鍵，資料來源收進設定 |
| [build-mobile-threejs-games](https://tessl.io/registry/skills/github/MengTo/Skills/build-mobile-threejs-games)（MengTo） | 直向橫向都能玩、旋轉不重置進度、切到背景自動暫停、音效在第一次觸碰後才啟動、低階裝置畫質選項 |
| [optimize-threejs-games](https://tessl.io/registry/skills/github/MengTo/Skills/optimize-threejs-games)、[threejs-performance](https://tessl.io/registry/skills/github/CloudAI-X/threejs-skills/threejs-performance) | 粒子用物件池且有上限、迴圈內不配置新物件、靜態物件關閉 matrixAutoUpdate、小地圖降到 15 FPS 更新、載入時 `compileAsync` 預先編譯著色器、像素比上限 2、偵測到低於 40 FPS 自動降畫質 |
| 新手引導（一次教一件事） | 依序提示：往前飛 → 跟著箭頭找光柱 → 按 ▼ 撿垃圾，玩家做到才進下一步 |

## 資料正確性原則

- 遊戲中的每一則知識卡與測驗題，都在 `js/data.js` 註明資料來源，並在遊戲中直接附上連結。
- 不自行編造數據；找不到可靠來源的內容（例如景美溪原生魚種名錄）就不放進遊戲。
- 地圖是依經緯度**概略換算的示意圖**：河道走向、上下游順序與各地點的相對位置符合實際，但比例、河寬、地形高度都經過簡化與放大，不可作為測量用途。
- 資料數字若不同來源有差異，會同時呈現並註明出處（例如長度：維基百科 28.25 公里；臺北市立動物園「將近 30 公里」）。

## 資料來源

1. 臺北市文山區公所，《文山區志》卷一 土地篇 第五章 地名（景美／梘尾、木柵地名由來、溪仔口）
   https://www-ws.gov.taipei/001/Upload/320/relfile/15588/2523406/a1eb847f-6c2c-4f24-89fd-bb7fbcf49a8a.pdf
2. 臺北市文山區公所，《文山區志》大事記（1978 堤防、1979 歐敏颱風、1984 六三豪雨、1986 動物園開幕）
   https://www-ws.gov.taipei/001/Upload/public/MMO//WSDO/book_bottom.pdf
3. 臺北市政府工務局水利工程處，《臺北市河濱生態導覽手冊》（昔日交通要道、福和河濱公園水柳濱溪植群）
   https://www-ws.gov.taipei/001/Upload/730/ebook/ebook_2594724//pdf/full.pdf
4. 臺北市立動物園，〈景美溪鴨鴨放流比賽——檢視景美溪五年來的水質變化〉（2008，水質、翠鳥、外來種魚類）
   https://www.zoo.gov.taipei/News_Content.aspx?n=BD065B2FA7782989&sms=72544237BBE4C5F6&s=315DF426113AB82C
5. 社團法人台北市野鳥學會，臺北國際賞鳥博覽會〈景美站－景美溪〉（上游源流、流經行政區、匯流點、河運、96 種鳥類）
   https://www.birdfair.org.tw/OnePage.aspx?tid=152&id=192
6. 中國時報，〈瀕絕黃鸝 現身景美溪〉（2014/01/07）
   https://www.chinatimes.com/realtimenews/20140107000531-260503
7. 快樂動物電子報，〈景美溪特刊（中）〉（2005，臺北市文山社區大學采風社撰文；醉夢溪匯流位置）
   https://enews.url.com.tw/enews/37078
8. Wikipedia, *Jingmei River*（長度 28.25 km、流域面積 113.72 km²、匯流位置）
   https://en.wikipedia.org/wiki/Jingmei_River
9. 環境部，《一般廢棄物回收項目排出方式》（垃圾圖鑑與分類題；實際排出方式依各縣市環保局規定為準）
   https://recycle.moenv.gov.tw/QA/pdf/%E4%B8%80%E8%88%AC%E5%BB%A2%E6%A3%84%E7%89%A9%E5%9B%9E%E6%94%B6%E9%A0%85%E7%9B%AE%E6%8E%92%E5%87%BA%E6%96%B9%E5%BC%8F.pdf

> 想補充或更正資料：修改 `js/data.js` 中的 `STATIONS`、`TRASH_TYPES`、`QUIZ` 與 `SOURCES` 即可，每一則內容都要附上至少一個來源。

## 技術

- 純靜態網站，不需要建置步驟：`index.html` + `js/*.js` + `style.css`
- 3D 引擎：[three.js](https://threejs.org/) r170（已放在 `vendor/`，MIT 授權，不依賴外部 CDN）
- 手機效能：InstancedMesh 繪製樹木與房屋、無即時陰影、霧化遠景、依裝置調整解析度，偵測到低於 40 FPS 時自動降低畫質
- 所有 3D 模型（小藍鳥 `js/bird.js`、垃圾與小水滴 `js/props.js`、地形、河道）與音效（WebAudio 即時合成）皆以程式產生，無外部素材

### 本機執行

```bash
python3 -m http.server 8080
# 打開 http://localhost:8080
```

### 部署到 Vercel

在 Vercel「Add New → Project」匯入這個 GitHub repo，Framework Preset 選 **Other**，不用填 Build Command，直接 Deploy。之後推送到 `main` 就會自動重新部署。
