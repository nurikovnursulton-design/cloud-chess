# Cloud Chess

## Ishga tushirish (Docker)
1. `.env` fayl yarating: `JWT_SECRET=uzun-tasodifiy-maxfiy-satr`
2. `docker compose up --build -d`
3. Demo foydalanuvchilar: `docker compose exec app node seed.js`
4. Brauzerda http://localhost:3000

## Docker'siz (Node 20+, PostgreSQL)
    npm install
    export DATABASE_URL=postgres://user:parol@localhost:5432/chess
    export JWT_SECRET=uzun-tasodifiy-maxfiy-satr
    npm run seed
    npm start
(Windows PowerShell: `$env:JWT_SECRET="..."`)

Demo: `ali`, `vali`, `malika`, parol `demo12345`. Ommaviy serverda seed ishlatmang.
Ikki kishilik o'yinni sinash: oddiy va inkognito oynada ikki xil foydalanuvchi bilan kiring.

## Internetga joylash
Render, Railway yoki VPS: Dockerfile ishlatiladi, `DATABASE_URL` va `JWT_SECRET` o'rnating, HTTPS yoqing.
Faol o'yinlar server xotirasida: bitta instansiya ishlating, qayta ishga tushsa ular yo'qoladi.

## Tuzilma
server.js (API, WebSocket, ELO) · db.js (sxema) · seed.js · public/ (app.js interfeys, ai.js, style.css)

## Cheklovlar
Turnirda juftlash avtomatik emas. Masalalar va debyutlar to‘plami kichik (public/data.js). Kunlik topshiriq holati brauzerda saqlanadi.
