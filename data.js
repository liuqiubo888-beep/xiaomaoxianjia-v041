// v0.4 game data: items, monsters, shop. Numbers are first-pass and easy to tune.
(() => {
const ITEMS = {
  // consumables
  onigiri: { n: '饭团', i: 8, c: 'use', d: '饱腹 +45，生命 +15。快捷键 1。', eat: 45, hp: 15, price: 8 },
  carrot: { n: '萝卜', i: 4, c: 'use', d: '自家种的萝卜。饱腹 +15，也能喂小宠物。', eat: 15, hp: 0, sell: 2 },
  potion: { n: '小药水', e: '🧪', bg: '#ffb3c1', c: 'use', d: '恢复 40 生命。快捷键 2。', hp: 40, price: 15 },
  bigpotion: { n: '大药水', e: '⚗️', bg: '#ff8fa6', c: 'use', d: '恢复 100 生命。', hp: 100, price: 40 },
  tea: { n: '蒲公英茶', e: '🍵', bg: '#d8f5b8', c: 'use', d: '用蒲公英种子泡的茶。生命 +25、饱腹 +10。', hp: 25, eat: 10, sell: 6 },
  // capture stones (tier 1-5)
  stone_g: { n: '绿宝捕捉石', e: '', gem: '#46c35a', c: 'stone', tier: 1, d: '镶着绿宝石的圆石。能捕捉一阶小怪。', price: 10 },
  stone_b: { n: '蓝宝捕捉石', e: '', gem: '#3a8ef0', c: 'stone', tier: 2, d: '镶着蓝宝石的圆石。能捕捉二阶以下的怪物。', price: 25 },
  stone_p: { n: '紫宝捕捉石', e: '', gem: '#9a5ae0', c: 'stone', tier: 3, d: '镶着紫宝石的圆石。能捕捉三阶以下的怪物。', price: 60 },
  stone_o: { n: '橙宝捕捉石', e: '', gem: '#f08a2a', c: 'stone', tier: 4, d: '镶着橙宝石的圆石。能捕捉四阶以下（含小BOSS）。', price: 120 },
  stone_r: { n: '红宝捕捉石', e: '', gem: '#e5383a', c: 'stone', tier: 5, d: '最稀有的红宝石。几乎能捕捉一切野生怪物（大BOSS除外）。', price: 260 },
  // equipment
  staff1: { n: '木棍手杖', e: '🪵', bg: '#f2d29a', c: 'equip', slot: 'weapon', atk: 8, d: '出门徒步用的木手杖，也能敲怪。攻击 8。' },
  staff2: { n: '铜头手杖', e: '🔨', bg: '#f4c27a', c: 'equip', slot: 'weapon', atk: 13, d: '包了铜头的手杖。攻击 13。', price: 60 },
  staff3: { n: '铁心登山杖', e: '⚒️', bg: '#c9d4e0', c: 'equip', slot: 'weapon', atk: 19, d: '铁芯登山杖，又稳又重。攻击 19。', price: 150 },
  staff4: { n: '火晶法杖', e: '🔥', bg: '#ffc0a0', c: 'equip', slot: 'weapon', atk: 28, d: '阿炎用火晶打造的法杖。攻击 28。' },
  armor1: { n: '徒步外套', e: '🧥', bg: '#d8eaff', c: 'equip', slot: 'armor', def: 2, d: '耐磨的徒步外套。防御 2。', price: 40 },
  armor2: { n: '皮革护甲', e: '🦺', bg: '#f2d29a', c: 'equip', slot: 'armor', def: 4, d: '结实的皮甲。防御 4。', price: 110 },
  armor3: { n: '鳞片护甲', e: '🛡️', bg: '#c9d4e0', c: 'equip', slot: 'armor', def: 7, d: '用怪物鳞片缝的护甲。防御 7。', price: 240 },
  headlamp: { n: '头灯', i: 9, c: 'equip', slot: 'acc', d: '夜里自动点亮，照亮前方。', price: 30, keep: true },
  cloak: { n: '保暖斗篷', i: 11, c: 'equip', slot: 'acc', d: '雪山里不再冷得掉血。', price: 25, keep: true },
  // materials & quest items
  herb: { n: '草药', i: 0, c: 'mat', d: '常见的药草。', sell: 3 },
  warmherb: { n: '暖暖草', i: 2, c: 'mat', d: '雪山上的发光小草。', sell: 4 },
  coolmoss: { n: '冷却苔藓', i: 3, c: 'mat', d: '熔岩石径上的冰凉苔藓。', sell: 4 },
  rice: { n: '稻米', i: 5, c: 'mat', d: '在小屋里用 2 份稻米做 1 个饭团。', sell: 2 },
  seed_rice: { n: '稻种', i: 6, c: 'mat', d: '在家园菜地种下。', price: 4 },
  seed_carrot: { n: '萝卜种子', i: 7, c: 'mat', d: '在家园菜地种下。', price: 4 },
  icecrystal: { n: '冰晶', i: 12, c: 'mat', d: '凉凉的冰晶。', sell: 12 },
  firecrystal: { n: '火晶', i: 13, c: 'mat', d: '暖暖的火晶。', sell: 12 }
};
// region → [name, drop item name, emoji] for 1..7 (from monsters.md)
const RAW = {
  grass: [['蒲公英小绒球', '蒲公英种子', '🌼'], ['橡果刺猬', '橡果', '🌰'], ['苔石陆龟', '苔藓块', '🟩'], ['奶白野兔', '兔毛', '🐇'], ['南瓜稻草人', '小南瓜', '🎃'], ['掘土鼹鼠王', '鼹鼠金爪', '🪙'], ['大地鼹王', '大地之冠', '👑']],
  jungle: [['叶背小甲虫', '甲虫壳', '🪲'], ['果籽巨嘴鸟', '彩色羽毛', '🪶'], ['树皮穿山甲', '树皮片', '🪵'], ['卷尾蜥猴', '绿鳞片', '🦎'], ['伪装小花苞', '花蜜', '🌸'], ['藤苔树懒王', '藤蔓精华', '🌿'], ['藤蔓石虎河马', '琥珀宝石', '🟠']],
  snow: [['雪团小球', '雪花', '❄️'], ['冰片企鹅', '冰晶碎片', '🧊'], ['晶毛雪人怪', '雪怪毛', '🤍'], ['雪团冰角兔', '冰角', '🔷'], ['伪装雪人', '胡萝卜', '🥕'], ['冰鬃霜狼', '霜牙', '🦷'], ['晶牙霜象', '永冻冰核', '💠']],
  lava: [['煤灰小绒球', '煤灰', '⚫'], ['黑曜火吐蜥', '黑曜石碎片', '🔮'], ['玄武岩石蟹', '熔岩晶', '🔶'], ['余烬火蜥团', '火蜥鳞片', '🔥'], ['岩浆拟态石', '熔岩石', '🪨'], ['熔甲犀甲虫', '熔岩角', '📯'], ['火山龙龟', '火山核心', '🌋']],
  desert: [['蓝壳沙甲虫', '圣甲虫壳', '🪲'], ['刺球仙人掌', '仙人掌刺', '🌵'], ['砂岩寄居蟹', '砂岩块', '🧱'], ['大耳沙狐', '沙狐尾毛', '🦊'], ['陶罐拟态怪', '陶片', '🏺'], ['黄金项圈豺狼守卫', '金项圈碎片', '📿'], ['法老蝎狮', '法老头饰', '👑']],
  elf: [['发光小蘑菇精', '发光孢子', '🍄'], ['蝶翼猫头鹰', '蝶翼鳞粉', '🦋'], ['树皮鹿甲兽', '鹿角碎片', '🦌'], ['九尾紫狐灵', '狐灵尾毛', '🦊'], ['提灯橡果仙', '小灯笼', '🏮'], ['水晶花鹿灵', '水晶花角', '💎'], ['古树守护者', '守护者之心', '💚']],
  swamp: [['小蝌蚪蛙', '泥浆', '🟤'], ['睡莲泥龟', '睡莲叶', '🪷'], ['苔泥蟾蜍', '蟾蜍油', '🫙'], ['萤火鳗', '萤光囊', '✨'], ['浮木鳄鱼', '鳄鱼皮', '🐊'], ['灯笼蘑菇甲龟', '发光蘑菇', '🍄'], ['三头沼泽蟾王', '沼泽水晶', '💎']]
};
const LV = { grass: 1, jungle: 2, snow: 3, lava: 4, desert: 3, elf: 4, swamp: 4 };
const ROLE = ['swarm', 'ranged', 'tank', 'fast', 'mimic', 'mini', 'big'];
const BASE = { swarm: { hp: 16, atk: 5, spd: 70, h: 56, xp: 4, tier: 1 }, ranged: { hp: 24, atk: 7, spd: 60, h: 78, xp: 7, tier: 2 }, tank: { hp: 48, atk: 9, spd: 42, h: 86, xp: 10, tier: 3 },
  fast: { hp: 26, atk: 8, spd: 105, h: 80, xp: 8, tier: 2 }, mimic: { hp: 32, atk: 11, spd: 90, h: 80, xp: 10, tier: 3 },
  mini: { hp: 300, atk: 13, spd: 85, h: 128, xp: 80, tier: 4 }, big: { hp: 760, atk: 17, spd: 80, h: 196, xp: 220, tier: 9 } };
const MON = {};
for (const [reg, list] of Object.entries(RAW)) list.forEach(([n, drop, e], i) => {
  const role = ROLE[i], b = BASE[role], L = LV[reg], id = reg + '_' + (i + 1), mat = 'm_' + id;
  ITEMS[mat] = { n: drop, e, bg: '#fff0c8', c: 'mat', d: n + '掉落的素材。可以卖给商人。', sell: role === 'big' ? 60 : role === 'mini' ? 25 : 2 + L };
  MON[id] = { id, reg, n, role, idx: i + 1, lv: L, hp: Math.round(b.hp * (1 + 0.5 * (L - 1))), atk: Math.round(b.atk * (1 + 0.32 * (L - 1))), spd: b.spd, h: b.h, xp: Math.round(b.xp * (1 + 0.4 * (L - 1))),
    tier: Math.min(role === 'big' ? 9 : 5, b.tier + (L >= 3 ? 1 : 0)), drop: mat, coins: role === 'big' ? 120 : role === 'mini' ? 45 : 2 + L };
});
ITEMS.tea.from = 'm_grass_1';
const SHOP = ['onigiri', 'potion', 'bigpotion', 'stone_g', 'stone_b', 'stone_p', 'stone_o', 'seed_rice', 'seed_carrot', 'staff2', 'staff3', 'armor1', 'armor2', 'armor3', 'headlamp', 'cloak'];
const STONES = ['stone_g', 'stone_b', 'stone_p', 'stone_o', 'stone_r'];
const CATS = [['use', '消耗品'], ['mat', '材料'], ['equip', '装备'], ['stone', '捕捉石'], ['pet', '宠物'], ['char', '角色']];
window.DATA = { ITEMS, MON, SHOP, STONES, CATS, LV };
})();

