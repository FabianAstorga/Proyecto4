param(
    [switch]$NoBrowser
)

$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$server = Join-Path $root "WebGIS.Server"
$vision = Join-Path $root "vision-service"
$python = Join-Path $vision ".venv\Scripts\python.exe"
$cloudflared = (Get-Command cloudflared -ErrorAction SilentlyContinue | Select-Object -First 1).Source
if (-not $cloudflared) {
    $cloudflared = Get-ChildItem "$env:LOCALAPPDATA\Microsoft\WinGet\Packages" `
        -Directory -Filter "Cloudflare.cloudflared_*" -ErrorAction SilentlyContinue |
        ForEach-Object { Join-Path $_.FullName "cloudflared.exe" } |
        Where-Object { Test-Path $_ } |
        Select-Object -First 1
}
$tunnelConfig = Join-Path $env:USERPROFILE ".cloudflared\epa-webgis.yml"
$logDir = Join-Path $env:TEMP "webgis-startup"

New-Item -ItemType Directory -Force -Path $logDir | Out-Null

function Test-Port {
    param([int]$Port)

    return [bool](Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue |
        Select-Object -First 1)
}

function Wait-Port {
    param(
        [int]$Port,
        [int]$Seconds = 60
    )

    $deadline = (Get-Date).AddSeconds($Seconds)
    while ((Get-Date) -lt $deadline) {
        if (Test-Port $Port) { return $true }
        Start-Sleep -Milliseconds 700
    }
    return Test-Port $Port
}

function Start-Background {
    param(
        [string]$FilePath,
        [string[]]$Arguments,
        [string]$WorkingDirectory,
        [string]$Name
    )

    $stdout = Join-Path $logDir "$Name.out.log"
    $stderr = Join-Path $logDir "$Name.err.log"

    Start-Process -FilePath $FilePath `
        -ArgumentList $Arguments `
        -WorkingDirectory $WorkingDirectory `
        -RedirectStandardOutput $stdout `
        -RedirectStandardError $stderr `
        -WindowStyle Hidden | Out-Null
}

Write-Host ""
Write-Host "  EPA WebGIS - inicio de servicios" -ForegroundColor Cyan
Write-Host "  --------------------------------" -ForegroundColor DarkCyan
Write-Host ""

# PostgreSQL
if (Test-Port 5433) {
    Write-Host "[OK] PostgreSQL ya esta escuchando en 5433." -ForegroundColor Green
}
else {
    Write-Host "[..] PostgreSQL no responde. Iniciando la instancia local del proyecto..." -ForegroundColor Yellow
    $startPostgres = Join-Path $root "database\start-postgres.ps1"
    try {
        if (Test-Path $startPostgres) {
            $process = Start-Process -FilePath "powershell" `
                -ArgumentList @("-NoProfile", "-ExecutionPolicy", "Bypass", "-File", $startPostgres) `
                -Wait -PassThru -NoNewWindow
            if ($process.ExitCode -ne 0) {
                throw "El script de PostgreSQL termino con codigo $($process.ExitCode)."
            }
        }
        else {
            $pgService = Get-Service -Name "postgresql*" -ErrorAction Stop |
                Select-Object -First 1
            if (-not $pgService) {
                throw "No se encontro la instancia local ni un servicio PostgreSQL."
            }
            Start-Service -Name $pgService.Name -ErrorAction Stop
        }

        if (Wait-Port 5433 30) {
            Write-Host "[OK] PostgreSQL iniciado." -ForegroundColor Green
        }
        else {
            Write-Host "[ERROR] PostgreSQL no respondio en el puerto 5433." -ForegroundColor Red
        }
    }
    catch {
        Write-Host "[ERROR] No se pudo iniciar PostgreSQL: $($_.Exception.Message)" -ForegroundColor Red
        Write-Host "        Revisa database\start-postgres.ps1." -ForegroundColor DarkYellow
    }
}

