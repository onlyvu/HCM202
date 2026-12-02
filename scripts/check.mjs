import assert from 'node:assert/strict'
import {readFileSync, existsSync} from 'node:fs'
const stages = JSON.parse(readFileSync('apps/server/content/hcm202-v1.json','utf8'))
assert.equal(stages.length,5)
for(const stage of stages) {
  assert.equal(stage.questions.length,3)
  for(const question of stage.questions) {
    assert.equal(question.a.length,4)
    assert.ok(Number.isInteger(question.c) && question.a[question.c] && question.e)
  }
}
for(const asset of JSON.parse(readFileSync('apps/web/public/assets/manifest.json','utf8'))) {
  assert.ok(existsSync('apps/web/public/assets/'+asset),asset)
}
console.log('Validated five stages, fifteen questions and all manifest paths.')
