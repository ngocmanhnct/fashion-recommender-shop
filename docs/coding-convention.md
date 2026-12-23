---
title: Coding Convention — TypeScript (Express), React & Python (FastAPI)
description: Quy ước code dùng cho toàn bộ dự án, thực thi tự động qua ESLint/Prettier (TypeScript, React) và Ruff (Python) trong pipeline CI
---

# Coding Convention

## 0. Mục đích & phạm vi

Mọi quy tắc dưới đây được **thực thi tự động** trong pipeline GitHub Actions: vi phạm làm CI đỏ. Mục 1 viết lại ngày 23/12/2026 khi backend chuyển từ Spring Boot sang Express; các ghi chú có ngày cũ hơn ở mục 2, 3 giữ nguyên.

---

## 1. TypeScript — Express (Backend, `api/`)

### 1.1 Cấu trúc thư mục

Chia theo module nghiệp vụ, trong mỗi module chia theo tầng:

```
api/src
├── modules/<tên>/
│   ├── <tên>.routes.ts       # khai đường dẫn, quyền, kiểm tra dữ liệu vào
│   ├── <tên>.controller.ts   # đọc request, gọi service, trả response; không chứa nghiệp vụ
│   ├── <tên>.service.ts      # nghiệp vụ, giao dịch (withTransaction)
│   ├── <tên>.repository.ts   # truy vấn Mongoose
│   ├── <tên>.model.ts        # lược đồ, chỉ mục
│   └── <tên>.schemas.ts      # kiểm tra dữ liệu vào bằng Zod
├── core/                     # CSDL, HTTP, xác thực, chữ, giờ, email dùng chung
├── clients/                  # gọi ml-service, VNPay
└── config/env.ts             # đọc và kiểm tra biến môi trường
```

Module nhỏ có thể gộp controller vào routes. Controller không gọi thẳng repository hay model.

### 1.2 Quy ước đặt tên

| Đối tượng | Quy ước | Ví dụ |
| :---- | :---- | :---- |
| File | kebab-case, kèm vai trò | `order-admin.service.ts` |
| Class, interface, type | PascalCase | `ConflictError`, `ProductVariant` |
| Hàm, biến, trường MongoDB | camelCase | `placeOrder`, `idempotencyKey` |
| Hằng số | UPPER_SNAKE_CASE | `MAX_ITEMS` |
| Collection | snake_case số ít như từ điển dữ liệu | `product_variant` (ngoại lệ `orders`) |

### 1.3 Công cụ

- **TypeScript** chế độ `strict`, module ESM: import file trong dự án phải ghi đuôi `.js`. Kiểm tra: `npx tsc --noEmit`.
- **ESLint 10** (flat config, `typescript-eslint`) và **Prettier** cùng cấu hình với frontend (Mục 2.4).
- Hàm, class export có chú thích JSDoc tiếng Việt, 1 dòng là đủ; nói lý do khi cách làm không hiển nhiên.

### 1.4 Test — Vitest + supertest

Test ở `api/tests/`, chia thư mục giống `src/`, gọi API thật qua supertest trên MongoDB tạm (`mongodb-memory-server`, replica set nên giao dịch chạy thật). Mỗi file test 1 CSDL riêng, dữ liệu xóa trước mỗi ca. Cố định thời gian bằng `setNow`, dữ liệu mẫu ở `tests/fixtures.ts`, `tests/shop.ts`.

---

## 2. React (Frontend)

### 2.1 Cấu trúc thư mục

```
src/
├── pages/          # 1 file = 1 trang/route (LoginPage.jsx, CheckoutPage.jsx)
├── components/     # Component dùng lại nhiều nơi (ProductCard, CartItem)
├── hooks/          # Custom hook (useCart, useAuth)
├── services/       # Gọi REST API — mỗi file bọc đúng 1 nhóm endpoint đã định nghĩa ở
│                   # dac-ta-yeu-cau.md Mục 9 (authApi.js → POST /api/auth/login,
│                   # orderApi.js → POST /api/orders...)
└── context/        # React Context (vd AuthContext lưu JWT — hết hạn 24h, NFR-03)
```

