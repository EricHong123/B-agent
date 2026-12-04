<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { store, uid, nowIso, toast } from '../../store'
import { CONFIG, IS_DEV } from '../../data/config'
import { isNative, iapAvailable, iapProducts, iapPurchase } from '../../native/bridge'
import { backendOnline, apiCall } from '../../backendClient'
import { track, EV } from '../../track'

const showPay = ref<any>(null)
const showCancel = ref(false)
const agreed = ref(false)
const showAgreement = ref(false)
const redeemInput = ref('')

const plans = [
  { id: 'monthly', name: '月卡', days: 30, price: CONFIG.prices.monthly, sub: '先试一个月' },
  { id: 'quarterly', name: '季卡', days: 90, price: CONFIG.prices.quarterly, sub: '最受欢迎', rec: true },
  { id: 'yearly', name: '年卡', days: 365, price: CONFIG.prices.yearly, sub: '最划算' }
]

// Play Console SKU（与 plugins/iap/LezhiIapPlugin.java 类头注释一致）
const PLAN_SKU: Record<string, string> = {
  monthly: 'lezhi_member_month',
  quarterly: 'lezhi_member_quarter',
  yearly: 'lezhi_member_year'
}

const isMember = computed(() => !!store.membership && new Date(store.membership.expiresAt).getTime() > Date.now())
const isExpired = computed(() => !!store.membership && !isMember.value)

onMounted(() => {
  // PRD P06 埋点：定价页曝光（无 PII）
  track(EV.pricingView, { member: isMember.value })
})

function grantMembership(plan: any, statusText: string) {
  const expires = new Date()
  expires.setDate(expires.getDate() + plan.days)
  store.membership = { plan: plan.id, expiresAt: expires.toISOString(), autoRenew: true }
  store.orders.unshift({ id: uid(), plan: plan.name, amount: plan.price, ts: nowIso(), status: statusText })
  showPay.value = null
}

function buy(plan: any) {
  showPay.value = plan
  agreed.value = false // 每次打开支付弹窗需重新确认协议
  track(EV.subscribeClick, { plan: plan.id, price: plan.price })
}

async function confirmPay() {
  const plan = showPay.value
  if (!plan || !agreed.value) return

  if (isNative) {
    // 原生通道：Google Play Billing。
    // ⚠️ 正式环境：客户端不直接发放权益——purchaseToken 上报服务端验签（RTDN/采购验证）后生效，
    //    验签接口接入前仅开发环境本地开通以便联调（见 production-readiness 文档 M1 项）。
    toast('正在连接 Google Play 计费…')
    await iapProducts([PLAN_SKU[plan.id]])
    const res = await iapPurchase(PLAN_SKU[plan.id])
    track(EV.payResult, { plan: plan.id, channel: 'play_billing', status: res.status })
    if (res.status === 'purchased') {
      if (IS_DEV) {
        grantMembership(plan, 'Play 购买成功（待服务端验签）')
        toast('会员已开通（开发环境本地发放；正式版为服务端验签后生效）')
      } else {
        toast('支付完成，会员权益将在服务端确认后生效（通常数分钟内）')
      }
    } else if (res.status === 'pending') {
      grantMembership(plan, '支付处理中（Play）')
      toast('支付处理中，完成后会员生效')
    } else if (res.status === 'cancelled') {
      toast('已取消支付')
    } else {
      toast('购买失败：' + (res.message || res.status))
    }
    return
  }

  // 后端支付通道：沙箱环境为模拟支付；正式环境未接支付渠道时服务端拒绝（503），前端如实提示
  if (backendOnline()) {
    const r = await apiCall('/membership/purchase', { method: 'POST', body: { plan: plan.id } })
    if (r.ok && r.data && r.data.ok) {
      store.membership = r.data.membership
      store.orders.unshift(r.data.order)
      track(EV.payResult, { plan: plan.id, channel: 'backend', status: 'purchased' })
      showPay.value = null
      toast(IS_DEV ? '会员已开通（沙箱模拟支付，不产生真实扣款）' : '会员已开通')
      return
    }
    if (r.status === 503) {
      track(EV.payResult, { plan: plan.id, channel: 'backend', status: 'channel_unavailable' })
      toast('支付渠道尚未开通，敬请期待')
      return
    }
  }
  // 兜底本地模拟支付：仅开发环境（正式构建绝不本地发放权益）
  if (!IS_DEV) {
    toast('暂时无法完成支付，请稍后重试')
    return
  }
  await new Promise((r) => setTimeout(r, 600))
  track(EV.payResult, { plan: plan.id, channel: 'simulated', status: 'purchased' })
  grantMembership(plan, '支付成功（模拟）')
  toast('会员已开通（沙箱模拟支付，不产生真实扣款）')
}

