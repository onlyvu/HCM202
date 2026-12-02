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
for(const asset of JSON.parse(readFileSync('apps/web/public/assets/manifest.json','utf8'))) {
  assert.ok(existsSync('apps/web/public/assets/'+asset),asset)
}
if(existsSync('apps/web/dist/assets')) {
  for(const f of readdirSync('apps/web/dist/assets').filter(n => n.endsWith('.js'))) {
    const js = readFileSync('apps/web/dist/assets/'+f,'utf8')
    assert.ok(!js.includes(stages[0].questions[0].e),'Answer bank explanation leaked into web bundle!')
    assert.ok(!js.includes(minigames.council.explanation),'Minigame rubric explanation leaked into web bundle!')
  }
}
console.log('Validated five stages, fifteen questions, three minigames and all manifest paths.')