// ===== v0.4.6 gear / shop data (blacksmith, stall, merchant). r = rarity 1..5 (green < blue < purple < orange < red) =====
(() => { const I = window.DATA.ITEMS;
const G = (o) => Object.assign({ c: 'equip' }, o);
const add = {
  // 刀剑 (blades raise attack; you still throw stones, the blade's power goes into every throw)
  sw1: G({ n: '青铜短剑', ic: 'sw1', e: '🗡️', r: 1, slot: 'weapon', wt: 'blade', atk: 12, price: 60, d: '新手铁匠练手打的青铜短剑。佩在腰间，扔石头更有劲。' }),
  sw2: G({ n: '精铁长剑', ic: 'sw2', e: '🗡️', r: 2, slot: 'weapon', wt: 'blade', atk: 17, crit: 3, price: 160, d: '老锤用精铁打的长剑，稳重可靠。' }),
  sw3: G({ n: '弯月弯刀', ic: 'sw3', e: '🗡️', r: 2, slot: 'weapon', wt: 'blade', atk: 15, crit: 10, price: 200, d: '弯得像月牙，出手又快又准，容易暴击。' }),
  sw4: G({ n: '紫晶骑士剑', ic: 'sw4', e: '🗡️', r: 3, slot: 'weapon', wt: 'blade', atk: 24, crit: 5, hp: 20, price: 450, d: '护手镶着紫晶的骑士剑，握着就觉得勇敢。' }),
  sw5: G({ n: '霜牙冰刃', ic: 'sw5', e: '🗡️', r: 4, slot: 'weapon', wt: 'blade', atk: 32, crit: 8, price: 900, d: '用冰鬃霜狼的牙打磨的冰刃，寒气逼人。' }),
  sw6: G({ n: '熔岩大剑', ic: 'sw6', e: '🗡️', r: 5, slot: 'weapon', wt: 'blade', atk: 42, crit: 10, val: 1600, forgeOnly: true, d: '火山熔岩淬火的传说大剑，只能在铁匠铺锻造。' }),
  // 弓箭 (bows: you shoot arrows instead of stones, longer range)
  bw1: G({ n: '猎人短弓', ic: 'bw1', e: '🏹', r: 1, slot: 'weapon', wt: 'bow', atk: 10, rng: 0.35, price: 90, d: '装备后改为射箭，射程更远。' }),
  bw2: G({ n: '藤蔓长弓', ic: 'bw2', e: '🏹', r: 2, slot: 'weapon', wt: 'bow', atk: 15, rng: 0.45, crit: 4, price: 240, d: '丛林藤蔓编成的长弓，弹性十足。' }),
  bw3: G({ n: '冰羽精灵弓', ic: 'bw3', e: '🏹', r: 3, slot: 'weapon', wt: 'bow', atk: 22, rng: 0.5, crit: 7, price: 520, d: '轻得像一片羽毛，箭矢又快又准。' }),
  bw4: G({ n: '炎龙战弓', ic: 'bw4', e: '🏹', r: 4, slot: 'weapon', wt: 'bow', atk: 30, rng: 0.6, crit: 10, price: 1100, d: '龙翼造型的战弓，射程最远。' }),
  // 服装
  of1: G({ n: '帆布冒险服', ic: 'of1', e: '🧥', r: 1, slot: 'armor', def: 2, hp: 10, price: 50, d: '结实的帆布外套，口袋很多。' }),
  of2: G({ n: '皮革猎装', ic: 'of2', e: '🦺', r: 2, slot: 'armor', def: 4, hp: 20, price: 140, d: '猎人爱穿的皮背心，配一条蓝围巾。' }),
  of3: G({ n: '林间斗篷装', ic: 'of3', e: '🧥', r: 2, slot: 'armor', def: 3, hp: 15, spd: 0.08, price: 180, d: '轻便的林间斗篷，跑得更快。' }),
  of4: G({ n: '紫纹法师袍', ic: 'of4', e: '👘', r: 3, slot: 'armor', def: 6, hp: 35, crit: 3, price: 400, d: '绣着星星的法师袍，据说能带来好运。' }),
  of5: G({ n: '熔铁铠甲', ic: 'of5', e: '🛡️', r: 4, slot: 'armor', def: 9, hp: 60, price: 850, d: '老锤的得意之作，厚实的铁甲。' }),
  of6: G({ n: '赤焰龙鳞甲', ic: 'of6', e: '🛡️', r: 5, slot: 'armor', def: 13, hp: 100, val: 1800, forgeOnly: true, d: '火蜥与卷尾蜥猴的鳞片缝成的传说铠甲。只能锻造。' }),
  // 戒指
  rg1: G({ n: '铜指环', ic: 'rg1', e: '💍', r: 1, slot: 'ring', hp: 15, price: 45, d: '镶着小绿石的铜戒指。' }),
  rg2: G({ n: '疾风戒指', ic: 'rg2', e: '💍', r: 2, slot: 'ring', spd: 0.1, price: 150, d: '戴上后脚步轻快。' }),
  rg3: G({ n: '鹰眼戒指', ic: 'rg3', e: '💍', r: 2, slot: 'ring', crit: 8, price: 180, d: '鹰眼蓝宝石，让你看清弱点。' }),
  rg4: G({ n: '紫晶力量戒', ic: 'rg4', e: '💍', r: 3, slot: 'ring', atk: 5, crit: 3, price: 420, d: '沉甸甸的紫晶戒指，力气变大了。' }),
  rg5: G({ n: '熔心红宝戒', ic: 'rg5', e: '💍', r: 4, slot: 'ring', atk: 7, crit: 6, hp: 30, price: 950, d: '红宝石里像有一小团火在跳。' }),
  rg6: G({ n: '龙魂之戒', ic: 'rg6', e: '💍', r: 5, slot: 'ring', atk: 10, crit: 8, hp: 50, spd: 0.06, val: 2000, forgeOnly: true, d: '用火山核心锻成的龙形戒指。只能锻造。' }),
  // 锻造材料
  ore: { n: '铁矿石', ic: 'ore', e: '🪨', r: 1, c: 'mat', price: 15, sell: 6, d: '强化装备用的矿石。坚硬的怪物（陆龟、石蟹、拟态怪等）会掉落。' },
  whet: { n: '磨刀石', ic: 'whet', e: '🧱', r: 1, c: 'mat', price: 20, sell: 8, d: '强化武器用。' },
  ingot: { n: '精金锭', ic: 'ingot', e: '🥇', r: 3, c: 'mat', sell: 40, d: '用 3 块铁矿石在铁匠铺炼成。小BOSS也会掉落。强化 +3 以上和锻造传说装备需要。' }
};
Object.assign(I, add);
// existing gear → new fields (old staffs/armour stay usable and sellable)
Object.assign(I.staff1, { r: 1, wt: 'blade', val: 20, d: '出门徒步用的手杖。扔石头时更有准头。攻击 8。' });
Object.assign(I.staff2, { r: 1, wt: 'blade', d: '包了铜头的手杖。攻击 13。' });
Object.assign(I.staff3, { r: 2, wt: 'blade', d: '铁芯登山杖。攻击 19。' });
Object.assign(I.staff4, { r: 3, wt: 'blade', val: 500, crit: 5, d: '阿炎用火晶打造的法杖。攻击 28。' });
Object.assign(I.armor1, { r: 1 }); Object.assign(I.armor2, { r: 2, hp: 10 }); Object.assign(I.armor3, { r: 3, hp: 25 });
Object.assign(I.headlamp, { r: 2 }); Object.assign(I.cloak, { r: 2 });
// sell price ≈ 45% of buy price
for (const [k, it] of Object.entries(I)) if (it.c === 'equip' && it.sell === undefined) it.sell = Math.max(5, Math.floor((it.price || it.val || 40) * 0.45));
for (const k of ['stone_g', 'stone_b', 'stone_p', 'stone_o', 'stone_r']) I[k].sell = Math.floor(I[k].price * 0.4);
['onigiri', 'potion', 'bigpotion'].forEach(k => { I[k].sell = Math.floor(I[k].price * 0.4); });
I.seed_rice.sell = 1; I.seed_carrot.sell = 1;
I.onigiri.ic = undefined;
// shops
const SHOPS = {
  blacksmith: { title: '铁匠老锤的铁匠铺', bg: 'forge', tabs: ['view', 'buy', 'sell', 'forge', 'enh'],
    goods: ['sw1', 'sw2', 'sw3', 'sw4', 'sw5', 'bw1', 'bw2', 'bw3', 'bw4', 'of1', 'of2', 'of3', 'of4', 'of5', 'rg1', 'rg2', 'rg3', 'rg4', 'rg5', 'ore', 'whet'],
    catalog: ['sw1', 'sw2', 'sw3', 'sw4', 'sw5', 'sw6', 'bw1', 'bw2', 'bw3', 'bw4', 'of1', 'of2', 'of3', 'of4', 'of5', 'of6', 'rg1', 'rg2', 'rg3', 'rg4', 'rg5', 'rg6'] },
  merchant: { title: '道具店 · 行脚商人', bg: 'shop', tabs: ['buy', 'sell', 'craft'],
    goods: ['onigiri', 'potion', 'bigpotion', 'stone_g', 'stone_b', 'stone_p', 'stone_o', 'seed_rice', 'seed_carrot', 'headlamp', 'cloak', 'ore', 'whet'] },
  innkeeper: { title: '风车旅店 · 老板娘的小摊', bg: 'stall', tabs: ['buy', 'sell', 'inn'],
    goods: ['onigiri', 'tea', 'potion', 'of1', 'of2', 'of3', 'of4', 'rg1', 'rg2', 'rg3'] },
  chief: { title: '村长爷爷 · 委托板', bg: 'board', tabs: ['quest', 'bounty'] }
};
I.tea.price = 12;
const RECIPES = [
  { out: 'ingot', n: 1, gold: 30, need: [['ore', 3]], d: '炼成 1 块精金锭' },
  { out: 'of3', gold: 60, need: [['m_grass_4', 4], ['m_jungle_2', 2]], d: '兔毛 + 彩色羽毛' },
  { out: 'bw2', gold: 80, need: [['m_jungle_6', 1], ['m_jungle_3', 3]], d: '藤蔓精华 + 树皮片' },
  { out: 'sw4', gold: 200, need: [['m_snow_2', 4], ['ingot', 1]], d: '冰晶碎片 + 精金锭' },
  { out: 'sw6', gold: 900, need: [['m_lava_6', 1], ['m_lava_3', 3], ['ingot', 3]], d: '传说：熔岩角 + 熔岩晶 + 精金锭' },
  { out: 'of6', gold: 1000, need: [['m_lava_4', 4], ['m_jungle_4', 4], ['ingot', 3]], d: '传说：火蜥鳞片 + 绿鳞片 + 精金锭' },
  { out: 'rg6', gold: 1200, need: [['m_lava_7', 1], ['ingot', 2]], d: '传说：火山核心 + 精金锭' }
];
window.DATA.SHOP = SHOPS.merchant.goods; window.DATA.SHOPS = SHOPS; window.DATA.RECIPES = RECIPES;
window.DATA.RARE = [null, { n: '普通', c: '#6fae5a' }, { n: '精良', c: '#4f8fd0' }, { n: '稀有', c: '#9466c8' }, { n: '史诗', c: '#e08a3a' }, { n: '传说', c: '#d0504a' }];
})();

