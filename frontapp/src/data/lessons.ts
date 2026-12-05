// 知识内容库（PRD C06/B1-B2）：认-学-练-测四段闭环，3 单元 × 6 课。
// U1 数感与运算 = 免费内容；U2 图形与空间 / U3 逻辑与推理 = 会员内容包（商业化门禁见 logic.isMember）。
// U2/U3 引入新题型：gridTap（方位/对称）、patternFill（规律）、snapBuild（拼搭）、
// classify（分类）、ordering（比较测量）、choice.clues（推理线索）、choice.shape（SVG 形状选项）。
export interface Choice { emoji?: string; text?: string; shape?: string; color?: string }
export type Question =
  | { type: 'choice'; prompt: string; options: Choice[]; correct: number; clues?: string[] }
  // v2.2 P5-03 SEL 情境题：行为练习（「遇到…怎么做」），与知识题分开计入画像（selPick 独立维度）
  | { type: 'selPick'; prompt: string; options: Choice[]; correct: number }
  | { type: 'pickAll'; prompt: string; target: string; scene: string[] }
  | { type: 'countPick'; prompt: string; scene: string[]; options: Choice[]; correct: number }
  | { type: 'gridTap'; prompt: string; rows: number; cols: number; cells: string[]; correct: number; mark?: number; axis?: 'v' | 'h' }
  | { type: 'patternFill'; prompt: string; seq: (string | number | null)[]; options: Choice[]; correct: number }
  | { type: 'snapBuild'; prompt: string; slots: { id: string; shape: string; color?: string; px?: number; py?: number }[]; pieces: { id: string; shape: string; color?: string }[] }
  | { type: 'classify'; prompt: string; items: { id: string; emoji: string; bin: string }[]; bins: { id: string; label: string; emoji: string }[] }
  | { type: 'ordering'; prompt: string; by: 'asc' | 'desc'; items: { id: string; emoji?: string; text?: string; bar?: number }[] }

export interface TeachStep { emoji: string; text: string; anim?: string }

// v2.1 P2-02 低屏幕亲子延伸卡：完课后生成的线下亲子任务（纯文本模板）。
// 合规红线：零 UGC、零上传——打卡状态仅存家长设备本地（localStorage），不做云端同步。
export interface OfflineCard { emoji: string; title: string; minutes: number; steps: string[] }

export interface Lesson {
  id: string
  unit: number
  idx: number
  title: string
  kp: string
  /** v2.1 P4-02 U1 故事线站点名（连续故事的一站） */
  stop?: string
  offlineCard?: OfflineCard
  story: { lines: string[]; scene: string[] }
  introQ: Question
  teach: TeachStep[]
  practice: Question[]
  test: Question[]
}

// v2.1 P4-02 U1 故事线：六课连成「小狐狸点心店」连续故事（站点制），
// Map 页展示进度；贴纸册按课收集（src/sticker.ts）。U2/U3 故事线随会员内容规划。
export interface UnitStory { title: string; logline: string }
export const UNITS: { unit: number; title: string; status: string; note: string; journey?: UnitStory }[] = [
  {
    unit: 1, title: '数感与运算', status: 'open', note: '',
    journey: { title: '小狐狸点心店', logline: '小狐狸开点心店啦：先数库存，再迎客烤点心，学会分享，最后办好庆祝会！' }
  },
  { unit: 2, title: '图形与空间', status: 'member', note: '会员专属' },
  { unit: 3, title: '逻辑与推理', status: 'member', note: '会员专属' }
]

