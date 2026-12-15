@echo off
rem Nạp bản sao lưu CSDL (.sql.gz, lấy từ staging) vào bản chạy trên máy (phương án A).
rem Cách dùng (cmd, trong thư mục này):  nap-sao-luu.bat D:\duong-dan\fashionshop-20261214-150000.sql.gz
rem GHI ĐÈ toàn bộ dữ liệu của bản demo trên máy (không đụng CSDL máy dev).
chcp 65001 >nul
setlocal EnableExtensions
cd /d "%~dp0"
set "FILE=%~f1"
set "DC=docker compose --env-file "%~dp0..\..\..\.env""

if "%~1"=="" (
  echo Cách dùng: nap-sao-luu.bat ^<file .sql.gz^>
  goto :loi
)
if not exist "%FILE%" (
  echo [Lỗi] Không thấy file %FILE%
  goto :loi
)

echo [1/4] Chạy MySQL...
%DC% up -d --wait mysql
if errorlevel 1 goto :loi
echo [2/4] Dừng backend, ml-service (nếu đang chạy)...
%DC% stop backend ml-service >nul 2>&1
echo [3/4] Tạo lại CSDL rỗng...
%DC% exec -T mysql sh -c "MYSQL_PWD=$MYSQL_ROOT_PASSWORD mysql -uroot -e 'DROP DATABASE IF EXISTS fashionshop; CREATE DATABASE fashionshop'"
if errorlevel 1 goto :loi
echo [4/4] Nạp %FILE% ...
%DC% exec -T mysql sh -c "gunzip -c | MYSQL_PWD=$MYSQL_ROOT_PASSWORD mysql -uroot fashionshop" < "%FILE%"
if errorlevel 1 goto :loi
echo Xong. Chạy chay-demo.bat để mở website với dữ liệu này.
endlocal
pause
exit /b 0

:loi
endlocal
pause
exit /b 1
