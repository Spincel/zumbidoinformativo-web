# Zumbido Informativo · Portal Web (`zumbidoinformativo.online`)

Portal de noticias estático generado automáticamente con las notas aprobadas y publicadas desde `bootfpub` / Telegram.

## Cómo publicarlo en Vercel con tu dominio `zumbidoinformativo.online`

1. Crea un repositorio vacío en GitHub llamado **`zumbidoinformativo-web`** (en `https://github.com/new`).
2. Sube este proyecto por primera vez:
   ```bash
   git push -u origin main
   ```
3. Entra a **[vercel.com](https://vercel.com)** → **Add New Project** → importa `Spincel/zumbidoinformativo-web`.
   - Vercel detectará `vercel.json` y ejecutará `node scripts/build.mjs` automáticamente en cada `git push`.
4. En **Vercel → Project Settings → Domains**, agrega **`zumbidoinformativo.online`** y **`www.zumbidoinformativo.online`**.
5. En **Hostinger** (en la pantalla de tu captura dale **Omitir**, luego ve a **Dominios → zumbidoinformativo.online → DNS / Nameservers**):
   - Agrega los registros DNS que te muestre Vercel (normalmente registro `A` `@` → `76.76.21.21` y `CNAME` `www` → `cname.vercel-dns.com`).

A partir de ahí, cada publicación nueva (o la sincronización automática cada 30 minutos) hará `git push` a este repositorio y Vercel actualizará `https://zumbidoinformativo.online` en segundos.
