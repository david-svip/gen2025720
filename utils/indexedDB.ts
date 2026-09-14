import Dexie from 'dexie'

export const db = new Dexie('CombinationDB')

db.version(1).stores({
  combinations: '++id',
  progress: 'key'
})