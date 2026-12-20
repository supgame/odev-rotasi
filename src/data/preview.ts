// Öğretmen önizlemesi, açıldığı andaki kopya üzerinde çalışır.
import { addMessage, conversation, liveMessages, type DemoMessage } from './demoMessages'
import { progressChanges } from './mock'
import { equippedTogether, gradeAssignment, gradeWorkbook, hasOpenQuestion, publicAssignment, workbookAnswers, workbookHtml } from './studentRules'
import { validateTaskSubmission } from './taskMedia'
import type { Api, PreviewSnapshot, ShopItem, Slot } from './types'

export type StudentApi = Pick<Api,
  'home' | 'submit' | 'readWorkbook' | 'submitWorkbook' | 'saveProgress' | 'buy' | 'equip' | 'equipTogether' | 'setGender' | 'shop' |
  'studentTasks' | 'submitTask' | 'messageCounts' | 'messages' | 'sendMessage' |
  'readMessages' | 'studentLogout' | 'activity'>

export function makePreviewApi(snapshot: PreviewSnapshot, catalog: ShopItem[], practice = false): StudentApi {
  const { home, tasks, practice: assignment } = structuredClone(snapshot)
  const items = structuredClone(catalog)
  const byId = new Map(items.map(item => [item.id, item]))
  const slots = new Set(items.map(item => item.slot))
  const chat: DemoMessage[] = []
  if (practice && assignment) {
    home.assignment = publicAssignment(assignment)
    home.my_result = null
    delete home.next_opens_at
    delete home.next_topics
  }

  function checkToken(token: string) {
    if (token !== 'preview') throw new Error('OTURUM_YOK')
  }

  function checkPeer(token: string, peerId: string) {
    checkToken(token)
    if (!home.classmates.some(peer => peer.id === peerId)) throw new Error('ARKADAS_YOK')
  }

  function canEquip(slot: Slot, itemId: string) {
    return byId.get(itemId)?.slot === slot && home.owned.includes(itemId)
  }

  return {
    async home(token) {
      checkToken(token)
      return structuredClone(home)
    },
    async submit(token, assignmentId, answers) {
      checkToken(token)
      // Takvimi sunucu kopyayı verirken uygular. Açık bir deneme, saat değişse de tamamlanabilir.
      if (!assignment || home.assignment?.id !== assignmentId || assignment.id !== assignmentId) throw new Error('SET_KAPALI')
      if (home.my_result) throw new Error('ZATEN_GONDERILDI')
      if (hasOpenQuestion(assignment.questions)) throw new Error('CEVAP_GECERSIZ')
      if (!answers || typeof answers !== 'object' || Array.isArray(answers) ||
        Object.keys(answers).length !== assignment.questions.length ||
        assignment.questions.some(question => {
          const given = answers[question.id]
          return !Object.hasOwn(answers, question.id) || !Number.isInteger(given) || given < 0 || given >= question.options.length
        })) throw new Error('CEVAP_GECERSIZ')
      const result = gradeAssignment(assignment, answers)
      home.my_result = result
      home.me.stars += result.stars_earned
      home.goal.current += result.stars_earned
      return structuredClone(result)
    },
    // Defter yalnız kopyadaki kayıttan okunur; gerçek API'ye hiçbir istek gitmez.
    async readWorkbook(token, assignmentId) {
      checkToken(token)
      if (!assignment || home.assignment?.id !== assignmentId || assignment.id !== assignmentId) throw new Error('SET_KAPALI')
      const html = workbookHtml(assignment)
      if (html === null) throw new Error('DEFTER_YOK')
      return html
    },
    async submitWorkbook(token, assignmentId, answers) {
      checkToken(token)
      if (!assignment || home.assignment?.id !== assignmentId || assignment.id !== assignmentId) throw new Error('SET_KAPALI')
      if (workbookHtml(assignment) === null) throw new Error('DEFTER_YOK')
      if (home.my_result) throw new Error('ZATEN_GONDERILDI')
      const result = gradeWorkbook(assignment, workbookAnswers(assignment, answers))
      home.my_result = result
      home.me.stars += result.stars_earned
      home.goal.current += result.stars_earned
      return structuredClone(result)
    },
    // Deneme taslağı doğrulanır ama hiçbir yere yazılmaz ve gerçek API'ye gitmez.
    async saveProgress(token, assignmentId, changes) {
      checkToken(token)
      if (!assignment || home.assignment?.id !== assignmentId || assignment.id !== assignmentId) throw new Error('SET_KAPALI')
      if (home.my_result) throw new Error('ZATEN_GONDERILDI')
      progressChanges(assignment.questions, changes)
    },
    async buy(token, itemId, expectedPrice) {
      checkToken(token)
      const item = byId.get(itemId)
      if (!item) throw new Error('ESYA_YOK')
      if (home.owned.includes(itemId)) return
      if (expectedPrice !== item.price) throw new Error('FIYAT_DEGISTI')
      if (home.me.stars < item.price) throw new Error('YETERSIZ_YILDIZ')
      home.me.stars -= item.price
      home.owned.push(itemId)
    },
    async equip(token, slot, itemId) {
      checkToken(token)
      if (!slots.has(slot)) throw new Error('YUVA_GECERSIZ')
      if (itemId === null) {
        delete home.me.equipped[slot]
        return
      }
      if (!canEquip(slot, itemId)) throw new Error('ESYA_TAKILAMAZ')
      home.me.equipped[slot] = itemId
    },
    async equipTogether(token, slot, itemId, clear, expected) {
      checkToken(token)
      home.me.equipped = equippedTogether(home.me, slot, itemId, clear, expected, canEquip(slot, itemId))
    },
    async setGender(token, gender) {
      checkToken(token)
      if (gender !== 'kiz' && gender !== 'erkek') throw new Error('CINSIYET_GECERSIZ')
      home.me.gender = gender
    },
    async shop() { return structuredClone(items) },
    async studentTasks(token) {
      checkToken(token)
      return structuredClone(tasks).sort((a, b) => Number(!!a.submitted_at) - Number(!!b.submitted_at))
    },
    async submitTask(token, taskId, media) {
      checkToken(token)
      const task = tasks.find(candidate => candidate.id === taskId)
      if (!task) throw new Error('SET_KAPALI')
      if (task.submitted_at) throw new Error('ZATEN_GONDERILDI')
      validateTaskSubmission(task, media)
      task.submitted_at = new Date().toISOString()
    },
    async messageCounts(token) {
      checkToken(token)
      return {}
    },
    async messages(token, peerId) {
      checkPeer(token, peerId)
      const now = Date.now()
      return conversation(liveMessages(chat, now), home.me.id, peerId, now)
    },
    async sendMessage(token, peerId, input) {
      checkPeer(token, peerId)
      return addMessage(chat, home.me.id, peerId, input, input.id)
    },
    async readMessages(token) { checkToken(token) },
    async studentLogout(token) { checkToken(token) },
    async activity(token) { checkToken(token) },
  }
}
