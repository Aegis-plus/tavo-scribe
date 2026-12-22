# Scribe

![Scribe: buat karakter, persona, dan lorebook Tavo sambil ngobrol](docs/banner.png)

Plugin [Tavo](https://docs.tavoai.dev/) untuk membuat dan mengelola karakter, persona, dan lorebook lewat obrolan dengan asisten AI.

- Menulis draf karakter, persona, dan lorebook dari deskripsi singkat
- Mengubah item yang sudah ada, dengan penanda beda per kata
- Mengubah chat roleplay yang terbuka menjadi lorebook
- Memasang lorebook, persona, dan karakter ke chat yang terbuka

Setiap perubahan muncul dulu sebagai kartu. Library tidak berubah sebelum kartunya disimpan.

## Tampilan

| Membuat | Mengubah | Mengelola |
|---|---|---|
| <img src="docs/screen-buat.png" width="250" alt="Kartu karakter baru"> | <img src="docs/screen-ubah.png" width="250" alt="Perubahan lorebook ditandai per kata"> | <img src="docs/screen-kelola.png" width="250" alt="Kartu untuk memasang persona dan lorebook ke chat"> |

Contoh percakapan di gambar dibuat untuk demo.

## Pasang

1. Unduh file `.tpg` dari halaman **Releases** repo ini.
2. Di Tavo, buka **More → Plugins → Install → Import plugin from file**.
3. Buka chat yang memakai **Advanced Rendering**, lalu ketuk **+ → Buka Scribe**.

Scribe memakai model AI dari chat yang terbuka. Item dan pesan yang dibaca Scribe dikirim ke model itu.

## Merilis versi baru

1. Naikkan `version` di `plugin/manifest.json`, misalnya `1.1.0`.
2. Di file yang sama, ubah kunci `releaseNotes` menjadi `releaseNotes.1_1_0`.
3. Tulis catatan rilis dengan kunci itu di `plugin/locales/en.json` dan `plugin/locales/id.json`, menggantikan yang lama.
4. Push ke `main`.

GitHub Actions menjalankan tes, mengemas `.tpg`, lalu membuat tag dan rilisnya. Push tanpa versi baru hanya dites.

## Pengembangan

| Lokasi | Isi |
|---|---|
| `plugin/entry.js` | Mesin agent: prompt, pembacaan library, penyimpanan |
| `plugin/ui/panel.html` | Tampilan obrolan dan kartu |
| `plugin/locales/` | Teks bahasa Inggris dan Indonesia |
| `docs/`, `scripts/art.js` | Banner, screenshot, dan skrip pembuatnya |
| `tests/` | Tes dengan Tavo dan jawaban AI tiruan |

```bash
npm ci
npx playwright install chromium
npm test
npm run build   # hasilnya di dist/
npm run art     # gambar ulang ikon, cover, banner, dan screenshot
```
