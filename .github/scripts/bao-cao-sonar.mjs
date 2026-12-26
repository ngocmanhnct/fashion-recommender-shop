// Xuất kết quả SonarQube Cloud của lần phân tích vừa xong ra 1 file JSON và bảng tóm tắt của job.
// Dùng trong job "SonarQube Cloud" (.github/workflows/ci.yml), sau bước quét.
//
//   node .github/scripts/bao-cao-sonar.mjs <file kết quả>
//
// Biến môi trường: SONAR_TOKEN (secret của repo), PULL_REQUEST (số PR, trống thì lấy nhánh main).
// Khóa project đọc từ sonar-project.properties. Chỉ ghi số đo, không ghi token hay nội dung mã.
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";

const API = "https://sonarcloud.io/api";
const METRICS = [
  "ncloc",
  "coverage",
  "line_coverage",
  "branch_coverage",
  "duplicated_lines_density",
  "bugs",
  "vulnerabilities",
  "code_smells",
  "reliability_rating",
  "security_rating",
  "sqale_rating",
  "sqale_index",
  "new_coverage",
  "new_duplicated_lines_density",
];

const outFile = process.argv[2] ?? "sonarqube_report.json";
const properties = readFileSync("sonar-project.properties", "utf8");
const project = /^sonar\.projectKey=(.+)$/m.exec(properties)[1].trim();
const pullRequest = process.env.PULL_REQUEST;
const scope = pullRequest ? { pullRequest } : { branch: "main" };

async function get(path, params) {
  const url = `${API}/${path}?${new URLSearchParams({ ...params, ...scope })}`;
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${process.env.SONAR_TOKEN}` },
  });
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return response.json();
}

const [gate, measures, issues] = await Promise.all([
  get("qualitygates/project_status", { projectKey: project }),
  get("measures/component", {
    component: project,
    metricKeys: METRICS.join(","),
  }),
  get("issues/search", {
    componentKeys: project,
    resolved: "false",
    ps: "500",
    facets: "severities,types",
  }),
]);

const countsOf = (name) =>
  Object.fromEntries(
    (issues.facets.find((facet) => facet.property === name)?.values ?? []).map(
      (value) => [value.val, value.count],
    ),
  );
const report = {
  project,
  ...scope,
  commit: process.env.GITHUB_SHA,
  exportedAt: new Date().toISOString(),
  qualityGate: {
    status: gate.projectStatus.status,
    conditions: gate.projectStatus.conditions,
  },
  measures: Object.fromEntries(
    measures.component.measures.map((measure) => [
      measure.metric,
      measure.value ?? measure.period?.value ?? measure.periods?.[0]?.value,
    ]),
  ),
  openIssues: {
    total: issues.total,
    bySeverity: countsOf("severities"),
    byType: countsOf("types"),
    list: issues.issues.map((issue) => ({
      rule: issue.rule,
      severity: issue.severity,
      type: issue.type,
      file: issue.component.replace(`${project}:`, ""),
      line: issue.line,
      message: issue.message,
    })),
  },
};
const text = JSON.stringify(report, null, 2);
writeFileSync(outFile, `${text}\n`);
console.log(text);

if (process.env.GITHUB_STEP_SUMMARY) {
  const rows = Object.entries(report.measures).map(
    ([metric, value]) => `| ${metric} | ${value} |`,
  );
  appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    [
      `### SonarQube Cloud: cổng chất lượng ${report.qualityGate.status}`,
      "",
      `Issue đang mở: ${report.openIssues.total}`,
      "",
      "| Số đo | Giá trị |",
      "| --- | --- |",
      ...rows,
      "",
    ].join("\n"),
  );
}
