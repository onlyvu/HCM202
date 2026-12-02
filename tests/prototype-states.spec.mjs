import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { routePrototypeFonts } from './prototype-fonts.mjs'

const stages = JSON.parse(readFileSync('apps/server/content/hcm202-v1.json', 'utf8'))
const prototypeUrl = pathToFileURL(resolve('idea/Hành trình kết nối năm châu.html')).href

test('trạng thái trả lời sai, thử lại, combo và hết giờ trên prototype', async ({ page }, info) => {
  await routePrototypeFonts(page)
  await page.clock.install()
  await page.goto(prototypeUrl, { waitUntil: 'domcontentloaded' })

  await page.locator('#playerName').fill('Nguyễn Thị Minh Ánh')
  await page.locator('#playerId').fill('SE202601')
  await page.locator('#startBtn').click()
  await page.locator('#roleNext').click()
  await page.locator('#readyBtn').click()

  // Vào Chặng 1 - Câu 1: kiểm tra trạng thái chọn sai rồi chọn lại đúng (+30)
  await page.locator('.stage-card').first().click()
  const q1 = stages[0].questions[0]
  const wrongIdx = (q1.c + 1) % 4
  await page.locator('#answers button').nth(wrongIdx).click()
  await expect(page.locator('#answers button').nth(wrongIdx)).toHaveClass(/wrong/)
  await expect(page.locator('#answers button').nth(wrongIdx)).toBeDisabled()
  await expect(page.locator('#combo')).toHaveText('x0')
  await page.screenshot({ path: info.outputPath('state-wrong.png'), fullPage: true, animations: 'disabled' })

  // Thử lại đáp án đúng -> +30 điểm (trả lời lại), combo x1
  await page.locator('#answers button').nth(q1.c).click()
  await expect(page.locator('#answers button').nth(q1.c)).toHaveClass(/correct/)
  await expect(page.locator('#feedback')).toContainText('+30 điểm (trả lời lại)')
  await expect(page.locator('#combo')).toHaveText('x1')
  await page.screenshot({ path: info.outputPath('state-retry-correct.png'), fullPage: true, animations: 'disabled' })

  // Sang Câu 2: trả lời đúng ngay lần đầu -> đạt Combo x2
  await page.locator('#nextBtn').click()
  const q2 = stages[0].questions[1]
  await page.locator('#answers button').nth(q2.c).click()
  await expect(page.locator('#combo')).toHaveText('x2')
  await expect(page.locator('#feedback')).toContainText('Combo x2')
  await page.screenshot({ path: info.outputPath('state-combo.png'), fullPage: true, animations: 'disabled' })

  // Sang Câu 3: tua đồng hồ tới dưới 5s (.low) rồi hết 15s (timeout -30)
  await page.locator('#nextBtn').click()
  await page.clock.fastForward(11500)
  await expect(page.locator('#timerBar')).toHaveClass(/low/)
  await page.screenshot({ path: info.outputPath('state-timer-low.png'), fullPage: true, animations: 'disabled' })

  await page.clock.fastForward(4000)
  await expect(page.locator('#feedback')).toContainText('Hết giờ! −30 điểm')
  await expect(page.locator('#combo')).toHaveText('x0')
  await page.screenshot({ path: info.outputPath('state-timeout.png'), fullPage: true, animations: 'disabled' })
})

test('đối chiếu màn ngang máy chiếu 1920x1080 trên prototype', async ({ page }, info) => {
  await routePrototypeFonts(page)
  await page.setViewportSize({ width: 1920, height: 1080 })
  await page.goto(prototypeUrl, { waitUntil: 'domcontentloaded' })
  await page.screenshot({ path: info.outputPath('landscape-1920-intro.png'), fullPage: true, animations: 'disabled' })

  await page.locator('#playerName').fill('Trần Quốc Bảo')
  await page.locator('#playerId').fill('SE202602')
  await page.locator('#startBtn').click()
  await page.locator('#roleNext').click()
  await page.locator('#readyBtn').click()
  await page.screenshot({ path: info.outputPath('landscape-1920-map.png'), fullPage: true, animations: 'disabled' })

  await page.locator('.stage-card').first().click()
  await expect(page.locator('#questionText')).toBeVisible()
  await page.screenshot({ path: info.outputPath('landscape-1920-quiz.png'), fullPage: true, animations: 'disabled' })
})
