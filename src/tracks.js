// 三條路線：器官分區、障礙物、配色。純資料，不依賴 three.js。
// 比賽中不會說出路線名稱，玩家得從障礙物猜；成績頁才揭曉。
export const OBSTACLES = {
  meat:     { name: '帶骨牛排', half: .42, fact: '沒嚼爛的大塊肉最容易卡在食道。吃慢一點，多嚼幾下。' },
  bokchoy:  { name: '青江菜', half: .38, fact: '蔬菜的膳食纖維人體消化不了，但它能幫腸道把東西往前推。' },
  corn:     { name: '玉米粒', half: .40, fact: '玉米粒的外皮是纖維素，人體沒有酵素能分解，所以常常原粒進、原粒出。' },
  boba:     { name: '珍珠', half: .34, sway: .5, fact: '珍珠是澱粉做的，消化得掉，但請先嚼。整顆吸進去可能會噎到。' },
  pill:     { name: '膠囊', half: .40, fact: '吞膠囊要配足夠的水，也別吃完馬上躺平，不然可能黏在食道上造成灼傷。' },
  fishbone: { name: '魚刺', half: .40, fact: '被魚刺卡到別吞飯硬推，可能會刺得更深。請去看耳鼻喉科。' },
  acid:     { name: '酸液泡', half: .42, fact: '陰道環境偏酸，精蟲在裡面撐不了多久，得趕快游到比較中性的子宮頸。' },
  mucus:    { name: '黏液團', half: .42, fact: '子宮頸是第一道大關卡。文獻估計約 70–85% 的精蟲會黏在這裡被淘汰。' },
  wbc:      { name: '白血球', half: .36, sway: .62, fact: '精蟲一進子宮，免疫系統就會派嗜中性球和巨噬細胞來清場。' },
  iud:      { name: '銅 T 避孕器', half: .38, fact: '銅 T 會釋放銅離子，讓精蟲游不動，是長效又可逆的避孕方式。' },
  cilia:    { name: '纖毛叢', half: .42, fact: '輸卵管內壁長滿纖毛，會打出強勁水流，精蟲得在水流裡掙扎前進。' },
  poop:     { name: '深咖啡色塊', half: .38, fact: '健康的便便大約七成五是水。咖啡色來自膽紅素被腸道細菌分解後的產物。' },
  enoki:    { name: '金針菇', half: .36, fact: '金針菇的細胞壁含幾丁質，很難消化，所以人稱 See You Tomorrow。' },
  gas:      { name: '屁泡泡', half: .38, sway: .55, fact: '屁大多是沒有味道的氣體，臭味只來自極少量的含硫化合物。' },
  probiotic:{ name: '益生菌團', half: .38, fact: '大腸裡住著數十兆個細菌，它們會幫忙分解你消化不了的纖維。' },
};

// fold: 內壁皺褶樣式；wall/fog: 內壁與霧色；w: 障礙物出現權重
export const TRACKS = {
  esophagus: {
    name: '食道', real: false,
    yaw: [.74, 600, .20, 190], pitch: [-.10, .26, 270, .14, 97], gap: [44, 36],
    zones: [
      { to: .14, name: '口腔', fold: 'smooth', wall: '#ff8d86', fog: '#8e2338', decor: 'teeth', w: { corn: 2, bokchoy: 2, boba: 1 } },
      { to: .62, name: '食道', fold: 'long', wall: '#ff7f74', fog: '#80203a', w: { meat: 3, bokchoy: 3, corn: 2, boba: 2, pill: 2, fishbone: 2 } },
      { to: .84, name: '胃', fold: 'rugae', wall: '#ff9a5e', fog: '#8a3318', w: { meat: 3, corn: 2, boba: 2, pill: 1, fishbone: 2, bokchoy: 1 } },
      { to: 1, name: '神祕捷徑', fold: 'smooth', wall: '#c98bff', fog: '#4c2390', w: { boba: 3, meat: 2, fishbone: 2, corn: 2 } },
    ],
  },
  uterus: {
    name: '子宮', real: true,
    yaw: [.70, 680, .18, 210], pitch: [.10, .24, 310, .12, 113], gap: [42, 34],
    zones: [
      { to: .22, name: '陰道', fold: 'rugae', wall: '#ff86a0', fog: '#8c1f4c', w: { acid: 4, mucus: 1 } },
      { to: .40, name: '子宮頸', fold: 'long', wall: '#ff9fb4', fog: '#93315f', w: { mucus: 5, acid: 1, wbc: 1 } },
      { to: .68, name: '子宮腔', fold: 'smooth', wall: '#ff6f8d', fog: '#7c1642', w: { wbc: 4, iud: 2, mucus: 1 } },
      { to: 1, name: '輸卵管', fold: 'long', wall: '#ffab8f', fog: '#8d3150', decor: 'cilia', w: { cilia: 5, wbc: 2, mucus: 1 } },
    ],
  },
  intestine: {
    name: '腸道', real: false,
    yaw: [.84, 520, .22, 170], pitch: [.0, .34, 230, .18, 89], gap: [40, 32],
    zones: [
      { to: .16, name: '直腸', fold: 'smooth', wall: '#e8806a', fog: '#5e2418', w: { poop: 4, corn: 1 } },
      { to: .58, name: '大腸', fold: 'haustra', wall: '#d98a63', fog: '#54260f', w: { poop: 4, gas: 3, corn: 2, enoki: 2, probiotic: 1 } },
      { to: .86, name: '小腸', fold: 'ring', wall: '#ff9d7a', fog: '#7a2f20', decor: 'villi', w: { enoki: 3, probiotic: 3, corn: 3, gas: 1 } },
      { to: 1, name: '神祕捷徑', fold: 'smooth', wall: '#7fb8ff', fog: '#1f3a8c', w: { poop: 2, enoki: 2, gas: 2, probiotic: 1 } },
    ],
  },
};
export const TRACK_IDS = Object.keys(TRACKS);
export const zoneIndex = (track, p) => { const i = track.zones.findIndex(z => p < z.to); return i < 0 ? track.zones.length - 1 : i; };
export const trackObstacles = (track) => [...new Set(track.zones.flatMap(z => Object.keys(z.w)))];

export const TOILET_ODDS = .75; // 食道、腸道有 75% 掉進馬桶；子宮一定有卵子 → 整體剛好 50%
export const END_FACTS = {
  egg: [
    '其實受精不在卵巢，是在輸卵管的壺腹部。卵巢只負責把卵子送出來。',
    '在子宮裡，精蟲主要不是靠自己游，而是搭子宮收縮的水流「衝浪」過去。',
    '最後能游到輸卵管上段的精蟲，大約只有出發時的 0.001% 到 0.1%。',
  ],
  late: ['第一隻精蟲進去之後，卵子外層會立刻變質變硬，把後面的全部擋在門外。'],
  toilet: ['男生沒有卵巢，有的是睪丸，每天可以製造上億隻精蟲。沖掉一批，明天還有。'],
};
export const RIVALS = ['隔壁老王', '衝很快', '第二就好', '加班仔', '純路過', '沒在怕', '阿尾', '迷路中', '先不要', '吃飽沒', '等等我'];