Test nằm ở thư mục riêng `frontend/tests/`, chia thư mục con giống `src/` (`tests/services/`, `tests/hooks/`, `tests/context/`, `tests/components/`, `tests/pages/`), xem Mục 2.5. Test E2E (Playwright) ở `frontend/e2e/`, xem Mục 2.6.

### 2.2 Quy ước đặt tên

| Đối tượng | Quy ước | Ví dụ |
| :---- | :---- | :---- |
| Component (file + tên) | PascalCase | `ProductCard.jsx` |
| Custom hook | camelCase, tiền tố `use` | `useCart.js` |
| Hàm, biến thường | camelCase | `handleSubmit` |
| Hằng số | UPPER_SNAKE_CASE | `MAX_CART_ITEMS` |

### 2.3 ESLint

Dùng **ESLint 10**, cấu hình dạng **flat config** (`frontend/eslint.config.js`) — đúng cấu hình Vite tự sinh khi khởi tạo dự án (chọn ESLint thay vì Oxlint mặc định), cộng thêm phần nối với Prettier. Gồm 4 phần:

- `eslint:recommended` — bộ rule lõi, đã gồm `no-unused-vars` mức error.
- `eslint-plugin-react-hooks` — bắt lỗi dùng hook sai.
- `eslint-plugin-react-refresh` — cảnh báo file vừa export component vừa export thứ khác (Vite không hot-reload được file đó, phải tải lại cả trang, mất state đang có).
- `eslint-config-prettier` — tắt các rule định dạng có thể xung đột với Prettier; đặt **cuối cùng** để ghi đè các phần trên.

**Không dùng Airbnb config**: bộ quy tắc Airbnb rất chi tiết nhưng thường cần chỉnh sửa nhiều mới hợp với từng dự án — không đáng chi phí cấu hình/bảo trì thêm cho một người làm trong 15 tuần, trong khi các bộ `recommended` trên đã đủ bắt các lỗi quan trọng (hook dùng sai, biến không dùng, biến chưa khai báo, đoạn code không bao giờ chạy tới...).

```js
// frontend/eslint.config.js
import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import eslintConfigPrettier from 'eslint-config-prettier/flat';
import { defineConfig, globalIgnores } from 'eslint/config';

export default defineConfig([
  globalIgnores(['dist', 'coverage']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
  },
  {
    files: ['tests/**/*.{js,jsx}'],
    rules: { 'react-refresh/only-export-components': 'off' },
  },
  eslintConfigPrettier,
]);
```

*Cập nhật 29/10/2026 (Tuần 9, thêm test frontend):* bỏ qua thư mục `coverage` (báo cáo độ phủ sinh ra khi chạy test) và tắt rule `react-refresh/only-export-components` cho `tests/`: test không chạy qua Vite dev server, file hỗ trợ test (`tests/renderWithContext.jsx`) cần export cả component lẫn hàm.

*Cập nhật 23/09/2026 (Tuần 4, lúc dựng khung React) — khác bản gốc của mục này ở 3 điểm:*

1. **Tạm chưa dùng `eslint-plugin-react`.** Bản ổn định mới nhất (7.37.5, tính tới 09/2026) chỉ khai báo hỗ trợ tới ESLint 9 (`^9.7`) — cài chung với ESLint 10 sẽ lỗi xung đột phụ thuộc (ERESOLVE); chỉ bản thử nghiệm (rc) hỗ trợ ESLint 10. Không ép cài (`--legacy-peer-deps`) hay dùng bản rc — cùng nguyên tắc tránh bản thử nghiệm. Mất ít: một phần lý do trước đây phải cài plugin này là để ESLint hiểu biến dùng trong JSX — ESLint 10 đã tự làm được; rule đáng tiếc nhất là `react/jsx-key` (quên `key` khi render danh sách), nhưng React vẫn tự cảnh báo lỗi này trong Console lúc chạy dev. Thêm lại khi có bản ổn định hỗ trợ ESLint 10 (theo dõi ở `ho-so-du-an.md` Mục 6).
2. **Thêm `eslint-plugin-react-refresh`** (mặc định của Vite) **và `eslint-config-prettier`** (bản gốc chưa nối ESLint với Prettier).
3. **Bỏ dòng `"no-unused-vars": "error"` riêng** (`eslint:recommended` đã bật sẵn ở mức error), và sửa 1 ví dụ sai của bản gốc: `eslint:recommended` **không** bắt so sánh lỏng lẻo `==` — rule `eqeqeq` không nằm trong bộ này.

