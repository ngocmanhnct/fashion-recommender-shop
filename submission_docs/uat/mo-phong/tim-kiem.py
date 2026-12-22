"""Tìm 154 từ khóa thông dụng, đếm từ khóa ra đúng loại hàng.

Đúng loại: có kết quả và ít nhất nửa số sản phẩm ở trang đầu thuộc danh mục mong đợi (do sinh viên và
Claude quy định trước, theo cách gọi thông thường). Bộ 1 và 2 dùng để soạn bảng từ đồng nghĩa; bộ 3 viết
sau, chưa dùng khi soạn, nên là số đáng tin nhất. Chạy: python tim-kiem.py [địa chỉ backend]
"""
import json
import sys
import urllib.parse
import urllib.request

API = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8080") + "/api/products"
BO = {
"bo-1": [('giày thể thao nam','Giày thể thao nam'),('giay the thao nu','Giày thể thao nữ'),('giày chạy bộ','Giày thể thao'),('giày sneaker trắng','Giày thể thao'),('giày cao gót','Giày cao gót'),('giày công sở nam','Giày tây|Giày lười nam'),('giày boot nữ','Giày boots nữ'),('giày bốt nữ','Giày boots nữ'),('giày búp bê','Giày búp bê'),('guốc','Giày cao gót|Giày đế xuồng'),('dép lê nam','Dép nam'),('dép đi biển','Dép'),('sandal nữ','Sandal nữ'),('xăng đan nữ','Sandal nữ'),
('áo khoác nữ','Áo khoác nữ'),('áo thun trắng nam','Áo thun nam'),('áo phông nam','Áo thun nam'),('sơ mi trắng','Áo sơ mi'),('áo sơ mi nam','Áo sơ mi nam'),('áo hoodie','Áo'),('áo nỉ nam','Áo len, áo nỉ nam'),('áo len cổ lọ','Áo len'),('áo gió nam','Áo khoác nam'),('áo da nam','Áo khoác nam'),('quần jean nam','Quần dài nam'),('quần bò nữ','Quần dài nữ'),('quần tây nam','Quần dài nam'),('quần kaki nam','Quần'),('quần đùi nam','Quần short nam'),('quần short nữ','Quần short nữ'),('váy hoa','Váy|Chân váy'),('đầm dự tiệc','Váy đầm'),('đầm nữ','Váy đầm'),('chân váy xòe','Chân váy'),('đồ bơi nữ','Đồ bơi nữ'),('bikini','Đồ bơi nữ'),('đồ ngủ nữ','Đồ ngủ nữ'),('pyjama nam','Đồ ngủ nam'),('đồ lót nam','Đồ lót nam'),
('balo laptop','Balo'),('balo đi học','Balo'),('ba lô','Balo'),('túi xách nữ','Túi xách nữ'),('túi tote','Túi tote'),('túi đeo chéo nam','Túi đeo chéo nam'),('ví nam','Ví nam'),('ví da nam','Ví nam'),('bóp nam','Ví nam'),('ví nữ','Ví nữ'),('thắt lưng nam','Thắt lưng nam'),('dây nịt nam','Thắt lưng nam'),('mũ nam','Nón nam'),('mũ lưỡi trai','Nón'),('nón nữ','Nón nữ'),('mũ len','Nón'),('kính râm','Kính mát'),('kính mát nam','Kính mát'),('khăn choàng','Khăn'),('khăn len','Khăn'),('găng tay','Găng tay'),('vớ nam','Vớ nam'),('tất nữ','Vớ nữ'),('kẹp tóc','Phụ kiện tóc'),('băng đô','Phụ kiện tóc')],
"bo-2": [('giày tây đen','Giày tây'),('giày lười nam','Giày lười nam'),('giày đen nữ','Giày|Sandal|Dép'),('giày đế xuồng','Giày đế xuồng'),('giày bệt nữ','Giày búp bê|Giày lười nữ'),('giày mọi nam','Giày lười nam'),('giày đá bóng','Giày thể thao'),('giày vải nam','Giày thể thao nam'),('dép quai hậu','Sandal'),('dép kẹp nữ','Dép nữ|Sandal nữ'),('áo khoác jean nam','Áo khoác nam'),('áo khoác dạ nữ','Áo khoác nữ'),('áo thun polo nam','Áo thun nam'),('áo cổ tròn nam','Áo'),('áo thun tay dài nữ','Áo thun nữ'),('áo sơ mi trắng nữ','Áo sơ mi nữ'),('áo sơ mi kẻ','Áo sơ mi'),('áo hai dây','Áo thun nữ|Áo sơ mi nữ'),('áo cardigan nữ','Áo len'),('áo măng tô','Áo khoác'),('quần dài đen nam','Quần dài nam'),('quần jogger nam','Quần dài nam'),('quần legging nữ','Quần dài nữ'),('quần ống rộng nữ','Quần dài nữ'),('quần thể thao nam','Quần'),('váy đen','Váy|Chân váy'),('váy ngắn','Váy|Chân váy|Quần'),('váy maxi','Váy|Chân váy'),('đầm đỏ','Váy đầm'),('quần lót nam','Đồ lót nam'),('áo ngực','Đồ lót nữ'),('áo tắm','Đồ bơi nữ'),('balo nữ','Balo'),('balo đen','Balo'),('túi đeo vai nữ','Túi'),('túi đeo hông','Túi đeo chéo'),('túi du lịch','Túi đựng đồ du lịch|Phụ kiện du lịch'),('ví cầm tay nữ','Ví nữ'),('ví đựng thẻ','Ví'),('nón kết nam','Nón nam'),('mũ rộng vành','Nón'),('mũ bucket','Nón'),('khăn nữ','Khăn'),('kính nữ','Kính mát|Gọng'),('gọng kính','Gọng kính'),('găng tay da','Găng tay'),('vớ cổ ngắn','Vớ'),('tất chân nam','Vớ nam'),('ao khoac den nam','Áo khoác nam'),('quan jean nu','Quần dài nữ|Quần short nữ')],
"bo-3": [('giày cổ cao nam','Giày'),('giày da nam','Giày'),('giày nữ đế cao','Giày cao gót nữ|Giày đế xuồng nữ|Giày boots nữ|Giày thể thao nữ'),('giày trắng nữ','Giày'),('sandal đen nữ','Sandal nữ'),('dép nam','Dép nam'),('áo khoác bò nữ','Áo khoác nữ'),('áo khoác có mũ','Áo khoác'),('áo len đỏ','Áo len'),('áo đen nam','Áo'),('áo sơ mi tay ngắn nam','Áo sơ mi nam'),('áo sơ mi vải lanh','Áo sơ mi'),('áo thể thao nữ','Áo|Đồ lót nữ'),('áo trễ vai','Áo|Váy'),('áo croptop','Áo thun nữ'),('quần đen nữ','Quần'),('quần jean đen','Quần'),('quần baggy','Quần dài'),('quần ngủ','Đồ ngủ'),('chân váy chữ a','Chân váy'),('chân váy jean','Chân váy'),('đầm maxi hoa','Váy đầm'),('váy trắng','Váy|Chân váy'),('đồ bơi nam','Đồ bơi nam'),('quần bơi','Đồ bơi'),('balo du lịch','Balo|Túi đựng'),('túi da nữ','Túi'),('túi đen nữ','Túi'),('túi vải','Túi'),('túi đựng laptop','Balo|Túi'),('ví dài nữ','Ví nữ'),('thắt lưng da nam','Thắt lưng nam'),('nón đen','Nón'),('mũ phớt','Nón'),('kính mát nữ','Kính mát'),('khăn quàng cổ nữ','Khăn'),('vớ cao cổ','Vớ'),('tất trắng','Vớ'),('gang tay nu','Găng tay'),('dây buộc tóc','Phụ kiện tóc')],
}

for ten, tu_khoa in BO.items():
    dung = 0
    for tu, danh_muc in tu_khoa:
        q = urllib.parse.urlencode({"size": 20, "keyword": tu})
        kq = json.load(urllib.request.urlopen(f"{API}?{q}"))
        loai = [p["categoryName"] for p in kq["content"]]
        hop = sum(any(x.startswith(d) for d in danh_muc.split("|")) for x in loai)
        ok = bool(loai) and hop >= len(loai) / 2
        dung += ok
        if not ok:
            print("chưa đúng:", tu, "|", kq["totalElements"], "kết quả |", f"{hop}/{len(loai)} đúng loại")
    print(ten, f"{dung}/{len(tu_khoa)}")
