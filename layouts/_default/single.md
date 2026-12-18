---
title: "{{ .Title }}"
date: {{ .Date.Format "2006-01-02" }}
{{ with .Params.updated }}updated: {{ . }}{{ end }}
summary: "{{ .RawSummary }}"
url: {{ .Permalink }}
---

{{ .RawContent }}
