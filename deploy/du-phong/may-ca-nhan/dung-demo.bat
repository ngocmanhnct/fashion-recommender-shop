@echo off
rem Dừng website chạy bằng chay-demo.bat. Dữ liệu MongoDB vẫn giữ (volume fashionshop-demo_mongo_data).
rem Muốn xóa hẳn dữ liệu: docker compose -p fashionshop-demo down -v
chcp 65001 >nul
cd /d "%~dp0"
docker compose --env-file "%~dp0..\..\..\.env" down
if exist "%~dp0link-demo.txt" del "%~dp0link-demo.txt"
echo Đã dừng. Link tunnel cũ không còn dùng được.
pause