# Backend .NET
if (Test-Port 5328) {
    Write-Host "[OK] WebGIS Backend ya esta escuchando en 5328." -ForegroundColor Green
}
else {
    Write-Host "[..] Iniciando WebGIS Backend..." -ForegroundColor Yellow
    $backendArgs = @(
        "run",
        "--project", $server,
        "--launch-profile", "http",
        "--no-build"
    )

    if (-not (Test-Path (Join-Path $server "bin\Debug\net10.0\WebGIS.Server.dll"))) {
        $backendArgs = @("run", "--project", $server, "--launch-profile", "http")
    }

    Start-Background -FilePath "dotnet" -Arguments $backendArgs -WorkingDirectory $root -Name "backend"
    if (Wait-Port 5328 75) {
        Write-Host "[OK] WebGIS Backend iniciado." -ForegroundColor Green
    }
    else {
        Write-Host "[ERROR] WebGIS Backend no respondio. Revisa los logs en $logDir." -ForegroundColor Red
    }
}

# Servicio YOLOE
if (Test-Port 5330) {
    Write-Host "[OK] Servicio YOLOE ya esta escuchando en 5330." -ForegroundColor Green
}
elseif (-not (Test-Path $python)) {
    Write-Host "[ERROR] No existe el entorno Python de vision-service." -ForegroundColor Red
}
else {
    Write-Host "[..] Iniciando servicio YOLOE..." -ForegroundColor Yellow
    Start-Background `
        -FilePath $python `
        -Arguments @("-m", "uvicorn", "app:app", "--host", "127.0.0.1", "--port", "5330") `
        -WorkingDirectory $vision `
        -Name "vision"

    if (Wait-Port 5330 60) {
        Write-Host "[OK] Servicio YOLOE iniciado." -ForegroundColor Green
    }
    else {
        Write-Host "[ERROR] YOLOE no respondio. Revisa los logs en $logDir." -ForegroundColor Red
    }
}

# Tunel Cloudflare
$tunnelProcess = Get-Process cloudflared -ErrorAction SilentlyContinue | Select-Object -First 1
if ($tunnelProcess) {
    Write-Host "[OK] Tunel Cloudflare ya esta activo (PID $($tunnelProcess.Id))." -ForegroundColor Green
}
elseif (-not (Test-Path $cloudflared)) {
    Write-Host "[ERROR] No se encontro cloudflared.exe." -ForegroundColor Red
}
elseif (-not (Test-Path $tunnelConfig)) {
    Write-Host "[ERROR] No se encontro la configuracion del tunel: $tunnelConfig" -ForegroundColor Red
}
else {
    Write-Host "[..] Iniciando tunel Cloudflare..." -ForegroundColor Yellow
    Start-Background `
        -FilePath $cloudflared `
        -Arguments @("tunnel", "--config", $tunnelConfig, "run") `
        -WorkingDirectory $env:USERPROFILE `
        -Name "cloudflared"
    Start-Sleep -Seconds 5

    $tunnelProcess = Get-Process cloudflared -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($tunnelProcess) {
        Write-Host "[OK] Tunel Cloudflare iniciado (PID $($tunnelProcess.Id))." -ForegroundColor Green
    }
    else {
        Write-Host "[ERROR] Cloudflare no inicio. Revisa los logs en $logDir." -ForegroundColor Red
    }
}

Write-Host ""
Write-Host "  Estado final" -ForegroundColor Cyan
Write-Host "  ------------" -ForegroundColor DarkCyan

$estado = @(
    @{ Nombre = "PostgreSQL"; Puerto = 5433 },
    @{ Nombre = "WebGIS Backend"; Puerto = 5328 },
    @{ Nombre = "YOLOE"; Puerto = 5330 }
)

foreach ($item in $estado) {
    if (Test-Port $item.Puerto) {
        Write-Host ("  [OK] {0,-18} puerto {1}" -f $item.Nombre, $item.Puerto) -ForegroundColor Green
    }
    else {
        Write-Host ("  [--] {0,-18} puerto {1}" -f $item.Nombre, $item.Puerto) -ForegroundColor Red
    }
}

if (Get-Process cloudflared -ErrorAction SilentlyContinue) {
    Write-Host "  [OK] Cloudflare Tunnel" -ForegroundColor Green
}
else {
    Write-Host "  [--] Cloudflare Tunnel" -ForegroundColor Red
}

Write-Host ""
Write-Host "  URL local:   http://localhost:5328/login" -ForegroundColor White
Write-Host "  URL publica: https://webgis.pelardopolis.cl/login" -ForegroundColor White
Write-Host "  Logs:        $logDir" -ForegroundColor DarkGray
Write-Host ""

if (-not $NoBrowser -and (Test-Port 5328)) {
    Start-Process "https://webgis.pelardopolis.cl/login" | Out-Null
}



