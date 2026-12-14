# Fork değişiklikleri

Upstream koduna yapılan her değişiklik için bir satır: dosya, ne, neden. Fork'a özel yeni dosyalar da burada.

Kurallar:

- Her özellik kendi `feature/<ad>` dalında. `main`, `upstream/main`'i izler.
- Upstream dosyalarında değişen satırlarda `// FORK:` işareti var. Bu, deponun "yorum yok"
  varsayılanının yerine geçen bir geliştirici kararı. Arama: `rg "FORK:"`.
- Yeni fork kodu mümkünse yeni dosyalarda (`*.fork.ts`, `*.fork.tsx`).
- Yeni davranışın bir ayarı var; varsayılanı upstream davranışı.

## Upstream'i birleştirme

```bash
git fetch upstream
git switch -c merge/upstream-$(date +%Y%m%d) main
git merge upstream/main
rg -n "FORK:" src packages scripts
```

Çakışmaları `// FORK:` işaretlerine göre çöz, ilgili testleri çalıştır, sonra `main`'e birleştir.

## Değişiklikler

| Dosya | Ne | Neden |
| --- | --- | --- |
| `docs/fork/ARCHITECTURE.md` | Yeni: fork için tek sayfalık harita | Yön bulma |
| `docs/fork/CHANGES.md` | Yeni: bu liste | Upstream birleştirmelerini kolay tutmak |
| `.gitattributes` | `docs/fork/CHANGES.md merge=union` | Dallar bu listeye satır ekleyince birleştirme çakışmasın |