### 2.4 Prettier

File `frontend/.prettierrc.json`:

```json
{
  "printWidth": 100,
  "tabWidth": 2,
  "singleQuote": true,
  "semi": true,
  "trailingComma": "es5"
}
```

*Vì sao `printWidth: 100` (khác mặc định Prettier là 80):* một chuẩn thống nhất cho mọi ngôn ngữ trong dự án, dễ nhớ hơn 2 con số khác nhau.

### 2.5 Test — Vitest + Testing Library

*Thêm 29/10/2026 (Tuần 9).* Test thành phần chạy bằng **Vitest** (đọc chung `frontend/vite.config.js`, mục `test`) trong môi trường **jsdom** (trình duyệt giả lập trong Node), vẽ component bằng **React Testing Library** và giả lập thao tác người dùng bằng **user-event**. Lệnh (trong `frontend/`):

```powershell
npm test                 # chạy toàn bộ test 1 lần
npm run test:coverage    # chạy kèm đo độ phủ, báo cáo ở frontend/coverage/index.html
npx vitest               # chế độ theo dõi: sửa file là chạy lại test liên quan
```

- Tên file `<tên thứ được kiểm>.test.js(x)`, đặt trong `tests/` theo đúng thư mục con của file nguồn (vd `src/pages/CartPage.jsx` → `tests/pages/CartPage.test.jsx`). Không đặt test cạnh code trong `src/`: SonarQube sẽ thấy file vừa là mã nguồn vừa là test.
- Không bật `globals` của Vitest: mỗi file tự `import { describe, expect, it, vi } from 'vitest'` (ESLint không cần khai thêm biến toàn cục). `tests/setup.js` dọn DOM và `localStorage` sau mỗi test.
- Tìm phần tử theo cách người dùng thấy (`getByRole`, `getByLabelText`, `getByText`), không theo class CSS; tên test là câu tiếng Việt mô tả hành vi (vd `'chưa đăng nhập thì tới /login, nhớ trang đang muốn vào'`).
- Không gọi backend thật. Cách giả lập API, chọn theo thứ cần kiểm:
  - Kiểm tầng `services/` (đường dẫn, tham số, token, xử lý 401): `tests/apiMock.js` thay phần gửi request của `apiClient`, interceptor vẫn chạy thật.
  - Kiểm trang, component, hook: `vi.mock('../../src/services/<tên>Api')` rồi đặt kết quả từng hàm bằng `vi.mocked(fn).mockResolvedValue(...)`.
- Trang và component dùng `useAuth`, `useCart`, router: vẽ bằng `renderWithContext` (`tests/renderWithContext.jsx`) với `authValue(...)`, `cartValue(...)` giả, không cần `AuthProvider`/`CartProvider` thật. Trang bị chuyển tới (`Navigate`, `navigate`) hiện đường dẫn ở phần tử `data-testid="location"`.
- Độ phủ chỉ tính `src/` (trừ `main.jsx`); `lcov.info` ghi đường dẫn từ gốc repo (`frontend/src/...`) để SonarQube khớp file.

### 2.6 Test E2E — Playwright

*Thêm 29/10/2026 (Tuần 9).* Test đầu-cuối chạy trình duyệt Chromium thật trên **cả hệ thống đang chạy** (frontend, backend, MongoDB), không giả lập API như Mục 2.5. Cấu hình ở `frontend/playwright.config.js`, test ở `frontend/e2e/`, 4 luồng chính:

