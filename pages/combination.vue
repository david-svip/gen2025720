<script setup>
import {
  ref,
  computed,
  onMounted,
  onBeforeUnmount
} from 'vue'

import { db } from '../utils/indexedDB.ts'


const TOTAL = 85900584

const BATCH_SIZE = 5000


const currentIndex = ref(0)

const running = ref(false)

const complete = ref(false)

const currentCombination = ref([])

const error = ref('')


const progress = computed(() => {

  if (TOTAL === 0) {
    return 0
  }

  return (
    currentIndex.value / TOTAL * 100
  ).toFixed(6)
})

let worker = null;
onMounted(() => {
  worker = new Worker(
    new URL(
      '../workers/combination.worker.js',
      import.meta.url
    ),
    {
      type: 'module'
    }
  )

  /**
   * Worker 消息
   */
  worker.onmessage = async (event) => {

    const {
      type,
      result,
      nextIndex,
      total,
      index,
      numbers
    } = event.data


    // 一批完成
    if (type === 'batch') {

      currentIndex.value =
        nextIndex


      /**
       * 这里目前只演示。
       *
       * 如果你需要真正保存每一个组合，
       * 可以在这里 bulkAdd。
       *
       * 但 8590 万条不建议全部保存。
       */


      await db.progress.put({
        key: 'combination',
        index: nextIndex
      })

      return
    }


    // 停止
    if (type === 'stopped') {

      currentIndex.value =
        index

      running.value = false


      await db.progress.put({
        key: 'combination',
        index
      })

      return
    }


    // 完成
    if (type === 'complete') {

      currentIndex.value =
        total

      running.value = false

      complete.value = true


      await db.progress.put({
        key: 'combination',
        index: total
      })

      return
    }


    // 查询结果
    if (type === 'combination') {

      currentCombination.value =
        numbers
    }
  }

})

/**
 * 开始
 */
async function start() {

  error.value = ''

  if (running.value) {
    return
  }


  try {

    const data =
      await db.progress.get(
        'combination'
      )


    const index =
      data?.index ?? 0


    currentIndex.value = index

    complete.value =
      index >= TOTAL


    if (complete.value) {
      return
    }


    running.value = true


    worker.postMessage({
      type: 'start',
      startIndex: index,
      batchSize: BATCH_SIZE
    })

  } catch (e) {

    error.value =
      e?.message || String(e)

    running.value = false
  }
}


/**
 * 暂停
 */
function stop() {

  if (!running.value) {
    return
  }

  worker.postMessage({
    type: 'stop'
  })
}


/**
 * 查询指定组合
 */
function getCombination(index) {

  worker.postMessage({
    type: 'get',
    index
  })
}


onBeforeUnmount(() => {

  worker.terminate()
})
</script>


<template>

  <div class="container">

    <h2>
      1 ~ 49 选 7
    </h2>


    <div class="info">

      <div>
        总组合数：
        <strong>
          {{ Number(TOTAL || 0).toLocaleString() }}
        </strong>
      </div>


      <div>
        当前进度：
        <strong>
          {{ Number(currentIndex || 0).toLocaleString() }}
        </strong>
      </div>


      <div>
        完成度：
        <strong>
          {{ progress }}%
        </strong>
      </div>

    </div>


    <div class="progress">

      <div
        class="progress-bar"
        :style="{
          width: progress + '%'
        }"
      />

    </div>


    <div class="buttons">

      <button
        :disabled="running || complete"
        @click="start"
      >
        {{ complete ? '已完成' : '开始' }}
      </button>


      <button
        :disabled="!running"
        @click="stop"
      >
        暂停
      </button>

    </div>


    <div
      v-if="error"
      class="error"
    >
      {{ error }}
    </div>


    <hr>


    <h3>
      指定组合测试
    </h3>


    <button
      @click="getCombination(0)"
    >
      第 1 组
    </button>


    <button
      @click="getCombination(1)"
    >
      第 2 组
    </button>


    <button
      @click="getCombination(TOTAL - 1)"
    >
      最后一组
    </button>


    <div
      v-if="currentCombination && currentCombination.length"
      class="combination"
    >

      {{ currentCombination.join(' - ') }}

    </div>

  </div>

</template>


<style scoped>

.container {
  padding: 30px;
  max-width: 700px;
  margin: auto;
}

.info {
  line-height: 2;
  margin: 20px 0;
}

.progress {
  width: 100%;
  height: 20px;
  background: #eee;
  border-radius: 10px;
  overflow: hidden;
}

.progress-bar {
  height: 100%;
  background: #42b883;
  transition: width 0.2s;
}

.buttons {
  margin: 20px 0;
}

button {
  margin-right: 10px;
  padding: 8px 20px;
}

.combination {
  margin-top: 20px;
  font-size: 24px;
  font-weight: bold;
}

.error {
  color: red;
}

</style>