# ORBIT CSV input format

Use UTF-8 CSV with this exact header. An empty ready-to-fill file is supplied as `orbit-import-template.csv`.

```csv
source,job_id,company,title,category,work_mode,remote_eligibility,location,country,salary,visa_support,resume,apply_url,posted_date,deadline,notes
```

| Column | Format |
| --- | --- |
| source | Stable employer or job-board name. Defaults to `import`. |
| job_id | Stable requisition ID. Strongly recommended when URLs can change. |
| company | Required company name. |
| title | Required job title. |
| category | Required: `ADAS`, `Full Stack`, or `ML`. |
| work_mode | `Remote`, `Hybrid`, `Onsite`, or `Unknown`. Defaults to Unknown. |
| remote_eligibility | Exact residency restrictions, e.g. `India only` or `Worldwide`. Do not assume worldwide. |
| location | City / region or Remote. |
| country | Required for non-remote jobs. Use country names; quote comma-separated lists. |
| salary | Free text including currency and period; leave empty if unknown. |
| visa_support | `Confirmed`, `Conditional`, `Unknown`, or `No`. Confirmed needs explicit role-specific evidence. |
| resume | Resume version label; defaults to category. |
| apply_url | Required direct HTTP(S) job URL. A careers homepage cannot identify separate jobs reliably. |
| posted_date | `YYYY-MM-DD`, or empty if unknown. |
| deadline | `YYYY-MM-DD`, or empty if unknown. |
| notes | Requirements, evidence and relevant details. |

Optional extra columns `evidence_url` and `verification` are also accepted. Unknown extra columns are ignored. CSV imports do not set or overwrite application status, private notes or cover letters; restore an ORBIT JSON backup to transfer those fields.

Illustrative rows only — these are not live openings and are not preloaded:

```csv
source,job_id,company,title,category,work_mode,remote_eligibility,location,country,salary,visa_support,resume,apply_url,posted_date,deadline,notes
Example Employer,IN-101,Example India,Graduate Developer,Full Stack,Onsite,,Chennai,India,,Unknown,Full Stack,https://example.com/jobs/in-101,,,"Example only; replace with a real listing"
Example Employer,RE-201,Example Remote,ML Engineer,ML,Remote,India residents only,Remote,India,,Unknown,ML,https://example.com/jobs/re-201,,,"Example only; check residency restrictions"
Example Employer,DE-301,Example Germany,ADAS Engineer,ADAS,Hybrid,,Berlin,Germany,,Unknown,ADAS,https://example.com/jobs/de-301,,,"Example only; sponsorship not confirmed"
```

Quote any field containing commas, line breaks or quotes. Escape a quote by doubling it: `"Experience with ""C++"""`. Excel and spreadsheet CSV exports handle this for you. Import at most 5,000 jobs per file. Preview reports invalid rows, added/updated jobs, previously handled jobs and possible duplicates. Only valid rows are committed when you click Import valid rows.

Keep `source`, `company` and `job_id` consistent between scrapes. ORBIT matches canonical job URLs or that requisition identity; tracking parameters do not make a new job. Previously applied, rejected or dismissed jobs keep their status and stay out of Discover. If all identifiers change, similar company/title/location/country matches get a review flag rather than an automatic merge.

You can give a collector this instruction:

> Return UTF-8 CSV using the exact ORBIT header above. Include only real individual job listings and direct application URLs. Keep stable source and requisition IDs. Use the allowed category, work_mode and visa_support values. Do not invent dates, sponsorship, salary or remote eligibility. Leave unknown dates and salary empty; use Unknown for unconfirmed visa support. Quote fields correctly. Do not include Markdown or explanatory text in the CSV file.
