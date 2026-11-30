const http = require("http");
const { Pool } = require("pg");

// Подключаемся к PostgreSQL
const pool = new Pool();

// Создаём таблицу товаров
async function initDatabase() {
    await pool.query(`
        CREATE TABLE IF NOT EXISTS products (
            id SERIAL PRIMARY KEY,
            name TEXT NOT NULL,
            price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
            description TEXT NOT NULL
        )
    `);

    console.log("База данных готова");
}

// Создаём сервер
const server = http.createServer(async (req, res) => {

    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    res.setHeader("Content-Type", "application/json; charset=utf-8");

    // Обработка предварительного запроса
    if (req.method === "OPTIONS") {
        res.writeHead(204);
        res.end();
        return;
    }

    try {

        // Получаем список товаров
        if (req.url === "/api/products" && req.method === "GET") {

            const result = await pool.query(
                "SELECT * FROM products ORDER BY id"
            );

            res.writeHead(200);
            res.end(JSON.stringify(result.rows));

        // Добавляем новый товар
        } else if (req.url === "/api/products" && req.method === "POST") {

            let body = "";

            for await (const chunk of req) {
                body += chunk;
            }

            let product;

            try {
                product = JSON.parse(body);
            } catch {
                res.writeHead(400);
                res.end(JSON.stringify({ error: "Неверный JSON" }));
                return;
            }

            const { name, price, description } = product || {};

            if (
                typeof name !== "string" || !name.trim() ||
                typeof description !== "string" || !description.trim() ||
                typeof price !== "number" ||
                !Number.isFinite(price) ||
                price < 0
            ) {
                res.writeHead(400);
                res.end(JSON.stringify({ error: "Неверные данные товара" }));
                return;
            }

            const result = await pool.query(
                `INSERT INTO products (name, price, description)
                 VALUES ($1, $2, $3)
                 RETURNING *`,
                [name, price, description]
            );

            res.writeHead(201);
            res.end(JSON.stringify(result.rows[0]));

        } else {
            res.writeHead(404);
            res.end(JSON.stringify({ error: "Not Found" }));
        }

    } catch (error) {
        console.error(error);

        res.writeHead(500);
        res.end(JSON.stringify({
            error: "Ошибка сервера"
        }));
    }
});

// Запускаем сервер после подготовки базы
initDatabase()
    .then(() => {
        server.listen(3000, () => {
            console.log("Сервер запущен: http://localhost:3000");
        });
    })
    .catch(console.error);