export const LESSONS: Lesson[] = [
  // ==================== U1 数感与运算（免费） ====================
  {
    id: 'u1l1', unit: 1, idx: 1, title: '数数与数量对应', kp: '5 以内点数',
    stop: '第一站 · 数苹果',
    offlineCard: { emoji: '🍎', title: '水果零食数数任务', minutes: 10, steps: ['把家里的 5 样小东西摆成一排（水果/积木/袜子都行）', '指着一个一个数：1、2、3、4、5', '请爸爸妈妈报一个数，你取出相应数量', '进阶：上下楼梯时一起数到 10'] },
    story: { lines: ['果园里的苹果成熟啦！', '小狐狸想和朋友们分享。', '一起数一数，有几个苹果？'], scene: ['🍎', '🧺', '🦊'] },
    introQ: { type: 'choice', prompt: '图里有几个苹果？', options: [{ emoji: '🍎🍎🍎' }, { emoji: '🍎🍎🍎🍎🍎' }], correct: 0 },
    teach: [
      { emoji: '🍎', text: '一个苹果，是数字 1', anim: 'pop' },
      { emoji: '🍎🍎🍎', text: '三个苹果是数字 3，跟着数：1、2、3', anim: 'bounce' },
      { emoji: '🧺', text: '把苹果都放进篮子，和朋友分享', anim: 'pop' }
    ],
    practice: [
      { type: 'countPick', prompt: '有几个星星？', scene: ['⭐', '⭐', '⭐'], options: [{ text: '2' }, { text: '3' }, { text: '4' }], correct: 1 },
      { type: 'pickAll', prompt: '把苹果都点出来', target: '🍎', scene: ['🍎', '🍐', '🍎', '🍊', '🍐', '🍎'] },
      { type: 'choice', prompt: '图里有几只小鸟？', options: [{ emoji: '🐦🐦' }, { emoji: '🐦🐦🐦🐦' }], correct: 0 }
    ],
    test: [
      { type: 'countPick', prompt: '有几个花朵？', scene: ['🌸', '🌸', '🌸', '🌸', '🌸'], options: [{ text: '4' }, { text: '5' }, { text: '6' }], correct: 1 },
      { type: 'pickAll', prompt: '把梨都点出来', target: '🍐', scene: ['🍐', '🍎', '🍐', '🍇', '🍎', '🍐'] }
    ]
  },
  {
    id: 'u1l2', unit: 1, idx: 2, title: '加法初体验', kp: '5 以内加法',
    stop: '第二站 · 迎来小客人',
    offlineCard: { emoji: '➕', title: '餐桌上的加法', minutes: 10, steps: ['盘子里放 2 颗葡萄，再放进去 3 颗', '指着数一数：现在一共几颗？', '再试两个组合（如 1+2、2+3），各数一次', '用蜡笔把你最喜欢的加法组合画下来'] },
    story: { lines: ['树枝上站着 2 只小鸟。', '又飞来 3 只，现在一共有几只？'], scene: ['🐦', '🌳', '➕'] },
    introQ: { type: 'choice', prompt: '2 只鸟又飞来 3 只，用哪个算式？', options: [{ text: '2 + 3' }, { text: '2 - 3' }], correct: 0 },
    teach: [
      { emoji: '🐦🐦', text: '原来有 2 只小鸟', anim: 'pop' },
      { emoji: '🐦🐦 ➕ 🐦🐦🐦', text: '又飞来 3 只，就是加上 3', anim: 'bounce' },
      { emoji: '🐦🐦🐦🐦🐦', text: '2 加 3 等于 5，读一读：2 加 3 等于 5', anim: 'pop' }
    ],
    practice: [
      { type: 'countPick', prompt: '一共有几只小鸟？', scene: ['🐦', '🐦', '🐦', '🐦', '🐦', '🐦'], options: [{ text: '5' }, { text: '6' }, { text: '7' }], correct: 1 },
      { type: 'choice', prompt: '1 + 3 = ？', options: [{ text: '2' }, { text: '3' }, { text: '4' }], correct: 2 },
      { type: 'choice', prompt: '2 + 2 = ？', options: [{ text: '4' }, { text: '3' }, { text: '5' }], correct: 0 }
    ],
    test: [
      { type: 'choice', prompt: '3 + 2 = ？', options: [{ text: '5' }, { text: '4' }, { text: '6' }], correct: 0 },
      { type: 'countPick', prompt: '1 + 4 等于几？数一数', scene: ['🌟', '🌟', '🌟', '🌟', '🌟'], options: [{ text: '4' }, { text: '5' }, { text: '3' }], correct: 1 }
    ]
  },
  {
    id: 'u1l3', unit: 1, idx: 3, title: '减法初体验', kp: '5 以内减法',
    stop: '第三站 · 分享点心',
    offlineCard: { emoji: '➖', title: '点心小审计员', minutes: 10, steps: ['摆出 5 块小点心或积木', '请家长拿走 2 块，数数还剩几块', '把减法算式说出来：5 减 2 等于 3', '换你出题拿走一些，请家长来数'] },
    story: { lines: ['盘子里有 4 块饼干。', '小狐狸吃了 1 块，还剩几块？'], scene: ['🍪', '🦊', '➖'] },
    introQ: { type: 'choice', prompt: '吃掉 1 块，用哪个算式？', options: [{ text: '4 - 1' }, { text: '4 + 1' }], correct: 0 },
    teach: [
      { emoji: '🍪🍪🍪🍪', text: '盘子里有 4 块饼干', anim: 'pop' },
      { emoji: '🍪🍪🍪', text: '吃掉 1 块，拿走 1 块，就是减', anim: 'bounce' },
      { emoji: '😋', text: '4 减 1 等于 3，还剩 3 块', anim: 'pop' }
    ],
    practice: [
      { type: 'choice', prompt: '5 - 2 = ？', options: [{ text: '3' }, { text: '4' }, { text: '2' }], correct: 0 },
      { type: 'countPick', prompt: '4 - 1 还剩几个？', scene: ['🍪', '🍪', '🍪'], options: [{ text: '2' }, { text: '3' }, { text: '4' }], correct: 1 },
      { type: 'choice', prompt: '3 - 3 = ？', options: [{ text: '0' }, { text: '3' }, { text: '1' }], correct: 0 }
    ],
    test: [
      { type: 'choice', prompt: '5 - 1 = ？', options: [{ text: '4' }, { text: '3' }, { text: '5' }], correct: 0 },
      { type: 'countPick', prompt: '吃掉 2 个还剩几个？', scene: ['🍓', '🍓', '🍓'], options: [{ text: '1' }, { text: '2' }, { text: '3' }], correct: 0 }
    ]
  },
  {
    id: 'u1l4', unit: 1, idx: 4, title: '数的分解与组成', kp: '5、6 的分解',
    stop: '第四站 · 手指魔法',
    offlineCard: { emoji: '🖐️', title: '手指分解游戏', minutes: 10, steps: ['伸出 5 根手指：藏起几根、露出几根？', '把 5 的分解说一遍（1 和 4、2 和 3……）', '找一找家里哪两张数字卡合起来是 6', '一边拍手一边说出 6 的分解'] },
    story: { lines: ['数字 5 可以拆成哪两个数？', '像分解魔法一样玩一玩！'], scene: ['5', '✨', '🪄'] },
    introQ: { type: 'choice', prompt: '5 可以分成 2 和几？', options: [{ text: '3' }, { text: '4' }], correct: 0 },
    teach: [
      { emoji: '🖐️', text: '5 只手有 5 根手指', anim: 'pop' },
      { emoji: '👍 ✨ 🤙', text: '伸出 2 根，还剩 3 根：5 可以分成 2 和 3', anim: 'bounce' },
      { emoji: '🎩', text: '5 还能分成 1 和 4、0 和 5 哦', anim: 'pop' }
    ],
    practice: [
      { type: 'choice', prompt: '5 可以分成 1 和几？', options: [{ text: '4' }, { text: '3' }, { text: '5' }], correct: 0 },
      { type: 'choice', prompt: '4 可以分成 2 和几？', options: [{ text: '2' }, { text: '3' }, { text: '1' }], correct: 0 },
      { type: 'countPick', prompt: '3 个加 2 个，能拆出 5 吗？数一数', scene: ['🍬', '🍬', '🍬', '🍬', '🍬'], options: [{ text: '能，是 5' }, { text: '不能' }], correct: 0 }
    ],
    test: [
      { type: 'choice', prompt: '5 可以分成 3 和几？', options: [{ text: '2' }, { text: '3' }, { text: '4' }], correct: 0 },
      { type: 'choice', prompt: '6 可以分成 4 和几？', options: [{ text: '3' }, { text: '2' }, { text: '4' }], correct: 1 }
    ]
  },
  {
    id: 'u1l5', unit: 1, idx: 5, title: '比一比：多与少', kp: '多少比较',
    stop: '第五站 · 萝卜比赛',
    offlineCard: { emoji: '⚖️', title: '玩具多少大比拼', minutes: 10, steps: ['把玩具分成两堆（如小汽车和毛绒动物）', '一个一个对齐排好：哪堆多？哪堆少？', '给少的一堆再添 1 个，让两堆一样多', '告诉家长：谁比谁多几个？'] },
    story: { lines: ['小兔子和小熊比赛吃萝卜。', '谁吃得更多呢？'], scene: ['🐰', '🐻', '🥕'] },
    introQ: { type: 'choice', prompt: '哪组胡萝卜更多？', options: [{ emoji: '🥕🥕🥕🥕' }, { emoji: '🥕🥕' }], correct: 0 },
    teach: [
      { emoji: '🐰🥕🥕🥕', text: '小兔子有 3 根萝卜', anim: 'pop' },
      { emoji: '🐻🥕🥕', text: '小熊有 2 根萝卜', anim: 'pop' },
      { emoji: '🏆', text: '3 比 2 多，小兔子吃得多', anim: 'bounce' }
    ],
    practice: [
      { type: 'choice', prompt: '哪组苹果更多？', options: [{ emoji: '🍎🍎🍎' }, { emoji: '🍎🍎🍎🍎🍎' }], correct: 1 },
      { type: 'countPick', prompt: '哪边花朵多？点花朵多的那组数字', scene: ['🌸🌸', 'vs', '🌸🌸🌸🌸'], options: [{ text: '左边 2 朵' }, { text: '右边 4 朵' }], correct: 1 },
      { type: 'choice', prompt: '5 和 3，哪个数更大？', options: [{ text: '5' }, { text: '3' }], correct: 0 }
    ],
    test: [
      { type: 'choice', prompt: '哪组小鸟更多？', options: [{ emoji: '🐦🐦🐦🐦' }, { emoji: '🐦🐦🐦' }], correct: 0 },
      { type: 'choice', prompt: '2 和 4，哪个数更小？', options: [{ text: '2' }, { text: '4' }], correct: 0 }
    ]
  },
  {
    id: 'u1l6', unit: 1, idx: 6, title: '单元挑战', kp: '综合应用',
    stop: '第六站 · 庆祝大会',
    offlineCard: { emoji: '🏆', title: '家庭小老师', minutes: 10, steps: ['当小老师：教家长一个你今天学的本领', '出 3 道题考考家长，你来当小裁判', '全对就给家长一个大大的拥抱', '对自己说：单元挑战完成啦！'] },
    story: { lines: ['U1 大挑战来啦！', '把学到的数数、加减法都用上吧！'], scene: ['🏅', '💪', '🦊'] },
    introQ: { type: 'choice', prompt: '准备好了开始挑战吗？', options: [{ text: '我来啦！' }, { text: '再来复习一下' }], correct: 0 },
    teach: [
      { emoji: '🔢', text: '记得先数一数，再列算式', anim: 'pop' },
      { emoji: '💡', text: '不确定就用手指头帮帮忙', anim: 'bounce' }
    ],
    practice: [
      { type: 'countPick', prompt: '数一数：有几个？', scene: ['🎈', '🎈', '🎈', '🎈'], options: [{ text: '3' }, { text: '4' }, { text: '5' }], correct: 1 },
      { type: 'choice', prompt: '2 + 3 = ？', options: [{ text: '5' }, { text: '4' }, { text: '6' }], correct: 0 },
      { type: 'choice', prompt: '4 - 2 = ？', options: [{ text: '2' }, { text: '3' }, { text: '1' }], correct: 0 },
      { type: 'pickAll', prompt: '把星星都点出来', target: '⭐', scene: ['⭐', '🌙', '⭐', '☁️', '⭐', '🌙'] }
    ],
    test: [
      { type: 'choice', prompt: '3 + 2 = ？', options: [{ text: '5' }, { text: '6' }, { text: '4' }], correct: 0 },
      { type: 'choice', prompt: '5 - 3 = ？', options: [{ text: '2' }, { text: '3' }, { text: '1' }], correct: 0 },
      { type: 'countPick', prompt: '5 可以分成 2 和几？', scene: ['🖐️'], options: [{ text: '2' }, { text: '3' }, { text: '4' }], correct: 1 }
    ]
  },

  // ==================== U2 图形与空间（会员） ====================
  {
    id: 'u2l1', unit: 2, idx: 1, title: '认识图形', kp: '平面图形',
    story: { lines: ['小狐狸的积木盒醒过来啦！', '圆形滚滚、三角尖尖、方方正正……', '一起去认识图形朋友吧！'], scene: ['🦊', '🧰', '🔺'] },
    introQ: { type: 'choice', prompt: '下面哪个是圆形？', options: [{ shape: 'circle', color: '#ff8a3d' }, { shape: 'triangle', color: '#8ecdf7' }], correct: 0 },
    teach: [
      { emoji: '⚽', text: '圆形滚滚转，没有角', anim: 'pop' },
      { emoji: '🟦', text: '正方形四条边一样长', anim: 'bounce' },
      { emoji: '🔺', text: '三角形有三个角、三条边', anim: 'pop' }
    ],
    practice: [
      { type: 'choice', prompt: '哪个是六边形？', options: [{ shape: 'hexagon', color: '#58c98a' }, { shape: 'square', color: '#ffd166' }, { shape: 'circle', color: '#8ecdf7' }], correct: 0 },
      { type: 'choice', prompt: '哪个是星形？', options: [{ shape: 'diamond', color: '#ff8a3d' }, { shape: 'star', color: '#ffd166' }, { shape: 'heart', color: '#8ecdf7' }], correct: 1 },
      { type: 'choice', prompt: '哪个图形有四条一样长的边？', options: [{ shape: 'rect', color: '#58c98a' }, { shape: 'square', color: '#ff8a3d' }, { shape: 'triangle', color: '#8ecdf7' }], correct: 1 }
    ],
    test: [
      { type: 'choice', prompt: '哪个是菱形？', options: [{ shape: 'diamond', color: '#8ecdf7' }, { shape: 'circle', color: '#ffd166' }, { shape: 'star', color: '#ff8a3d' }], correct: 0 },
      { type: 'choice', prompt: '哪个是三角形？', options: [{ shape: 'square', color: '#58c98a' }, { shape: 'triangle', color: '#ff8a3d' }, { shape: 'hexagon', color: '#8ecdf7' }], correct: 1 }
    ]
  },
  {
    id: 'u2l2', unit: 2, idx: 2, title: '图形拼搭', kp: '图形组合',
    story: { lines: ['小狐狸要用图形盖一间小屋！', '什么样的屋顶配什么样的墙？', '你来帮它拼一拼吧！'], scene: ['🏠', '🔺', '🟨'] },
    introQ: { type: 'choice', prompt: '尖尖的屋顶像哪个图形？', options: [{ shape: 'triangle', color: '#ff8a3d' }, { shape: 'circle', color: '#8ecdf7' }], correct: 0 },
    teach: [
      { emoji: '🔺', text: '屋顶是三角形', anim: 'pop' },
      { emoji: '🟨', text: '墙是正方形', anim: 'pop' },
      { emoji: '🏠', text: '三角形放在正方形上面，小屋就盖好啦', anim: 'bounce' }
    ],
    practice: [
      { type: 'snapBuild', prompt: '把图形拖到虚线位置：盖一间小屋', slots: [{ id: 'wall', shape: 'square', color: '#ffd166', px: 50, py: 68 }, { id: 'roof', shape: 'triangle', color: '#ff8a3d', px: 50, py: 24 }], pieces: [{ id: 'p1', shape: 'square', color: '#ffd166' }, { id: 'p2', shape: 'triangle', color: '#ff8a3d' }] },
      { type: 'snapBuild', prompt: '照着样子排一排', slots: [{ id: 's1', shape: 'circle', color: '#8ecdf7' }, { id: 's2', shape: 'star', color: '#ffd166' }, { id: 's3', shape: 'triangle', color: '#58c98a' }], pieces: [{ id: 'p1', shape: 'circle', color: '#8ecdf7' }, { id: 'p2', shape: 'star', color: '#ffd166' }, { id: 'p3', shape: 'triangle', color: '#58c98a' }] },
      { type: 'choice', prompt: '小车的轮子是什么图形？', options: [{ shape: 'circle', color: '#4a3728' }, { shape: 'square', color: '#ff8a3d' }], correct: 0 }
    ],
    test: [
      { type: 'snapBuild', prompt: '拼出一棵圣诞树：上面三角形，下面正方形', slots: [{ id: 'top', shape: 'triangle', color: '#58c98a', px: 50, py: 26 }, { id: 'bottom', shape: 'square', color: '#c98a4b', px: 50, py: 72 }], pieces: [{ id: 'p1', shape: 'triangle', color: '#58c98a' }, { id: 'p2', shape: 'square', color: '#c98a4b' }] },
      { type: 'choice', prompt: '窗户最常做成什么图形？', options: [{ shape: 'square', color: '#8ecdf7' }, { shape: 'heart', color: '#ff8a3d' }], correct: 0 }
    ]
  },
  {
    id: 'u2l3', unit: 2, idx: 3, title: '方位', kp: '空间方位',
    story: { lines: ['小动物们排队啦！', '小兔、小熊、小猫、小狗站成一排。', '来说一说谁站在哪里～'], scene: ['🐰', '🐻', '🐱', '🐶'] },
    introQ: { type: 'gridTap', prompt: '从左边数，第 2 个是谁？点一点它', rows: 1, cols: 4, cells: ['🐰', '🐻', '🐱', '🐶'], correct: 1, mark: 0 },
    teach: [
      { emoji: '👈', text: '靠左的一面是左边', anim: 'pop' },
      { emoji: '👉', text: '靠右的一面是右边', anim: 'pop' },
      { emoji: '🐻', text: '小熊在小兔的右边、小猫的左边', anim: 'bounce' }
    ],
    practice: [
      { type: 'gridTap', prompt: '点一点：小熊是谁的右边？点小熊', rows: 1, cols: 4, cells: ['🐰', '🐻', '🐱', '🐶'], correct: 1, mark: 0 },
      { type: 'gridTap', prompt: '点一点：最右边的动物', rows: 1, cols: 4, cells: ['🐰', '🐻', '🐱', '🐶'], correct: 3 },
      { type: 'gridTap', prompt: '点一点：从左边数第 3 个', rows: 1, cols: 4, cells: ['🍎', '🍌', '🍇', '🍓'], correct: 2 }
    ],
    test: [
      { type: 'gridTap', prompt: '点一点：小猫的左边是谁？', rows: 1, cols: 4, cells: ['🐰', '🐻', '🐱', '🐶'], correct: 1 },
      { type: 'gridTap', prompt: '点一点：从左边数第 1 个水果', rows: 1, cols: 4, cells: ['🍎', '🍌', '🍇', '🍓'], correct: 0 }
    ]
  },
  {
    id: 'u2l4', unit: 2, idx: 4, title: '规律排序', kp: '模式',
    story: { lines: ['小狐狸串了一串珠子！', '黄、红、黄、红……', '下一颗应该是什么颜色呢？'], scene: ['🟡', '🔴', '✨'] },
    introQ: { type: 'patternFill', prompt: '接着排：下一颗是什么？', seq: ['🟡', '🔴', '🟡', '🔴', null], options: [{ emoji: '🔴' }, { emoji: '🟡' }, { emoji: '🔵' }], correct: 1 },
    teach: [
      { emoji: '🟡🔴', text: '黄红一组，重复出现', anim: 'pop' },
      { emoji: '🔁', text: '找规律就是找「重复的一组」', anim: 'bounce' },
      { emoji: '🟡🔴🟡🔴🟡', text: '一组是「黄红」，所以黄后面接着红', anim: 'pop' }
    ],
    practice: [
      { type: 'patternFill', prompt: '找找规律：下一个是？', seq: ['🔴', '🔵', '🔵', '🔴', '🔵', '🔵', null], options: [{ emoji: '🔴' }, { emoji: '🟡' }, { emoji: '🔵' }], correct: 0 },
      { type: 'patternFill', prompt: '接着排：下一个图形是？', seq: ['🔺', '⬜', '⬜', '🔺', '⬜', '⬜', null], options: [{ emoji: '⬜' }, { emoji: '🔺' }, { emoji: '⭐' }], correct: 1 },
      { type: 'patternFill', prompt: '水果规律：下一个是？', seq: ['🍎', '🍌', '🍎', '🍌', null], options: [{ emoji: '🍇' }, { emoji: '🍌' }, { emoji: '🍎' }], correct: 2 }
    ],
    test: [
      { type: 'patternFill', prompt: '小测试：下一个是？', seq: ['⭐', '🌙', '🌙', '⭐', '🌙', '🌙', null], options: [{ emoji: '⭐' }, { emoji: '🌙' }, { emoji: '☀️' }], correct: 0 },
      { type: 'patternFill', prompt: '小测试：接着排', seq: ['🟢', '🟢', '🔴', '🟢', '🟢', null], options: [{ emoji: '🟢' }, { emoji: '🔴' }, { emoji: '🔵' }], correct: 1 }
    ]
  },
  {
    id: 'u2l5', unit: 2, idx: 5, title: '对称', kp: '对称',
    story: { lines: ['蝴蝶的翅膀左边和右边', '长得一模一样，这就是对称！'], scene: ['🦋', '✨', '🪞'] },
    introQ: { type: 'gridTap', prompt: '点一点：和 🌸 镜像相同的位置', rows: 1, cols: 4, cells: ['🌸', '🍀', '🍀', '🌸'], correct: 3, mark: 0, axis: 'v' },
    teach: [
      { emoji: '🪞', text: '中间有一条对称轴', anim: 'pop' },
      { emoji: '🦋', text: '沿轴对折，两边完全重合', anim: 'bounce' },
      { emoji: '⭐', text: '星在轴左边第一格，镜像就在右边第一格', anim: 'pop' }
    ],
    practice: [
      { type: 'gridTap', prompt: '点出 🍀 的镜像位置', rows: 1, cols: 4, cells: ['🍀', '🌸', '🌸', '🍀'], correct: 3, mark: 0, axis: 'v' },
      { type: 'gridTap', prompt: '点出 ⭐ 的镜像位置', rows: 1, cols: 4, cells: ['🌼', '⭐', '⭐', '🌼'], correct: 2, mark: 1, axis: 'v' },
      { type: 'gridTap', prompt: '上下对称：点出 ☀️ 下面的镜像位置', rows: 2, cols: 4, cells: ['☀️', '☁️', '☁️', '☀️', '☀️', '☁️', '☁️', '☀️'], correct: 4, mark: 0, axis: 'h' }
    ],
    test: [
      { type: 'gridTap', prompt: '小测试：点出 🍎 的镜像位置', rows: 1, cols: 4, cells: ['🍎', '🍇', '🍇', '🍎'], correct: 0, mark: 3, axis: 'v' },
      { type: 'gridTap', prompt: '小测试：点出 ⭐ 的镜像位置', rows: 1, cols: 4, cells: ['🌙', '⭐', '⭐', '🌙'], correct: 2, mark: 1, axis: 'v' }
    ]
  },
  {
    id: 'u2l6', unit: 2, idx: 6, title: '单元挑战', kp: '综合应用',
    story: { lines: ['U2 大挑战来啦！', '图形、方位、规律、对称都用上！'], scene: ['🏅', '🦊', '💪'] },
    introQ: { type: 'choice', prompt: '准备好接受图形挑战了吗？', options: [{ text: '我来啦！' }, { text: '再复习一下' }], correct: 0 },
    teach: [
      { emoji: '🔺', text: '认图形：看清边和角', anim: 'pop' },
      { emoji: '🔁', text: '找规律：找到重复的一组', anim: 'bounce' }
    ],
    practice: [
      { type: 'choice', prompt: '哪个是六边形？', options: [{ shape: 'hexagon', color: '#58c98a' }, { shape: 'star', color: '#ffd166' }, { shape: 'circle', color: '#8ecdf7' }], correct: 0 },
      { type: 'gridTap', prompt: '点一点：从右边数第 2 个', rows: 1, cols: 4, cells: ['🍎', '🍌', '🍇', '🍓'], correct: 2 },
      { type: 'patternFill', prompt: '接着排：下一个是？', seq: ['🔴', '🔴', '🔵', '🔴', '🔴', null], options: [{ emoji: '🔴' }, { emoji: '🔵' }, { emoji: '🟢' }], correct: 1 },
      { type: 'snapBuild', prompt: '拼小鱼：三角形尾巴 + 圆形身体', slots: [{ id: 'body', shape: 'circle', color: '#8ecdf7', px: 62, py: 50 }, { id: 'tail', shape: 'triangle', color: '#ff8a3d', px: 24, py: 50 }], pieces: [{ id: 'p1', shape: 'circle', color: '#8ecdf7' }, { id: 'p2', shape: 'triangle', color: '#ff8a3d' }] }
    ],
    test: [
      { type: 'gridTap', prompt: '上下对称：点出 ⭐ 下面的镜像位置', rows: 2, cols: 4, cells: ['🌈', '⭐', '⭐', '🌈', '🌈', '⭐', '⭐', '🌈'], correct: 5, mark: 1, axis: 'h' },
      { type: 'choice', prompt: '哪个图形的角最多？', options: [{ shape: 'triangle', color: '#ff8a3d' }, { shape: 'hexagon', color: '#58c98a' }, { shape: 'circle', color: '#8ecdf7' }], correct: 1 },
      { type: 'patternFill', prompt: '最后一步：下一个是？', seq: ['⭐', '⭐', '🌙', '⭐', '⭐', null], options: [{ emoji: '⭐' }, { emoji: '🌙' }, { emoji: '☀️' }], correct: 1 }
    ]
  },

  // ==================== U2 自我调节 SEL 课（v2.2 P5-03；情境行为练习，非诊断/非功效表述） ====================
  {
    id: 'u2l7', unit: 2, idx: 7, title: '学会等待', kp: '等待与坚持',
    offlineCard: { emoji: '🚦', title: '红绿灯游戏', minutes: 10, steps: ['和爸爸妈妈玩红绿灯游戏（或在走廊里轮流慢慢走）', '听到「红灯」立刻停住，做 3 个深呼吸', '换对方来当发令员，轮流等待', '进阶：吃饭时练习轮流等——「等一个人吃完换下一个」'] },
    story: { lines: ['旋转木马排起了长队！', '乐乐等得有点着急，想直接冲上去。', '深呼吸——排好队，马上轮到我们啦。'], scene: ['🎠', '🦊', '🌬️'] },
    introQ: { type: 'selPick', prompt: '滑滑梯前排着长队，你先做什么？', options: [{ emoji: '🌬️', text: '深呼吸，排队等' }, { emoji: '🤜', text: '挤到最前面' }], correct: 0 },
    teach: [
      { emoji: '🌬️', text: '等待魔法呼吸：慢慢吸气，慢慢呼气，心里就不着急了', anim: 'pop' },
      { emoji: '🔢', text: '等的时候可以数到 10、唱一首歌，时间过得飞快', anim: 'bounce' },
      { emoji: '💪', text: '拼图还没拼好也不放弃：休息一下，再试一次', anim: 'pop' }
    ],
    practice: [
      { type: 'selPick', prompt: '等旋转木马时，轮到你之前你先——', options: [{ emoji: '🪑', text: '站好等轮到自己' }, { emoji: '🤛', text: '把别人拉开' }], correct: 0 },
      { type: 'selPick', prompt: '鞋带试了好几次都没系好，你——', options: [{ emoji: '💪', text: '深呼吸再试一次' }, { emoji: '😫', text: '把鞋扔出去' }], correct: 0 },
      { type: 'selPick', prompt: '饼干还在烤箱里，你——', options: [{ emoji: '👀', text: '看着它，不动手' }, { emoji: '🍪', text: '先拿出来一块' }], correct: 0 }
    ],
    test: [
      { type: 'selPick', prompt: '还没轮到的时候，心里对自己说——', options: [{ emoji: '🗨️', text: '「我可以多等一会儿」' }, { emoji: '🗯️', text: '「我现在就要！」' }], correct: 0 },
      { type: 'selPick', prompt: '朋友还没玩完，你想玩，可以说——', options: [{ emoji: '🗨️', text: '「你玩完就轮到我，好吗？」' }, { emoji: '🤏', text: '直接抢过来' }], correct: 0 }
    ]
  },
  {
    id: 'u2l8', unit: 2, idx: 8, title: '我会寻求帮助', kp: '求助表达',
    offlineCard: { emoji: '🤝', title: '家里的「帮我一下」练习', minutes: 10, steps: ['请妈妈或爸爸帮忙完成 3 件小事（够东西/开包装/拿纸）', '练习说「请帮我……好吗？」和「谢谢你」', '换你当小帮手：帮家人做一件事，接受对方的感谢', '聊一聊：今天请谁帮了忙？他开心吗？'] },
    story: { lines: ['积木箱太重了，乐乐一个人搬不动。', '这次她不哭也不发脾气，去找了姐姐。', '「姐姐，请帮我搬一下，好吗？」'], scene: ['🦊', '📦', '🙋'] },
    introQ: { type: 'selPick', prompt: '够不着高处的玩具，你会——', options: [{ emoji: '🙋', text: '请大人帮忙' }, { emoji: '🩰', text: '踮脚使劲够' }], correct: 0 },
    teach: [
      { emoji: '🗨️', text: '说清楚：「我需要帮助，请帮我……好吗？」', anim: 'pop' },
      { emoji: '🙏', text: '别人帮了你，记得说「谢谢你」', anim: 'bounce' },
      { emoji: '🤝', text: '也可以请朋友帮忙；朋友请你帮忙时，也尽量帮一帮', anim: 'pop' }
    ],
    practice: [
      { type: 'selPick', prompt: '积木倒了怎么都搭不好，你——', options: [{ emoji: '👩‍🏫', text: '请老师再教一次' }, { emoji: '✏️', text: '把本子撕掉' }], correct: 0 },
      { type: 'selPick', prompt: '打不开果酱瓶，你——', options: [{ emoji: '🙋', text: '请大人帮忙拧开' }, { emoji: '🦷', text: '用牙咬瓶盖' }], correct: 0 },
      { type: 'selPick', prompt: '同学帮助了你，你要说——', options: [{ emoji: '🙏', text: '「谢谢你！」' }, { emoji: '🤐', text: '装作没发生' }], correct: 0 }
    ],
    test: [
      { type: 'selPick', prompt: '请求帮助的时候，这样说——', options: [{ emoji: '🗨️', text: '「请帮我……好吗？」' }, { emoji: '🤫', text: '直接拉住别人的手' }], correct: 0 },
      { type: 'selPick', prompt: '想办法还是不会时，寻求帮助是——', options: [{ emoji: '👍', text: '一个好办法' }, { emoji: '😞', text: '很丢人的事' }], correct: 0 }
    ]
  },

  // ==================== U3 逻辑与推理（会员） ====================
  {
    id: 'u3l1', unit: 3, idx: 1, title: '分类整理', kp: '分类',
    story: { lines: ['篮子太乱啦！🧺', '水果和蔬菜混在一起了。', '把它们分开放进不同的家吧！'], scene: ['🧺', '🍎', '🥕'] },
    introQ: { type: 'choice', prompt: '苹果应该放进哪个家？', options: [{ emoji: '🍎 水果篮' }, { emoji: '🥕 蔬菜筐' }], correct: 0 },
    teach: [
      { emoji: '🤔', text: '分类先想标准：按什么分？', anim: 'pop' },
      { emoji: '🍎🥕', text: '按种类分：水果一个家、蔬菜一个家', anim: 'bounce' },
      { emoji: '🎨', text: '也可以按颜色、按大小组分哦', anim: 'pop' }
    ],
    practice: [
      { type: 'classify', prompt: '把水果和蔬菜分开', items: [{ id: 'a', emoji: '🍎', bin: 'fruit' }, { id: 'b', emoji: '🥕', bin: 'veg' }, { id: 'c', emoji: '🍇', bin: 'fruit' }, { id: 'd', emoji: '🥦', bin: 'veg' }], bins: [{ id: 'fruit', label: '水果篮', emoji: '🍇' }, { id: 'veg', label: '蔬菜筐', emoji: '🥕' }] },
      { type: 'classify', prompt: '把红色的和黄色的分开', items: [{ id: 'a', emoji: '🍎', bin: 'red' }, { id: 'b', emoji: '🍌', bin: 'yellow' }, { id: 'c', emoji: '🍓', bin: 'red' }, { id: 'd', emoji: '⭐', bin: 'yellow' }], bins: [{ id: 'red', label: '红色家', emoji: '🔴' }, { id: 'yellow', label: '黄色家', emoji: '🟡' }] },
      { type: 'choice', prompt: '袜子分类：应该按什么分最方便？', options: [{ text: '按颜色和长短配对' }, { text: '随便放' }], correct: 0 }
    ],
    test: [
      { type: 'classify', prompt: '把动物和交通工具分开', items: [{ id: 'a', emoji: '🐶', bin: 'animal' }, { id: 'b', emoji: '🚗', bin: 'vehicle' }, { id: 'c', emoji: '🐦', bin: 'animal' }, { id: 'd', emoji: '🚀', bin: 'vehicle' }], bins: [{ id: 'animal', label: '动物园', emoji: '🐾' }, { id: 'vehicle', label: '停车场', emoji: '🅿️' }] },
      { type: 'classify', prompt: '把大的和小的分开', items: [{ id: 'a', emoji: '🐘', bin: 'big' }, { id: 'b', emoji: '🐜', bin: 'small' }, { id: 'c', emoji: '🐻', bin: 'big' }, { id: 'd', emoji: '🐭', bin: 'small' }], bins: [{ id: 'big', label: '大家', emoji: '🐘' }, { id: 'small', label: '小家', emoji: '🐭' }] }
    ]
  },
  {
    id: 'u3l2', unit: 3, idx: 2, title: '简单推理', kp: '演绎萌芽',
    story: { lines: ['狐狸侦探来啦！🔍', '根据线索，猜出它手里拿的水果。', '竖起小耳朵听好啦～'], scene: ['🦊', '🔍', '❓'] },
    introQ: { type: 'choice', prompt: '它拿的是什么水果？', clues: ['它弯弯的，像月亮 🌙', '它是黄色的'], options: [{ emoji: '🍎' }, { emoji: '🍌' }, { emoji: '🍇' }], correct: 1 },
    teach: [
      { emoji: '🔍', text: '推理就是当小侦探', anim: 'pop' },
      { emoji: '🚫', text: '先排除：不是这个，也不是那个', anim: 'bounce' },
      { emoji: '💡', text: '剩下的那个，就是答案！', anim: 'pop' }
    ],
    practice: [
      { type: 'choice', prompt: '小侦探：它是谁？', clues: ['它不是动物', '它会飞', '它有圆圆的身体'], options: [{ emoji: '🐦' }, { emoji: '🎈' }, { emoji: '🐟' }], correct: 1 },
      { type: 'choice', prompt: '小侦探：盒子里是什么？', clues: ['不是红色的', '是圆圆的水果', '是紫色的'], options: [{ emoji: '🍎' }, { emoji: '🍇' }, { emoji: '🍌' }], correct: 1 },
      { type: 'choice', prompt: '小侦探：今天谁值日？', clues: ['不是小兔', '不是小狗', '背着小书包的是小猫'], options: [{ emoji: '🐰' }, { emoji: '🐶' }, { emoji: '🐱' }], correct: 2 }
    ],
    test: [
      { type: 'choice', prompt: '小测试：猜一猜', clues: ['它住在水里', '它很聪明，会表演顶球'], options: [{ emoji: '🐬' }, { emoji: '🐘' }, { emoji: '🐤' }], correct: 0 },
      { type: 'choice', prompt: '小测试：哪一个是答案？', clues: ['有 4 条腿', '会汪汪叫', '毛茸茸的'], options: [{ emoji: '🐱' }, { emoji: '🐶' }, { emoji: '🐟' }], correct: 1 }
    ]
  },
  {
    id: 'u3l3', unit: 3, idx: 3, title: '找规律（进阶）', kp: '数字模式',
    story: { lines: ['数字宝宝藏了规则！', '1、3、5、7……', '你能发现它们的变化吗？'], scene: ['🔢', '✨', '🤔'] },
    introQ: { type: 'patternFill', prompt: '找规律：1、3、5、7、？', seq: [1, 3, 5, 7, null], options: [{ text: '8' }, { text: '9' }, { text: '10' }], correct: 1 },
    teach: [
      { emoji: '👀', text: '先看相邻两个数', anim: 'pop' },
      { emoji: '➕', text: '1 到 3 多了 2，3 到 5 也多了 2', anim: 'bounce' },
      { emoji: '🎯', text: '每次都加 2，所以 7 后面是 9', anim: 'pop' }
    ],
    practice: [
      { type: 'patternFill', prompt: '找规律：2、4、6、？', seq: [2, 4, 6, null], options: [{ text: '7' }, { text: '8' }, { text: '9' }], correct: 1 },
      { type: 'patternFill', prompt: '倒着找：10、8、6、？', seq: [10, 8, 6, null], options: [{ text: '5' }, { text: '4' }, { text: '3' }], correct: 1 },
      { type: 'patternFill', prompt: '找规律：5、10、15、？', seq: [5, 10, 15, null], options: [{ text: '16' }, { text: '25' }, { text: '20' }], correct: 2 }
    ],
    test: [
      { type: 'patternFill', prompt: '小测试：1、2、4、7、？（每次多一点的）', seq: [1, 2, 4, 7, null], options: [{ text: '8' }, { text: '11' }, { text: '10' }], correct: 1 },
      { type: 'patternFill', prompt: '小测试：20、18、16、？', seq: [20, 18, 16, null], options: [{ text: '15' }, { text: '13' }, { text: '14' }], correct: 2 }
    ]
  },
  {
    id: 'u3l4', unit: 3, idx: 4, title: '比较与测量', kp: '测量比较',
    story: { lines: ['三条丝带一样长吗？🎀', '眼睛会骗人，排一排就知道！', '对齐起点比一比吧。'], scene: ['🎀', '📏', '🦊'] },
    introQ: { type: 'ordering', prompt: '把丝带从短到长排好：先点最短的', by: 'asc', items: [{ id: 'a', bar: 35 }, { id: 'c', bar: 60 }, { id: 'b', bar: 90 }] },
    teach: [
      { emoji: '📏', text: '比长短要对齐起点', anim: 'pop' },
      { emoji: '👀', text: '超过去的那根更长', anim: 'bounce' },
      { emoji: '🔢', text: '比多少可以数一数，比轻重可以用手掂一掂', anim: 'pop' }
    ],
    practice: [
      { type: 'ordering', prompt: '从长到短排一排：先点最长的', by: 'desc', items: [{ id: 'b', bar: 95 }, { id: 'c', bar: 70 }, { id: 'a', bar: 45 }] },
      { type: 'ordering', prompt: '按从短到长点铅笔', by: 'asc', items: [{ id: 'd', text: '超短', bar: 18 }, { id: 'a', text: '短铅笔', bar: 30 }, { id: 'c', text: '中铅笔', bar: 58 }, { id: 'b', text: '长铅笔', bar: 88 }] },
      { type: 'choice', prompt: '哪边更重？（数一数大象和老鼠）', options: [{ emoji: '🐘' }, { emoji: '🐭🐭🐭🐭🐭' }], correct: 0 }
    ],
    test: [
      { type: 'ordering', prompt: '小测试：从短到长排杯子', by: 'asc', items: [{ id: 'c', bar: 25 }, { id: 'a', bar: 50 }, { id: 'b', bar: 85 }] },
      { type: 'choice', prompt: '谁更高？', options: [{ emoji: '🦒' }, { emoji: '🐕' }], correct: 0 }
    ]
  },
  {
    id: 'u3l5', unit: 3, idx: 5, title: '综合应用', kp: '综合应用',
    story: { lines: ['U3 大冒险开始！', '分类、推理、规律、比较', '智慧小侦探，出发！'], scene: ['🗺️', '🔍', '🦊'] },
    introQ: { type: 'choice', prompt: '遇到难题先做什么？', options: [{ text: '读题找线索' }, { text: '随便猜一个' }], correct: 0 },
    teach: [
      { emoji: '🧩', text: '把大问题拆成小步骤', anim: 'pop' },
      { emoji: '🔁', text: '找重复、找变化、找线索', anim: 'bounce' }
    ],
    practice: [
      { type: 'classify', prompt: '把星星和月亮分开', items: [{ id: 'a', emoji: '⭐', bin: 'star' }, { id: 'b', emoji: '🌙', bin: 'moon' }, { id: 'c', emoji: '🌟', bin: 'star' }, { id: 'd', emoji: '🌛', bin: 'moon' }], bins: [{ id: 'star', label: '星星家', emoji: '⭐' }, { id: 'moon', label: '月亮家', emoji: '🌙' }] },
      { type: 'choice', prompt: '小侦探：猜动物', clues: ['它不是猫', '它会汪汪叫', '它摇尾巴'], options: [{ emoji: '🐰' }, { emoji: '🐶' }, { emoji: '🐢' }], correct: 1 },
      { type: 'patternFill', prompt: '找规律：3、6、9、？', seq: [3, 6, 9, null], options: [{ text: '10' }, { text: '12' }, { text: '11' }], correct: 1 },
      { type: 'ordering', prompt: '从高到低排队：先点最高的', by: 'desc', items: [{ id: 'b', bar: 92 }, { id: 'c', bar: 66 }, { id: 'a', bar: 40 }] }
    ],
    test: [
      { type: 'classify', prompt: '把能飞的和不能飞的分开', items: [{ id: 'a', emoji: '🐦', bin: 'fly' }, { id: 'b', emoji: '🐢', bin: 'walk' }, { id: 'c', emoji: '🚁', bin: 'fly' }, { id: 'd', emoji: '🐱', bin: 'walk' }], bins: [{ id: 'fly', label: '会飞', emoji: '🕊️' }, { id: 'walk', label: '不会飞', emoji: '🚶' }] },
      { type: 'patternFill', prompt: '找规律：5、10、？、20', seq: [5, 10, null, 20], options: [{ text: '12' }, { text: '15' }, { text: '16' }], correct: 1 },
      { type: 'choice', prompt: '最后题：15 比 12 多几？', options: [{ text: '3' }, { text: '4' }, { text: '2' }], correct: 0 }
    ]
  },
  {
    id: 'u3l6', unit: 3, idx: 6, title: '单元挑战', kp: '综合应用',
    story: { lines: ['U3 终极挑战！', '你是合格的小侦探了吗？', '接受挑战吧！'], scene: ['🏆', '🔍', '🦊'] },
    introQ: { type: 'choice', prompt: '挑战开始前的口号是？', options: [{ text: '仔细读题，认真推理！' }, { text: '快点快点！' }], correct: 0 },
    teach: [
      { emoji: '🧠', text: '推理三步：读线索、排除、得答案', anim: 'pop' },
      { emoji: '📏', text: '比较要对齐起点才公平', anim: 'bounce' }
    ],
    practice: [
      { type: 'choice', prompt: '小侦探 finale：它是谁？', clues: ['它不是水果', '它是紫色的', '它一串串地长'], options: [{ emoji: '🍇' }, { emoji: '🍑' }, { emoji: '🥔' }], correct: 0 },
      { type: 'patternFill', prompt: '找规律：1、3、6、10、？（越加越多）', seq: [1, 3, 6, 10, null], options: [{ text: '12' }, { text: '15' }, { text: '14' }], correct: 1 },
      { type: 'ordering', prompt: '从短到长排绳子', by: 'asc', items: [{ id: 'a', bar: 28 }, { id: 'c', bar: 50 }, { id: 'b', bar: 75 }, { id: 'd', bar: 95 }] },
      { type: 'classify', prompt: '把圆形和三角形分开', items: [{ id: 'a', emoji: '⚽', bin: 'round' }, { id: 'b', emoji: '🍕', bin: 'tri' }, { id: 'c', emoji: '🍩', bin: 'round' }, { id: 'd', emoji: '🔺', bin: 'tri' }], bins: [{ id: 'round', label: '圆圆家', emoji: '⭕' }, { id: 'tri', label: '尖尖家', emoji: '🔺' }] }
    ],
    test: [
      { type: 'choice', prompt: '小侦探毕业题：猜猜它是谁', clues: ['它住在天上', '它晚上才出来', '弯弯的亮亮的'], options: [{ emoji: '☀️' }, { emoji: '🌙' }, { emoji: '☁️' }], correct: 1 },
      { type: 'patternFill', prompt: '毕业规律题：2、6、10、？', seq: [2, 6, 10, null], options: [{ text: '12' }, { text: '14' }, { text: '16' }], correct: 1 },
      { type: 'ordering', prompt: '毕业排序题：从长到短', by: 'desc', items: [{ id: 'b', bar: 88 }, { id: 'c', bar: 62 }, { id: 'a', bar: 38 }] }
    ]
  }
]
