<script setup>
import {
  ref,
  computed,
  onMounted,
  onBeforeUnmount
} from 'vue'

import { db } from '../utils/indexedDB.ts'


const TOTAL = 85900584
const maxPageSize = 500;
const pageSize = ref(500);
const maxPage = computed(() => {
  return Math.ceil(TOTAL / pageSize.value);
});
const BATCH_SIZE = 5000
const pageNo = ref(0);
const currentIndex = ref(0)
const running = ref(false)
const complete = ref(false)

const combinationDataList = ref([]);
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
      currentCombination.value = numbers;
      combinationDataList.value.push(numbers);
    }
  }

  pageNo.value = 1;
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

const getPageData = (next) => {
  combinationDataList.value = [];

  let curr = pageNo.value;
  if(next){
    curr ++;
  }else{
    curr --;
  }
  if(curr < 1){
    curr = 1;
  }
  if(curr > maxPage.value){
    curr = maxPage.value;
  }
  pageNo.value = curr;
}

const getDataByPage = (page) => {
  combinationDataList.value = [];

  let start = 0, end = 0;
  start = (page - 1) * pageSize.value
  end = start + pageSize.value;
  for(let i = start; i < end; i++){
    getCombination(i);
  }
}

watch(() => pageNo.value,(n) => {
  if(isNaN(Number(pageNo.value))){
    pageNo.value = 1;
  }else if(pageNo.value < 1){
    pageNo.value = 1;
  }

  let curr = Number(pageNo.value);
  if(n < 1){
    curr = 1;
    return;
  }
  if(n > maxPage.value){
    curr = maxPage.value;
  }

  getDataByPage(curr);
})


watch(() => pageSize.value,(n) => {
  const nN = Number(n);
  if(!nN){
    pageSize.value = maxPageSize;
  }else if(pageSize.value > maxPageSize){
    pageSize.value = maxPageSize;
  }
  pageNo.value = 1;
  getDataByPage(pageNo.value);
})

</script>


<template>
  <div class="container">
    <h2>
      1 ~ 49 选 7
    </h2>
    <div style="display:flex;align-items:center;">
      <button @click="getPageData(false)">上一页</button>
      <button @click="getPageData(true)">下一页</button>
      第<input v-model="pageNo" type="text" style="width:70px;">页、
      <input v-model="pageSize" type="text" style="width:40px;">条/页、
      <div>总页:{{ Number(maxPage || 0).toLocaleString() }}</div>、
      总数:{{ Number(TOTAL || 0).toLocaleString() }}
    </div>

    <div v-if="combinationDataList" style="margin:12px 0;">
      <div v-for="(currentCombination,i) of combinationDataList" :key="i" class="combination">
        <div class="code-b">
          {{i+1}}、
        </div>
        <div>
          {{ currentCombination.join(' - ') }}
        </div>
      </div>
    </div>
    
    <div style="display:flex;align-items:center;">
      <button @click="getPageData(false)">上一页</button>
      <button @click="getPageData(true)">下一页</button>
      第<input v-model="pageNo" type="text" style="width:70px;">页、
      <input v-model="pageSize" type="text" style="width:40px;">条/页、
      <div>总页:{{ Number(maxPage || 0).toLocaleString() }}</div>、
      总数:{{ Number(TOTAL || 0).toLocaleString() }}
    </div>

    <div class="info" style="display:none;">
      <div>
        总数：{{ Number(TOTAL || 0).toLocaleString() }}
        <strong>
          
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

    <div class="progress" style="display:none;">
      <div
        class="progress-bar"
        :style="{
          width: progress + '%'
        }"
      />
    </div>

    <div class="buttons" style="display:none;">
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
  </div>
</template>


<style scoped>

.container {
  padding: 30px;
  max-width:1000px;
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
  height:34px;
  border-bottom: 1px solid;
  display:flex;
  align-items:center;
  color:#a28d8d;
  background-color:#221c1c;
  .code-b{
    width:60px;
    text-align:right;
  }
}

.error {
  color: red;
}

</style>