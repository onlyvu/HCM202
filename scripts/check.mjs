import assert from 'node:assert/strict'
import {readFileSync, existsSync, readdirSync} from 'node:fs'
const stages = JSON.parse(readFileSync('apps/server/content/hcm202-v1.json','utf8'))
assert.equal(stages.length,5)
for(const stage of stages) {
  assert.equal(stage.questions.length,3)
  for(const question of stage.questions) {
    assert.equal(question.a.length,4)
    assert.ok(Number.isInteger(question.c) && question.a[question.c] && question.e)
  }
}
const minigames = JSON.parse(readFileSync('apps/server/content/hcm202-minigames-v1.json','utf8'))
assert.equal(minigames.pairs.leftItems.length, 4)
assert.equal(minigames.pairs.rightItems.length, 4)
assert.equal(minigames.pairs.correctPairs.length, 4)
assert.equal(minigames.council.actions.length, 4)
assert.equal(minigames.council.reasons.length, 4)
assert.ok(minigames.council.actions.some(a => a.id === minigames.council.correctActionId))
assert.ok(minigames.council.reasons.some(r => r.id === minigames.council.correctReasonId))
assert.equal(minigames.bamboo.durationSec, 60)

const stagesV2 = JSON.parse(readFileSync('apps/server/content/hcm202-v2.json','utf8'))
assert.equal(stagesV2.length, 5)
for (const stage of stagesV2) {
  assert.equal(stage.questions.length, 3)
  for (const question of stage.questions) {
    assert.equal(question.a.length, 4)
    assert.ok(Number.isInteger(question.c) && question.a[question.c] && question.e)
  }
}

const minigamesV2 = JSON.parse(readFileSync('apps/server/content/hcm202-minigames-v2.json','utf8'))
assert.equal(minigamesV2.version, 'hcm202-v2')
assert.equal(minigamesV2.pairs.leftItems.length, 4)
assert.equal(minigamesV2.pairs.rightItems.length, 4)
assert.equal(minigamesV2.pairs.correctPairs.length, 4)
assert.equal(minigamesV2.council.actions.length, 4)
assert.equal(minigamesV2.council.reasons.length, 4)
assert.ok(minigamesV2.council.actions.some(a => a.id === minigamesV2.council.correctActionId))
assert.ok(minigamesV2.council.reasons.some(r => r.id === minigamesV2.council.correctReasonId))
assert.equal(minigamesV2.bamboo.durationSec, 60)
assert.equal(minigamesV2.flight.minigame, 'flight')
assert.equal(minigamesV2.flight.stageAfterIndex, 1)
assert.ok(minigamesV2.flight.cabinZones.length >= 4)
assert.ok(minigamesV2.flight.luggageItems.length >= 12)
assert.ok(minigamesV2.flight.routes.length >= 12)
assert.ok(minigamesV2.flight.npcPassengers.length >= 5)
assert.ok(minigamesV2.flight.unscramblePool.length >= 1)
for (const u of minigamesV2.flight.unscramblePool) {
  assert.ok(Array.isArray(u.tokens) && u.tokens.length >= 4)
  assert.equal(new Set(u.tokens).size, u.tokens.length, `Duplicate token text in unscramble item ${u.id}`)
}
assert.ok(minigamesV2.flight.quizPool.length >= 1)
for (const q of minigamesV2.flight.quizPool) {
  assert.equal(q.options.length, 4)
  assert.ok(Number.isInteger(q.correctIndex) && q.options[q.correctIndex] && q.explanation)
}

for(const asset of JSON.parse(readFileSync('apps/web/public/assets/manifest.json','utf8'))) {
  assert.ok(existsSync('apps/web/public/assets/'+asset),asset)
}
if(existsSync('apps/web/dist/assets')) {
  for(const f of readdirSync('apps/web/dist/assets').filter(n => n.endsWith('.js'))) {
    const js = readFileSync('apps/web/dist/assets/'+f,'utf8')
    assert.ok(!js.includes(stages[0].questions[0].e),'Answer bank explanation leaked into web bundle!')
    assert.ok(!js.includes(stagesV2[0].questions[1].e),'v2 answer bank explanation leaked into web bundle!')
    assert.ok(!js.includes(minigames.council.explanation),'Minigame rubric explanation leaked into web bundle!')
    assert.ok(!js.includes(minigamesV2.pairs.correctPairs[0].explanation),'v2 pairs explanation leaked into web bundle!')
    assert.ok(!js.includes(minigamesV2.flight.quizPool[0].explanation),'Flight quiz explanation leaked into web bundle!')
  }
}
console.log('Validated five stages, fifteen questions (v1 + v2), four minigames (v1 + v2) and all manifest paths.')
