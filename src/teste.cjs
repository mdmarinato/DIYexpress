'use strict'
const {spawnSync}=require('node:child_process')
const path=require('node:path')
const r=spawnSync(process.execPath,['--test',...require('node:fs').readdirSync(__dirname).filter(s=>s.endsWith('.test.cjs'))],{cwd:__dirname,stdio:'inherit'})
process.exitCode=r.status??1
