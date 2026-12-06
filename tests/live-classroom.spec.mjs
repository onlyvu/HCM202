import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
import jsQR from 'jsqr'

const stages = JSON.parse(readFileSync('apps/server/content/hcm202-v2.json', 'utf8'))
const minigamesV2 = JSON.parse(readFileSync('apps/server/content/hcm202-minigames-v2.json', 'utf8'))
const deployedOrigin = process.env.HCM202_E2E_ORIGIN
const BASE_URL = deployedOrigin ? new URL(deployedOrigin).origin : 'http://127.0.0.1:5173'
if (deployedOrigin && !BASE_URL.startsWith('https://')) throw new Error('Staging browser checks require HTTPS.')
const bambooPractice = process.env.BAMBOO_RANKED === '0'
const delayPracticeDrop = bambooPractice && !deployedOrigin

async function loginHost(page) {
  await page.goto(`${BASE_URL}/admin`)
  await expect(page.getByRole('heading', { name: 'Đăng nhập quản trị viên' })).toBeVisible()
  await expect(page.locator('#hostUsername')).toHaveValue('')
  if (deployedOrigin) {
    const password = process.env.HCM202_E2E_HOST_PASSWORD
    if (!password) throw new Error('Missing staging host credential in HCM202_E2E_HOST_PASSWORD.')
    const response = await page.request.post(`${BASE_URL}/api/auth/login`, {
      data: { username: process.env.HCM202_E2E_HOST_USERNAME || 'giangvien', password },
    })
    expect(response.status(), 'Staging host login').toBe(200)
    await page.goto(`${BASE_URL}/admin`)
    return
  }
  await page.locator('#hostUsername').fill('giangvien')
  await page.locator('#hostPassword').fill('hcm202-host-dev')
  await page.locator('#hostLoginBtn').click()
}

async function decodeQr(page, locator) {
  const image = await locator.screenshot()
  const { pixels, width, height } = await page.evaluate(async (png) => {
    const img = new Image()
    img.src = 'data:image/png;base64,' + png
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = img.width
    canvas.height = img.height
    const context = canvas.getContext('2d')
    context.drawImage(img, 0, 0)
    const { data, width, height } = context.getImageData(0, 0, img.width, img.height)
    return { pixels: Array.from(data), width, height }
  }, image.toString('base64'))
  return jsQR(Uint8ClampedArray.from(pixels), width, height, { inversionAttempts: 'dontInvert' })?.data
}

