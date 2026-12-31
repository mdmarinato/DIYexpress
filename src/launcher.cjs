'use strict'
// Keep this bootstrap readable by older Node versions so CMD can open the
// offline dashboard. A normal start uses a single Node process.
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const root = path.resolve(__dirname, '..')

// SHA-256 of the unmodified 3.8 and 3.9 shortcuts, Git LF and ZIP CRLF.
const knownShortcuts = new Set([
  '204e84b989bd2393346af097593ff289094d8ce2bf7c68494123fa0f5efb328d',
  '9f4ce6017e71d47fd4357bada3da4d336af5e75813e475267ca63d87ac9b6b2a',
  'e912528e342a03eb334b28888f18bbf7888eb4b64d77d80097c66ccd7c4c0d35',
  '6fc33746ebb732aa29fa6c872c854f6abe837ba4e06e64f7d0782815ba545e0f'
])

function retireShortcut(directory) {
  const file = path.join(directory, 'start mobile access.cmd')
  try {
    const stat = fs.lstatSync(file)
    if (!stat.isFile() || stat.nlink !== 1 || stat.size > 512) return false
    const digest = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
    if (!knownShortcuts.has(digest)) return false
    const current = fs.lstatSync(file)
    if (!current.isFile() || current.ino !== stat.ino || current.dev !== stat.dev ||
        current.nlink !== 1 || current.ctimeMs !== stat.ctimeMs || current.size !== stat.size) return false
    fs.unlinkSync(file)
    return true
  } catch {
    // Missing, locked or read-only files must never prevent startup.
    return false
  }
}

function launch() {
  if (parseInt(process.versions.node, 10) < 20) return 20
  try {
    require.resolve('playwright-core')
    require.resolve('yazl')
    require.resolve('buffer-crc32')
  } catch { return 20 }

  const option = (process.argv[2] || '').toLowerCase()
  if (option === '--verify' || option === '--verificar') {
    for (const name of ['mobile-host.cjs', 'phone-check.cjs', 'offer-check.cjs', 'optimizer.js', 'circuit.js', 'kit.js',
      'agent.cjs', 'visual-service.cjs', 'visual-evidence.cjs', 'visual-triage.cjs']) {
      require('./' + name)
    }
    console.log('  DIYexpress  |  Launcher and dependencies verified.')
    return 0
  }
  if (option === '--check-offers') {
    require('./offer-check.cjs').main(process.argv.slice(3)).catch(() => {
      console.error('Public check unavailable. Verify the catalog IDs and Chrome installation. No order was requested.')
      process.exitCode = 1
    })
    return 0
  }
  if (option === '--test-phone') {
    require('./phone-check.cjs').main(process.argv.slice(3)).catch(error => {
      console.error(error.message)
      process.exitCode = 1
    })
    return 0
  }
  if (retireShortcut(root)) console.log('  Removed the original mobile shortcut. Both views now share one launcher.')
  if (option && option !== '--port' && option !== '--origin') {
    const result = require('child_process').spawnSync(process.execPath,
      [path.join(__dirname, 'cart.cjs'), path.resolve(process.argv[2])], {stdio:'inherit'})
    return result.status === 0 ? 0 : 1
  }
  require('./mobile-host.cjs').main().catch(error => {
    console.error('  ' + error.message)
    process.exitCode = 1
  })
  return 0
}

if (require.main === module) process.exitCode = launch()
module.exports = {retireShortcut}
