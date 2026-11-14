# Установщик «Конструктор фотокниг»: скачивает проект из приватного репозитория GitHub, кладёт файлы, делает ярлык и открывает в браузере.
# Нужен токен GitHub только на чтение (Fine-grained, доступ «Contents: Read-only» к одному репозиторию). Токен нигде не сохраняется.
param([string]$Token = $env:FK_TOKEN)

$ErrorActionPreference = 'Stop'
$Repo    = 'racoonkingtop1/fotokniga-konstruktor'
$Branch  = 'main'
$Dir     = Join-Path $env:LOCALAPPDATA 'FotoknigaKonstruktor'
$AppDir  = Join-Path $Dir 'site'
$Port    = 8777

function Stop-With($msg) { Write-Host ''; Write-Host $msg -ForegroundColor Red; Read-Host 'Нажмите Enter, чтобы закрыть'; exit 1 }

Write-Host 'Установка «Конструктор фотокниг»' -ForegroundColor Cyan
if (-not $Token) {
  $sec = Read-Host 'Вставьте токен доступа (его дал вам автор)' -AsSecureString
  $Token = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
}
if (-not $Token) { Stop-With 'Токен не введён.' }

[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$hdr = @{ Authorization = "Bearer $Token"; 'User-Agent' = 'fk-installer'; Accept = 'application/vnd.github+json' }
function Fail-Http($e) {
  $code = 0; try { $code = $e.Exception.Response.StatusCode.value__ } catch {}
  if ($code -in 401, 403, 404) { Stop-With "GitHub не пустил (код $code): токен неверный, просрочен или без доступа к репозиторию." }
  Stop-With "Не удалось связаться с GitHub: $($e.Exception.Message)"
}

# Какая версия сейчас на GitHub (хэш последнего коммита) и какая уже стоит у вас.
Write-Host 'Проверяю версию...'
$latest = ''
try {
  $latest = (Invoke-RestMethod -Uri "https://api.github.com/repos/$Repo/commits/$Branch" -Headers @{ Authorization = "Bearer $Token"; 'User-Agent' = 'fk-installer'; Accept = 'application/vnd.github.sha' } -UseBasicParsing).ToString().Trim()
} catch { Fail-Http $_ }
$verFile = Join-Path $Dir 'version.txt'
$have = ''
if (Test-Path -LiteralPath $verFile) { $have = (Get-Content -LiteralPath $verFile -Raw).Trim() }
$installed = Test-Path -LiteralPath (Join-Path $AppDir 'app\index.html')

if ($installed -and $latest -and $have -eq $latest) {
  Write-Host 'Обновление не нужно: у вас уже последняя версия.' -ForegroundColor Green
} else {
  if ($installed) { Write-Host 'Есть новая версия, обновляю.' } else { Write-Host 'Устанавливаю.' }
  $tmp = Join-Path ([IO.Path]::GetTempPath()) ('fk-' + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $tmp | Out-Null
  try {
    Write-Host 'Скачиваю проект с GitHub...'
    $zip = Join-Path $tmp 'p.zip'
    try { Invoke-WebRequest -Uri "https://api.github.com/repos/$Repo/zipball/$Branch" -OutFile $zip -UseBasicParsing -Headers $hdr } catch { Fail-Http $_ }
    Write-Host 'Распаковываю...'
    Expand-Archive -Path $zip -DestinationPath (Join-Path $tmp 'x') -Force
    $root = Get-ChildItem (Join-Path $tmp 'x') -Directory | Select-Object -First 1
    if (-not (Test-Path -LiteralPath (Join-Path $root.FullName 'app\index.html'))) { Stop-With 'В архиве нет app\index.html: проект скачан неполностью.' }

    # Новая версия кладётся рядом, старая заменяется только после успешной распаковки.
    New-Item -ItemType Directory -Force -Path $Dir | Out-Null
    $new = Join-Path $Dir 'site.new'
    if (Test-Path -LiteralPath $new) { Remove-Item -LiteralPath $new -Recurse -Force }
    Move-Item -LiteralPath $root.FullName -Destination $new
    if (Test-Path -LiteralPath $AppDir) { Remove-Item -LiteralPath $AppDir -Recurse -Force }
    Move-Item -LiteralPath $new -Destination $AppDir
    [IO.File]::WriteAllText($verFile, $latest)
  } finally { Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue }
}

# Запуск: мини-сервер на своём компьютере (ES-модули не работают при открытии файла напрямую).
$run = @'
param([int]$Port = 8777)
$site = Join-Path $PSScriptRoot 'site'
$mime = @{ '.html'='text/html; charset=utf-8'; '.js'='text/javascript; charset=utf-8'; '.mjs'='text/javascript; charset=utf-8'; '.css'='text/css; charset=utf-8'; '.json'='application/json; charset=utf-8';
  '.svg'='image/svg+xml'; '.png'='image/png'; '.jpg'='image/jpeg'; '.jpeg'='image/jpeg'; '.webp'='image/webp'; '.gif'='image/gif'; '.ttf'='font/ttf'; '.otf'='font/otf'; '.woff'='font/woff'; '.woff2'='font/woff2'; '.txt'='text/plain; charset=utf-8'; '.md'='text/plain; charset=utf-8' }
$l = New-Object Net.HttpListener
$l.Prefixes.Add("http://localhost:$Port/")
try { $l.Start() } catch { Start-Process "http://localhost:$Port/app/index.html"; exit }   # порт занят: скорее всего уже запущено, просто открываем
Start-Process "http://localhost:$Port/app/index.html"
Write-Host "Конструктор фотокниг работает: http://localhost:$Port/app/index.html"
Write-Host 'Не закрывайте это окно, пока работаете. Закроете окно — приложение остановится.'
while ($l.IsListening) {
  $c = $l.GetContext()
  try {
    $rel = [Uri]::UnescapeDataString($c.Request.Url.AbsolutePath).TrimStart('/') -replace '/', '\'
    if ($rel -eq '') { $c.Response.Redirect('/app/index.html'); $c.Response.Close(); continue }
    $p = [IO.Path]::GetFullPath((Join-Path $site $rel))
    if (-not $p.StartsWith($site, [StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path -LiteralPath $p -PathType Leaf)) { $c.Response.StatusCode = 404 }
    else {
      $b = [IO.File]::ReadAllBytes($p)
      $c.Response.ContentType = $(if ($mime.ContainsKey([IO.Path]::GetExtension($p).ToLower())) { $mime[[IO.Path]::GetExtension($p).ToLower()] } else { 'application/octet-stream' })
      $c.Response.ContentLength64 = $b.Length
      $c.Response.OutputStream.Write($b, 0, $b.Length)
    }
  } catch { try { $c.Response.StatusCode = 500 } catch {} }
  finally { try { $c.Response.Close() } catch {} }
}
'@
[IO.File]::WriteAllText((Join-Path $Dir 'run.ps1'), $run, (New-Object Text.UTF8Encoding($true)))
$launch = "@echo off`r`ntitle Конструктор фотокниг`r`npowershell -NoProfile -ExecutionPolicy Bypass -File `"%~dp0run.ps1`" -Port $Port`r`n"
[IO.File]::WriteAllText((Join-Path $Dir 'Конструктор фотокниг.cmd'), $launch, [Text.Encoding]::GetEncoding(866))

# Ярлык на рабочем столе
try {
  $sh = New-Object -ComObject WScript.Shell
  $lnk = $sh.CreateShortcut((Join-Path ([Environment]::GetFolderPath('Desktop')) 'Конструктор фотокниг.lnk'))
  $lnk.TargetPath = Join-Path $Dir 'Конструктор фотокниг.cmd'
  $lnk.WorkingDirectory = $Dir
  $lnk.WindowStyle = 7
  $lnk.Save()
} catch { Write-Host 'Ярлык создать не удалось, запускайте файл «Конструктор фотокниг.cmd» из папки установки.' -ForegroundColor Yellow }

Write-Host ''
Write-Host "Готово. Файлы: $Dir" -ForegroundColor Green
Write-Host 'Запускаю...'
Start-Process (Join-Path $Dir 'Конструктор фотокниг.cmd') -WindowStyle Minimized
