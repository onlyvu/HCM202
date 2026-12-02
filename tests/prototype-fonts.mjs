import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const fontDir = resolve('apps/web/public/assets/fonts')
const fontAssetUrl = 'https://fonts.gstatic.com/hcm202/'
const fontCss = readFileSync(resolve(fontDir, 'be-vietnam-pro.css'), 'utf8')
  .replaceAll('/assets/fonts/', fontAssetUrl)

export async function routePrototypeFonts(page) {
  await page.route(/^https:\/\/fonts\.googleapis\.com\/css2\?family=Be\+Vietnam\+Pro/, (route) =>
    route.fulfill({
      contentType: 'text/css',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: fontCss,
    }),
  )
  await page.route(/^https:\/\/fonts\.gstatic\.com\/hcm202\/BeVietnamPro-\w+\.woff2$/, (route) => {
    const name = new URL(route.request().url()).pathname.split('/').at(-1)
    return route.fulfill({
      contentType: 'font/woff2',
      headers: { 'Access-Control-Allow-Origin': '*' },
      path: resolve(fontDir, name),
    })
  })
}
