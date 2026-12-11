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
