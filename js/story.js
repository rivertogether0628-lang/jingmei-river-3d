// 故事對話。角色和情節是創作；提到的河川知識都來自 data.js 裡有來源的知識卡。
export const WHO = {
  bird: { name: '小藍鳥', svg: '<circle cx="32" cy="34" r="24" fill="#1fa9ae"/><path d="M27 12 32 2l6 10z" fill="#5fd8d3"/><path d="M12 42q20-8 40 0-4 16-20 16T12 42z" fill="#f6fbff"/><circle cx="23" cy="32" r="7" fill="#0c2230"/><circle cx="41" cy="32" r="7" fill="#0c2230"/><circle cx="23" cy="33" r="5" fill="#2fae62"/><circle cx="41" cy="33" r="5" fill="#2fae62"/><circle cx="21" cy="30" r="2" fill="#fff"/><circle cx="39" cy="30" r="2" fill="#fff"/><path d="m27 40 5 6 5-6z" fill="#f4a62e"/>' },
  drop: { name: '小水滴', svg: '<path d="M32 3C20 22 11 30 11 41a21 21 0 0 0 42 0C53 30 44 22 32 3z" fill="#5ccdf2"/><path d="M20 40c0-6 4-11 7-15" stroke="#d8f6ff" stroke-width="4" fill="none" stroke-linecap="round"/><circle cx="25" cy="42" r="3.4" fill="#0a3550"/><circle cx="40" cy="42" r="3.4" fill="#0a3550"/><path d="M28 49q4 4 8 0" stroke="#0a3550" stroke-width="2.5" fill="none" stroke-linecap="round"/>' },
  grandpa: { name: '河爺爺', svg: '<circle cx="32" cy="30" r="20" fill="#eec39a"/><path d="M12 26Q14 8 32 8t20 18q-9-8-20-8t-20 8z" fill="#4f8f6a"/><path d="M14 34q2 26 18 27 16-1 18-27-6 7-18 5-12 2-18-5z" fill="#f4f7f5"/><circle cx="25" cy="30" r="2.6" fill="#33241a"/><circle cx="39" cy="30" r="2.6" fill="#33241a"/><path d="M20 25q5-4 9 0m6 0q5-4 9 0" stroke="#f4f7f5" stroke-width="3" fill="none"/>' },
};

export const INTRO = [
  ['drop', '小藍鳥，你聽得到我嗎？'],
  ['bird', '咦，是一顆小水滴！你怎麼灰灰的？'],
  ['drop', '我是景美溪的記憶。垃圾一直漂進溪裡，我快要忘記自己從哪裡來了。'],
  ['bird', '那我們沿著溪往下飛，把記憶一段一段找回來！'],
  ['drop', '光柱裡藏著我的記憶。看到垃圾，也請你飛低一點，幫我撿起來。'],
];

// 關掉知識卡之後，邊飛邊出現的對話
export const AFTER = {
  source: [['drop', '我想起來了！我是石碇溪和永定溪一起變成的。'], ['bird', '原來你有兩個起點。走，往下游飛！']],
  length: [['bird', '將近 30 公里，好長的路！'], ['grandpa', '我是河爺爺，這條路我每天都在走。']],
  shenkeng: [['grandpa', '以前的船載著茶葉，從我身上慢慢划過去。'], ['drop', '難怪我記得茶的香味！']],
  zoo: [['bird', '「木柵」原來真的是木頭圍成的柵欄。'], ['drop', '現在溪邊還住了一整座動物園。']],
  flood: [['grandpa', '雨下得太大，我也管不住自己。'], ['bird', '所以大家蓋了堤防和抽水站。']],
  quality: [['bird', '水太髒的地方，我們翠鳥待不住。'], ['drop', '撿垃圾是第一步，家裡和農場排出的廢水也要處理好。']],
  liugong: [['drop', '以前有人替水蓋了一座橋，讓它從我頭上過去！'], ['grandpa', '「梘尾」唸著唸著，就成了「景美」。']],
  birds: [['bird', '96 種鳥！這裡根本是我們的大社區。'], ['drop', '你聞到了嗎？新店溪就在前面。']],
  mouth: [['drop', '兩條溪在這裡牽手了。'], ['bird', '再找找看，還有沒有漏掉的光柱。']],
};

// 清理進度（撿到的比例）→ 小水滴的反應
export const CLEANED = [
  [1 / 3, 'drop', '溪水沒那麼灰了，謝謝你！'],
  [2 / 3, 'drop', '我開始看得見溪底的石頭了。'],
];

export const ending = (allClean) => [
  ['drop', '我全部想起來了！我是景美溪，從石碇一路流到新店溪。'],
  allClean
    ? ['drop', '你還把漂在水上的垃圾都撿走了，我又看得見天空了。']
    : ['drop', '水面上還有一些垃圾，等一下再陪我飛一趟好嗎？'],
  ['grandpa', '有人記得這條溪，它才會有人照顧。'],
  ['bird', '那我要考考大家，看誰記得最多！'],
];
