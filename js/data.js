// 景美溪 3D 探索：所有遊戲內知識內容與資料來源
// 規則：每一則知識都必須對應下方 SOURCES 中的至少一個來源，不自行編造數據。
// 地圖座標為依經緯度概略換算的「示意位置」，非精確測量。

export const SOURCES = {
  wiki: {
    title: 'Jingmei River（英文維基百科條目）',
    publisher: 'Wikipedia',
    url: 'https://en.wikipedia.org/wiki/Jingmei_River',
  },
  wenshanPlace: {
    title: '文山區志 卷一 土地篇 第五章 地名',
    publisher: '臺北市文山區公所',
    url: 'https://www-ws.gov.taipei/001/Upload/320/relfile/15588/2523406/a1eb847f-6c2c-4f24-89fd-bb7fbcf49a8a.pdf',
  },
  wenshanEvents: {
    title: '文山區志 大事記',
    publisher: '臺北市文山區公所',
    url: 'https://www-ws.gov.taipei/001/Upload/public/MMO//WSDO/book_bottom.pdf',
  },
  heoGuide: {
    title: '臺北市河濱生態導覽手冊',
    publisher: '臺北市政府工務局水利工程處',
    url: 'https://www-ws.gov.taipei/001/Upload/730/ebook/ebook_2594724//pdf/full.pdf',
  },
  zoo2008: {
    title: '景美溪鴨鴨放流比賽——檢視景美溪五年來的水質變化（2008 年新聞稿）',
    publisher: '臺北市立動物園',
    url: 'https://www.zoo.gov.taipei/News_Content.aspx?n=BD065B2FA7782989&sms=72544237BBE4C5F6&s=315DF426113AB82C',
  },
  birdfair: {
    title: '臺北國際賞鳥博覽會：景美站－景美溪',
    publisher: '社團法人台北市野鳥學會',
    url: 'https://www.birdfair.org.tw/OnePage.aspx?tid=152&id=192',
  },
  chinatimes2014: {
    title: '瀕絕黃鸝 現身景美溪（2014/01/07）',
    publisher: '中國時報',
    url: 'https://www.chinatimes.com/realtimenews/20140107000531-260503',
  },
  community2005: {
    title: '景美溪特刊（中）：地形多樣、生物豐富（2005）',
    publisher: '快樂動物電子報（臺北市文山社區大學采風社 撰文）',
    url: 'https://enews.url.com.tw/enews/37078',
  },
  recycle: {
    title: '一般廢棄物回收項目排出方式',
    publisher: '環境部',
    url: 'https://recycle.moenv.gov.tw/QA/pdf/%E4%B8%80%E8%88%AC%E5%BB%A2%E6%A3%84%E7%89%A9%E5%9B%9E%E6%94%B6%E9%A0%85%E7%9B%AE%E6%8E%92%E5%87%BA%E6%96%B9%E5%BC%8F.pdf',
  },
};

// 漂流垃圾：name 名稱、how 撿起時的簡短提示、text 圖鑑說明
// 實際排出方式依各縣市環保局規定為準
export const TRASH_TYPES = [
  { id: 'bottle', name: '寶特瓶', how: '倒空、清洗、壓扁再回收', text: '塑膠容器要先倒空、清洗、壓扁，再交給資源回收車。', sources: ['recycle'] },
  { id: 'bag', name: '塑膠袋', how: '乾淨的回收，髒的丟垃圾', text: '乾淨、沒有油漬的單一材質塑膠袋可以回收。沾到湯汁或油的不行，要當一般垃圾。各縣市規定可能不同。', sources: ['recycle'] },
  { id: 'can', name: '鋁罐', how: '倒空、沖一下、壓扁再回收', text: '飲料鋁罐要先倒空，用水沖一下，壓扁後回收。', sources: ['recycle'] },
  { id: 'cup', name: '塑膠飲料杯', how: '倒空、清洗再回收，吸管丟垃圾', text: '塑膠杯要倒空、清洗後回收。塑膠吸管不能回收，要當一般垃圾。', sources: ['recycle'] },
  { id: 'box', name: '紙餐盒', how: '剩菜倒廚餘，擦乾淨再回收', text: '先把剩菜、剩飯倒進廚餘桶，再把餐盒稍微擦拭或沖洗，就能回收。', sources: ['recycle'] },
  { id: 'battery', name: '廢電池', how: '交給資源回收車或超商', text: '乾電池要單獨回收，不能混進垃圾。可以交給資源回收車，也可以拿到連鎖超商、超市或量販店。', sources: ['recycle'] },
  { id: 'tyre', name: '廢輪胎', how: '請大人交給資源回收車', text: '家裡的廢輪胎可以交給資源回收車。在溪邊看到大型垃圾，請大人幫忙通報，不要自己下水搬。', sources: ['recycle'] },
];

