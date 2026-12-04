    const API_URL = '/api/products';
    const FAVORITES_KEY = 'ryadom-premium-favorites';
    let products = [];
    let favorites = [];
    let selectedCity = '';
    let selectedCategory = '';
    let searchQuery = '';
    let favoritesOnly = false;

    try { favorites = JSON.parse(localStorage.getItem(FAVORITES_KEY) || '[]'); } catch (_) { favorites = []; }

    const grid = document.getElementById('productGrid');
    const count = document.getElementById('resultCount');
    const citySelect = document.getElementById('citySelect');
    const searchInput = document.getElementById('searchInput');

    function escapeHTML(value) {
      return String(value == null ? '' : value).replace(/[&<>"']/g, function (char) {
        return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char];
      });
    }

    function money(value) {
      const amount = Number(value);
      return (Number.isFinite(amount) ? amount : 0).toLocaleString('ru-RU', {maximumFractionDigits:2}) + ' €';
    }

    function saveFavorites() {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
      document.getElementById('favCount').textContent = favorites.length;
    }

    function filteredProducts() {
      let items = products.filter(function (item) {
        const haystack = [item.title, item.category, item.city].join(' ').toLowerCase();
        return (!searchQuery || haystack.includes(searchQuery.toLowerCase())) &&
          (!selectedCity || item.city === selectedCity) &&
          (!selectedCategory || item.category === selectedCategory) &&
          (!favoritesOnly || favorites.includes(item.id));
      });
      const sort = document.getElementById('sortSelect').value;
      if (sort === 'priceAsc') items.sort((a,b) => Number(a.price)-Number(b.price));
      if (sort === 'priceDesc') items.sort((a,b) => Number(b.price)-Number(a.price));
      if (sort === 'new') items.sort((a,b) => Number(b.id)-Number(a.id));
      return items;
    }

    function render() {
      const items = filteredProducts();
      count.textContent = items.length + (items.length === 1 ? ' объявление' : ' объявлений');
      document.getElementById('favCount').textContent = favorites.length;
      document.getElementById('listingHeading').textContent = favoritesOnly ? 'Избранные объявления' : (selectedCategory || 'Свежие объявления');
      document.getElementById('activeFilterLabel').textContent = [selectedCity, selectedCategory, favoritesOnly ? 'Избранное' : ''].filter(Boolean).join(' · ');
      document.querySelectorAll('.category').forEach(function (button) {
        button.classList.toggle('active', button.dataset.category === selectedCategory);
      });
      document.querySelectorAll('.city-pill').forEach(function (button) {
        button.classList.toggle('active', button.dataset.city === selectedCity);
      });

      if (!items.length) {
        grid.innerHTML = '<div class="empty-state"><strong>Пока ничего не найдено</strong>Попробуйте изменить запрос или сбросить фильтры.</div>';
        return;
      }

      grid.innerHTML = items.map(function (item) {
        const image = item.image ? '<img src="' + escapeHTML(item.image) + '" alt="' + escapeHTML(item.title) + '" loading="lazy" onerror="this.style.display=&quot;none&quot;;this.nextElementSibling.style.display=&quot;grid&quot;">' : '';
        const isFav = favorites.includes(item.id);
        return '<article class="product-card" data-detail="' + Number(item.id) + '">' +
          '<div class="product-media" data-detail="' + Number(item.id) + '">' + image + '<div class="image-fallback" style="display:' + (item.image ? 'none' : 'grid') + '">◇</div>' +
          '<button class="favorite ' + (isFav ? 'active' : '') + '" type="button" data-favorite="' + Number(item.id) + '" aria-label="Добавить в избранное">' + (isFav ? '♥' : '♡') + '</button></div>' +
          '<div class="card-body"><div class="card-category">' + escapeHTML(item.category) + '</div>' +
          '<div class="card-title">' + escapeHTML(item.title) + '</div>' +
          '<div class="card-bottom"><div class="card-price">' + money(item.price) + '</div><div class="card-city">' + escapeHTML(item.city) + '</div></div>' +
          '<div class="card-meta"><span>Черногория</span><span>Подробнее →</span></div></div></article>';
      }).join('');
    }

    async function loadProducts() {
      grid.innerHTML = '<div class="empty-state">Подключаемся к каталогу…</div>';
      try {
        const response = await fetch(API_URL);
        if (!response.ok) throw new Error('HTTP ' + response.status);
        const data = await response.json();
        if (!Array.isArray(data)) throw new Error('Неверный формат ответа API');
        products = data;
        render();
      } catch (error) {
        grid.innerHTML = '<div class="empty-state"><strong>Не удалось загрузить объявления</strong>Проверьте работу backend и доступность маршрута /api/products.<br><small>' + escapeHTML(error.message) + '</small></div>';
        count.textContent = '';
      }
    }

    function openModal(id) { document.getElementById(id).classList.add('open'); document.body.style.overflow = 'hidden'; }
    function closeModal(id) { document.getElementById(id).classList.remove('open'); document.body.style.overflow = ''; }
    function openCreate() { document.getElementById('formMessage').textContent = ''; openModal('createModal'); }
    function showFavorites() { favoritesOnly = !favoritesOnly; render(); document.getElementById('listings').scrollIntoView({behavior:'smooth'}); }

    document.getElementById('searchForm').addEventListener('submit', function (event) {
      event.preventDefault();
      searchQuery = searchInput.value.trim();
      selectedCity = citySelect.value;
      favoritesOnly = false;
      render();
      document.getElementById('listings').scrollIntoView({behavior:'smooth'});
    });

    citySelect.addEventListener('change', function () { selectedCity = citySelect.value; render(); });
    document.getElementById('sortSelect').addEventListener('change', render);

    document.querySelectorAll('[data-city]').forEach(function (button) {
      button.addEventListener('click', function () {
        selectedCity = button.dataset.city;
        citySelect.value = selectedCity;
        favoritesOnly = false;
        render();
        document.getElementById('listings').scrollIntoView({behavior:'smooth'});
      });
    });

    document.querySelectorAll('[data-category]').forEach(function (button) {
      button.addEventListener('click', function () {
        selectedCategory = selectedCategory === button.dataset.category ? '' : button.dataset.category;
        favoritesOnly = false;
        render();
        document.getElementById('listings').scrollIntoView({behavior:'smooth'});
      });
    });

    grid.addEventListener('click', function (event) {
      const favoriteButton = event.target.closest('[data-favorite]');
      if (favoriteButton) {
        event.stopPropagation();
        const id = Number(favoriteButton.dataset.favorite);
        favorites = favorites.includes(id) ? favorites.filter(x => x !== id) : favorites.concat(id);
        saveFavorites();
        render();
        return;
      }
      const detailTarget = event.target.closest('[data-detail]');
      if (detailTarget) {
        const item = products.find(x => Number(x.id) === Number(detailTarget.dataset.detail));
        if (!item) return;
        document.getElementById('detailTitle').textContent = item.title;
        document.getElementById('detailContent').innerHTML =
          (item.image ? '<img class="detail-image" src="' + escapeHTML(item.image) + '" alt="' + escapeHTML(item.title) + '">' : '') +
          '<div class="detail-price">' + money(item.price) + '</div>' +
          '<div class="detail-meta">' + escapeHTML(item.city) + ' · ' + escapeHTML(item.category) + ' · Черногория</div>' +
          '<p class="detail-description">' + escapeHTML(item.description || 'Свяжитесь с автором объявления, чтобы узнать подробности.') + '</p>';
        openModal('detailModal');
      }
    });

    document.getElementById('clearFilters').addEventListener('click', function () {
      selectedCity = ''; selectedCategory = ''; searchQuery = ''; favoritesOnly = false;
      searchInput.value = ''; citySelect.value = '';
      document.getElementById('sortSelect').value = 'new';
      render();
    });
    document.getElementById('allCategories').addEventListener('click', function () {
      selectedCategory = ''; favoritesOnly = false; render();
    });

    ['openCreateTop','openCreateBanner','mobileCreate','mobileCreateBottom'].forEach(function (id) {
      document.getElementById(id).addEventListener('click', openCreate);
    });
    ['favoritesButton','favoritesNav','mobileFavorites'].forEach(function (id) {
      document.getElementById(id).addEventListener('click', function (event) {
        event.preventDefault();
        favoritesOnly = true;
        render();
        document.getElementById('listings').scrollIntoView({behavior:'smooth'});
      });
    });

    document.querySelectorAll('[data-close]').forEach(function (button) {
      button.addEventListener('click', function () { closeModal(button.dataset.close); });
    });
    document.querySelectorAll('.modal-backdrop').forEach(function (backdrop) {
      backdrop.addEventListener('click', function (event) {
        if (event.target === backdrop) closeModal(backdrop.id);
      });
    });
    document.querySelectorAll('[data-scroll]').forEach(function (button) {
      button.addEventListener('click', function () {
        const selector = button.dataset.scroll;
        if (selector === '#top') window.scrollTo({top:0,behavior:'smooth'});
        else document.querySelector(selector).scrollIntoView({behavior:'smooth'});
      });
    });

    document.getElementById('newProductForm').addEventListener('submit', async function (event) {
      event.preventDefault();
      const form = event.currentTarget;
      const submit = document.getElementById('submitAd');
      const message = document.getElementById('formMessage');
      const data = Object.fromEntries(new FormData(form).entries());
      submit.disabled = true;
      submit.textContent = 'Публикуем…';
      message.textContent = '';
      try {
        const response = await fetch(API_URL, {
          method: 'POST',
          headers: {'Content-Type':'application/json'},
          body: JSON.stringify(data)
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Не удалось опубликовать объявление');
        message.textContent = 'Объявление успешно добавлено.';
        form.reset();
        await loadProducts();
        setTimeout(function () { closeModal('createModal'); }, 900);
      } catch (error) {
        message.textContent = 'Ошибка: ' + error.message;
      } finally {
        submit.disabled = false;
        submit.textContent = 'Опубликовать';
      }
    });

    saveFavorites();
    loadProducts();
