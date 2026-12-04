<script setup lang="ts">
import { store, nowIso } from '../../store'
import { syncControls } from '../../native/bridge'
import { track, EV } from '../../track'
import { backendOnline, apiCall } from '../../backendClient'
import { IS_DEV } from '../../data/config'


function setCtrl(key: string, value: any) {
  const from = (store.controls as any)[key]
  if (from === value) return
  ;(store.controls as any)[key] = value
  store.controlLog.push({ ts: nowIso(), key, from, to: value })
  if (store.controlLog.length > 50) store.controlLog.shift()
  track(EV.controlUpdate, { key, from, to: value })
  // 管控变更同步后端：服务端权威存储 + 125% 上限保护校验（PRD P05）
  if (backendOnline()) void apiCall('/controls', { method: 'PUT', body: { controls: store.controls } })
  // 实时下发原生壳（PRD P05：变更 5 分钟内生效；原生实现为即时）
  void syncControls(store.controls)
}

const sessionOptions = [10, 15, 20, 25]
const dailyOptions = [15, 20, 25, 30, 40, 50]
const eyeOptions = [10, 20, 30]
const hourOpts = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0') + ':00')
const weekdayNames = ['一', '二', '三', '四', '五', '六', '日']

function toggleDay(d: number) {
  const arr = [...store.controls.weeklyDays]
  const i = arr.indexOf(d)
  if (i >= 0) arr.splice(i, 1)
  else arr.push(d)
  arr.sort()
  setCtrl('weeklyDays', arr)
}
</script>

<template>
  <div class="p-wrap">
    <div class="p-card">
      <h3>使用时长的管控</h3>
      <div class="field">
        <label>单次会话时长上限（到时强制休息）</label>
        <select class="select" :value="store.controls.sessionLimitMin" @change="setCtrl('sessionLimitMin', Number(($event.target as HTMLSelectElement).value))">
          <option v-for="o in sessionOptions" :key="o" :value="o">{{ o }} 分钟</option>
        </select>
      </div>
      <div class="field">
        <label>单日累计上限（到时当日锁定）</label>
        <select class="select" :value="store.controls.dailyLimitMin" @change="setCtrl('dailyLimitMin', Number(($event.target as HTMLSelectElement).value))">
          <option v-for="o in dailyOptions" :key="o" :value="o">{{ o }} 分钟</option>
        </select>
        <div class="hint-text">安全保护：不可调高于默认值的 125%（防过度使用，产品侧价值保护）</div>
      </div>
      <div class="field">
        <label>护眼提醒间隔（非强制，可关闭）</label>
        <select class="select" :value="store.controls.eyeCareMin" @change="setCtrl('eyeCareMin', Number(($event.target as HTMLSelectElement).value))">
          <option v-for="o in eyeOptions" :key="o" :value="o">每 {{ o }} 分钟</option>
        </select>
      </div>
      <div class="field">
        <label>
          允许学习时段（该时段之外拦截使用）
          <label class="switch" style="display: inline-block; vertical-align: middle; margin-left: 8px;">
            <input type="checkbox" :checked="store.controls.curfewEnabled" @change="setCtrl('curfewEnabled', ($event.target as HTMLInputElement).checked)">
            <span class="sw-track"></span>
          </label>
        </label>
        <div style="display: flex; gap: 8px; align-items: center;">
          <select class="select" :value="store.controls.curfewStart" @change="setCtrl('curfewStart', ($event.target as HTMLSelectElement).value)">
            <option v-for="o in hourOpts" :key="o" :value="o">{{ o }}</option>
          </select>
          <span>至</span>
          <select class="select" :value="store.controls.curfewEnd" @change="setCtrl('curfewEnd', ($event.target as HTMLSelectElement).value)">
            <option v-for="o in hourOpts" :key="o" :value="o">{{ o }}</option>
          </select>
        </div>
      </div>
    </div>

    <div class="p-card">
      <h3>学习设置</h3>
      <div class="field">
        <label>
          自动难度升级（连续达标后提示升档）
          <label class="switch" style="display: inline-block; vertical-align: middle; margin-left: 8px;">
            <input type="checkbox" :checked="store.controls.autoUpgrade" @change="setCtrl('autoUpgrade', ($event.target as HTMLInputElement).checked)">
            <span class="sw-track"></span>
          </label>
        </label>
      </div>
      <div class="field">
        <label>每周学习日（生成每日计划的依据）</label>
        <div class="radio-row">
          <button
            v-for="(name, i) in weekdayNames"
            :key="i"
            class="radio"
            :class="{ on: store.controls.weeklyDays.includes(i + 1) }"
            @click="toggleDay(i + 1)"
          >周{{ name }}</button>
        </div>
      </div>
    </div>

    <div v-if="IS_DEV" class="p-card" style="border: 2px dashed #f3c969;">
      <h3>🧪 演示模式（仅开发环境）</h3>
      <div class="field">
        <label>
          开启演示模式：时长限制缩短为 1/10、宵禁关闭
          <label class="switch" style="display: inline-block; vertical-align: middle; margin-left: 8px;">
            <input type="checkbox" :checked="store.controls.demoMode" @change="setCtrl('demoMode', ($event.target as HTMLInputElement).checked)">
            <span class="sw-track"></span>
          </label>
        </label>
        <div class="hint-text">仅用于开发联调与验收测试；正式构建中该开关与倍率逻辑均不存在（PRD §3.1 生产参数：单次 20′ / 日 40′ / 宵禁 07:00–21:00）。</div>
      </div>
    </div>

    <div class="p-card">
      <h3>变更留痕（审计）</h3>
      <div v-if="!store.controlLog.length" class="hint-text">暂无变更记录</div>
      <div v-for="(c, i) in [...store.controlLog].reverse().slice(0, 10)" :key="i" class="order-row">
        <span>{{ c.ts.slice(5, 16).replace('T', ' ') }} · {{ c.key }}</span>
        <span>{{ JSON.stringify(c.from) }} → {{ JSON.stringify(c.to) }}</span>
      </div>
      <div class="note-card">所有管控变更实时下发儿童端并留痕（时间/参数/旧值/新值），满足审计要求（PRD P05）。</div>
    </div>
  </div>
</template>
