# LabLens Bio — Claude-hosted preview

A single-page version of LabLens Bio for trying ideas quickly before they go into the main app.
It runs only inside Claude (as a hosted page): answers use the `sample` capability, and saved
history uses the page's private per-person storage (`db` + `user`). It does not search PubMed,
ClinicalTrials.gov or the FDA live; the main app does.

- `template.html` — the page source, with `__I18N__` where the translations go
- `dict.json` — English / Hindi / Bengali text used by the page
- `index.html` — the built page (template + translations) that is published

Rebuild after editing:

```bash
python3 -c "import json;s=open('template.html').read();d=json.load(open('dict.json'));open('index.html','w').write(s.replace('__I18N__',json.dumps(d,ensure_ascii=False).replace('<','\\\\u003c')))"
```
