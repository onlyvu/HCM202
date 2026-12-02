import fs from 'node:fs'
import assert from 'node:assert/strict'

const html = fs.readFileSync('idea/Hành trình kết nối năm châu.html', 'utf8')
const css = html.match(/<style>([\s\S]*?)<\/style>/)[1]
const assets = 'apps/web/public/assets'
fs.mkdirSync(assets, { recursive: true })
const localCss = css.replace(/@import url\('https:\/\/fonts\.googleapis\.com\/css2\?family=Be\+Vietnam\+Pro:[^']+'\);/, "@import url('/assets/fonts/be-vietnam-pro.css');")
fs.writeFileSync(assets + '/prototype.css', localCss.trim() + '\n')
for (const [name, className] of [['ambassador','amb-svg'],['journey','world-map']]) {
  const svg = html.match(new RegExp('<svg class="' + className + '"[\\s\\S]*?</svg>'))[0]
  fs.writeFileSync(assets + '/' + name + '.svg', svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ').replace(/(<svg[^>]+>)/, '$1<style>' + css.slice(css.indexOf(':root')) + ' @media(prefers-reduced-motion:reduce){*{animation:none!important}}</style>'))
}
// Trusted, tracked prototype literal only. Do not evaluate scripts from uploaded content.
const literal = html.match(/const stages = (\[[\s\S]*?\n\]);/)[1]
const stages = Function('return (' + literal + ')')()
assert.equal(stages.flatMap(s => s.questions).length, 15)
fs.mkdirSync('apps/server/content', {recursive:true})
fs.writeFileSync('apps/server/content/hcm202-v1.json', JSON.stringify(stages,null,2) + '\n')