| File | Luồng |
| :---- | :---- |
| `auth.spec.js` | Đăng ký, đăng xuất, đăng nhập lại; sai mật khẩu; chưa đăng nhập bị chuyển tới `/login` |
| `cart.spec.js` | Khách chưa đăng nhập thêm vào giỏ, bấm "Mua hàng", đăng nhập thì giỏ được gộp vào tài khoản |
| `order.spec.js` | Khách thêm vào giỏ, nhập địa chỉ, đặt đơn COD, thấy đơn trong "Đơn hàng của tôi" |
| `admin-order.spec.js` | Admin tìm đơn của khách, chuyển sang trạng thái kế tiếp |

Chạy trên máy (Windows, cmd), ở gốc repo bật cả cụm rồi chạy trong `frontend/`:

```bat
docker compose up -d --build --wait
cd frontend
npx playwright install chromium
set E2E_ADMIN_EMAIL=<ADMIN_EMAIL trong .env>
set E2E_ADMIN_PASSWORD=<ADMIN_PASSWORD trong .env>
npm run test:e2e
```

- Mặc định frontend ở `http://localhost:3000` (Docker), backend ở `http://localhost:8080`; đổi bằng `E2E_BASE_URL`, `E2E_API_URL` (vd `set E2E_BASE_URL=http://localhost:5173` khi chạy `npm run dev`). `npx playwright install chromium` chỉ cần chạy 1 lần (tải trình duyệt).
- Thiếu biến admin thì test admin bị bỏ qua trên máy; trên CI không bỏ qua.
- Mỗi test tự tạo tài khoản khách mới (email `@e2e.test`, mật khẩu ngẫu nhiên) và chuẩn bị dữ liệu qua REST API (`e2e/helpers.js`); chỉ bước đang kiểm tra mới đi qua giao diện. Nhờ vậy test chạy song song, chạy lại nhiều lần trên cùng CSDL vẫn đúng. Mỗi lần chạy đặt vài đơn COD thật nên tồn kho sản phẩm được chọn giảm dần: chạy trên CSDL dev chứ không trên dữ liệu cần giữ.
- Tìm phần tử theo cách người dùng thấy như Mục 2.5; hộp `window.confirm` phải được chấp nhận bằng `page.once('dialog', (d) => d.accept())` (Playwright mặc định bấm Hủy).
- Test đỏ: báo cáo ở `frontend/playwright-report/` (`npx playwright show-report`), ảnh chụp và trace ở `frontend/test-results/` (`npx playwright show-trace <file trace.zip>`). Trên CI, 2 thư mục này là artifact `playwright-report` của job "Docker images".

---

## 3. Python — FastAPI (ml-service)

*Bổ sung 30/09/2026 (Tuần 4, lúc dựng khung `ml-service`) — bản gốc của tài liệu chỉ có Java và React. Mục này viết cùng lúc với code, theo đúng cấu hình đã chạy thật.*

### 3.1 Cấu trúc package

Theo đúng 2 module của component diagram (`dac-ta-yeu-cau.md` Mục 10):

```
ml-service/
├── app/
│   ├── __init__.py          # package gốc — docstring mô tả service
│   ├── main.py              # tạo FastAPI app, khai báo endpoint
│   ├── recommendation/      # Module gợi ý (US-12, US-13) — content-based filtering, chỉ đọc dữ liệu
│   └── segmentation/        # Module phân nhóm (US-19) — RFM + K-Means, đọc + ghi account_segment
└── tests/                   # pytest — các file test_*.py (không cần __init__.py)
```

Mỗi package có `__init__.py` kèm docstring mô tả vai trò: vừa giữ thư mục trong Git, vừa là tài liệu thật.

### 3.2 Quy ước đặt tên (PEP 8)

| Đối tượng | Quy ước | Ví dụ |
| :---- | :---- | :---- |
| Module (file), hàm, biến | snake_case | `test_health.py`, `compute_rfm()`, `top_k` |
| Package | chữ thường, ngắn, hạn chế gạch dưới | `recommendation`, `segmentation` |
| Class | PascalCase | `SegmentResult` |
| Hằng số | UPPER_SNAKE_CASE | `DEFAULT_TOP_K` |

*Vì sao khác TypeScript/JS (camelCase cho hàm, biến):* PEP 8 là chuẩn đặt tên chính thức của Python.

