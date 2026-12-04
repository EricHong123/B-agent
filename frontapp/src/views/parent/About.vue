<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { store, resetPrototype, toast } from '../../store'
import { CONFIG } from '../../data/config'

const router = useRouter()
const showAgreement = ref<'' | 'user' | 'privacy' | 'child'>('')
const showReset = ref(false)

function doReset() {
  resetPrototype()
  showReset.value = false
  toast('原型数据已重置')
  router.push('/')
}
</script>

<template>
  <div class="p-wrap">
    <div class="p-head">
      <button class="icon-btn" @click="router.push('/parent/home')">‹</button>
      <div class="p-title">ℹ️ 关于与合规公示（P08）</div>
    </div>

    <div class="p-card">
      <h3>产品信息</h3>
      <div class="set-row"><span>产品</span><b>{{ CONFIG.productName }}（MVP 原型）</b></div>
      <div class="set-row"><span>版本</span><b>{{ CONFIG.version }}</b></div>
      <div class="set-row"><span>适龄提示</span><b style="font-size: 12px;">5–8 岁（MVP 档位）</b></div>
    </div>

    <div class="p-card">
      <h3>备案与资质公示</h3>
      <div class="set-row"><span>教育 App 备案</span><b style="font-size: 12px;">{{ CONFIG.filing.eduRecord }}</b></div>
      <div class="set-row"><span>ICP 备案</span><b style="font-size: 12px;">{{ CONFIG.filing.icp }}</b></div>
      <div class="set-row"><span>等级保护</span><b style="font-size: 12px;">{{ CONFIG.filing.levelProtection }}</b></div>
      <div class="note-card">按《北京市教育移动互联网应用程序备案实施细则》等要求，备案信息在 App 内公示；正式上线前替换为真实编号。</div>
    </div>

    <div class="p-card">
      <h3>协议与规则</h3>
      <div style="display: flex; flex-direction: column; gap: 6px;">
        <button class="link-btn" style="text-align: left;" @click="showAgreement = 'user'">《用户协议》（摘要）</button>
        <button class="link-btn" style="text-align: left;" @click="showAgreement = 'privacy'">《隐私政策》（摘要）</button>
        <button class="link-btn" style="text-align: left;" @click="showAgreement = 'child'">《儿童个人信息保护规则》（摘要）</button>
      </div>
      <div class="note-card">
        {{ CONFIG.zeroAds }}<br>
        时长管控：单次 {{ store.controls.sessionLimitMin }} 分钟 / 每日 {{ store.controls.dailyLimitMin }} 分钟 /
        宵禁 {{ store.controls.curfewEnabled ? `${store.controls.curfewStart}–${store.controls.curfewEnd}` : '未开启' }}。
      </div>
    </div>

    <div class="p-card">
      <h3>第三方 SDK 清单</h3>
      <div v-for="s in CONFIG.sdkList" :key="s.name" class="set-row">
        <span>{{ s.name }}</span>
        <span class="hint-text">{{ s.purpose }} · {{ s.vendor }}</span>
      </div>
    </div>

    <div class="p-card">
      <h3>客服与反馈</h3>
      <div class="hint-text">原型环境未接入客服系统；正式版提供微信客服 + 电话（工作日 9:00–21:00），退款与投诉按渠道规则处理。</div>
    </div>

    <div class="p-card" style="border: 2px dashed #f3c969;">
      <h3>🧪 原型工具</h3>
      <button class="btn btn-danger" style="width: 100%;" @click="showReset = true">重置全部原型数据（回到首次启动）</button>
    </div>

    <div v-if="showAgreement" class="modal-mask" @click.self="showAgreement = ''">
      <div class="modal-card">
        <h3>
          {{ showAgreement === 'user' ? '用户协议（摘要）' : showAgreement === 'privacy' ? '隐私政策（摘要）' : '儿童个人信息保护规则（摘要）' }}
        </h3>
        <div class="hint-text" style="line-height: 2;">
          <template v-if="showAgreement === 'user'">
            1. 本产品为儿童教育应用，由监护人注册、同意并付费使用。<br>
            2. 会员订阅自动续费规则见「订阅与账单」页显著提示。<br>
            3. 虚拟道具（乐智币/装扮）无现金价值，不可交易、不可提现。<br>
            4. 本原型环境所有数据仅存于本地设备，不上传服务器。
          </template>
          <template v-else-if="showAgreement === 'privacy'">
            1. 收集范围：监护人手机号与实名信息（脱敏）、儿童昵称与年龄段、学习行为数据。<br>
            2. 不收集：儿童真实姓名、出生日期、照片、精确位置、通讯录、生物识别信息。<br>
            3. 数据仅用于学习服务与学情报告；监护人可随时查阅、导出、更正、删除。<br>
            4. 数据泄露等安全事件将按法规应急预案处置并告知监护人。
          </template>
          <template v-else>
            1. 处理不满 14 周岁儿童信息前已取得监护人单独同意并留痕。<br>
            2. 遵循最小必要原则，不进行儿童画像与商业推送。<br>
            3. 监护人可随时撤回同意；撤回后停止处理并引导删除。<br>
            4. 每年开展未成年人个人信息保护合规审计（内部流程）。
          </template>
        </div>
        <button class="btn btn-primary" style="width: 100%; margin-top: 12px;" @click="showAgreement = ''">我已知悉</button>
      </div>
    </div>

    <div v-if="showReset" class="modal-mask" @click.self="showReset = false">
      <div class="modal-card" style="text-align: center;">
        <h3>重置全部数据？</h3>
        <p class="hint-text">将清空注册信息、儿童档案、学习记录、乐智币、徽章与全部设置，回到首次启动状态。</p>
        <div style="display: flex; gap: 10px; margin-top: 12px;">
          <button class="btn btn-ghost" style="flex: 1;" @click="showReset = false">取消</button>
          <button class="btn btn-danger" style="flex: 1;" @click="doReset">确认重置</button>
        </div>
      </div>
    </div>
  </div>
</template>
