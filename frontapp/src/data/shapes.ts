// U2 图形题矢量形状库：参数化 SVG path（viewBox 0 0 100 100）。
// 为什么不用 emoji：emoji 图形覆盖差、各平台尺寸/造型不一致、无法做镜像与描边（幽灵槽位）。
export const SHAPES: Record<string, string> = {
  circle: 'M6 50 A44 44 0 1 0 94 50 A44 44 0 1 0 6 50 Z',
  oval: 'M8 50 A42 27 0 1 0 92 50 A42 27 0 1 0 8 50 Z',
  triangle: 'M50 8 L94 88 L6 88 Z',
  square: 'M10 10 H90 V90 H10 Z',
  rect: 'M6 26 H94 V74 H6 Z',
  hexagon: 'M50 4 L90 27 L90 73 L50 96 L10 73 L10 27 Z',
  star: 'M50 4 L61 38 L97 38 L68 59 L79 93 L50 72 L21 93 L32 59 L3 38 L39 38 Z',
  diamond: 'M50 4 L92 50 L50 96 L8 50 Z',
  heart: 'M50 88 C20 62 6 44 6 28 C6 14 17 6 28 6 C38 6 46 12 50 20 C54 12 62 6 72 6 C83 6 94 14 94 28 C94 44 80 62 50 88 Z',
  cross: 'M34 6 H66 V34 H94 V66 H66 V94 H34 V66 H6 V34 H34 Z'
}

export const SHAPE_NAMES: Record<string, string> = {
  circle: '圆形', oval: '椭圆形', triangle: '三角形', square: '正方形', rect: '长方形',
  hexagon: '六边形', star: '星形', diamond: '菱形', heart: '心形', cross: '十字形'
}