### 3.3 Ruff — kiểm tra lỗi + format

Python trước đây cần 3 công cụ riêng: flake8 (kiểm lỗi), black (format), isort (sắp xếp import). **Ruff** gộp cả 3 thành 1 — vai trò bằng ESLint + Prettier bên TypeScript, React — chạy nhanh hơn nhiều, cấu hình chung trong `pyproject.toml`:

```toml
# ml-service/pyproject.toml
[tool.ruff]
line-length = 100

[tool.ruff.lint]
extend-select = ["I"]
```

- `line-length = 100` — khớp Prettier (Mục 2.4): một chuẩn độ dài dòng cho cả 3 ngôn ngữ.
- `extend-select = ["I"]` — giữ bộ rule mặc định của Ruff và **thêm** rule sắp xếp import (`extend-select` = thêm vào bộ mặc định; `select` = thay hẳn bộ mặc định).
- Format theo mặc định của Ruff (tương thích black: nháy kép, thụt lề 4 space) — khác nháy đơn/thụt 2 space bên React là cố ý, theo chuẩn phổ biến của từng ngôn ngữ.

Lệnh dùng hằng ngày (trong `ml-service/`): `uv run ruff format .` (tự sửa format — như `prettier --write`) và `uv run ruff check .` (kiểm lỗi; thêm `--fix` để tự sửa các lỗi sửa được, vd thứ tự import).

### 3.4 Docstring

Bắt buộc cho mọi package (`__init__.py`), cho hàm endpoint (gắn `@app.get`, `@app.post`...) và hàm public của 2 module ML — là "hợp đồng" người đọc/hội đồng hiểu được mà không cần đọc hết code. Không bắt buộc cho hàm test và hàm nội bộ ngắn đã tự mô tả qua tên.

### 3.5 Quản lý thư viện — uv

- Thư viện khai báo trong `pyproject.toml`, khóa đủ phiên bản (kể cả thư viện gián tiếp) trong `uv.lock` — **commit cả hai**, giống `package.json` + `package-lock.json` bên frontend.
- Phiên bản Python chốt **3.13** trong `.python-version` — uv tự tải nếu máy chưa có; image Docker dùng đúng bản này.
- Thư viện chỉ dùng lúc phát triển (pytest, ruff, httpx2) nằm trong `[dependency-groups]` → `dev` — không đưa vào image chạy thật.
- Thêm thư viện bằng `uv add <tên>` (thư viện dev: `uv add --dev <tên>`), chạy lệnh bằng `uv run <lệnh>`, dựng lại môi trường sau khi clone bằng `uv sync`. **Không** dùng `pip install` trực tiếp hay `requirements.txt` — sẽ lệch khỏi `uv.lock`.

*Vì sao uv thay pip + venv:* tài liệu chính thức FastAPI hướng dẫn cài bằng uv trước; khóa phiên bản bằng lockfile; tự quản lý phiên bản Python (local và Docker khớp nhau); `uv run` không cần activate venv — tránh lỗi "running scripts is disabled" khi activate trên Windows PowerShell 5.1. Đã cân nhắc pip + venv + `requirements.txt`: dùng được, nhưng 3 việc đầu phải tự lo bằng tay.

### 3.6 Test — pytest

```toml
# ml-service/pyproject.toml
[tool.pytest.ini_options]
pythonpath = ["."]
testpaths = ["tests"]
```

- `pythonpath = ["."]` **bắt buộc**: dự án không đóng gói thành thư viện nên pytest không tự thấy package `app` — thiếu dòng này, `from app.main import app` báo `ModuleNotFoundError`.
- Test endpoint dùng `fastapi.testclient.TestClient` (gọi thẳng vào app ngay trong tiến trình test, không cần bật server). `TestClient` của Starlette đã chuyển sang thư viện **`httpx2`** (`httpx` gốc không còn bản phát hành mới từ 2024) — `httpx2` nằm trong nhóm dev; thiếu nó pytest in cảnh báo deprecated.
- Tên file `test_*.py`, tên hàm `test_...` mô tả đúng hành vi được kiểm (vd `test_health_returns_up`).

