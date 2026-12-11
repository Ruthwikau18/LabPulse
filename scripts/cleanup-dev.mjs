import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

function cleanupWindowsDevProcesses() {
  const escapedRoot = repoRoot.replace(/'/g, "''")
  const psScript = `
    $currentPid = ${process.pid}
    $ancestors = New-Object System.Collections.Generic.HashSet[int]
    $cursor = $currentPid
    for ($i = 0; $i -lt 8; $i++) {
      [void]$ancestors.Add($cursor)
      $proc = Get-CimInstance Win32_Process -Filter "ProcessId = $cursor" -ErrorAction SilentlyContinue
      if (-not $proc -or -not $proc.ParentProcessId -or $proc.ParentProcessId -eq 0) { break }
      $cursor = [int]$proc.ParentProcessId
    }

    $listeningPids = Get-NetTCPConnection -LocalPort 5000,5173 -State Listen -ErrorAction SilentlyContinue |
      Select-Object -ExpandProperty OwningProcess -Unique

    foreach ($pidVal in $listeningPids) {
      if (-not $pidVal -or $ancestors.Contains([int]$pidVal)) { continue }
      $proc = Get-CimInstance Win32_Process -Filter "ProcessId = $pidVal" -ErrorAction SilentlyContinue
      if (-not $proc) { continue }
      $cmd = [string]$proc.CommandLine
      if ($cmd -like '*vite*' -or $cmd -like '*src/server.js*' -or $cmd -like '*${escapedRoot}*') {
        $parentId = [int]$proc.ParentProcessId
        Stop-Process -Id $pidVal -Force -ErrorAction SilentlyContinue
        if ($parentId -and -not $ancestors.Contains($parentId)) {
          $parent = Get-CimInstance Win32_Process -Filter "ProcessId = $parentId" -ErrorAction SilentlyContinue
          if ($parent -and ($parent.CommandLine -like '*vite*' -or $parent.CommandLine -like '*src/server.js*')) {
            Stop-Process -Id $parentId -Force -ErrorAction SilentlyContinue
          }
        }
      }
    }
  `
  execFileSync('powershell.exe', ['-NoProfile', '-Command', psScript], { stdio: 'ignore' })
}

if (process.platform === 'win32') {
  try {
    cleanupWindowsDevProcesses()
  } catch {
    // Non-fatal: continue starting dev servers
  }
}