test.describe('Hành trình lớp học trực tuyến đa vai (Host + Máy chiếu + Điện thoại)', () => {
  test('luồng trọn vẹn từ đăng nhập host, QR/PIN, đổi thiết bị, 5 chặng, 4 minigame đến bục giải, chứng nhận PNG và CSV', async ({
    browser,
  }, info) => {
    // Only run this comprehensive multi-context orchestration once (in desktop project) while exercising all 3 viewports explicitly!
    test.skip(info.project.name !== 'desktop', 'Multi-viewport E2E runs in desktop project')

    const hostCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    const screenCtx = await browser.newContext({ viewport: { width: 1920, height: 1080 } })
    const phone1Ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
    const phone2Ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
    const phone1NewDeviceCtx = await browser.newContext({ viewport: { width: 390, height: 844 } })

    const hostPage = await hostCtx.newPage()
    const screenPage = await screenCtx.newPage()
    const p1Page = await phone1Ctx.newPage()
    const p2Page = await phone2Ctx.newPage()

    try {
      // 1. Host logs in at /admin and creates a live room
      await loginHost(hostPage)

      await expect(hostPage.locator('#createRoomTitle')).toBeVisible()
      await hostPage.locator('#createRoomTitle').fill('Lớp Thực Nghiệm HCM202')
      await hostPage.locator('#createRoomBtn').click()

      await expect(hostPage.getByTestId('host-pin')).toBeVisible()
      const pin = (await hostPage.getByTestId('host-pin').textContent()).trim()
      expect(pin).toMatch(/^\d{6}$/)
      await expect(hostPage.getByTestId('room-qr-svg').locator('svg')).toBeVisible()
      await hostPage.screenshot({ path: info.outputPath('live-host-lobby.png'), fullPage: true })

      // 2. Open Read-Only Projector at 1920x1080
      const screenHref = await hostPage.getByTestId('open-projector-link').getAttribute('href')
      expect(screenHref).toBeTruthy()
      await screenPage.goto(screenHref)
      await expect(screenPage.getByTestId('projector-pin')).toHaveText(pin)
      const zoom = screenPage.getByRole('button', { name: /Phóng lớn QR/ })
      await zoom.click()
      const qrDialog = screenPage.getByRole('dialog', { name: 'Mã QR phóng lớn' })
      await expect(qrDialog.getByRole('button')).toBeFocused()
      const joinUrl = await decodeQr(screenPage, qrDialog.locator('svg'))
      expect(joinUrl).toBe(`${BASE_URL}/join?pin=${pin}`)
      await screenPage.keyboard.press('Escape')
      await expect(qrDialog).toBeHidden()
      await expect(zoom).toBeFocused()
      await screenPage.getByRole('button', { name: 'Bật âm thanh' }).click()
      await expect(screenPage.getByRole('button', { name: 'Tắt âm thanh' })).toHaveAttribute('aria-pressed', 'true')
      await expect(screenPage.getByTestId('projector-sound-deck')).toBeVisible()
      await screenPage.getByTestId('projector-sfx-drumroll').click()
      await expect(screenPage.getByTestId('projector-sound-deck')).toContainText('Trống dồn hồi hộp')
      await screenPage.getByTestId('projector-tension-toggle').click()
      await expect(screenPage.getByTestId('projector-tension-toggle')).toHaveAttribute('aria-pressed', 'false')
      await screenPage.getByTestId('projector-tension-toggle').click()
      await expect(screenPage.getByTestId('projector-tension-toggle')).toHaveAttribute('aria-pressed', 'true')
      await screenPage.getByRole('button', { name: 'Tắt âm thanh' }).click()
      await screenPage.screenshot({
        path: info.outputPath('live-projector-1920-lobby.png'),
        fullPage: true,
      })

      // 3. Student 1 (long Vietnamese name with diacritics) & Student 2 join via QR URL (/join?pin=...)
      await p1Page.goto(joinUrl)
      await expect(p1Page.getByTestId('join-room-banner')).toContainText('Lớp Thực Nghiệm HCM202')
      const playerName = p1Page.getByLabel(/họ và tên/i)
      await playerName.focus()
      await expect(playerName).toBeFocused()
      await p1Page.keyboard.press('Tab')
      await expect(p1Page.locator('#playerId')).toBeFocused()
      await playerName.fill('Nguyễn Hoàng Phương Thảo Minh Anh')
      await p1Page.locator('#playerId').fill('se900101')
      await p1Page.screenshot({ path: info.outputPath('live-mobile-join.png'), fullPage: true })
      await p1Page.locator('#startBtn').click()
      await expect(p1Page.getByTestId('player-lobby-banner')).toContainText('SE900101')
      await p1Page.screenshot({ path: info.outputPath('live-mobile-lobby.png'), fullPage: true })

      await p2Page.goto(`${BASE_URL}/join?pin=${pin}`)
      await p2Page.locator('#playerName').fill('Trần Quốc Bảo')
      await p2Page.locator('#playerId').fill('SE900102')
      await p2Page.locator('#startBtn').click()
      await expect(p2Page.getByTestId('player-lobby-banner')).toContainText('SE900102')

      // Verify Projector shows student names (and 2D Lobby Plaza canvas) but NEVER leaks any MSSV!
      await expect(screenPage.getByTestId('lobby-plaza-canvas-wrap')).toBeVisible()
      await p2Page.getByTestId('lobby-emote-dove').click()
      await expect(p2Page.locator('.lobby-emote-toast')).toContainText('Bồ câu trắng')
      await expect(screenPage.locator('body')).toContainText('Trần Quốc Bảo')
      await expect(screenPage.locator('body')).not.toContainText('SE900101')
      await expect(screenPage.locator('body')).not.toContainText('SE900102')

      // 4. Test Device Switch Recovery: Student 1 switches to phone1NewDeviceCtx
      const p1NewPage = await phone1NewDeviceCtx.newPage()
      if (delayPracticeDrop) {
        await p1NewPage.routeWebSocket(/\/socket\.io\//, (socket) => {
          const server = socket.connectToServer()
          socket.onMessage(async (message) => {
            if (String(message).includes('"player.bamboo.drop"')) await delay(120)
            server.send(message)
          })
        })
      }
      await p1NewPage.goto(`${BASE_URL}/join?pin=${pin}`)
      await p1NewPage.locator('#playerName').fill('Nguyễn Hoàng Phương Thảo Minh Anh')
      await p1NewPage.locator('#playerId').fill('SE900101')
      await p1NewPage.locator('#startBtn').click()
      // Blocked from hijacking by MSSV alone; recovery field appears!
      await expect(p1NewPage.locator('#formError')).toContainText('MSSV này đã tham gia')
      await expect(p1NewPage.locator('#recoveryCode')).toBeVisible()

      // Host issues 1-time recovery code for Student 1
      await hostPage.getByRole('button', { name: /Đổi máy/ }).first().click()
      const recCode = (await hostPage.getByTestId('issued-recovery-code').textContent()).trim()
      await hostPage.getByRole('button', { name: 'Đã xong' }).click()

      await p1NewPage.locator('#recoveryCode').fill(recCode)
      await p1NewPage.locator('#startBtn').click()
      await expect(p1NewPage.getByTestId('player-lobby-banner')).toContainText('SE900101')
      const roomPath = new URL(p1Page.url()).pathname.replace('/play/', '/api/rooms/')
      const oldDeviceSnapshot = await p1Page.request.get(`${BASE_URL}${roomPath}/player`)
      expect(oldDeviceSnapshot.status()).toBe(401)
      await p1Page.close() // Old phone closed; continue with p1NewPage!

      // Switch p1NewPage to study guide tab in lobby -> verify auto-transition when Host starts!
      await p1NewPage.getByRole('button', { name: /Ôn tập nhanh/ }).click()
      await expect(p1NewPage.locator('.prep-card').first()).toBeVisible()

      // 5. Host starts game -> Countdown -> Stage 1 Intro
      await hostPage.locator('#hostPrimaryActionBtn').click()
      // Skip countdown or wait for Stage 1 intro
      await expect(hostPage.locator('#hostPrimaryActionBtn')).toContainText(
        /VÀO NGAY CHẶNG 1|MỞ CÂU HỎI ĐẦU TIÊN/,
      )
      if ((await hostPage.locator('#hostPrimaryActionBtn').textContent()).includes('VÀO NGAY')) {
        await hostPage.locator('#hostPrimaryActionBtn').click()
      }
      await expect(hostPage.locator('#hostPrimaryActionBtn')).toContainText('MỞ CÂU HỎI ĐẦU TIÊN')

      // 6. Play through all 5 stages (15 questions) & 3 minigames
      for (let sIdx = 0; sIdx < 5; sIdx++) {
        // Open Q1 of stage sIdx
        await hostPage.locator('#hostPrimaryActionBtn').click()

        for (let qIdx = 0; qIdx < 3; qIdx++) {
          const rightIdx = stages[sIdx].questions[qIdx].c
          const wrongIdx = (rightIdx + 1) % 4

          await expect(p1NewPage.locator('#questionText')).toBeVisible()
          if (sIdx === 0 && qIdx === 0) {
            await p1NewPage.screenshot({
              path: info.outputPath('live-mobile-quiz.png'),
              fullPage: true,
            })
            await screenPage.screenshot({
              path: info.outputPath('live-projector-1920-quiz.png'),
              fullPage: true,
            })
            // Verify projector does NOT have .correct class while question is open
            await expect(screenPage.locator('.answer.correct')).toHaveCount(0)
          }

          if (sIdx === 0 && qIdx === 0) {
            await p2Page.locator('.answers button.answer').nth(wrongIdx).click()
            await expect(p2Page.locator('#feedback')).toContainText('Đã nộp đáp án')
            await expect(p2Page.locator('.answers button.answer:disabled')).toHaveCount(4)
            await expect(p2Page.locator('.answer.correct, .answer.wrong')).toHaveCount(0)
            await p2Page.reload()
            await expect(p2Page.locator('.answers button.answer:disabled')).toHaveCount(4)
            await p2Page.screenshot({ path: info.outputPath('live-mobile-submitted.png'), fullPage: true })
            await p1NewPage.locator('.answers button.answer').nth(rightIdx).click()
          } else {
            await p1NewPage.locator('.answers button.answer').nth(rightIdx).click()
            if (sIdx === 0 && qIdx === 1) {
              await expect(p1NewPage.locator('#feedback')).toContainText('Đã nộp đáp án')
              await hostPage.screenshot({
                path: info.outputPath('live-host-close-question.png'),
                animations: 'disabled',
              })
              await hostPage.getByRole('button', { name: 'Chốt đáp án', exact: true }).click()
              await expect(p2Page.locator('#feedback')).toContainText('Chưa nộp đáp án')
            } else {
              await p2Page.locator('.answers button.answer').nth(rightIdx).click()
            }
          }

          await expect(hostPage.locator('#hostPrimaryActionBtn')).toHaveText(/MỞ CÂU TIẾP THEO|TỔNG KẾT CHẶNG/)
          if (sIdx === 0 && qIdx === 0) {
            await expect(screenPage.locator('.answer.correct')).toBeVisible()
            await expect(p2Page.locator('#feedback')).toContainText('Trả lời sai')
            const mobileWidth = p2Page.viewportSize().width
            for (const target of [
              p2Page.getByRole('button', { name: 'Bật âm thanh' }),
              p2Page.locator('.question-panel').first(),
              p2Page.locator('.rank-row').first(),
            ]) {
              const box = await target.boundingBox()
              expect(box).not.toBeNull()
              expect(box.x + box.width).toBeLessThanOrEqual(mobileWidth)
            }
            await p2Page.screenshot({ path: info.outputPath('live-mobile-wrong.png'), fullPage: true })
            await screenPage.screenshot({
              path: info.outputPath('live-projector-1920-reveal.png'),
              fullPage: true,
            })
          }

          // Advance from reveal
          await hostPage.locator('#hostPrimaryActionBtn').click()
        }

        // Now at Stage Milestone (Top 5 + Badge)
        await expect(screenPage.locator('body')).toContainText(`Top 5`)
        if (sIdx === 0) {
          await screenPage.screenshot({
            path: info.outputPath('live-projector-1920-stage-top5.png'),
            fullPage: true,
          })
        }

        // Advance from Stage Milestone -> opens Minigame Briefing Page (sIdx 0, 1, 2, 4) or Next Stage Intro (sIdx 3)
        await hostPage.locator('#hostPrimaryActionBtn').click()

        if (sIdx === 0 || sIdx === 1 || sIdx === 2 || sIdx === 4) {
          // Verify synchronized Minigame Briefing / How-To-Play page appears BEFORE timer starts!
          await expect(screenPage.getByTestId('projector-minigame-briefing')).toBeVisible()
          await expect(p1NewPage.getByTestId('player-minigame-briefing')).toBeVisible()
          await expect(hostPage.getByTestId('host-minigame-briefing')).toBeVisible()
          await expect(hostPage.locator('#hostPrimaryActionBtn')).toContainText('BẮT ĐẦU MINIGAME NGAY')

          // Student taps Ready button on phone while reading instructions
          await p1NewPage.getByTestId('player-briefing-ready-btn').click()
          await expect(p1NewPage.getByTestId('player-briefing-ready-btn')).toHaveAttribute('aria-pressed', 'true')

          if (sIdx === 1) {
            await screenPage.screenshot({
              path: info.outputPath('live-projector-1920-briefing-flight.png'),
              fullPage: true,
            })
            await p1NewPage.screenshot({
              path: info.outputPath('live-mobile-briefing-flight.png'),
              fullPage: true,
            })
          }

          // Host clicks Start Minigame -> timed round begins!
          await hostPage.locator('#hostPrimaryActionBtn').click()
        }

        if (sIdx === 0) {
          // Minigame 1: Pairs
          await expect(p1NewPage.getByTestId('pair-left-P1')).toBeVisible()
          for (const [l, r] of [
            ['P1', 'S2'],
            ['P2', 'S4'],
            ['P3', 'S1'],
            ['P4', 'S3'],
          ]) {
            await p1NewPage.getByTestId(`pair-left-${l}`).press('Enter')
            await p1NewPage.getByTestId(`pair-right-${r}`).click()
          }
          await expect(p1NewPage.getByRole('button', { name: /NỘP BÀI GHÉP CẶP/ })).toBeEnabled()
          await p1NewPage.reload()
          await expect(p1NewPage.getByText(/Đã ghép 4\/4 cặp/)).toBeVisible()
          await p1NewPage.screenshot({
            path: info.outputPath('live-mobile-minigame-pairs.png'),
            fullPage: true,
          })
          await p1NewPage.getByRole('button', { name: /NỘP BÀI GHÉP CẶP/ }).click()

          await p2Page.getByTestId('pair-left-P1').click()
          await p2Page.getByTestId('pair-right-S2').click()
          await p2Page.getByRole('button', { name: /NỘP BÀI GHÉP CẶP/ }).click()

          // Both submitted -> auto-closes into Pairs Reveal -> Host clicks next to Stage 2 Intro
          await expect(hostPage.locator('#hostPrimaryActionBtn')).toContainText('TIẾP TỤC SANG CHẶNG')
          await hostPage.locator('#hostPrimaryActionBtn').click()
        } else if (sIdx === 1) {
          // Minigame 2: Peace Flight Spy Hunt (5 passengers = 2 online students + 3 NPCs)
          await expect(p1NewPage.getByTestId('flight-challenge-1')).toBeVisible()
          await expect(screenPage.getByTestId('projector-flight-cabin')).toBeVisible()
          await expect(screenPage.locator('[data-testid^="projector-seat-"]')).toHaveCount(5)
          await expect(screenPage.locator('.flight-seat-card.is-spy')).toHaveCount(0)
          await expect(screenPage.locator('body')).not.toContainText('SE900101')
          await expect(screenPage.locator('body')).not.toContainText('SE900102')
          await screenPage.screenshot({
            path: info.outputPath('live-projector-1920-flight.png'),
            fullPage: true,
          })

          // Helper to solve Challenge 1 (unscramble) & Challenge 2 (HCM quiz) on a phone
          const solveFlightClues = async (phone) => {
            const tileBtns = phone.locator('[data-testid^="flight-word-"]')
            const count = await tileBtns.count()
            const tileMeta = []
            for (let i = 0; i < count; i++) {
              const btn = tileBtns.nth(i)
              tileMeta.push({
                testId: await btn.getAttribute('data-testid'),
                text: (await btn.textContent()).trim(),
              })
            }
            const textSet = new Set(tileMeta.map((t) => t.text))
            const poolItem = minigamesV2.flight.unscramblePool.find((u) =>
              u.tokens.every((tok) => textSet.has(tok)),
            )
            expect(poolItem).toBeTruthy()
            const used = new Set()
            for (const tokText of poolItem.tokens) {
              const match = tileMeta.find((t) => t.text === tokText && !used.has(t.testId))
              used.add(match.testId)
              await phone.getByTestId(match.testId).click()
            }
            await phone.getByTestId('flight-check-unscramble-btn').click()
            await expect(phone.getByTestId('flight-clue-1')).toContainText('Manh mối #1')

            // Challenge 2: HCM international solidarity quiz
            await expect(phone.getByTestId('flight-challenge-2')).toBeVisible()
            const qHeading = (await phone.getByTestId('flight-challenge-2').locator('h3').textContent()).trim()
            const qItem = minigamesV2.flight.quizPool.find((q) => q.prompt === qHeading)
            expect(qItem).toBeTruthy()
            await phone.getByTestId(`flight-quiz-opt-${qItem.correctIndex}`).click()
            await expect(phone.getByTestId('flight-clue-2')).toContainText('Manh mối #2')
          }

          await solveFlightClues(p1NewPage)
          // Verify reload preserves both unlocked clues!
          await p1NewPage.reload()
          await expect(p1NewPage.getByTestId('flight-clue-1')).toContainText('Manh mối #1')
          await expect(p1NewPage.getByTestId('flight-clue-2')).toContainText('Manh mối #2')
          await p1NewPage.screenshot({
            path: info.outputPath('live-mobile-minigame-flight.png'),
            fullPage: true,
          })

          // Match exact 2 spy seats using unlocked Clue 1 & Clue 2
          const clue1Txt = await p1NewPage.getByTestId('flight-clue-1').textContent()
          const clue2Txt = await p1NewPage.getByTestId('flight-clue-2').textContent()
          const seatLoc = p1NewPage.locator('[data-testid^="flight-seat-"]')
          const seatCount = await seatLoc.count()
          const spyTestIds = []
          const innocentTestIds = []
          for (let i = 0; i < seatCount; i++) {
            const btn = seatLoc.nth(i)
            const tid = await btn.getAttribute('data-testid')
            const z = await btn.getAttribute('data-cabin-zone')
            const l = await btn.getAttribute('data-luggage')
            const r = await btn.getAttribute('data-route')
            const isSpy1 = clue1Txt.includes(z) && clue1Txt.includes(`"${l}"`) && clue1Txt.includes(r)
            const isSpy2 = clue2Txt.includes(z) && clue2Txt.includes(`"${l}"`) && clue2Txt.includes(r)
            if (isSpy1 || isSpy2) spyTestIds.push(tid)
            else innocentTestIds.push(tid)
          }
          expect(spyTestIds).toHaveLength(2)
          expect(innocentTestIds.length).toBeGreaterThanOrEqual(2)

          // Phone 1 accuses the exact 2 spies (+100)
          await p1NewPage.getByTestId(spyTestIds[0]).click()
          await p1NewPage.getByTestId(spyTestIds[1]).click()
          await p1NewPage.getByTestId('flight-submit-btn').click()
          await expect(p1NewPage.getByTestId('flight-submitted-banner')).toBeVisible()

          // Phone 2 solves clues but deliberately accuses 2 innocent passengers (-10%..-20%)
          await solveFlightClues(p2Page)
          await p2Page.getByTestId(innocentTestIds[0]).click()
          await p2Page.getByTestId(innocentTestIds[1]).click()
          await p2Page.getByTestId('flight-submit-btn').click()

          // Both submitted -> auto-closes into Flight Reveal!
          await expect(p1NewPage.getByTestId('flight-reveal-result')).toContainText('Hoàn thành sứ mệnh! +100 điểm')
          await expect(p2Page.getByTestId('flight-reveal-result')).toContainText('Máy bay gặp sự cố nhiễu động')
          await expect(screenPage.locator('.flight-seat-card.is-spy')).toHaveCount(2)
          await screenPage.screenshot({
            path: info.outputPath('live-projector-1920-flight-reveal.png'),
            fullPage: true,
          })

          await expect(hostPage.locator('#hostPrimaryActionBtn')).toContainText('TIẾP TỤC SANG CHẶNG')
          await hostPage.locator('#hostPrimaryActionBtn').click()
        } else if (sIdx === 2) {
          // Minigame 2: Council
          await expect(p1NewPage.getByTestId('council-action-A2')).toBeVisible()
          await p1NewPage.getByTestId('council-action-A2').click()
          await p1NewPage.getByTestId('council-reason-R3').click()
          await p1NewPage.screenshot({
            path: info.outputPath('live-mobile-minigame-council.png'),
            fullPage: true,
          })
          await p1NewPage.getByRole('button', { name: /NỘP QUYẾT ĐỊNH/ }).click()

          await p2Page.getByTestId('council-action-A2').click()
          await p2Page.getByTestId('council-reason-R1').click()
          await p2Page.getByRole('button', { name: /NỘP QUYẾT ĐỊNH/ }).click()

          await expect(screenPage.getByTestId('council-reason-votes')).toContainText('1 phiếu')
          await expect(hostPage.locator('#hostPrimaryActionBtn')).toContainText('TIẾP TỤC SANG CHẶNG')
          await hostPage.locator('#hostPrimaryActionBtn').click()
        } else if (sIdx === 4) {
          // Minigame 3: Bamboo (6 drops)
          await expect(p1NewPage.locator('#bambooCanvas')).toBeVisible()
          await p1NewPage.screenshot({
            path: info.outputPath('live-mobile-minigame-bamboo.png'),
            fullPage: true,
          })
          for (let seg = 1; seg <= 6; seg++) {
            await expect(p1NewPage.locator('#bambooDrop')).toBeEnabled()
            await p1NewPage.locator('#bambooDrop').click()
            if (seg < 6) {
              await expect(p1NewPage.locator('#bambooCount')).toHaveText(`${seg}/6`)
            }
            if (bambooPractice && seg === 3) {
              const calibration = p1NewPage.getByTestId('bamboo-calibration')
              await expect(calibration).toContainText('Đốt 3')
              const latency = Number((await calibration.textContent()).match(/Xác nhận (\d+) ms/)[1])
              if (delayPracticeDrop) expect(latency).toBeGreaterThanOrEqual(100)
              await p1NewPage.reload()
              await expect(p1NewPage.locator('#bambooCount')).toHaveText('3/6')
            }

            await expect(p2Page.locator('#bambooDrop')).toBeEnabled()
            await p2Page.locator('#bambooDrop').click()
            if (seg < 6) {
              await expect(p2Page.locator('#bambooCount')).toHaveText(`${seg}/6`)
            }
          }

          // Bamboo auto-closes into Bamboo Reveal once both players finish 6/6!
          await expect(p2Page.locator('body')).toContainText('Hoàn tất Trồng tre hòa bình')
          if (bambooPractice) await expect(p2Page.locator('body')).toContainText('Vòng luyện tập')
          await expect(hostPage.locator('#hostPrimaryActionBtn')).toContainText(
            'CÔNG BỐ BỤC TRAO GIẢI',
          )
          await hostPage.locator('#hostPrimaryActionBtn').click()
        }
      }

      // 7. FINISHED: Verify Podium on Projector, PNG Certificate Download on Phone, and CSV Download on Host!
      await expect(screenPage.getByTestId('projector-podium')).toBeVisible()
      await expect(screenPage.locator('body')).not.toContainText('SE900101')
      await screenPage.screenshot({
        path: info.outputPath('live-projector-1920-podium.png'),
        fullPage: true,
      })

      await expect(p1NewPage.locator('#certCanvas')).toBeVisible()
      const p1FinalScoreText = (await p1NewPage.locator('#finalScore').textContent()).trim()
      const p1ScoreNum = Number(p1FinalScoreText)
      expect(p1ScoreNum).toBeGreaterThan(1500)

      // Download PNG Certificate on mobile phone
      const [certDownload] = await Promise.all([
        p1NewPage.waitForEvent('download'),
        p1NewPage.locator('#certBtn').click(),
      ])
      expect(certDownload.suggestedFilename()).toBe('chung-nhan-se900101.png')
      await p1NewPage.screenshot({
        path: info.outputPath('live-mobile-certificate.png'),
        fullPage: true,
      })

      // Download CSV on Host and verify parity with Phone & Podium
      await expect(hostPage.locator('#downloadCsvBtn')).toBeVisible()
      await hostPage.screenshot({
        path: info.outputPath('live-host-final-report.png'),
        fullPage: true,
      })
      const csvHref = await hostPage.locator('#downloadCsvBtn').getAttribute('href')
      const csvResponse = await hostPage.request.get(`${BASE_URL}${csvHref}`)
      expect(csvResponse.status()).toBe(200)
      const csvText = await csvResponse.text()
      expect(csvText).toContain('SE900101,Nguyễn Hoàng Phương Thảo Minh Anh')
      expect(csvText).toContain(String(p1ScoreNum))
    } finally {
      await hostCtx.close()
      await screenCtx.close()
      await phone1Ctx.close()
      await phone2Ctx.close()
      await phone1NewDeviceCtx.close()
    }
  })

  test('nút kết thúc sớm giữa vòng câu hỏi và kiểm tra cuộn độc lập 50 sinh viên', async ({
    browser,
  }, info) => {
    test.skip(info.project.name !== 'desktop', 'Multi-viewport E2E runs in desktop project')

    const hostCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    const phoneCtx = await browser.newContext({ viewport: { width: 390, height: 844 } })
    const screenCtx = await browser.newContext({
      viewport: { width: 1920, height: 1080 },
      reducedMotion: 'reduce',
    })
    const hostPage = await hostCtx.newPage()
    const phonePage = await phoneCtx.newPage()
    const screenPage = await screenCtx.newPage()

    try {
      await loginHost(hostPage)

      await hostPage.locator('#createRoomTitle').fill('Lớp Đông 50 Sinh Viên')
      await hostPage.locator('#createRoomDuration').fill('5')
      await hostPage.locator('#createRoomBtn').click()
      const pin = (await hostPage.getByTestId('host-pin').textContent()).trim()
      await screenPage.goto(await hostPage.getByTestId('open-projector-link').getAttribute('href'))

      // Join 1 real browser phone + 49 API synthetic students = 50 total students!
      await phonePage.goto(`${BASE_URL}/join?pin=${pin}`)
      await phonePage.locator('#playerName').fill('Lê Minh Khôi')
      await phonePage.locator('#playerId').fill('SV500001')
      await phonePage.locator('#startBtn').click()
      await expect(phonePage.getByTestId('player-lobby-banner')).toBeVisible()

      await Promise.all(
        Array.from({ length: 49 }, (_, idx) => {
          const n = idx + 2
          const mssv = `SV${String(500000 + n)}`
          return fetch(`${BASE_URL}/api/join`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              pin,
              displayName: `Sinh viên Giả lập ${n}`,
              mssv,
            }),
          })
        }),
      )

      await expect(hostPage.getByTestId('host-status-bar')).toContainText('Đã tham gia: 50/50')
      // Verify roster scrolls independently while primary & finish buttons stay in viewport!
      const scrollOverflow = await hostPage
        .getByTestId('host-roster-scroll')
        .evaluate((el) => el.scrollHeight > el.clientHeight)
      expect(scrollOverflow).toBe(true)
      await expect(hostPage.locator('#hostPrimaryActionBtn')).toBeInViewport()
      await expect(hostPage.locator('#hostFinishBtn')).toBeInViewport()
      await hostPage.screenshot({ path: info.outputPath('live-host-50-roster.png') })

      // Let Q1 expire with the student offline and the host tab reloading.
      await hostPage.locator('#hostPrimaryActionBtn').click()
      await expect(hostPage.locator('#hostPrimaryActionBtn')).toContainText(
        /VÀO NGAY CHẶNG 1|MỞ CÂU HỎI ĐẦU TIÊN/,
      )
      if ((await hostPage.locator('#hostPrimaryActionBtn').textContent()).includes('VÀO NGAY')) {
        await hostPage.locator('#hostPrimaryActionBtn').click()
      }
      await expect(hostPage.locator('#hostPrimaryActionBtn')).toContainText('MỞ CÂU HỎI ĐẦU TIÊN')
      await hostPage.locator('#hostPrimaryActionBtn').click() // Opens Q1

      await expect(phonePage.locator('#questionText')).toBeVisible()
      await phoneCtx.setOffline(true)
      await Promise.all([hostPage.reload(), screenPage.reload()])
      await expect(screenPage.locator('.answer.correct')).toBeVisible({ timeout: 12_000 })
      await delay(5_000)
      await phoneCtx.setOffline(false)
      await phonePage.reload()
      await expect(phonePage.locator('#feedback')).toContainText('Chưa nộp đáp án')
      await phonePage.screenshot({ path: info.outputPath('live-mobile-timeout.png'), fullPage: true })

      // Confirm the restored host can move ahead and discard Q2 in progress.
      await hostPage.locator('#hostPrimaryActionBtn').click()
      await expect(phonePage.locator('#questionText')).toBeVisible()
      await phonePage.locator('.answers button.answer').nth(1).click()

      // Host clicks End Game while 49 other students haven't finished Q1 -> Q1 discarded!
      await hostPage.locator('#hostFinishBtn').click()
      await expect(hostPage.locator('#confirmFinishBtn')).toBeVisible()
      await hostPage.locator('#confirmFinishBtn').click()

      // Both Host and Phone transition immediately to finished state!
      await expect(hostPage.locator('#downloadCsvBtn')).toBeVisible()
      await expect(phonePage.locator('#completeScreen')).toBeVisible()
      await expect(screenPage.getByTestId('projector-podium')).toBeVisible()
      const tiedWinners = screenPage.getByRole('region', { name: 'Hạng 1, 50 sinh viên' })
      await expect(tiedWinners.getByText('Sinh viên Giả lập 50', { exact: true })).toBeAttached()
      expect(await tiedWinners.evaluate((node) => node.scrollHeight > node.clientHeight)).toBe(true)
    } finally {
      await hostCtx.close()
      await phoneCtx.close()
      await screenCtx.close()
    }
  })

  test('hai tab sinh viên trên CÙNG một trình duyệt không bị ghi đè phiên hay 0đ khi chấm điểm hỗn hợp & chốt sớm minigame', async ({
    browser,
  }, info) => {
    test.skip(info.project.name !== 'desktop', 'Multi-tab same-browser test runs in desktop project')

    const hostCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    // Deliberately open BOTH student tabs inside ONE shared BrowserContext (same cookie jar!)
    const sharedStudentCtx = await browser.newContext({ viewport: { width: 390, height: 844 } })
    const hostPage = await hostCtx.newPage()
    const tabA = await sharedStudentCtx.newPage()
    const tabB = await sharedStudentCtx.newPage()

    try {
      await loginHost(hostPage)
      await hostPage.locator('#createRoomTitle').fill('Kiểm Thử Đa Tab Cùng Trình Duyệt')
      await hostPage.locator('#createRoomBtn').click()
      const pin = (await hostPage.getByTestId('host-pin').textContent()).trim()

      // Tab A joins first -> SV700001
      await tabA.goto(`${BASE_URL}/join?pin=${pin}`)
      await tabA.locator('#playerName').fill('Nguyễn Minh Trí')
      await tabA.locator('#playerId').fill('SV700001')
      await tabA.locator('#startBtn').click()
      await expect(tabA.getByTestId('player-lobby-banner')).toContainText('SV700001')

      // Tab B joins second in the SAME browser context -> overwrites shared cookie!
      await tabB.goto(`${BASE_URL}/join?pin=${pin}`)
      await tabB.locator('#playerName').fill('Phạm Thảo Vy')
      await tabB.locator('#playerId').fill('SV700002')
      await tabB.locator('#startBtn').click()
      await expect(tabB.getByTestId('player-lobby-banner')).toContainText('SV700002')

      // Reload Tab A and verify sessionStorage Bearer token keeps Tab A strictly as SV700001!
      await tabA.reload()
      await expect(tabA.getByTestId('player-lobby-banner')).toContainText('SV700001')
      await expect(tabA.getByTestId('player-lobby-banner')).not.toContainText('SV700002')

      // Start game -> Stage 1
      await hostPage.locator('#hostPrimaryActionBtn').click()
      await expect(hostPage.locator('#hostPrimaryActionBtn')).toContainText(
        /VÀO NGAY CHẶNG 1|MỞ CÂU HỎI ĐẦU TIÊN/,
      )
      if ((await hostPage.locator('#hostPrimaryActionBtn').textContent()).includes('VÀO NGAY')) {
        await hostPage.locator('#hostPrimaryActionBtn').click()
      }

      // Play all 3 questions of Stage 1:
      // Tab A answers Q1 right, Q2 wrong (-10), Q3 right; Tab B answers Q1 wrong (0), Q2 right, Q3 wrong (-10)
      await hostPage.locator('#hostPrimaryActionBtn').click() // Opens Q1
      for (let qIdx = 0; qIdx < 3; qIdx++) {
        const rightIdx = stages[0].questions[qIdx].c
        const wrongIdx = (rightIdx + 1) % 4
        await expect(tabA.locator('#questionText')).toBeVisible()
        await expect(tabB.locator('#questionText')).toBeVisible()

        const pickA = qIdx === 1 ? wrongIdx : rightIdx
        const pickB = qIdx === 1 ? rightIdx : wrongIdx
        await tabA.locator('.answers button.answer').nth(pickA).click()
        await tabB.locator('.answers button.answer').nth(pickB).click()

        await expect(hostPage.locator('#hostPrimaryActionBtn')).toHaveText(/MỞ CÂU TIẾP THEO|TỔNG KẾT CHẶNG/)
        if (qIdx === 0) {
          // Verify Tab A still stays SV700001 after reload during Reveal!
          await tabA.reload()
          await expect(tabA.locator('#feedback')).toContainText('Chính xác')
          await expect(tabB.locator('#feedback')).toContainText('Trả lời sai')
          await expect(tabB.locator('#feedback')).toContainText('không âm điểm Quiz')
        }
        await hostPage.locator('#hostPrimaryActionBtn').click()
      }

      // Stage 1 Milestone -> Minigame 1 (Pairs) Briefing -> Start Pairs
      await hostPage.locator('#hostPrimaryActionBtn').click()
      await expect(hostPage.getByTestId('host-minigame-briefing')).toBeVisible()
      await hostPage.locator('#hostPrimaryActionBtn').click()

      // Tab A matches 2 pairs (without clicking Submit), Tab B matches 3 pairs (without clicking Submit)
      await expect(tabA.getByTestId('pair-left-P1')).toBeVisible()
      for (const [l, r] of [
        ['P1', 'S2'],
        ['P2', 'S4'],
      ]) {
        await tabA.getByTestId(`pair-left-${l}`).click()
        await tabA.getByTestId(`pair-right-${r}`).click()
      }
      for (const [l, r] of [
        ['P1', 'S2'],
        ['P2', 'S4'],
        ['P3', 'S1'],
      ]) {
        await tabB.getByTestId(`pair-left-${l}`).click()
        await tabB.getByTestId(`pair-right-${r}`).click()
      }

      // Host clicks "Chốt vòng minigame" -> commits & scores BOTH unsubmitted drafts immediately!
      await expect(hostPage.locator('#hostPrimaryActionBtn')).toHaveText('Chốt vòng minigame')
      await hostPage.locator('#hostPrimaryActionBtn').click()
      await expect(tabA.locator('.feedback.ok')).toContainText('+50/100 điểm')
      await expect(tabB.locator('.feedback.ok')).toContainText('+75/100 điểm')

      // Finish game cleanly -> verify BOTH tabs have positive totalScore, accurate breakdown equation & CSV parity!
      await hostPage.locator('#hostFinishBtn').click()
      await hostPage.locator('#confirmFinishBtn').click()

      await expect(tabA.locator('#completeScreen')).toBeVisible()
      await expect(tabB.locator('#completeScreen')).toBeVisible()

      const scoreA = Number((await tabA.locator('#finalScore').textContent()).trim())
      const scoreB = Number((await tabB.locator('#finalScore').textContent()).trim())
      expect(scoreA).toBeGreaterThan(150)
      expect(scoreB).toBeGreaterThan(100)
      await expect(tabA.getByTestId('score-equation-summary')).toContainText(`${scoreA} điểm`)
      await expect(tabB.getByTestId('score-equation-summary')).toContainText(`${scoreB} điểm`)

      const csvHref = await hostPage.locator('#downloadCsvBtn').getAttribute('href')
      const csvText = await (await hostPage.request.get(`${BASE_URL}${csvHref}`)).text()
      expect(csvText).toContain('SV700001,Nguyễn Minh Trí')
      expect(csvText).toContain('SV700002,Phạm Thảo Vy')
      expect(csvText).toContain(String(scoreA))
      expect(csvText).toContain(String(scoreB))
    } finally {
      await hostCtx.close()
      await sharedStudentCtx.close()
    }
  })
})
