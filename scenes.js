// v0.4 scene definitions — fully data-driven (round6 landscape maps, 1500×1000 mask space).
// To swap art: change bg/mask/src/scale; every coordinate below is in mask (src) pixels and multiplied by scale.
// actor: draw/speed multiplier for characters on maps painted at a closer zoom.
// arenas (v0.4.1: natural boss spots, no platform): {id, kind:'mini'|'big', c:[x,y] boss home, r:[rx,ry] soft leash ellipse, boss:'<monsterId>'}; occluders (tree/rock overlays) are listed in assets/fg.json under fgKey; zones: monster spawns {x,y,r,mons:[1-5],n}
// planks: drawn walkways that the mask also allows (ice / stone causeways).
window.SCENE_DEFS = {
  home: {
    title: '我的家园', biome: 'home', region: 'home', outdoor: false, src: [1280, 720], scale: 2.2,
    bg: 'assets/home_bg.jpg', mask: 'assets/home_mask.png', fgKey: 'home',
    spawns: { start: [470, 402], fromGrass: [660, 668], bed: [430, 398] },
    exits: [{ rect: [0, 694, 1280, 720], to: 'grass', at: 'fromHome' }],
    arch: [660, 690], archText: '去草原 ↓',
    landmarks: [{ id: 'cave', title: '大树洞', body: '树洞深处传来微风……（探索功能开发中）', b: [1016, 172], c: [1016, 262], r: 105 }],
    stations: [{ id: 'cottage', name: '我的小屋', x: 430, y: 392, r: 48 }, { id: 'pen', name: '宠物小窝', x: 812, y: 378, r: 60 }],
    plots: [[939, 386], [861, 429], [1019, 428], [939, 479]],
    pen: [[700, 287], [812, 218], [930, 281], [825, 350]],
    npcs: [], gather: [], signs: []
  },
  grass: {
    title: '草原 · 风车坡', biome: 'grass', region: 'grass', outdoor: true, level: 1, src: [1500, 1000], scale: 2.2, actor: 1,
    fgKey: 'v04_grass', bg: 'assets/v04/grass_bg.jpg', mask: 'assets/v04/grass_mask.png',
    spawns: { start: [664, 944], fromHome: [628, 722] }, portal: [664, 930], portalBox: [638, 858, 690, 930],
    exits: [{ circle: [628, 712, 26], to: 'home', at: 'fromGrass', label: '回家园（小屋门）' }],
    signs: [{ x: 610, y: 705, text: '家园 ⌂' }],
    arenas: [{ id: 'grass_mini', kind: 'mini', c: [839, 454], r: [150, 85], boss: 'grass_6' }, { id: 'grass_big', kind: 'big', c: [680, 228], r: [170, 95], boss: 'grass_7' }],
    zones: [{ x: 720, y: 801, r: 50, mons: [1, 4], n: 3 }, { x: 880, y: 620, r: 50, mons: [2, 5], n: 2 }, { x: 520, y: 430, r: 50, mons: [3, 1], n: 3 },
      { x: 760, y: 420, r: 50, mons: [4, 2], n: 2 }, { x: 450, y: 301, r: 50, mons: [5, 3], n: 2 }, { x: 700, y: 250, r: 50, mons: [1, 2], n: 3 }, { x: 900, y: 274, r: 40, mons: [3, 4], n: 2 }],
    npcs: [{ id: 'girl', name: '小花', img: 'npcgirl', h: 100, x: 650, y: 745 }],
    gather: [{ id: 'g_s1', item: 'stone_g', n: 2, x: 636, y: 797 }, { id: 'g_s2', item: 'stone_b', n: 1, x: 730, y: 670 }, { id: 'g_s3', item: 'stone_b', n: 1, x: 566, y: 380 }, { id: 'g_s4', item: 'stone_p', n: 1, x: 794, y: 277 }, { id: 'g_h1', item: 'herb', x: 789, y: 746 }, { id: 'g_h2', item: 'herb', x: 450, y: 422 }, { id: 'g_h3', item: 'herb', x: 640, y: 250 }]
  },
  town: {
    title: '风车小镇', biome: 'town', region: 'town', outdoor: true, safe: true, level: 1, src: [1500, 1000], scale: 2, actor: 1,
    bg: 'assets/v04/town_bg.jpg', mask: 'assets/v04/town_mask.png',
    spawns: { start: [723, 979] }, portal: [723, 965], portalBox: [700, 895, 746, 965],
    stations: [{ id: 'inn', name: '风车旅店', x: 575, y: 600, r: 30 }],
    signs: [{ x: 690, y: 770, text: '中央广场 ↑' }],
    npcs: [{ id: 'chief', name: '村长爷爷', img: 'chief', h: 118, x: 725, y: 205 }, { id: 'merchant', name: '道具店 · 行脚商人', img: 'merchant', h: 122, x: 830, y: 445 },
      { id: 'innkeeper', name: '旅店老板娘', img: 'npcgirl', h: 100, x: 610, y: 625 }, { id: 'blacksmith', name: '铁匠老锤', img: 'npcLava', h: 110, x: 905, y: 615 }],
    gather: []
  },
  jungle: {
    title: '丛林 · 瀑布遗迹', biome: 'jungle', region: 'jungle', outdoor: true, level: 2, src: [1500, 1000], scale: 1.8, actor: 1.25,
    fgKey: 'v04_jungle', bg: 'assets/v04/jungle_bg.jpg', mask: 'assets/v04/jungle_mask.png',
    spawns: { start: [698, 886] }, portal: [698, 872], portalBox: [672, 785, 724, 872],
    arenas: [{ id: 'jungle_mini', kind: 'mini', c: [1000, 458], r: [150, 85], boss: 'jungle_6' }, { id: 'jungle_big', kind: 'big', c: [701, 184], r: [170, 95], boss: 'jungle_7' }],
    zones: [{ x: 760, y: 740, r: 45, mons: [1, 4], n: 3 }, { x: 621, y: 613, r: 45, mons: [2, 5], n: 2 }, { x: 311, y: 594, r: 45, mons: [3, 1], n: 3 },
      { x: 620, y: 400, r: 45, mons: [4, 2], n: 2 }, { x: 962, y: 608, r: 40, mons: [5, 3], n: 2 }, { x: 600, y: 392, r: 40, mons: [1, 2], n: 3 }],
    npcs: [{ id: 'explorer', name: '探险家阿树', img: 'merchant', h: 118, x: 520, y: 657 }],
    gather: [{ id: 'j_h1', item: 'herb', x: 700, y: 700 }, { id: 'j_h2', item: 'herb', x: 300, y: 600 }]
  },
  snow: {
    title: '冰雪山 · 冰窟', biome: 'snow', region: 'snow', outdoor: true, cold: true, level: 3, src: [1500, 1000], scale: 1.6, actor: 1.4,
    fgKey: 'v04_snow', bg: 'assets/v04/snow_bg.jpg', mask: 'assets/v04/snow_mask.png',
    spawns: { start: [693, 972] }, portal: [693, 958], portalBox: [660, 825, 725, 958],
    arenas: [{ id: 'snow_mini', kind: 'mini', c: [994, 537], r: [150, 85], boss: 'snow_6' }, { id: 'snow_big', kind: 'big', c: [750, 230], r: [170, 95], boss: 'snow_7' }],
    zones: [{ x: 617, y: 767, r: 40, mons: [1, 4], n: 3 }, { x: 491, y: 688, r: 40, mons: [2, 5], n: 2 }, { x: 782, y: 619, r: 45, mons: [3, 1], n: 2 }, { x: 638, y: 482, r: 40, mons: [4, 2], n: 2 }, { x: 649, y: 358, r: 35, mons: [5, 1], n: 2 }],
    npcs: [{ id: 'granny', name: '猎人奶奶', img: 'npcSnow', h: 112, x: 554, y: 679 }],
    gather: [{ id: 's_w1', item: 'warmherb', x: 400, y: 769 }, { id: 's_w2', item: 'warmherb', x: 762, y: 509 }]
  },
  lava: {
    title: '火山 · 熔岩口', biome: 'lava', region: 'lava', outdoor: true, heat: true, level: 4, src: [1500, 1000], scale: 1.8, actor: 1.2,
    fgKey: 'v04_lava', bg: 'assets/v04/lava_bg.jpg', mask: 'assets/v04/lava_mask.png',
    spawns: { start: [707, 866] }, portal: [707, 852], portalBox: [684, 768, 730, 852],
    arenas: [{ id: 'lava_mini', kind: 'mini', c: [1037, 445], r: [150, 85], boss: 'lava_6' }, { id: 'lava_big', kind: 'big', c: [745, 170], r: [170, 95], boss: 'lava_7' }],
    zones: [{ x: 602, y: 796, r: 45, mons: [1, 4], n: 3 }, { x: 438, y: 729, r: 40, mons: [2, 5], n: 2 }, { x: 380, y: 560, r: 40, mons: [3, 1], n: 2 }, { x: 520, y: 400, r: 40, mons: [4, 2], n: 2 }, { x: 986, y: 590, r: 40, mons: [3, 5], n: 2 }, { x: 1000, y: 450, r: 35, mons: [1, 2], n: 2 }],
    npcs: [{ id: 'smith', name: '小铁匠阿炎', img: 'npcLava', h: 108, x: 790, y: 800 }],
    gather: [{ id: 'l_c1', item: 'coolmoss', x: 461, y: 594 }]
  }
};
// world map hotspots (percent of worldmap image)
window.WORLD = [
  { key: 'home', n: '家园', x: 22, y: 22, scene: 'home' }, { key: 'grass', n: '草原', x: 50, y: 20, scene: 'grass' },
  { key: 'jungle', n: '丛林', x: 78, y: 21, scene: 'jungle' }, { key: 'town', n: '风车小镇', x: 18, y: 48, scene: 'town' },
  { key: 'elf', n: '精灵森林', x: 50, y: 47, scene: null }, { key: 'desert', n: '沙漠之国', x: 81, y: 48, scene: null },
  { key: 'snow', n: '冰雪山', x: 22, y: 76, scene: 'snow' }, { key: 'lava', n: '火山', x: 50, y: 77, scene: 'lava' }, { key: 'swamp', n: '沼泽', x: 79, y: 77, scene: null }
];