function cancelRenew() {
  track(EV.renewCancel, { plan: store.membership ? store.membership.plan : 'unknown' })
  if (store.membership) {
    store.membership.autoRenew = false
    // 同步后端（服务端为续费状态的权威记录）
    if (backendOnline()) void apiCall('/membership/cancel-renew', { method: 'POST', body: {} })
    toast('已关闭自动续费，权益保留至到期日')
  }
  showCancel.value = false
}

/**
 * 解锁码兑换（PRD §6.3 / v0.9.3；v1.0.0 起服务端唯一权威）：
 * - 码源与校验全在服务端（运营签发 data/codes.json，scripts/gen-codes.mjs）；
 * - 每码每档案限用一次；会员未过期 → 叠加天数；兑换不走支付通道，¥0 订单入账便于对账；
 * - 客户端不再内置任何演示码/本地校验路径（防篡改、防离线伪造），兑换必须联网。
 */
async function redeem() {
  const code = redeemInput.value.trim()
  if (!code) {
    toast('请输入解锁码')
    return
  }
  if (!backendOnline()) {
    toast('兑换需要联网，请检查网络后重试')
    return
  }
  const r = await apiCall('/membership/redeem', { method: 'POST', body: { code } })
  if (r.ok || r.status === 422) {
    const res = r.data
    if (res && res.ok) {
      store.membership = res.membership
      store.orders.unshift(res.order)
      if (!store.redeemedCodes.includes(code)) store.redeemedCodes.push(code)
      track(EV.redeemCode, { result: 'ok', days: res.days })
      toast(`🎉 兑换成功 · 会员已延长 ${res.days} 天`)
      redeemInput.value = ''
      return
    }
    track(EV.redeemCode, { result: res && res.reason === 'used' ? 'used' : 'invalid' })
    toast(res && res.reason === 'used' ? '该解锁码已被使用过啦' : '解锁码不正确，请核对后重新输入')
    return
  }
  toast(r.status === 0 ? '暂时无法连接服务，请稍后重试' : '兑换失败，请稍后重试')
}
</script>

