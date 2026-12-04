<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { store, nowIso, toast } from '../../store'
import { createSession } from '../../api'
import { apiCall, saveBackendToken, backendOnline, getBackendToken } from '../../backendClient'
import { CONFIG, IS_DEV } from '../../data/config'
import { track, EV } from '../../track'

const router = useRouter()
const route = useRoute()
// v1.11.0 登录页引导补注册：预填手机号（query 参数）
const phone = ref(typeof route.query.phone === 'string' ? route.query.phone.slice(0, 11) : '')
const code = ref('')
const gName = ref('')
const gId = ref('')
const gPin = ref('')
const gPin2 = ref('')
const agreePrivacy = ref(false)
const agreeChild = ref(false)
const showAgreement = ref<'' | 'privacy' | 'child'>('')
const busy = ref(false)
const sending = ref(false)
const cooldown = ref(0)

function maskName(n: string) { return n ? n[0] + '**' : '' }
function maskId(id: string) { return id && id.length >= 4 ? '**********' + id.slice(-4) : '' }

// 真实发送验证码（后端权威）：开发环境提示沙箱码，正式环境仅提示「已发送」
async function sendCode() {
  if (!/^1\d{10}$/.test(phone.value)) { toast('请输入正确的 11 位手机号'); return }
  if (cooldown.value > 0 || sending.value) return
  sending.value = true
  const r = await apiCall('/auth/send-code', { method: 'POST', body: { phone: phone.value } })
  sending.value = false
  if (r.ok) {
    toast(IS_DEV && r.data?.hint ? r.data.hint : '验证码已发送，请注意查收（10 分钟内有效）')
    cooldown.value = 60
    const t = window.setInterval(() => { cooldown.value -= 1; if (cooldown.value <= 0) window.clearInterval(t) }, 1000)
  } else if (r.status === 429) {
    toast('发送过于频繁，请稍后再试')
  } else {
    toast('验证码发送失败，请稍后重试')
  }
}

async function submit() {
  if (!/^1\d{10}$/.test(phone.value)) { toast('请输入正确的 11 位手机号'); return }
  if (!code.value.trim()) { toast('请输入短信验证码'); return }
  if (!gName.value.trim() || gId.value.trim().length < 6) { toast('请填写监护人真实姓名与证件号（脱敏存储）'); return }
  if (!/^\d{4,6}$/.test(gPin.value)) { toast('监护密码须为 4–6 位数字（用于家长专区验证）'); return }
  if (gPin.value !== gPin2.value) { toast('两次输入的监护密码不一致'); return }
  if (!agreePrivacy.value || !agreeChild.value) { toast('请阅读并勾选两份协议'); return }
  busy.value = true

  // 账号与监护密码：后端权威；仅开发环境允许后端不可达时本地降级注册
  let accountOk = false
  if (getBackendToken() || backendOnline()) {
    const v = await apiCall('/auth/verify', { method: 'POST', body: { phone: phone.value, code: code.value.trim() } })
    if (v.ok && v.data?.token) {
      saveBackendToken(v.data.token, phone.value)
      // 注册监护密码（服务端 scrypt 哈希存储；已设置过则忽略）
      await apiCall('/auth/guardian', { method: 'POST', body: { pin: gPin.value } })
      accountOk = true
    }
  } else if (IS_DEV) {
    accountOk = true
  }
  if (!accountOk) {
    busy.value = false
    toast(v_hint())
    return
  }

  await createSession(phone.value)
  store.guardian = {
    phone: phone.value,
    nameMasked: maskName(gName.value.trim()),
    idMasked: maskId(gId.value.trim()),
    consent: { privacyVer: CONFIG.agreements.privacyVer, childVer: CONFIG.agreements.childVer, signedAt: nowIso() }
  }
  // v1.11.0 账号档案（登录恢复）：仅同步脱敏信息到服务端（白名单裁剪在后端）；失败不阻塞注册
  void apiCall('/auth/profile', {
    method: 'POST',
    body: { guardian: { nameMasked: store.guardian.nameMasked, idMasked: store.guardian.idMasked, consent: store.guardian.consent } }
  })
  busy.value = false
  // 无 PII：只记录步骤与结果，不记录手机号/姓名/证件号
  track(EV.onboardStep, { step: 'signup_done', result: 'ok', privacyVer: CONFIG.agreements.privacyVer })
  toast('注册完成，监护人同意已留痕')
  router.push('/parent/profile')
}

