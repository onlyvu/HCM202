import {test,expect} from '@playwright/test'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {routePrototypeFonts} from './prototype-fonts.mjs'
const stages = JSON.parse(readFileSync('apps/server/content/hcm202-v1.json','utf8'))
test('hành trình gốc từ nhập tên đến chứng nhận',async({page},info)=>{
  await routePrototypeFonts(page)
  const capture = name => page.screenshot({path:info.outputPath(name+'.png'),fullPage: true, animations: 'disabled',timeout:10000})
  await page.goto(pathToFileURL(resolve('idea/Hành trình kết nối năm châu.html')).href,{waitUntil:'domcontentloaded'})
  await capture('intro')
  await page.locator('#playerName').fill('Sinh viên diễn tập')
  await page.locator('#playerId').fill('SE123456')
  await page.locator('#startBtn').click()
  await capture('role')
  await page.locator('#roleNext').click()
  await capture('prep')
  await page.locator('#readyBtn').click()
  await capture('map')
  for(const [i,stage] of stages.entries()){
    await page.locator('.stage-card').nth(i).click()
    for(const [j,q] of stage.questions.entries()){
      if(!i && !j) await capture('quiz')
      await page.locator('#answers button').nth(q.c).click()
      await page.locator('#nextBtn').click()
    }
    if(!i) await capture('badge')
    await page.locator('#badgeNext').click()
  }
  await page.locator('#bambooGo').click()
  await capture('bamboo')
  for(let i=1;i<=6;i++){
    await page.locator('#bambooDrop').click()
    await expect(page.locator('#bambooCount')).toHaveText(i+'/6')
  }
  await page.locator('#bambooFinish').click()
  await expect(page.locator('#completeScreen')).toBeVisible()
  await capture('complete')
})
test('bàn điều khiển diễn tập và asset',async({page},info)=>{
  await page.goto('http://127.0.0.1:5173')
  await expect(page.getByRole('heading',{level:1})).toBeVisible()
  await expect(page.locator('.board li')).toHaveCount(5)
  for(const tab of ['Hành trình','Minigame']){
    await page.getByRole('button',{name:tab}).click()
    await expect.poll(()=>page.locator('img').evaluateAll(imgs=>imgs.every(i=>i.complete && i.naturalWidth>0))).toBe(true)
    await page.screenshot({path:info.outputPath(tab+'.png'),fullPage: true, animations: 'disabled'})
  }
})
