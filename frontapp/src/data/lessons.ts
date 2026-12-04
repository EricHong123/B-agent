// 知识内容库（PRD C06/B1-B2）：MVP = U1 数感与运算，6 课；认-学-练-测四段闭环
export interface Choice { emoji?: string; text?: string }
export type Question =
  | { type: 'choice'; prompt: string; options: Choice[]; correct: number }
  | { type: 'pickAll'; prompt: string; target: string; scene: string[] }
  | { type: 'countPick'; prompt: string; scene: string[]; options: Choice[]; correct: number }

export interface TeachStep { emoji: string; text: string; anim?: string }

export interface Lesson {
  id: string
  unit: number
  idx: number
  title: string
  kp: string
  story: { lines: string[]; scene: string[] }
  introQ: Question
  teach: TeachStep[]
  practice: Question[]
  test: Question[]
}

export const UNITS = [
  { unit: 1, title: '数感与运算', status: 'open', note: '' },
  { unit: 2, title: '图形与空间', status: 'locked', note: 'M2 上线' },
  { unit: 3, title: '逻辑与推理', status: 'locked', note: 'M2 上线' }
]

export const LESSONS: Lesson[] = [
  {
    id: 'u1l1', unit: 1, idx: 1, title: '数数与数量对应', kp: '5 以内点数',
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
      { type: 'countPick', prompt: '有几个气球？', scene: ['🎈', '🎈', '🎈', '🎈'], options: [{ text: '3' }, { text: '4' }, { text: '5' }], correct: 1 }
    ],
    test: [
      { type: 'choice', prompt: '2 + 2 = ？', options: [{ text: '3' }, { text: '4' }, { text: '5' }], correct: 1 },
      { type: 'countPick', prompt: '一共有几颗糖？', scene: ['🍬', '🍬', '🍬'], options: [{ text: '2' }, { text: '3' }, { text: '4' }], correct: 1 }
    ]
  },
  {
    id: 'u1l3', unit: 1, idx: 3, title: '减法初体验', kp: '5 以内减法',
    story: { lines: ['盘子里有 5 个苹果。', '小星星馋得吃掉了 2 个。', '还剩几个苹果？'], scene: ['🍎', '😋', '🍽️'] },
    introQ: { type: 'choice', prompt: '5 个吃掉 2 个，用哪个算式？', options: [{ text: '5 - 2' }, { text: '5 + 2' }], correct: 0 },
    teach: [
      { emoji: '🍎🍎🍎🍎🍎', text: '一共有 5 个苹果', anim: 'pop' },
      { emoji: '🍎🍎🍎', text: '吃掉 2 个，就要去掉 2，就是减法', anim: 'bounce' },
      { emoji: '🍎🍎🍎', text: '5 减 2 等于 3，还剩 3 个苹果', anim: 'pop' }
    ],
    practice: [
      { type: 'choice', prompt: '4 - 1 = ？', options: [{ text: '2' }, { text: '3' }, { text: '4' }], correct: 1 },
      { type: 'countPick', prompt: '5 只小鸡走了 3 只，还剩几只？', scene: ['🐤', '🐤'], options: [{ text: '2' }, { text: '3' }, { text: '5' }], correct: 0 },
      { type: 'choice', prompt: '5 - 5 = ？', options: [{ text: '0' }, { text: '1' }, { text: '5' }], correct: 0 }
    ],
    test: [
      { type: 'choice', prompt: '3 - 2 = ？', options: [{ text: '1' }, { text: '2' }, { text: '3' }], correct: 0 },
      { type: 'countPick', prompt: '还剩几朵花？', scene: ['🌷', '🌷'], options: [{ text: '1' }, { text: '2' }, { text: '3' }], correct: 1 }
    ]
  },
  {
    id: 'u1l4', unit: 1, idx: 4, title: '数的分解与组成', kp: '5、6 的分解',
    story: { lines: ['5 颗糖分给小兔和小松。', '怎么分呢？一起分一分！', '数字可以分解，也可以组成。'], scene: ['🍬', '🐰', '🐿️'] },
    introQ: { type: 'choice', prompt: '5 可以分成 2 和几？', options: [{ text: '3' }, { text: '4' }], correct: 0 },
    teach: [
      { emoji: '🍬🍬🍬🍬🍬', text: '5 颗糖', anim: 'pop' },
      { emoji: '🍬🍬 ｜ 🍬🍬🍬', text: '5 可以分成 2 和 3', anim: 'bounce' },
      { emoji: '🍬🍬🍬 ｜ 🍬🍬', text: '5 也可以分成 3 和 2', anim: 'bounce' },
      { emoji: '🍬🍬🍬🍬🍬🍬', text: '6 可以分成 3 和 3，也可以分成 2 和 4', anim: 'pop' }
    ],
    practice: [
      { type: 'choice', prompt: '4 可以分成 2 和几？', options: [{ text: '2' }, { text: '4' }, { text: '3' }], correct: 0 },
      { type: 'choice', prompt: '5 可以分成 1 和几？', options: [{ text: '3' }, { text: '4' }, { text: '5' }], correct: 1 },
      { type: 'countPick', prompt: '再添几个凑成 5？', scene: ['⭐', '⭐', '⭐'], options: [{ text: '1' }, { text: '2' }, { text: '3' }], correct: 1 }
    ],
    test: [
      { type: 'choice', prompt: '6 可以分成 4 和几？', options: [{ text: '1' }, { text: '2' }, { text: '3' }], correct: 1 },
      { type: 'choice', prompt: '哪个是 5 的正确分解？', options: [{ text: '1 和 5' }, { text: '2 和 3' }, { text: '4 和 2' }], correct: 1 }
    ]
  },
  {
    id: 'u1l5', unit: 1, idx: 5, title: '比一比：多与少', kp: '多少比较',
    story: { lines: ['小猫钓了 6 条鱼，小虎钓了 4 条。', '谁多谁少？', '一一对应来比一比！'], scene: ['🐱', '🐟', '🐯'] },
    introQ: { type: 'choice', prompt: '6 条鱼和 4 条鱼，哪个多？', options: [{ text: '6' }, { text: '4' }], correct: 0 },
    teach: [
      { emoji: '🐱🐱🐱🐱🐱🐱', text: '小猫有 6 条鱼', anim: 'pop' },
      { emoji: '🐯🐯🐯🐯', text: '小虎有 4 条鱼', anim: 'pop' },
      { emoji: '🐱🐟', text: '一一对应排一排，6 比 4 多，4 比 6 少', anim: 'bounce' }
    ],
    practice: [
      { type: 'choice', prompt: '哪一组更多？', options: [{ emoji: '🍓🍓🍓🍓🍓' }, { emoji: '🫐🫐🫐' }], correct: 0 },
      { type: 'choice', prompt: '3 ○ 5，圆圈里填什么？', options: [{ text: '多于' }, { text: '少于' }, { text: '等于' }], correct: 1 },
      { type: 'choice', prompt: '哪一组最少？', options: [{ emoji: '🎈🎈🎈🎈' }, { emoji: '🎈🎈' }, { emoji: '🎈🎈🎈' }], correct: 1 }
    ],
    test: [
      { type: 'choice', prompt: '6 ○ 6，圆圈里填什么？', options: [{ text: '多于' }, { text: '少于' }, { text: '等于' }], correct: 2 },
      { type: 'choice', prompt: '哪一组最多？', options: [{ emoji: '🐟🐟🐟' }, { emoji: '🐟🐟🐟🐟🐟' }, { emoji: '🐟🐟🐟🐟' }], correct: 1 }
    ]
  },
  {
    id: 'u1l6', unit: 1, idx: 6, title: '单元挑战', kp: '综合应用',
    story: { lines: ['欢迎来到数感大挑战！', '比一比：数数、加减、分解、比较你都学会了吗？', '三个关卡等着你！'], scene: ['🏆', '🎪', '🌟'] },
    introQ: { type: 'choice', prompt: '2 + 3 = ？', options: [{ text: '4' }, { text: '5' }, { text: '6' }], correct: 1 },
    teach: [
      { emoji: '🔢', text: '第一关：数数与数量对应', anim: 'pop' },
      { emoji: '➕', text: '第二关：加法与减法', anim: 'pop' },
      { emoji: '⚖️', text: '第三关：比一比', anim: 'pop' }
    ],
    practice: [
      { type: 'countPick', prompt: '有几颗星星？', scene: ['⭐', '⭐', '⭐', '⭐', '⭐', '⭐', '⭐'], options: [{ text: '6' }, { text: '7' }, { text: '8' }], correct: 1 },
      { type: 'choice', prompt: '5 - 2 = ？', options: [{ text: '2' }, { text: '3' }, { text: '4' }], correct: 1 }
    ],
    test: [
      { type: 'choice', prompt: '3 + 4 = ？', options: [{ text: '6' }, { text: '7' }, { text: '8' }], correct: 1 },
      { type: 'choice', prompt: '6 可以分成几和几？', options: [{ text: '2 和 3' }, { text: '3 和 3' }, { text: '2 和 5' }], correct: 1 },
      { type: 'countPick', prompt: '几个甜甜圈用数字几表示？', scene: ['🍩', '🍩'], options: [{ text: '1' }, { text: '2' }, { text: '3' }], correct: 1 }
    ]
  }
]
