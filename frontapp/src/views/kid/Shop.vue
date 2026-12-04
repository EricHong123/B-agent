<script setup lang="ts">
import { ref } from 'vue'
import { store, uid, toast, ownsSku } from '../../store'
import { redeem } from '../../api'
import { SKUS } from '../../data/shop'
import { sfx, speak } from '../../voice'
import { track, EV } from '../../track'
import KidTopBar from '../../components/KidTopBar.vue'
import KidNav from '../../components/KidNav.vue'

const confirmSku = ref<any>(null)
const busy = ref(false)
const groups = [
  { slot: 'frame', label: '🖼️ 头像框' },
  { slot: 'outfit', label: '👕 服饰' },
  { slot: 'skin', label: '🎨 找不同场景主题' }
]

function isOwned(id: string) { return ownsSku(id) }
function isEquipped(sku: any) { return store.equipped[sku.slot] === sku.id }

function openConfirm(sku: any) {
  if (!isOwned(sku.id) && store.coins < sku.price) {
    toast('还差一点乐智币，继续学习就能换啦！')
    speak('继续学习就能赚乐智币啦')
    return
  }
  confirmSku.value = sku
}

async function doRedeem() {
  const sku = confirmSku.value
  if (!sku || busy.value) return
  busy.value = true
  const res: any = await redeem(sku.id, sku.price, sku.name, uid())
  busy.value = false
  confirmSku.value = null
  track(EV.redeemResult, { sku: sku.id, price: sku.price, accepted: !!res.accepted, code: res.code || '', duplicated: !!res.duplicated })
  if (res.accepted) {
    sfx('coin')
    toast(`兑换成功："${sku.name}"！`)
    speak(`换到${sku.name}啦，快穿上展示一下`)
  } else if (res.code === 'insufficient_coins') {
    toast('还差一点乐智币，继续学习就能换啦！')
  } else {
    toast('已经拥有它啦～')
  }
}

function toggleEquip(sku: any) {
  if (isEquipped(sku)) {
    delete store.equipped[sku.slot]
    toast('已脱下')
  } else {
    store.equipped[sku.slot] = sku.id
    toast(`已穿上「${sku.name}」`)
  }
  sfx('click')
}
</script>

<template>
  <div class="page">
    <KidTopBar title="🛍️ 乐智币商店" />

    <div class="note-card">
      这里的所有道具都是<b>纯虚拟装扮</b>：无现金价值、无抽奖盲盒、不可赠送交易。
      通过学习课和专注训练赚乐智币来兑换吧！（PRD C09 合规设计）
    </div>

    <div v-for="g in groups" :key="g.slot">
      <div class="section-title">{{ g.label }}</div>
      <div class="shop-grid">
        <div v-for="sku in SKUS.filter((s) => s.slot === g.slot)" :key="sku.id" class="sku-card">
          <div class="sku-emoji">{{ sku.emoji }}</div>
          <div class="sku-name">{{ sku.name }}</div>
          <div class="sku-slot">{{ sku.desc }}</div>
          <div class="sku-price">🪙 {{ sku.price }}</div>
          <template v-if="isOwned(sku.id)">
            <div>
              <span v-if="isEquipped(sku)" class="equipped-tag">已穿戴</span>
              <span v-else class="owned-tag">已拥有</span>
            </div>
            <button class="btn" style="min-height: 40px; padding: 6px 16px; font-size: 13px; margin-top: 8px;" @click="toggleEquip(sku)">
              {{ isEquipped(sku) ? '脱下' : '穿上' }}
            </button>
          </template>
          <button v-else class="btn btn-primary" style="min-height: 40px; padding: 6px 16px; font-size: 13px; margin-top: 8px;" @click="openConfirm(sku)">
            兑换
          </button>
        </div>
      </div>
    </div>

    <!-- 兑换二次确认（防误触，少儿规范） -->
    <div v-if="confirmSku" class="modal-mask" @click.self="confirmSku = null">
      <div class="modal-card" style="text-align: center;">
        <div style="font-size: 52px;">{{ confirmSku.emoji }}</div>
        <h3>兑换「{{ confirmSku.name }}」？</h3>
        <p class="hint-text">将花费 🪙 {{ confirmSku.price }} 乐智币（当前余额 {{ store.coins }}）</p>
        <div style="display: flex; gap: 10px; margin-top: 14px;">
          <button class="btn btn-ghost" style="flex: 1;" @click="confirmSku = null">再想想</button>
          <button class="btn btn-primary" style="flex: 1;" :disabled="busy" @click="doRedeem">确认兑换</button>
        </div>
      </div>
    </div>

    <KidNav active="" />
  </div>
</template>
