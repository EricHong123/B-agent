// 从 1024 源图生成 PWA / iOS / Android 所需全套图标
// 用法：node scripts/gen-icons.mjs
import sharp from 'sharp'
import { mkdir } from 'node:fs/promises'

const SRC = 'public/icons/icon-source-1024.png'
const OUT = 'public/icons'
const BG = { r: 142, g: 205, b: 247 } // 天蓝底（maskable 安全区补边色，取自主背景）

await mkdir(OUT, { recursive: true })

// 1) 裁掉源图四周白色留白
const trimmed = await sharp(SRC).trim({ threshold: 12 }).toBuffer()
const base = sharp(trimmed)

// 2) 常规图标（any）
for (const size of [192, 512]) {
  await base.resize(size, size, { fit: 'contain' })
    .png()
    .toFile(`${OUT}/icon-${size}.png`)
}

// 3) maskable 图标：内容缩到 80%，四周用主题色补边（Android 自适应图标裁圆角不丢内容）
const content = await base.clone().resize(410, 410, { fit: "contain" }).toBuffer()
await sharp({ create: { width: 512, height: 512, channels: 4, background: BG } })
  .composite([{ input: content, gravity: 'centre' }])
  .png()
  .toFile(`${OUT}/icon-512-maskable.png`)

// 4) iOS 主屏图标（不透明，180×180）
const appleContent = await base.clone().resize(144, 144, { fit: 'contain' }).toBuffer()
await sharp({ create: { width: 180, height: 180, channels: 4, background: BG } })
  .composite([{ input: appleContent, gravity: 'centre' }])
  .png()
  .toFile(`${OUT}/apple-touch-icon.png`)

console.log('icons generated:', ['icon-192', 'icon-512', 'icon-512-maskable', 'apple-touch-icon'].join(', '))