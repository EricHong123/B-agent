<script setup lang="ts">
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { store, resetPrototype, toast, nowIso } from '../../store'
import { IS_DEV } from '../../data/config'

const router = useRouter()
const showJson = ref(false)
const showDelete = ref(false)
const showWithdraw = ref(false)
const deleteReason = ref('')

const dataJson = computed(() =>
  JSON.stringify(
    {
      guardian: store.guardian,
      child: store.child,
      lessonRecords: store.lessonRecords,
      trainingCount: store.training.length,
      trainingRecent: store.training.slice(-20),
      coins: store.coins,
      ledger: store.ledger,
      badges: Object.keys(store.badges),
      owned: store.owned,
      assessment: store.assessment,
      membership: store.membership,
      // 埋点事件（PRD §7.1：全部无 PII，可随数据导出一并核查）
      trackEventCount: store.trackLog.length,
      trackEvents: store.trackLog
    },
    null,
    2
  )
)

function exportData() {
  const blob = new Blob([dataJson.value], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `lezhi-data-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(a.href)
  toast('数据已导出（JSON，含字段说明）')
}

function submitDelete() {
  store.deleteRequest = {
    requestedAt: nowIso(),
    executeAt: new Date(Date.now() + 7 * 86400000).toISOString(),
    status: 'cooling'
  }
  showDelete.value = false
  toast('删除请求已提交：7 天冷静期内可撤销')
}

function cancelDelete() {
  store.deleteRequest = null
  toast('已撤销删除请求')
}

function executeDelete() {
  resetPrototype()
  toast('全部数据已删除，需重新注册')
  router.push('/parent/signup')
}

function withdrawConsent() {
  resetPrototype()
  showWithdraw.value = false
  router.push('/parent/signup')
}

const coolingDays = computed(() => {
  if (!store.deleteRequest) return 0
  const ms = new Date(store.deleteRequest.executeAt).getTime() - Date.now()
  return Math.max(0, Math.ceil(ms / 86400000))
})
</script>

<template>
  <div class="p-wrap">
    <div class="p-card">
      <h3>孩子数据总览</h3>
      <div class="stat-cards">
        <div class="stat-card"><div class="stat-num">{{ Object.keys(store.lessonRecords).length }}</div><div class="stat-label">课程记录</div></div>
        <div class="stat-card"><div class="stat-num">{{ store.training.length }}</div><div class="stat-label">训练记录</div></div>
        <div class="stat-card"><div class="stat-num">{{ store.ledger.length }}</div><div class="stat-label">账本流水</div></div>
        <div class="stat-card"><div class="stat-num">{{ Object.keys(store.badges).length }}</div><div class="stat-label">徽章</div></div>
      </div>
      <div style="display: flex; gap: 10px; margin-top: 12px; flex-wrap: wrap;">
        <button class="btn btn-ghost" @click="showJson = !showJson">{{ showJson ? '收起明细' : '查看数据明细' }}</button>
        <button class="btn btn-primary" @click="exportData">📦 导出数据</button>
      </div>
      <pre v-if="showJson" class="json-view" style="margin-top: 10px;">{{ dataJson }}</pre>
      <div class="hint-text" style="margin-top: 8px;">
        数据范围：昵称/年龄段、课程与训练行为记录、乐智币账本、测评结果。不含真实姓名、位置、照片、通讯录。
      </div>
    </div>

    <div class="p-card">
      <h3>权利行使（对齐《未成年人网络保护条例》监护人条款）</h3>
      <div class="set-row">
        <span>查阅 / 复制 / 导出</span>
        <button class="btn btn-ghost" style="min-height: 40px;" @click="exportData">导出 JSON</button>
      </div>
      <div class="set-row">
        <span>更正</span>
        <span class="hint-text">昵称/年龄段可在「儿童档案」直接修改；其他项联系客服</span>
      </div>
      <div class="set-row">
        <span>删除</span>
        <button class="btn btn-danger" style="min-height: 40px;" @click="showDelete = true">申请删除数据</button>
      </div>
      <div class="set-row">
        <span>撤回监护人同意</span>
        <button class="btn btn-ghost" style="min-height: 40px;" @click="showWithdraw = true">撤回同意</button>
      </div>

      <div v-if="store.deleteRequest" class="note-card" style="margin-top: 10px;">
        删除请求处理中：冷静期剩余 {{ coolingDays }} 天（{{ store.deleteRequest.executeAt.slice(0, 10) }} 执行）。
        <button class="link-btn" @click="cancelDelete">撤销请求</button>
        <button v-if="IS_DEV" class="link-btn" @click="executeDelete">开发环境：立即执行删除</button>
      </div>
      <div class="hint-text" style="margin-top: 8px;">处理时限承诺：≤ 15 个工作日；拒绝请求将书面说明理由。</div>
    </div>

    <div class="p-card">
      <h3>权限与收集清单</h3>
      <div class="set-row"><span>📷 相机</span><b>不申请、不收集</b></div>
      <div class="set-row"><span>🎤 麦克风</span><b>不申请（语音引导为设备合成播放）</b></div>
      <div class="set-row"><span>📍 位置</span><b>不申请、不收集</b></div>
      <div class="set-row"><span>🗂️ 存储</span><span class="hint-text">仅用于课程资源缓存（正式版）</span></div>
      <div class="set-row"><span>🔑 账号档案</span><span class="hint-text">监护人脱敏信息与儿童昵称/年龄段存于账号用于登录恢复；申请删除数据将连带清除</span></div>
      <div class="note-card" style="margin-top: 10px;">
        最小化收集（PRD §8.3）：不采集与服务无关的任何个人信息；内部执行最小授权与年度合规审计。
      </div>
    </div>

    <!-- 删除确认 -->
    <div v-if="showDelete" class="modal-mask" @click.self="showDelete = false">
      <div class="modal-card">
        <h3>申请删除孩子数据？</h3>
        <p class="hint-text">删除后学习记录、徽章、乐智币将清空且不可恢复（账号需重新注册）。请求提交后有 7 天冷静期，期间可撤销。</p>
        <textarea v-model="deleteReason" class="input" rows="3" placeholder="原因（可选）" style="margin-top: 8px;"></textarea>
        <div style="display: flex; gap: 10px; margin-top: 12px;">
          <button class="btn btn-ghost" style="flex: 1;" @click="showDelete = false">取消</button>
          <button class="btn btn-danger" style="flex: 1;" @click="submitDelete">提交请求</button>
        </div>
      </div>
    </div>

    <!-- 撤回同意 -->
    <div v-if="showWithdraw" class="modal-mask" @click.self="showWithdraw = false">
      <div class="modal-card" style="text-align: center;">
        <h3>撤回监护人同意？</h3>
        <p class="hint-text">撤回后将停止处理儿童个人信息并清空全部本地数据，需重新注册才能继续使用。</p>
        <div style="display: flex; gap: 10px; margin-top: 12px;">
          <button class="btn btn-ghost" style="flex: 1;" @click="showWithdraw = false">我再想想</button>
          <button class="btn btn-danger" style="flex: 1;" @click="withdrawConsent">确认撤回</button>
        </div>
      </div>
    </div>
  </div>
</template>
