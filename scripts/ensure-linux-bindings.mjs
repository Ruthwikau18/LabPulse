import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

if (process.platform !== 'linux' || process.arch !== 'x64') {
  process.exit(0)
}

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const nodeModulesCandidates = [
  path.join(repoRoot, 'node_modules'),
  path.join(repoRoot, 'client', 'node_modules'),
]

function findPackageDir(pkgName) {
  for (const nm of nodeModulesCandidates) {
    const candidate = path.join(nm, ...pkgName.split('/'))
    if (fs.existsSync(path.join(candidate, 'package.json'))) {
      return { nodeModulesDir: nm, pkgDir: candidate }
    }
  }
  return null
}

function readPkgVersion(pkgDir) {
  return JSON.parse(fs.readFileSync(path.join(pkgDir, 'package.json'), 'utf8')).version
}

function installOptionalNativePkg(basePkg, nativePkg) {
  const existing = findPackageDir(nativePkg)
  if (existing) return

  const base = findPackageDir(basePkg)
  if (!base) return

  const version = readPkgVersion(base.pkgDir)
  const targetDir = path.join(base.nodeModulesDir, ...nativePkg.split('/'))
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'labpulse-native-'))

  try {
    console.info(`Installing missing Linux native binding ${nativePkg}@${version}...`)
    const tarballName = execFileSync('npm', ['pack', `${nativePkg}@${version}`, '--silent'], {
      cwd: tmpDir,
      encoding: 'utf8',
    }).trim().split(/\r?\n/).pop()

    fs.mkdirSync(targetDir, { recursive: true })
    execFileSync('tar', ['-xzf', path.join(tmpDir, tarballName), '--strip-components=1', '-C', targetDir], {
      stdio: 'inherit',
    })
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
}

installOptionalNativePkg('rolldown', '@rolldown/binding-linux-x64-gnu')
installOptionalNativePkg('lightningcss', 'lightningcss-linux-x64-gnu')
