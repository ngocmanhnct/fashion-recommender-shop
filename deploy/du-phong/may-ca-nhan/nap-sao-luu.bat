@echo off
rem Nạp bản sao lưu CSDL (.archive.gz, lấy từ staging) vào bản chạy trên máy (phương án A).
rem Cách dùng (cmd, trong thư mục này):  nap-sao-luu.bat D:\duong-dan\fashionshop-20261214-150000.archive.gz
rem GHI ĐÈ toàn bộ dữ liệu của bản demo trên máy (không đụng CSDL máy dev).
chcp 65001 >nul
setlocal EnableExtensions
cd /d "%~dp0"
set "FILE=%~f1"
set "DC=docker compose --env-file "%~dp0..\..\..\.env""

if "%~1"=="" (
  echo Cách dùng: nap-sao-luu.bat ^<file .archive.gz^>
  goto :loi
)
if not exist "%FILE%" (
  echo [Lỗi] Không thấy file %FILE%
  goto :loi
)

echo [1/3] Chạy MongoDB...
%DC% up -d --wait mongo
if errorlevel 1 goto :loi
echo [2/3] Dừng backend, ml-service (nếu đang chạy)...
%DC% stop backend ml-service >nul 2>&1
echo [3/3] Xóa CSDL cũ rồi nạp %FILE% ...
%DC% exec -T mongo mongosh --quiet fashionshop --eval "db.dropDatabase()"
if errorlevel 1 goto :loi
%DC% exec -T mongo mongorestore --gzip --archive --nsInclude=fashionshop.* < "%FILE%"
if errorlevel 1 goto :loi
echo Xong. Chạy chay-demo.bat để mở website với dữ liệu này.
endlocal
pause
exit /b 0

:loi
endlocal
pause
exit /b 1
