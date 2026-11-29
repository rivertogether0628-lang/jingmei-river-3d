# 翠鳥飛過景美溪｜3D 河川探索遊戲

扮演一隻翠鳥，從石碇的雙溪口出發，沿著景美溪飛過深坑、木柵、景美，一路飛到新店溪匯流口。沿途飛進光柱解鎖 9 則景美溪知識、低飛撿起溪面垃圾，最後挑戰 7 題小測驗。

由「志同道河」團隊製作，作為河川永續教育教材。

## 怎麼玩

| 動作 | 手機 | 電腦 |
| --- | --- | --- |
| 前進／轉彎 | 左下虛擬搖桿 | WASD 或方向鍵 |
| 上升／下降 | 右下 ▲ ▼ 按鈕 | 空白鍵／Shift（或 E／Q） |
| 自動導航 | 左上「🧭 自動」切換 | 同左 |
| 資料來源 | 左上「📚」 | 同左 |

自動導航開啟時，只要往前推搖桿，翠鳥就會自己轉向下一個知識光柱。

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

> 想補充或更正資料：修改 `js/data.js` 中的 `STATIONS`、`QUIZ` 與 `SOURCES` 即可，每一則內容都要附上至少一個來源。

## 技術

- 純靜態網站，不需要建置步驟：`index.html` + `js/*.js` + `style.css`
- 3D 引擎：[three.js](https://threejs.org/) r170（已放在 `vendor/`，MIT 授權，不依賴外部 CDN）
- 手機效能：InstancedMesh 繪製樹木與房屋、無即時陰影、霧化遠景、依裝置調整解析度，偵測到低於 40 FPS 時自動降低畫質
- 所有 3D 模型（翠鳥、地形、河道）皆以程式產生，無外部素材

### 本機執行

```bash
python3 -m http.server 8080
# 打開 http://localhost:8080
```

### 部署到 Vercel

在 Vercel「Add New → Project」匯入這個 GitHub repo，Framework Preset 選 **Other**，不用填 Build Command，直接 Deploy。之後推送到 `main` 就會自動重新部署。
