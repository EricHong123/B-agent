<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { store, nowIso, toast } from '../../store'
import { createSession } from '../../api'
import { ensureAccount } from '../../backendClient'
import { CONFIG } from '../../data/config'
import { track, EV } from '../../track'

const router = useRouter()
const phone = ref('')
const code = ref('')
const gName = ref('')
const gId = ref('')
const agreePrivacy = ref(false)
const agreeChild = ref(false)
const showAgreement = ref<'' | 'privacy' | 'child'>('')
const busy = ref(false)

function maskName(n: string) { return n ? n[0] + '**' : '' }
function maskId(id: string) { return id && id.length >= 4 ? '**********' + id.slice(-4) : '' }

async function submit() {
  if (!/^1\d{10}$/.test(phone.value)) { toast('请输入正确的 11 位手机号'); return }
  if (code.value !== CONFIG.demoSmsCode) { toast(`原型验证码：${CONFIG.demoSmsCode}`); return }
  if (!gName.value.trim() || gId.value.trim().length < 6) { toast('请填写监护人实名信息（原型接受任意输入）'); return }
  if (!agreePrivacy.value || !agreeChild.value) { toast('请阅读并勾选两份协议'); return }
  busy.value = true
  await createSession(phone.value)
  store.guardian = {
    phone: phone.value,
    nameMasked: maskName(gName.value.trim()),
    idMasked: maskId(gId.value.trim()),
    consent: { privacyVer: CONFIG.agreements.privacyVer, childVer: CONFIG.agreements.childVer, signedAt: nowIso() }
  }
  // 监护人建档成功后静默创建后端账号（在线时后续所有流程经 appBackend 权威裁决）
  void ensureAccount(phone.value)
  busy.value = false
  // 无 PII：只记录步骤与结果，不记录手机号/姓名/证件号
  track(EV.onboardStep, { step: 'signup_done', result: 'ok', privacyVer: CONFIG.agreements.privacyVer })
  toast('注册完成，监护人同意已留痕')
  router.push('/parent/profile')
}
</script>

<template>
  <div class="p-wrap">
    <div class="p-card">
      <h3>① 手机号验证</h3>
      <div class="field">
        <label>监护人手机号</label>
        <input v-model="phone" class="input" inputmode="numeric" maxlength="11" placeholder="请输入 11 位手机号">
      </div>
      <div class="field">
        <label>短信验证码</label>
        <div style="display: flex; gap: 8px;">
          <input v-model="code" class="input" inputmode="numeric" maxlength="6" placeholder="6 位验证码">
          <button class="btn btn-ghost" @click="toast(`原型环境：验证码为 ${CONFIG.demoSmsCode}`)">获取验证码</button>
        </div>
        <div class="hint-text">原型演示：验证码 {{ CONFIG.demoSmsCode }}；手机号填任意 1 开头的 11 位数字即可</div>
      </div>
    </div>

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
          按「后台实名、前台自愿」原则（八部门教育 App 意见）：原型仅存储脱敏信息
          （示例：{{ maskName('王小明') }} / **********1234），正式实现将接入合规实名核验服务。
        </div>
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
    </div>

    <div v-if="showAgreement" class="modal-mask" @click.self="showAgreement = ''">
      <div class="modal-card">
        <h3>{{ showAgreement === 'privacy' ? '隐私政策（摘要）' : '儿童个人信息保护规则（摘要）' }}</h3>
        <div class="hint-text" style="line-height: 2;">
          <template v-if="showAgreement === 'privacy'">
            1. 我们收集：监护人手机号与实名信息（脱敏存储）、儿童昵称与年龄段、学习与训练行为数据。<br>
            2. 我们不收集：儿童真实姓名、出生日期、照片、精确位置、通讯录、生物识别信息。<br>
            3. 数据用途：仅用于学习服务与学情报告，不用于共享给第三方营销。<br>
            4. 监护人权利：随时查阅、更正、导出、删除（数据与隐私中心）。<br>
            5. 本原型环境：所有数据仅保存在您的设备本地（localStorage），不上传任何服务器。
          </template>
          <template v-else>
            1. 处理儿童个人信息遵循合法、正当、必要、诚信原则，并已取得监护人同意。<br>
            2. 最小化收集：仅昵称与年龄段，用于分龄内容与训练推荐。<br>
            3. 不基于儿童画像进行商业推送；儿童端无任何广告。<br>
            4. 监护人可随时撤回同意；撤回后停止处理并引导删除数据。<br>
            5. 本原型环境：所有数据仅保存在您的设备本地。
          </template>
        </div>
        <button class="btn btn-primary" style="width: 100%; margin-top: 12px;" @click="showAgreement = ''">我已知悉</button>
      </div>
    </div>
  </div>
</template>
