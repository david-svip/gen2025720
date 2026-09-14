const N = 49
const K = 7

const TOTAL = combination(N, K)

let running = false
let currentIndex = 0


/**
 * C(n,k)
 */
function combination(n, k) {

  if (k === 0) {
    return 1
  }

  if (k > n) {
    return 0
  }

  let result = 1

  for (let i = 1; i <= k; i++) {

    result =
      result * (n - i + 1) / i
  }

  return Math.round(result)
}


/**
 * 根据编号获取组合
 */
function getCombination(index) {

  const result = []

  let start = 1

  for (
    let position = 0;
    position < K;
    position++
  ) {

    const remaining =
      K - position - 1

    for (
      let num = start;
      num <= N;
      num++
    ) {

      const count = combination(
        N - num,
        remaining
      )

      if (index < count) {

        result.push(num)

        start = num + 1

        break
      }

      index -= count
    }
  }

  return result
}


/**
 * 开始生成
 */
function startGenerate(
  startIndex,
  batchSize
) {

  currentIndex = startIndex

  running = true

  generateNextBatch(batchSize)
}


/**
 * 持续生成
 */
function generateNextBatch(batchSize) {

  if (!running) {
    return
  }


  if (currentIndex >= TOTAL) {

    running = false

    self.postMessage({
      type: 'complete',
      total: TOTAL
    })

    return
  }


  const end = Math.min(
    currentIndex + batchSize,
    TOTAL
  )


  const result = []

  for (
    let index = currentIndex;
    index < end;
    index++
  ) {

    result.push({
      index,
      numbers: getCombination(index)
    })
  }


  currentIndex = end


  self.postMessage({
    type: 'batch',
    result,
    nextIndex: currentIndex,
    total: TOTAL
  })


  // 让出线程
  setTimeout(() => {

    generateNextBatch(batchSize)

  }, 0)
}


self.onmessage = (event) => {

  const {
    type,
    startIndex,
    batchSize = 5000,
    index
  } = event.data


  // 开始
  if (type === 'start') {

    if (running) {
      return
    }

    startGenerate(
      startIndex,
      batchSize
    )
  }


  // 停止
  if (type === 'stop') {

    running = false

    self.postMessage({
      type: 'stopped',
      index: currentIndex
    })
  }


  // 查询指定组合
  if (type === 'get') {

    const numbers =
      getCombination(index)

    self.postMessage({
      type: 'combination',
      index,
      numbers
    })
  }
}