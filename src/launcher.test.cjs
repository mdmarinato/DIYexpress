'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const {retireShortcut} = require('./launcher.cjs')

test('in-place upgrade removes only original mobile shortcuts and leaves user data untouched', t => {
  const root = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'DIY upgrade á '))
  t.after(() => fs.rmSync(root, {recursive:true,force:true}))
  const cmd = path.join(root, 'start mobile access.cmd')
  const mobile = ['@echo off','setlocal','cd /d "%~dp0"',
    'rem Compatibility shortcut: the same desktop/mobile supervisor.',
    'call "start DIYexpress.cmd" %*','exit /b %errorlevel%','']
  const original = ['@echo off','setlocal','chcp 65001 >nul','cd /d "%~dp0"',
    'title DIYexpress - Private browser access','where node >nul 2>&1 || goto missing',
    'node "src\\mobile-host.cjs" %*','if errorlevel 1 pause','exit /b',':missing',
    'echo Node.js is required on the host computer.','pause','exit /b 1','']
  const files = ['src/app-state.json','src/progress.json','vision-tools/models/local.bin',
    'optional-tools/portable.txt','start other.cmd']
  for (const file of files) {
    fs.mkdirSync(path.dirname(path.join(root,file)), {recursive:true})
    fs.writeFileSync(path.join(root,file), 'preserve')
  }
  for (const script of [original,mobile]) {
    for (const eol of ['\n','\r\n']) {
      const text = script.join(eol)
      fs.writeFileSync(cmd,text)
      assert.equal(retireShortcut(root),true)
      assert.equal(fs.existsSync(cmd),false)
      assert.equal(retireShortcut(root),false)
      fs.writeFileSync(cmd,text + ' ')
      assert.equal(retireShortcut(root),false)
      assert.equal(fs.readFileSync(cmd,'utf8'),text + ' ')
    }
  }
  fs.writeFileSync(cmd,mobile.join('\r\n'))
  fs.linkSync(cmd,path.join(root,'linked.cmd'))
  assert.equal(retireShortcut(root),false)
  assert(fs.existsSync(cmd))
  for (const file of files) assert.equal(fs.readFileSync(path.join(root,file),'utf8'),'preserve')
})
