# Tải bản sao lưu CSDL mới nhất của staging về máy cá nhân, để mất máy ảo Azure vẫn còn dữ liệu.
# Chạy trên Windows (PowerShell 5.1 trở lên), cần khóa SSH của máy ảo:
#   powershell -ExecutionPolicy Bypass -File deploy\staging\tai-ban-sao-luu.ps1
# Tự chạy mỗi ngày lúc 12:00 (máy tắt lúc đó thì chạy bù khi bật lại):
#   powershell -ExecutionPolicy Bypass -File deploy\staging\tai-ban-sao-luu.ps1 -DangKyLich
# Bản tải về được so mã SHA-256 với bản trên máy ảo. File có dữ liệu khách hàng: không đưa lên Git
# hay nơi công khai.
param(
    [string]$MayAo = 'azureuser@fashionshop-staging.eastasia.cloudapp.azure.com',
    [string]$KhoaSsh = (Join-Path $HOME '.ssh/fashionshop-staging_key.pem'),
    [string]$ThuMuc = 'D:\fashionshop-sao-luu',
    [int]$GiuSoBan = 14,
    [switch]$DangKyLich
)
$ErrorActionPreference = 'Stop'

if ($DangKyLich) {
    $lenh = '-NoProfile -ExecutionPolicy Bypass -File "{0}" -MayAo "{1}" -KhoaSsh "{2}" -ThuMuc "{3}" -GiuSoBan {4}' -f `
        $PSCommandPath, $MayAo, $KhoaSsh, $ThuMuc, $GiuSoBan
    $viec = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument $lenh
    $gio = New-ScheduledTaskTrigger -Daily -At '12:00'
    $tuyChon = New-ScheduledTaskSettingsSet -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Minutes 10)
    Register-ScheduledTask -TaskName 'FashionShop - tai ban sao luu' -Action $viec -Trigger $gio -Settings $tuyChon -Force | Out-Null
    Write-Output 'Da dang ky lich chay 12:00 moi ngay (Task Scheduler: FashionShop - tai ban sao luu).'
    exit 0
}

New-Item -ItemType Directory -Force -Path $ThuMuc | Out-Null

# Dòng trả về: <mã SHA-256>  <đường dẫn bản mới nhất>
$dong = ssh -i $KhoaSsh -o BatchMode=yes -o ConnectTimeout=15 $MayAo 'sha256sum "$(ls -1t fashionshop/backup/fashionshop-*.sql.gz | head -n 1)"'
if ($LASTEXITCODE -ne 0 -or -not $dong) { throw 'Khong doc duoc ban sao luu tren may ao (may tat, sai khoa SSH hoac chua co ban nao).' }
$ma, $nguon = "$dong".Trim() -split '\s+', 2
$dich = Join-Path $ThuMuc (Split-Path $nguon -Leaf)

if ((Test-Path $dich) -and (Get-FileHash $dich -Algorithm SHA256).Hash -eq $ma) {
    Write-Output "Da co san ban moi nhat: $dich"
    exit 0
}

scp -q -i $KhoaSsh -o BatchMode=yes "${MayAo}:$nguon" "$dich.tmp"
if ($LASTEXITCODE -ne 0) { throw 'Tai ve bi loi, thu lai sau.' }
if ((Get-FileHash "$dich.tmp" -Algorithm SHA256).Hash -ne $ma) {
    Remove-Item "$dich.tmp"
    throw 'File tai ve khong khop ma SHA-256 voi ban tren may ao.'
}
Move-Item -Force "$dich.tmp" $dich

# Giữ các bản mới nhất, chỉ đụng tới file do script này tải (đúng mẫu tên).
Get-ChildItem $ThuMuc -Filter 'fashionshop-*.sql.gz' | Sort-Object Name -Descending |
    Select-Object -Skip $GiuSoBan | Remove-Item
Write-Output ('Da tai {0} ({1:N0} KB), khop SHA-256.' -f $dich, ((Get-Item $dich).Length / 1KB))
