# Lịch sử dự án (project_history)

Xuất lại ngày 27/12/2026 (sau khi merge PR #247; các bản trước xuất 06/11, 11/12 và 17/12/2026) từ GitHub REST API của repo `ngocmanhnct/fashion-recommender-shop`.

| File | Nội dung | Số dòng |
|---|---|---|
| `pr_history.json` | Mọi pull request: số, tiêu đề, trạng thái, người tạo, nhánh, lúc tạo, lúc merge, lúc đóng | 174 PR: 155 đã merge, 14 đóng không merge (#1 của sinh viên, còn lại là PR Dependabot được thay bằng bản mới hơn hoặc không hợp: #116, #148, #156–#159, #173, #174, #191, #193, #194, #196, #200), 5 PR Dependabot đang mở lúc xuất (#223–#227) |
| `cicd_runs.json` | Mọi lần chạy GitHub Actions: workflow, sự kiện, nhánh, commit, kết quả | 460 lần: 392 lần workflow CI (338 thành công, 28 thất bại, 26 bị hủy), 2 lần đo staging, 66 lần Dependabot. 12 lần CI thất bại từ 16/12 đến 21/12 chỉ do job Deploy staging không SSH được vì máy ảo tắt (các job kiểm tra đều xanh) |
| `bug_tracker.json` | Mọi issue có nhãn `bug`, kèm nội dung theo mẫu báo lỗi (mức độ, thành phần, cách tái hiện, nguyên nhân) | 71 issue, đã đóng 71, không còn issue lỗi nào mở |

GitHub chỉ còn giữ các lần chạy từ 11/10/2026; các lần chạy CI sớm hơn (Tuần 4) không còn trên GitHub nên không có trong file.

## Pipeline CI/CD

Workflow `.github/workflows/ci.yml` chạy trên mỗi PR vào `main` và mỗi commit lên `main`, gồm 7 job (sơ đồ ở `SRS_SDD.MD` Mục 5.7):

| # | Job | Việc làm |
|---|---|---|
| 1 | Backend | Spotless, build, test JUnit trên MySQL 8.4 tạm, Checkstyle, JaCoCo |
| 2 | Frontend | Prettier, ESLint, Vitest kèm độ phủ, build |
| 3 | ML service | Ruff, pytest kèm độ phủ trên MySQL 8.4 tạm |
| 4 | Docker images | Build 3 image, chạy cả cụm bằng Docker Compose, test E2E Playwright |
| 5 | SonarQube Cloud | Phân tích tĩnh, nhận 3 báo cáo độ phủ (chờ job 1–3), chờ cổng chất lượng và chặn merge nếu không đạt (từ 27/12), xuất `sonarqube_report.json` |
| 6 | gitleaks | Quét secret trên toàn bộ lịch sử Git |
| 7 | Deploy staging | Chỉ với commit trên `main`, chờ job 1–4 và 6 xanh: build và đẩy image lên GHCR (gắn mã commit), SSH vào máy ảo Azure, `docker compose pull`, `up -d`, chờ health trả UP |

Workflow `rollback.yml` chạy tay để đưa staging về image của một commit cũ. Workflow `do-staging.yml` chạy tay để đo tải staging qua internet và ghi trạng thái máy ảo. Mọi thay đổi vào `main` đi qua PR và phải xanh các job bắt buộc.

Số lần deploy staging thành công từ 22/10 đến 27/12/2026: 105 (50 đến 06/11, 40 từ 06/11 đến 11/12, 4 từ 11/12 đến 15/12, 11 từ 21/12 đến 27/12; từ 16/12 đến 21/12 máy ảo tắt nên job deploy báo lỗi kết nối) (đếm job Deploy staging có kết quả success; chi tiết theo tuần ở `PROGRESS_LOG.MD`).

## Lỗi theo mức độ

Mức độ lấy từ trường "Mức độ" của mẫu báo lỗi. Một số issue mở trước khi có mẫu, hoặc mở bằng API không theo mẫu, nên ghi theo lời (Cao, Trung bình, Thấp); bảng gộp các cách ghi gần nghĩa.

| Mức độ | Số issue |
|---|---:|
| Critical | 1 (#94, đã sửa, có test hồi quy) |
| Major hoặc Cao | 23 |
| Trung bình | 3 |
| Minor hoặc Thấp | 40 (gồm #205, issue không có trường mức độ, chỉ sai câu chữ lý do gợi ý) |
| Không ghi mức độ | 1 (#219) |
| Trivial | 3 |
| **Tổng** | **71** |

Mỗi PR sửa lỗi ghi `Fixes #<số>` để issue tự đóng khi merge; vài PR thiếu dòng này nên issue được đóng tay (ghi trong `AI_LOG.MD`).

## Cách xuất lại

```bash
R=repos/ngocmanhnct/fashion-recommender-shop
gh api --paginate "$R/pulls?state=all&per_page=100" > pr_history.json
gh api --paginate "$R/issues?state=all&labels=bug&per_page=100" > bug_tracker.json
gh api "$R/actions/runs?per_page=100&page=1"   # lặp page=2, 3... đến hết total_count
```

Các file ở đây chỉ giữ các trường cần cho báo cáo (lệnh `jq` lọc trường).
