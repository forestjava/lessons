
const productsContainer = document.getElementById("products");
const productForm = document.getElementById("new-product");
// Запросы идут на тот же домен: общий прокси направляет /api на бэкенд.
const API_URL = "/api/products";

// Получаем товары с сервера
async function loadProducts() {
    try {
        const response = await fetch(
            API_URL
        );

        if (!response.ok) {
            throw new Error("Ошибка загрузки товаров");
        }

        const products = await response.json();
        productsContainer.innerHTML = "";

        // Создаём карточку для каждого товара
        products.forEach((product) => {
            const card = document.createElement("div");

            card.innerHTML = `
                <h2>${product.name}</h2>
                <p>${product.description}</p>
                <strong>${product.price} €</strong>
            `;

            productsContainer.appendChild(card);
        });

    } catch (error) {
        console.error("Ошибка:", error);
        productsContainer.textContent =
            "Не удалось загрузить товары";
    }
}

loadProducts();
// Отправляем новый товар на сервер
productForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const newProduct = {
        name: productForm.elements["name"].value,
        price: Number(productForm.elements["price"].value),
        description: productForm.elements["description"].value
    };

    try {
        const response = await fetch(
            API_URL,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(newProduct)
            }
        );

        if (!response.ok) {
            throw new Error("Ошибка добавления товара");
        }

        productForm.reset();
           await loadProducts();

    } catch (error) {
        console.error("Ошибка:", error);
        alert("Не удалось добавить товар");
    }
});
// Обновляем список товаров каждые 5 секунд
setInterval(loadProducts, 5000);