---

## 4. Thực thi trong CI/CD

*(Mục này trước là Mục 3, đổi thành Mục 4 ngày 30/09/2026 khi thêm phần Python — các tham chiếu "Mục 3" trong nhật ký 23/09/2026 của `ho-so-du-an.md` là trỏ tới mục này.)*

Các công cụ trên chạy trong pipeline GitHub Actions (`.github/workflows/ci.yml`, dựng ở Bước 6 Tuần 4) trên mỗi Pull Request vào `main`, mỗi lệnh chạy trong đúng thư mục service của nó (`api/`, `frontend/`, `ml-service/`):

| Bước | Lệnh | Chặn merge nếu |
| :---- | :---- | :---- |
| Backend — kiểm tra format, quy tắc, kiểu | `npx prettier --check .`, `npx eslint .`, `npm run typecheck` | Sai format, có lỗi ESLint hoặc lỗi kiểu |
| Backend — test, build | `npm run test:coverage`, `npm run build` | Test hỏng hoặc không biên dịch được |
| React — kiểm tra format | `npx prettier --check .` | Có file chưa format đúng |
| React — kiểm tra quy tắc | `npx eslint .` | Có lỗi ESLint |
| React — test | `npm run test:coverage` (Vitest, Mục 2.5) | Test hỏng |
| Cả hệ thống — test E2E | Job "Docker images": `docker compose build`, `docker compose up -d --wait`, rồi `npx playwright test` trong `frontend/` (Mục 2.6) | Image không build được, cụm không lên healthy, hoặc test E2E hỏng |
| Python — kiểm tra format | `uv run ruff format --check .` | Có file chưa format đúng |
| Python — kiểm tra quy tắc | `uv run ruff check .` | Có lỗi Ruff |
| Cả repo — phân tích tĩnh | SonarQube Cloud (cấu hình ở `sonar-project.properties`, Bước 7) | Lần quét bị lỗi (sai cấu hình, token hết hạn). Cổng chất lượng chưa chặn, xem đoạn dưới bảng |
| Cả repo — quét secret | `gitleaks git .` trên toàn bộ lịch sử Git (Bước 7) | Có token hoặc khóa mà bộ quy tắc mặc định của gitleaks nhận ra, trong bất kỳ commit nào (không bắt được mật khẩu người tự đặt, không quét .docx và ảnh) |

Test backend tự bật MongoDB tạm; test ml-service trên CI dùng 1 container MongoDB chạy bằng `docker run` (service container của GitHub không truyền được `--replSet`). Frontend còn chạy `npm run build`.

SonarQube Cloud (trước gọi là SonarCloud) dùng gói Free, nên cổng chất lượng là "Sonar way" cố định, trong đó có điều kiện coverage của code mới từ 80%. Coverage đến Tuần 11 mới đo, nên tới lúc đó cổng chỉ để báo cáo, không chặn merge. Trước khi merge, tự xem kết quả Sonar trên PR và chỉ merge khi: 0 bug mới, 0 lỗ hổng mới, mọi issue bảo mật mới đã được xử lý (sửa, hoặc đánh dấu False positive/Accept trên SonarQube Cloud kèm lý do), trùng lặp trên code mới không quá 3%. Coverage báo đỏ là chuyện đã biết cho tới Tuần 11.

Bước **test** chạy thêm `uv run pytest` cho `ml-service` — Python không có bước biên dịch, nên cài đúng thư viện theo `uv.lock` rồi chạy test qua được cũng chính là bằng chứng app khởi động được.

Khuyến nghị thêm (tùy chọn, không bắt buộc Tuần 4): cài **Husky + lint-staged** để tự chạy `prettier --write`/`ruff format` ngay lúc `git commit`, tránh việc CI đỏ chỉ vì quên format — chi phí cài đặt thấp (1 lần), lợi ích giữ pipeline xanh liên tục (đúng mục tiêu đã ghi ở `ke-hoach-15-tuan.md` Tuần 6: *"Giữ pipeline CI xanh liên tục"*).