window.DATA.SATLAS = {"cells":{"bw1":[0,0,128,128],"bw2":[128,0,128,128],"bw3":[256,0,128,128],"bw4":[384,0,128,128],"coin":[512,0,128,128],"ingot":[640,0,128,128],"of1":[768,0,128,128],"of2":[896,0,128,128],"of3":[0,128,128,128],"of4":[128,128,128,128],"of5":[256,128,128,128],"of6":[384,128,128,128],"ore":[512,128,128,128],"rg1":[640,128,128,128],"rg2":[768,128,128,128],"rg3":[896,128,128,128],"rg4":[0,256,128,128],"rg5":[128,256,128,128],"rg6":[256,256,128,128],"sw1":[384,256,128,128],"sw2":[512,256,128,128],"sw3":[640,256,128,128],"sw4":[768,256,128,128],"sw5":[896,256,128,128],"sw6":[0,384,128,128],"t_buy":[128,384,128,128],"t_food":[256,384,128,128],"t_forge":[384,384,128,128],"t_quest":[512,384,128,128],"t_sell":[640,384,128,128],"t_view":[768,384,128,128],"whet":[896,384,128,128],"frame_r1":[0,512,128,128],"frame_r2":[128,512,128,128],"frame_r3":[256,512,128,128],"frame_r4":[384,512,128,128],"frame_r5":[512,512,128,128],"panel9":[640,512,128,128],"tab_off":[0,640,160,56],"tab_on":[168,640,160,56],"btn":[336,640,160,56],"btn_ok":[504,640,160,56],"btn_no":[672,640,160,56]}};