<template>
  <div class="p-wrap">
    <div class="status-card" :class="isMember ? 'member' : 'free'" style="margin-bottom: 12px;">
      <template v-if="isMember">
        🌟 会员生效中 · {{ store.membership!.expiresAt.slice(0, 10) }} 到期 ·
        自动续费{{ store.membership!.autoRenew ? '已开启' : '已关闭' }}
        <button v-if="store.membership!.autoRenew" class="link-btn" style="margin-left: 8px;" @click="showCancel = true">取消自动续费</button>
      </template>
      <template v-else-if="isExpired">
        ⏰ 会员已于 {{ store.membership!.expiresAt.slice(0, 10) }} 到期 · 续费即恢复全部内容
      </template>
      <template v-else>
        免费体验中 · U1 全部 6 课 + 每日 1 课 1 练；开通会员解锁 U2/U3 全部内容包与不限量训练
      </template>
    </div>

    <div class="p-card">
      <h3>会员权益</h3>
      <ul class="sugg-list">
        <li>全部内容包：U1 数感与运算 + U2 图形与空间 + U3 逻辑与推理（18 课）</li>
        <li>课程与专注训练不限量（免费每天各 1 次）</li>
        <li>高级专注训练变体：6×6 舒尔特挑战、高阶视觉追踪路径</li>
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

    <!-- 解锁码兑换（营销活动 / 实体卡发放的 CDK；儿童端无此入口） -->
    <div class="p-card">
      <h3>🎫 解锁码兑换</h3>
      <div class="redeem-row">
        <input v-model="redeemInput" class="input" maxlength="24" placeholder="输入解锁码（忽略大小写与空格）" @keyup.enter="redeem" />
        <button class="btn btn-primary" @click="redeem">兑换</button>
      </div>
      <p class="hint-text" style="margin-top: 8px;">
        解锁码发放会员天数，与现有会员时长叠加；每码限使用一次。
        <template v-if="IS_DEV">开发环境演示码：<b>LEZHI-VIP-7D</b> / <b>LEZHI-VIP-30D</b> / <b>LEZHI-VIP-365D</b>。</template>
      </p>
    </div>

    <div class="p-card">
      <h3>订单记录</h3>
      <div v-if="!store.orders.length" class="hint-text">暂无订单</div>
      <div v-for="o in store.orders" :key="o.id" class="order-row">
        <span>{{ o.ts.slice(0, 10) }} · {{ o.plan }}</span>
        <span>¥{{ o.amount }} · {{ o.status }}</span>
      </div>
    </div>

    <!-- 退款与客服（未成年人误充值专线为合规要求，调研 §2.2） -->
    <div class="p-card">
      <h3>退款与客服</h3>
      <ul class="sugg-list">
        <li>购买后 7 天内且会员权益未使用，可申请全额退款</li>
        <li>未成年人未经监护人同意的付费，经核实后专项退款</li>
        <li>客服邮箱：support@lezhi.example（占位，上线前替换）· 工作日 9:00–21:00</li>
        <li>开发票：正式版由原生壳「账单」能力承接（PRD §2.3 桥接表）</li>
      </ul>
    </div>

    <!-- 自动续费协议（摘要版，正式版为全文页） -->
    <div v-if="showAgreement" class="modal-mask" @click.self="showAgreement = false">
      <div class="modal-card">
        <h3>自动续费协议（摘要）</h3>
        <ul class="sugg-list">
          <li>续费周期与价格：以所选套餐页显示为准（月卡 ¥{{ CONFIG.prices.monthly }} / 季卡 ¥{{ CONFIG.prices.quarterly }} / 年卡 ¥{{ CONFIG.prices.yearly }}）</li>
          <li>扣费时间：到期前 24 小时内通过支付渠道自动扣费</li>
          <li>提醒：到期前 5 日与 1 日推送提醒（可在系统设置关闭推送）</li>
          <li>取消：本页「取消自动续费」≤3 步完成，取消后权益保留至到期日</li>
          <li>会员为虚拟商品，退款规则见「退款与客服」</li>
        </ul>
        <button class="btn btn-big btn-primary" style="margin-top: 10px;" @click="showAgreement = false">我已知悉</button>
      </div>
    </div>

    <!-- 支付确认（模拟） -->
    <div v-if="showPay" class="modal-mask" @click.self="showPay = null">
      <div class="modal-card" style="text-align: center;">
        <h3>确认开通「{{ showPay.name }}」？</h3>
        <p class="hint-text">价格 ¥{{ showPay.price }} / {{ showPay.days }} 天 · 到期自动续费（可随时取消）</p>
        <div class="note-card" style="text-align: left;"><template v-if="IS_DEV">开发环境：点击确认即沙箱模拟支付成功，不产生真实扣款。</template><template v-else>订阅将通过应用商店（iOS IAP / Google Play）扣费，自动续费可随时在「订阅与账单」中取消；仅在家长账号内操作。</template></div>
        <label class="agree-row">
          <input v-model="agreed" type="checkbox" />
          <span>我已阅读并同意
            <button type="button" class="link-btn" @click.stop="showAgreement = true">《自动续费协议》</button>
            与《会员服务协议》；知晓到期前 5 日 / 1 日提醒、可随时取消</span>
        </label>
        <div style="display: flex; gap: 10px; margin-top: 12px;">
          <button class="btn btn-ghost" style="flex: 1;" @click="showPay = null">再想想</button>
          <button class="btn btn-primary" style="flex: 1;" :disabled="!agreed" @click="confirmPay">确认支付（模拟）</button>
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
