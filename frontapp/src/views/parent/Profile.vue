<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { store, nowIso, toast } from '../../store'
import { speak } from '../../voice'
import { track, EV } from '../../track'
import { apiCall } from '../../backendClient'

const router = useRouter()
const nickname = ref('')
const ageBand = ref<'5-6' | '7-8'>('5-6')
const gender = ref('')

function finish() {
  const n = nickname.value.trim()
  if (!n) { toast('请给孩子起个昵称（不需要真实姓名）'); return }
  if (n.length > 12) { toast('昵称不超过 12 个字'); return }
  store.child = { nickname: n, ageBand: ageBand.value, gender: gender.value, createdAt: nowIso() }
  // v1.11.0 账号档案（登录恢复）：昵称/年龄段同步服务端（失败不阻塞建档；昵称非真实姓名）
  void apiCall('/auth/profile', { method: 'POST', body: { child: store.child } })
  // 无 PII：年龄段是分桶值，不含昵称
  track(EV.onboardStep, { step: 'profile_done', result: 'ok', ageBand: ageBand.value })
  toast('儿童档案已创建')
  speak(`你好 ${n}！我们开始专注大冒险吧！`)
  router.push('/kid/map')
}
</script>

<template>
  <div class="p-wrap">
    <div class="p-card">
      <div class="field">
        <label>孩子昵称（请勿使用真实姓名）</label>
        <input v-model="nickname" class="input" maxlength="12" placeholder="例如：小狐狸、朵朵">
      </div>

      <div class="field">
        <label>年龄段（决定内容与训练难度）</label>
        <div class="radio-row">
          <button class="radio" :class="{ on: ageBand === '5-6' }" @click="ageBand = '5-6'">5–6 岁（幼小衔接）</button>
          <button class="radio" :class="{ on: ageBand === '7-8' }" @click="ageBand = '7-8'">7–8 岁（小学低年级）</button>
        </div>
        <div class="hint-text">MVP 仅开放 5–8 岁单档（PRD §9.1）；3–6 与 9–12 档在 M2 上线</div>
      </div>

      <div class="field">
        <label>性别（可选）</label>
        <div class="radio-row">
          <button class="radio" :class="{ on: gender === '' }" @click="gender = ''">不愿透露</button>
          <button class="radio" :class="{ on: gender === 'boy' }" @click="gender = 'boy'">男孩</button>
          <button class="radio" :class="{ on: gender === 'girl' }" @click="gender = 'girl'">女孩</button>
        </div>
      </div>

      <div class="note-card">
        最小化收集声明：档案仅收集昵称 / 年龄段 /（可选）性别；
        不收集真实姓名、出生日期、照片、位置、联系人（PRD §5-E1，调研 §2.2 合规要求）。
      </div>

      <button class="btn btn-primary btn-big" @click="finish">创建并进入儿童端 🚀</button>
    </div>
  </div>
</template>
