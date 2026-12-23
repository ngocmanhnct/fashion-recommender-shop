@echo off
rem Phương án dự phòng A: chạy website trên máy này và mở link https công khai qua Cloudflare.
rem Bấm đúp file này, hoặc chạy trong cmd. Cần Docker Desktop đang chạy và file .env ở gốc repo.
rem Hướng dẫn đầy đủ: deploy\du-phong\README.md
chcp 65001 >nul
setlocal EnableExtensions
cd /d "%~dp0"
set "ENVFILE=%~dp0..\..\..\.env"
set "DC=docker compose --env-file "%ENVFILE%""

if not exist "%ENVFILE%" (
  echo [Lỗi] Không thấy file .env ở gốc repo. Copy .env.example thành .env rồi điền giá trị.
  goto :loi
)
docker info >nul 2>&1
if errorlevel 1 (
  echo [Lỗi] Docker chưa chạy. Mở Docker Desktop, chờ biểu tượng cá voi đứng yên rồi chạy lại.
  goto :loi
)

echo [1/3] Mở tunnel Cloudflare (bỏ tunnel cũ nếu còn)...
%DC% rm -sf cloudflared >nul 2>&1
%DC% up -d cloudflared
if errorlevel 1 goto :loi

set "PUBLIC_URL="
for /l %%i in (1,1,30) do (
  if not defined PUBLIC_URL (
    for /f "usebackq delims=" %%u in (`powershell -NoProfile -Command "$m = (docker compose --env-file '%ENVFILE%' logs cloudflared 2>&1 | Select-String -Pattern 'https://[a-z0-9-]+\.trycloudflare\.com' | Select-Object -Last 1); if ($m) { $m.Matches[0].Value }"`) do set "PUBLIC_URL=%%u"
    if not defined PUBLIC_URL timeout /t 2 /nobreak >nul
  )
)
if not defined PUBLIC_URL (
  echo [Lỗi] Sau 60 giây tunnel chưa có link. Xem log: docker compose -p fashionshop-demo logs cloudflared
  echo Web vẫn chạy được trên máy này ở http://localhost:8088 nếu chạy tiếp bước 2 bằng tay.
  goto :loi
)
echo     Link công khai: %PUBLIC_URL%

echo [2/3] Build và chạy MongoDB, ml-service, backend, frontend, Caddy (lần đầu mất 10-15 phút)...
%DC% up -d --build --wait mongo ml-service backend frontend caddy
if errorlevel 1 (
  echo [Lỗi] Có container chưa chạy được. Xem: docker compose -p fashionshop-demo ps
  goto :loi
)

echo [3/3] Kiểm tra qua link công khai...
powershell -NoProfile -Command "try { (Invoke-WebRequest -UseBasicParsing -TimeoutSec 20 '%PUBLIC_URL%/actuator/health').Content } catch { exit 1 }"
if errorlevel 1 echo     Chưa gọi được qua link: link mới có thể cần 1-2 phút, thử lại trên trình duyệt.

> "%~dp0link-demo.txt" echo %PUBLIC_URL%
echo.
echo ================================================================
echo  Website đang chạy:
echo    Công khai : %PUBLIC_URL%
echo    Trên máy  : http://localhost:8088
echo  Link đã lưu vào deploy\du-phong\may-ca-nhan\link-demo.txt
echo  Link đổi mỗi lần chạy lại file này. Tắt: dung-demo.bat
echo  Đừng để máy ngủ (Sleep) trong lúc demo: tunnel sẽ đứt.
echo ================================================================
start "" "%PUBLIC_URL%"
endlocal
pause
exit /b 0

:loi
endlocal
pause
exit /b 1
