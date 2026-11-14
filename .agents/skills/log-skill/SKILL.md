---
name: log-skill
description: Berikan log yang sudah dikerjakan
license: MIT
compatibility: opencode
metadata:
  audience: maintainers
  workflow: github
---

## What I do

- Tambahkan log yang sudah dikerjakan di file progress.txt

## When to use me

- Setelah selesai membuat file, refactor, menjalankan task, atau memperbaiki bug
- Setiap kali ada perubahan kode

## How I do it

1. Read `progress.txt` untuk melihat log terakhir
2. Append entry baru di bagian bawah file
3. Group berdasarkan tanggal, gunakan bullet points
4. Format: aksi (`Modified`, `Created`, `Fixed`, `Deleted`) + nama file + deskripsi

## Log Format

```

## 2026-05-07

### Kategori Task
- Modified 'nama folder/nama file + extensi nya (tsx/ts)`
- Created 'nama folder/nama file + extensi nya (tsx/ts)`
- Fixed bug 'nama folder/nama file + extensi nya (tsx/ts)`
- Deleted 'nama folder/nama file + extensi nya (tsx/ts)`

**PENTING:** selalu append, jangan overwrite file yang sudah ada
