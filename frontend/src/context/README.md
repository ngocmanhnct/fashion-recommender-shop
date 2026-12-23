# context/

React Context: `AuthProvider` (đăng nhập; JWT lưu ở localStorage kèm lúc hết hạn, 24 giờ, NFR-03) và `CartProvider` (giỏ hàng; gộp giỏ của trình duyệt vào giỏ tài khoản ngay sau khi đăng nhập). `WishlistProvider` giữ mã các sản phẩm yêu thích, tải 1 lần cho mọi nút trái tim. `ToastProvider` giữ thông báo "đã làm xong" ở góc phải trên. `ConfirmProvider` giữ hộp hỏi lại dùng chung. Hook đọc Context ở `hooks/useAuth.js`, `hooks/useCart.js`, `hooks/useWishlist.js`, `hooks/useToast.js`, `hooks/useConfirm.js`.