function v_hint() {
  return backendOnline() ? '验证码不正确或已过期，请重新获取' : '当前无法连接服务，请稍后重试'
}

// v1.12.0 注册拆两步：① 手机号验证 → ② 监护人信息（页面更清爽；提交逻辑不变，验证码在最后一步统一校验）
const step = ref(1)
function toStep2() {
  if (!/^1\d{10}$/.test(phone.value)) { toast('请输入正确的 11 位手机号'); return }
  if (!code.value.trim()) { toast('请输入短信验证码'); return }
  step.value = 2
}
function backStep1() { step.value = 1 }
</script>

<template>
  <div class="p-wrap">
    <!-- v1.12.0 两步注册步骤条 -->
    <div class="step-bar">
      <div class="step" :class="{ on: step >= 1, done: step > 1 }">
        <span class="dot">{{ step > 1 ? '✓' : '1' }}</span>手机号验证
      </div>
      <div class="step-line" :class="{ on: step >= 2 }"></div>
      <div class="step" :class="{ on: step >= 2 }"><span class="dot">2</span>监护人信息</div>
    </div>

    <template v-if="step === 1">
    <div class="p-card">
      <h3>① 手机号验证</h3>
      <div class="hint-text" style="margin-bottom: 8px;">
        已注册过？<button class="link-btn" @click="router.push('/parent/login')">直接登录 →</button>
      </div>
      <div class="field">
        <label>监护人手机号</label>
        <input v-model="phone" class="input" inputmode="numeric" maxlength="11" placeholder="请输入 11 位手机号">
      </div>
      <div class="field">
        <label>短信验证码</label>
        <div style="display: flex; gap: 8px;">
          <input v-model="code" class="input" inputmode="numeric" maxlength="6" placeholder="6 位验证码">
          <button class="btn btn-ghost" :disabled="sending || cooldown > 0" @click="sendCode">
            {{ cooldown > 0 ? `${cooldown}s 后重发` : (sending ? '发送中…' : '获取验证码') }}
          </button>
        </div>
        <div v-if="IS_DEV" class="hint-text">开发环境：验证码见 Toast 提示（沙箱模式）</div>
      </div>
      <button class="btn btn-primary btn-big" style="margin-top: 6px;" @click="toStep2">下一步：填写监护人信息</button>
    </div>
    </template>

    <template v-else>
    <div class="p-card">
      <h3>② 监护人实名信息</h3>
      <div class="field">
        <label>监护人姓名</label>
        <input v-model="gName" class="input" maxlength="20" placeholder="请输入姓名">
      </div>
      <div class="field">
        <label>监护人证件号</label>
        <input v-model="gId" class="input" maxlength="20" placeholder="请输入证件号">
        <div class="hint-text">
          按「后台实名、前台自愿」原则（八部门教育 App 意见）：仅存储脱敏信息
          （示例：{{ maskName('王小明') }} / **********1234）。
        </div>
      </div>
      <div class="field">
        <label>设置监护密码（4–6 位数字）</label>
        <input v-model="gPin" class="input" inputmode="numeric" maxlength="6" placeholder="儿童端进入家长专区需验证此密码">
      </div>
      <div class="field">
        <label>确认监护密码</label>
        <input v-model="gPin2" class="input" inputmode="numeric" maxlength="6" placeholder="再次输入">
        <div class="hint-text">密码经加密存储于服务端；连续输错 5 次将锁定 10 分钟。忘记请通过手机号验证重置。</div>
      </div>
    </div>

    <div class="p-card">
      <h3>③ 协议与监护人同意</h3>
      <label class="check-item" :class="{ on: agreePrivacy }" style="width: 100%; margin-bottom: 8px;">
        <input v-model="agreePrivacy" type="checkbox" @click.stop>
        <span>我已阅读并同意</span>
      </label>
      <button class="link-btn" @click="showAgreement = 'privacy'">《隐私政策》</button>
      <label class="check-item" :class="{ on: agreeChild }" style="width: 100%; margin: 8px 0;">
        <input v-model="agreeChild" type="checkbox" @click.stop>
        <span>我已阅读并同意</span>
      </label>
      <button class="link-btn" @click="showAgreement = 'child'">《儿童个人信息保护规则》</button>
      <div class="note-card">
        合规要点（PRD §8.3）：不满 14 周岁儿童个人信息处理须取得监护人同意；协议不得默认勾选或捆绑；
        同意记录（协议版本 + 时间）留痕可查，可随时在「数据与隐私中心」撤回。
      </div>
      <button class="btn btn-primary btn-big" :disabled="busy" style="margin-top: 10px;" @click="submit">
        {{ busy ? '提交中…' : '完成注册，创建儿童档案' }}
      </button>
      <div style="text-align: center; margin-top: 10px;">
        <button class="link-btn" @click="backStep1">← 返回上一步（修改手机号/验证码）</button>
      </div>
    </div>
    </template>

    <div v-if="showAgreement" class="modal-mask" @click.self="showAgreement = ''">
      <div class="modal-card">
        <h3>{{ showAgreement === 'privacy' ? '隐私政策（摘要）' : '儿童个人信息保护规则（摘要）' }}</h3>
        <div class="hint-text" style="line-height: 2;">
          <template v-if="showAgreement === 'privacy'">
            1. 我们收集：监护人手机号与实名信息（脱敏存储）、儿童昵称与年龄段、学习与训练行为数据。<br>
            2. 我们不收集：儿童真实姓名、出生日期、照片、精确位置、通讯录、生物识别信息。<br>
            3. 数据用途：仅用于学习服务与学情报告，不用于共享给第三方营销。<br>
            4. 监护人权利：随时查阅、更正、导出、删除（数据与隐私中心）；删除申请 15 个工作日内执行完毕。<br>
            5. 数据存储于中华人民共和国境内的服务服务器，传输全程加密。
          </template>
          <template v-else>
            1. 处理儿童个人信息遵循合法、正当、必要、诚信原则，并已取得监护人同意。<br>
            2. 最小化收集：仅昵称与年龄段，用于分龄内容与训练推荐。<br>
            3. 不基于儿童画像进行商业推送；儿童端无任何广告。<br>
            4. 监护人可随时撤回同意；撤回后停止处理并引导删除数据。<br>
            5. 儿童数据仅存于服务端并与监护人账号绑定，不向任何第三方提供。
          </template>
        </div>
        <button class="btn btn-primary" style="width: 100%; margin-top: 12px;" @click="showAgreement = ''">我已知悉</button>
      </div>
    </div>
  </div>
</template>
<style scoped>
/* v1.12.0 两步注册步骤条 */
.step-bar { display: flex; align-items: center; gap: 10px; margin: 4px 0 14px; padding: 0 4px; }
.step { display: flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 700; color: #99a; white-space: nowrap; }
.step .dot {
  width: 22px; height: 22px; border-radius: 50%;
  display: inline-flex; align-items: center; justify-content: center;
  background: #e6e9f2; color: #99a; font-size: 12px; font-weight: 900;
}
.step.on { color: #354; }
.step.on .dot { background: #ff8a3d; color: #fff; }
.step.done .dot { background: #2aa876; color: #fff; }
.step-line { flex: 1; height: 3px; border-radius: 2px; background: #e6e9f2; }
.step-line.on { background: #ffb35c; }
</style>
