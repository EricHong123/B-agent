<script setup lang="ts">
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { store, uid, nowIso, toast } from '../../store'
import { CONFIG } from '../../data/config'

const router = useRouter()
const showPay = ref<any>(null)
const showCancel = ref(false)

const plans = [
  { id: 'monthly', name: '月卡', days: 30, price: CONFIG.prices.monthly, sub: '先试一个月' },
  { id: 'quarterly', name: '季卡', days: 90, price: CONFIG.prices.quarterly, sub: '最受欢迎', rec: true },
  { id: 'yearly', name: '年卡', days: 365, price: CONFIG.prices.yearly, sub: '最划算' }
]

const isMember = computed(() => !!store.membership && new Date(store.membership.expiresAt).getTime() > Date.now())

function buy(plan: any) { showPay.value = plan }

async function confirmPay() {
  const plan = showPay.value
  if (!plan) return
  await new Promise((r) => setTimeout(r, 600)) // 模拟支付
  const expires = new Date()
  expires.setDate(expires.getDate() + plan.days)
  store.membership = { plan: plan.id, expiresAt: expires.toISOString(), autoRenew: true }
  store.orders.unshift({ id: uid(), plan: plan.name, amount: plan.price, ts: nowIso(), status: '支付成功（模拟）' })
  showPay.value = null
  toast('会员已开通（原型模拟支付，不产生真实扣款）')
}

function cancelRenew() {
  if (store.membership) {
    store.membership.autoRenew = false
    toast('已关闭自动续费，权益保留至到期日')
  }
  showCancel.value = false
}
</script>

<template>
  <div class="p-wrap">
    <div class="p-head">
      <button class="icon-btn" @click="router.push('/parent/home')">‹</button>
      <div class="p-title">💳 订阅与账单（P06）</div>
    </div>

    <div class="status-card" :class="isMember ? 'member' : 'free'" style="margin-bottom: 12px;">
      <template v-if="isMember">
        🌟 会员生效中 · {{ store.membership!.expiresAt.slice(0, 10) }} 到期 ·
        自动续费{{ store.membership!.autoRenew ? '已开启' : '已关闭' }}
        <button v-if="store.membership!.autoRenew" class="link-btn" style="margin-left: 8px;" @click="showCancel = true">取消自动续费</button>
      </template>
      <template v-else>
        免费体验中 · U1 全部 6 课 + 每日专注训练免费；开通会员解锁全部内容
      </template>
    </div>

    <div class="p-card">
      <h3>会员权益</h3>
      <ul class="sugg-list">
        <li>全部内容包（U1 数感与运算 + M2 上线的 U2/U3）</li>
        <li>高级专注训练变体（6×6 挑战、追踪高阶路径）</li>
        <li>学习报告历史保存 12 个月</li>
        <li>多孩档案（P1 功能上线后）</li>
      </ul>
    </div>

    <div class="p-card">
      <h3>选择套餐</h3>
      <div class="plan-cards">
        <button v-for="p in plans" :key="p.id" class="plan-card" :class="{ rec: p.rec }" @click="buy(p)">
          <span v-if="p.rec" class="rec-tag">推荐</span>
          <div class="p-name">{{ p.name }}</div>
          <div class="p-price">¥{{ p.price }}</div>
          <div class="p-sub">{{ p.sub }}</div>
        </button>
      </div>
      <div class="note-card">
        自动续费合规提示（PRD P06 / 调研 §2.2）：开通前显著明示续费周期、价格与取消方式；
        到期前 5 日与 1 日提醒；本页内 ≤3 步一键取消；儿童端无任何支付入口。
      </div>
    </div>

    <div class="p-card">
      <h3>订单记录</h3>
      <div v-if="!store.orders.length" class="hint-text">暂无订单</div>
      <div v-for="o in store.orders" :key="o.id" class="order-row">
        <span>{{ o.ts.slice(0, 10) }} · {{ o.plan }}</span>
        <span>¥{{ o.amount }} · {{ o.status }}</span>
      </div>
    </div>

    <!-- 支付确认（模拟） -->
    <div v-if="showPay" class="modal-mask" @click.self="showPay = null">
      <div class="modal-card" style="text-align: center;">
        <h3>确认开通「{{ showPay.name }}」？</h3>
        <p class="hint-text">价格 ¥{{ showPay.price }} / {{ showPay.days }} 天 · 到期自动续费（可随时取消）</p>
        <div class="note-card" style="text-align: left;">原型环境：点击确认即模拟支付成功，不产生真实扣款。正式实现接入 iOS IAP / 安卓渠道支付，仅在家长账号内操作。</div>
        <div style="display: flex; gap: 10px; margin-top: 12px;">
          <button class="btn btn-ghost" style="flex: 1;" @click="showPay = null">再想想</button>
          <button class="btn btn-primary" style="flex: 1;" @click="confirmPay">确认支付（模拟）</button>
        </div>
      </div>
    </div>

    <!-- 取消自动续费（≤3 步：本页 → 确认 → 完成） -->
    <div v-if="showCancel" class="modal-mask" @click.self="showCancel = false">
      <div class="modal-card" style="text-align: center;">
        <h3>关闭自动续费？</h3>
        <p class="hint-text">关闭后当前会员权益保留至到期日，不会再次扣款。</p>
        <div style="display: flex; gap: 10px; margin-top: 12px;">
          <button class="btn btn-ghost" style="flex: 1;" @click="showCancel = false">保持续费</button>
          <button class="btn btn-danger" style="flex: 1;" @click="cancelRenew">确认关闭</button>
        </div>
      </div>
    </div>
  </div>
</template>
