# Báo cáo chất lượng mã nguồn (quality_reports)

Chạy lại ngày 27/12/2026 trên nhánh `main` tại commit `5db77d6` (merge PR #247; các bản trước chạy 06/11, 11/12 và 17/12/2026). Các bước giống job CI trong `.github/workflows/ci.yml`; CI chạy lại toàn bộ trên mỗi PR, nên các file ở đây là ảnh chụp một lần, không tự cập nhật.

## Tóm tắt

| Hạng mục | Công cụ | Kết quả | File |
|---|---|---|---|
| Quy ước code | văn bản | 3 ngôn ngữ (Java, React, Python) | `CODING_CONVENTION.MD` |
| Linter backend | Checkstyle 14.5.0 (Google Style, mức warning chặn build) | 0 lỗi trên 240 file | `checkstyle_report.xml` |
| Định dạng backend | Spotless (google-java-format) | Đạt | lệnh ở dưới |
| Linter frontend | ESLint 10 | 0 lỗi, 0 cảnh báo trên 213 file | `eslint_report.json` |
| Định dạng frontend | Prettier | Đạt, mọi file đúng định dạng | `prettier_report.txt` |
| Linter ml-service | Ruff | 0 lỗi | `ruff_report.json` |
| Định dạng ml-service | Ruff format | Đạt, 57 file | `ruff_format_report.txt` |
| Quét secret | gitleaks 8.30.1, toàn bộ lịch sử `main` | 0 secret bị lộ (222 commit được quét, không tính commit merge) | `gitleaks_report.json`, `gitleaks_log.txt` |
| Độ phủ backend | JaCoCo, 241 test JUnit | 93,4% dòng (4.106/4.394), 84,4% nhánh | `coverage_backend_jacoco.csv` |
| Độ phủ ml-service | pytest-cov, 244 test | 98,0% dòng (3.998/4.079), 92,7% nhánh | `coverage_ml_service.xml` |
| Độ phủ frontend | Vitest (v8), 435 test | 87,2% dòng (2.063/2.365), 83,0% nhánh | `coverage_frontend_summary.json` |
| Phân tích tĩnh cả 3 dịch vụ | SonarQube Cloud, cổng "Sonar way" | Cổng đạt; 0 bug, 0 lỗ hổng, 0 code smell; độ phủ 91,3%; trùng lặp 0,2%; 32.056 dòng mã | `sonarqube_report.json` |

Ngưỡng của Khoa: linter 0 lỗi, gitleaks 0 secret, độ phủ từ 70%. Cả ba service đều đạt. SonarQube Cloud phân tích mỗi PR vào `main` và mỗi commit trên `main`. Từ 27/12/2026 cổng không đạt thì PR không merge được (check bắt buộc của `main`). `sonarqube_report.json` do CI tự xuất qua Web API của SonarQube sau lần phân tích commit `5db77d6` (artifact `sonarqube-report` của lần chạy CI 51995628694, script `.github/scripts/bao-cao-sonar.mjs`), không chỉnh tay.

## Cách chạy lại

```bash
# Backend (trong backend/), không cần MySQL
sh ./mvnw -B spotless:check checkstyle:check        # Windows: .\mvnw.cmd ...
# Độ phủ backend cần MySQL đang chạy: sh ./mvnw -B verify  ->  target/site/jacoco/jacoco.csv

# Frontend (trong frontend/)
npx eslint . --format json --output-file eslint_report.json
npx prettier --check .
npx vitest run --coverage --coverage.reporter=json-summary   # coverage/coverage-summary.json

# ml-service (trong ml-service/), cần MySQL và biến MYSQL_ROOT_PASSWORD
uv run ruff check . --output-format json
uv run ruff format --check .
ML_TEST_REQUIRE_DB=1 uv run pytest                    # coverage.xml

# gitleaks (ở gốc repo, cần lịch sử Git đầy đủ, không shallow)
docker run --rm --network none -v "$PWD:/repo:ro" -v "$PWD/out:/out" \
  zricethezav/gitleaks:v8.30.1 git /repo --log-opts="origin/main" --redact \
  --report-format json --report-path /out/gitleaks_report.json
```

Đường dẫn tuyệt đối của máy chạy đã được bỏ khỏi các file báo cáo, chỉ còn đường dẫn tính từ gốc repo.
