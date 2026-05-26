$ErrorActionPreference = "Stop"
Set-Location -LiteralPath $PSScriptRoot
$env:PORT = "3200"
& node "server.js" *> "server-runtime.log"