// 河道示意路徑（經度, 緯度），由上游（石碇）到匯流口（新店溪）
export const RIVER_LONLAT = [
  [121.662, 24.9905],
  [121.650, 24.9930],
  [121.638, 24.9975],
  [121.626, 25.0010],
  [121.615, 25.0030],
  [121.606, 25.0000],
  [121.597, 24.9965],
  [121.588, 24.9985],
  [121.580, 24.9960],
  [121.574, 24.9915],
  [121.566, 24.9895],
  [121.558, 24.9890],
  [121.550, 24.9905],
  [121.543, 24.9935],
  [121.538, 24.9970],
  [121.5339, 25.0003],
];

// 上游兩條源流（示意）：在雙溪口匯流
export const TRIBUTARIES = [
  { name: '永定溪', lonlat: [[121.668, 25.012], [121.666, 25.000], [121.662, 24.9905]] },
  { name: '石碇溪', lonlat: [[121.690, 24.982], [121.676, 24.986], [121.662, 24.9905]] },
  { name: '醉夢溪（指南溪）', lonlat: [[121.582, 24.978], [121.577, 24.985], [121.574, 24.9915]] },
];

// 新店溪（示意，於景美溪匯流口附近南北向流過）
export const XINDIAN_LONLAT = [
  [121.548, 24.965],
  [121.540, 24.982],
  [121.5335, 24.9995],
  [121.526, 25.012],
  [121.518, 25.022],
];

export const STATIONS = [
  {
    id: 'source',
    name: '雙溪口・源流',
    lonlat: [121.661, 24.9910],
    icon: '⛰️',
    text:
      '景美溪的上游由「石碇溪」與「永定溪」匯集而成，石碇溪一帶就是淡蘭古道經過的地方。之後溪水流經新北市石碇區、深坑區，再進入臺北市文山區。',
    sources: ['birdfair'],
  },
  {
    id: 'length',
    name: '景美溪有多長？',
    lonlat: [121.638, 24.9975],
    icon: '📏',
    text:
      '依維基百科資料，景美溪全長約 28.25 公里、流域面積約 113.72 平方公里，屬於淡水河水系，是新店溪的支流。臺北市立動物園的介紹也提到，溪水從水源地「旅行」到文山地區，流經將近 30 公里。',
    sources: ['wiki', 'zoo2008'],
  },
  {
    id: 'shenkeng',
    name: '深坑・溪上的運輸路',
    lonlat: [121.615, 25.0030],
    icon: '⛵',
    text:
      '在鐵路與公路普及前，河流就是交通要道。石碇、深坑的茶葉等物產，會用船沿景美溪運到景美、公館；1921 年萬新線鐵路通車後，才逐漸取代水運。臺北市水利處也指出，新店溪與景美溪過去是臺北市區與烏來、深坑、石碇往來的重要通路。',
    sources: ['birdfair', 'heoGuide'],
  },
  {
    id: 'zoo',
    name: '木柵・動物園旁',
    lonlat: [121.586, 24.9982],
    icon: '🦒',
    text:
      '「木柵」地名的由來，是早年漢人移墾時「以木樁圍柵，防禦原住民之侵襲」。臺北市立動物園的新園區就位在景美溪畔的木柵，於 1986 年 10 月 31 日開幕，1987 年元旦正式全面開放。',
    sources: ['wenshanPlace', 'wenshanEvents'],
  },
  {
    id: 'flood',
    name: '政大・道南橋與水患',
    lonlat: [121.5745, 24.9915],
    icon: '🌊',
    text:
      '醉夢溪（指南溪）在政大附近匯入景美溪。這一帶過去常淹水：1979 年歐敏颱風時，政大附近淹水約一公尺；1978 年興築景美溪左右岸堤防；1984 年「六三豪雨」時，道南橋兩側缺口成了溢水處。堤防與抽水站就是為了防洪而建。',
    sources: ['wenshanEvents', 'community2005'],
  },
  {
    id: 'quality',
    name: '恆光橋・水質觀察',
    lonlat: [121.563, 24.9893],
    icon: '🔬',
    text:
      '臺北市立動物園 2008 年的資料指出：恆光橋段溪水溶氧量為 4，屬中度污染；污染來源包括家庭廢水、養殖業廢水與上游農業用水。對水質很挑剔的翠鳥，在污染嚴重的溪仔口不曾被發現，而耐污染的外來種琵琶鼠、吳郭魚卻隨處可見。',
    sources: ['zoo2008'],
  },
  {
    id: 'liugong',
    name: '景美・梘尾與瑠公圳',
    lonlat: [121.544, 24.9930],
    icon: '🏗️',
    text:
      '清代開鑿的瑠公圳要跨越景美溪，於是架設了引水的「梘」（水橋）。梘的頭在新店稱「梘頭」，尾端在景美稱「梘尾」；「梘尾」臺語音與「景尾」相同，這就是「景美」地名的由來。',
    sources: ['wenshanPlace'],
  },
  {
    id: 'birds',
    name: '景美河濱公園・賞鳥',
    lonlat: [121.5385, 24.9968],
    icon: '🐦',
    text:
      '台北市野鳥學會整理的 eBird 資料顯示，景美河濱公園／萬慶公園一帶共記錄 96 種鳥類，包括翠鳥、池鷺、魚鷹、台灣藍鵲等，最著名的是曾有保育類的黃鸝出現並育雛。',
    sources: ['birdfair', 'chinatimes2014'],
  },
  {
    id: 'mouth',
    name: '匯流口・新店溪',
    lonlat: [121.5345, 24.9998],
    icon: '🤝',
    text:
      '景美溪在臺北市文山區與新北市永和區交界、福和橋上游處匯入新店溪（福和棒壘球場附近）。清代這裡的地名叫「溪仔口」，指新店溪與景美溪交匯處東岸。匯流口附近的福和河濱公園，還保有以水柳為主的原生濱溪植群。',
    sources: ['wiki', 'birdfair', 'wenshanPlace', 'heoGuide'],
  },
];

export const QUIZ = [
  {
    q: '「景美」這個地名，和下列哪一項水利設施有關？',
    options: ['瑠公圳跨越景美溪的「梘」', '翡翠水庫', '石門水庫', '大埤湖'],
    answer: 0,
    sources: ['wenshanPlace'],
  },
  {
    q: '景美溪的上游，是由哪兩條溪匯集而成？',
    options: ['基隆河與雙溪', '石碇溪與永定溪', '北勢溪與南勢溪', '大漢溪與三峽河'],
    answer: 1,
    sources: ['birdfair'],
  },
  {
    q: '景美溪最後匯入哪一條河？',
    options: ['基隆河', '大漢溪', '新店溪', '蘭陽溪'],
    answer: 2,
    sources: ['wiki'],
  },
  {
    q: '依維基百科資料，景美溪全長大約多少？',
    options: ['約 8 公里', '約 28 公里', '約 80 公里', '約 158 公里'],
    answer: 1,
    sources: ['wiki'],
  },
  {
    q: '在鐵路普及以前，石碇、深坑的茶葉怎麼運到景美、公館？',
    options: ['用船沿著景美溪運送', '用飛機', '用捷運', '用纜車'],
    answer: 0,
    sources: ['birdfair'],
  },
  {
    q: '2008 年動物園的觀察中，在污染嚴重的溪仔口「找不到」哪種鳥？',
    options: ['綠繡眼', '麻雀', '翠鳥', '白頭翁'],
    answer: 2,
    sources: ['zoo2008'],
  },
  {
    q: '「木柵」這個地名的由來是？',
    options: ['盛產木材', '以木樁圍柵防禦', '有一座木造橋', '木柵動物園的名字'],
    answer: 1,
    sources: ['wenshanPlace'],
  },
  {
    q: '撿到一顆廢電池，該怎麼處理？',
    options: ['混進一般垃圾', '埋在溪邊的土裡', '交給資源回收車或連鎖超商', '和紙類一起回收'],
    answer: 2,
    sources: ['recycle'],
  },
  {
    q: '沾滿湯汁的塑膠袋，應該丟到哪裡？',
    options: ['資源回收', '一般垃圾', '廚餘桶', '水溝'],
    answer: 1,
    sources: ['recycle'],
  },
];
