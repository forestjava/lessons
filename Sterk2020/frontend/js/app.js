
const API_URL = '/api/products';
const LISTINGS_URL = '/api/listings';
const CHARTER_VERSION = 'v1.1-2026-12';
const FAVORITES_KEY = 'ryadom-premium-favorites';

let products = [];
let favorites = [];
let selectedCity = '';
let selectedCategory = '';
let searchQuery = '';
let favoritesOnly = false;
let currentUser = null;
let accessStatus = 'guest';

try {
  favorites = JSON.parse(localStorage.getItem(FAVORITES_KEY) || '[]');
  if (!Array.isArray(favorites)) favorites = [];
} catch (_) {
  favorites = [];
}

const grid = document.getElementById('productGrid');
const count = document.getElementById('resultCount');
const citySelect = document.getElementById('citySelect');
const searchInput = document.getElementById('searchInput');

function escapeHTML(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, char => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  })[char]);
}

function money(value) {
  const amount = Number(value);
  return (Number.isFinite(amount) ? amount : 0)
    .toLocaleString('ru-RU', {maximumFractionDigits:2}) + ' €';
}

function favoriteKey(item) {
  return item.source + ':' + item.id;
}

function isFavorite(item) {
  return favorites.includes(favoriteKey(item)) || favorites.includes(Number(item.id));
}

function saveFavorites() {
  localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
  const badge = document.getElementById('favCount');
  if (badge) badge.textContent = favorites.length;
}

const CATEGORY_STORAGE_NAMES = {
  realEstate: 'Недвижимость',
  transport: 'Транспорт',
  electronics: 'Электроника',
  furniture: 'Мебель',
  homeGoods: 'Товары для дома',
  plumbing: 'Сантехника',
  construction: 'Ремонт и строительство',
  cleaning: 'Уборка',
  transportation: 'Перевозки',
  otherServices: 'Другие услуги'
};

function categoryName(key) {
  return window.RyadomI18n.t('categories.' + key, key);
}

function categoryStorageName(key) {
  return CATEGORY_STORAGE_NAMES[key] || key;
}

function categoryNameByStorage(value) {
  const key = Object.keys(CATEGORY_STORAGE_NAMES).find(
    key => CATEGORY_STORAGE_NAMES[key] === value
  );

  return key ? categoryName(key) : value;
}

function appText(key) {
  return window.RyadomI18n.t('app.' + key, key);
}

function filteredProducts() {
  let items = products.filter(item => {
    const haystack = [
      item.title, item.category, item.city, item.description
    ].join(' ').toLowerCase();

    return (!searchQuery || haystack.includes(searchQuery.toLowerCase())) &&
      (!selectedCity || item.city === selectedCity) &&
      (!selectedCategory || item.category === categoryStorageName(selectedCategory)) &&
      (!favoritesOnly || isFavorite(item));
  });

  const sort = document.getElementById('sortSelect').value;
  if (sort === 'priceAsc') items.sort((a,b) => Number(a.price)-Number(b.price));
  if (sort === 'priceDesc') items.sort((a,b) => Number(b.price)-Number(a.price));
  if (sort === 'new') items.sort((a,b) => Number(b.id)-Number(a.id));
  return items;
}

function render() {
  const items = filteredProducts();

  count.textContent = items.length + ' ' +
    appText(items.length === 1 ? 'listingCountOne' : 'listingCountMany');

  document.getElementById('favCount').textContent = favorites.length;
  document.getElementById('listingHeading').textContent =
    favoritesOnly ? appText('favoritesHeading') :
    (selectedCategory ? categoryName(selectedCategory) : appText('freshHeading'));

  document.getElementById('activeFilterLabel').textContent =
    [selectedCity, selectedCategory ? categoryName(selectedCategory) : '',
      favoritesOnly ? appText('activeFavorite') : '']
      .filter(Boolean).join(' · ');

  document.querySelectorAll('.category').forEach(button => {
    button.classList.toggle('active', button.dataset.categoryKey === selectedCategory);
  });

  document.querySelectorAll('.city-pill').forEach(button => {
    button.classList.toggle('active', button.dataset.city === selectedCity);
  });

  if (!items.length) {
    grid.innerHTML = '<div class="empty-state"><strong>' +
      escapeHTML(appText('emptyTitle')) + '</strong>' +
      escapeHTML(appText('emptyText')) + '</div>';
    return;
  }

  grid.innerHTML = items.map(item => {
    const image = item.image
      ? '<img src="' + escapeHTML(item.image) + '" alt="' +
        escapeHTML(item.title) +
        '" loading="lazy" onerror="this.style.display=&quot;none&quot;;this.nextElementSibling.style.display=&quot;grid&quot;">'
      : '';

    const key = escapeHTML(favoriteKey(item));
    const isFav = isFavorite(item);

    return '<article class="product-card">' +
      '<div class="product-media" data-detail="' + key + '">' +
        image +
        '<div class="image-fallback" style="display:' +
          (item.image ? 'none' : 'grid') + '">◇</div>' +
        '<button class="favorite ' + (isFav ? 'active' : '') +
          '" type="button" data-favorite="' + key +
          '" aria-label="' + escapeHTML(appText('addFavorite')) + '">' +
          (isFav ? '♥' : '♡') +
        '</button></div>' +
      '<div class="card-body"><div class="card-category">' +
        escapeHTML(categoryNameByStorage(item.category)) + '</div>' +
        '<div class="card-title">' + escapeHTML(item.title) + '</div>' +
        '<div class="card-bottom"><div class="card-price">' +
          money(item.price) + '</div><div class="card-city">' +
          escapeHTML(item.city) + '</div></div>' +
        '<div class="card-meta"><span>' + escapeHTML(appText('country')) +
          '</span><span>' + escapeHTML(appText('details')) + '</span></div>' +
      '</div></article>';
  }).join('');
}

document.addEventListener('ryadom:languageChanged', function () {
  updateAccountButton();

  const charterButton = document.getElementById('acceptCharter');
  if (charterButton && !charterButton.disabled) {
    charterButton.textContent = appText('acceptCharter');
  }

  if (products.length) render();
});

async function loadProducts() {
  grid.innerHTML = '<div class="empty-state">' +
    escapeHTML(appText('loading')) + '</div>';

  try {
    const [demoResponse, listingResponse] = await Promise.all([
      fetch(API_URL),
      fetch(LISTINGS_URL)
    ]);

    if (!demoResponse.ok) throw new Error('Каталог: HTTP ' + demoResponse.status);
    if (!listingResponse.ok) throw new Error('Объявления: HTTP ' + listingResponse.status);

    const demo = await demoResponse.json();
    const listings = await listingResponse.json();

    if (!Array.isArray(demo) || !Array.isArray(listings)) {
      throw new Error('Неверный формат ответа каталога');
    }

    products = [
      ...demo.map(item => ({...item, source:'demo', image:item.image || ''})),
      ...listings.map(item => ({...item, source:'listing', image:item.image || item.photo || ''}))
    ];

    render();
  } catch (error) {
    grid.innerHTML = '<div class="empty-state"><strong>' +
      escapeHTML(appText('loadError')) + '</strong>' +
      escapeHTML(appText('loadErrorHelp')) +
      '<br><small>' + escapeHTML(error.message) + '</small></div>';
    count.textContent = '';
  }
}

function openModal(id) {
  document.getElementById(id).classList.add('open');
  document.body.style.overflow = 'hidden';
}

function closeModal(id) {
  document.getElementById(id).classList.remove('open');
  document.body.style.overflow = '';
}

function showFavorites() {
  favoritesOnly = true;
  render();
  document.getElementById('listings').scrollIntoView({behavior:'smooth'});
}

function updateAccountButton() {
  const button = document.getElementById('loginButton');
  if (!button) return;

  if (!currentUser) {
    button.textContent = appText('loginTelegram');
    button.title = appText('loginTelegram');
  } else {
    button.textContent = appText('logout') + ' · ' + (currentUser.name || appText('account'));
    button.title = appText('logoutTitle');
  }
}

async function loadAuth() {
  try {
    const response = await fetch('/api/auth/me', {credentials:'same-origin'});
    if (!response.ok) throw new Error('HTTP ' + response.status);

    const data = await response.json();
    currentUser = data.authenticated ? data.user : null;
    accessStatus = data.access || 'guest';
    updateAccountButton();

    if (accessStatus === 'pending_charter') {
      openModal('charterModal');
    }
  } catch (error) {
    console.error('Не удалось проверить авторизацию:', error);
    currentUser = null;
    accessStatus = 'guest';
    updateAccountButton();
  }
}

function openCreate() {
  if (!currentUser || accessStatus === 'guest') {
    window.location.href = '/api/auth/telegram';
    return;
  }

  if (accessStatus === 'pending_charter') {
    openModal('charterModal');
    return;
  }

  if (accessStatus === 'blocked') {
    alert(appText('blocked'));
    return;
  }

  document.getElementById('formMessage').textContent = '';
  openModal('createModal');
}

async function logout() {
  try {
    const response = await fetch('/api/auth/logout', {
      method:'POST',
      credentials:'same-origin'
    });
    if (!response.ok) throw new Error(appText('logoutError'));
    currentUser = null;
    accessStatus = 'guest';
    updateAccountButton();
    window.location.reload();
  } catch (error) {
    alert(error.message);
  }
}

document.getElementById('loginButton').addEventListener('click', function() {
  if (currentUser) logout();
  else window.location.href = '/api/auth/telegram';
});

document.getElementById('charterCheckbox').addEventListener('change', function(event) {
  document.getElementById('acceptCharter').disabled = !event.target.checked;
});

document.getElementById('acceptCharter').addEventListener('click', async function() {
  const button = this;
  const message = document.getElementById('charterMessage');

  if (!document.getElementById('charterCheckbox').checked) return;

  button.disabled = true;
  button.textContent = appText('saving');
  message.textContent = '';

  try {
    const response = await fetch('/api/charter/accept', {
      method:'POST',
      credentials:'same-origin',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({accepted:true, charterVersion:CHARTER_VERSION})
    });

    const result = await response.json();
    if (!response.ok) throw new Error(result.error || appText('acceptError'));

    closeModal('charterModal');
    document.getElementById('charterCheckbox').checked = false;
    await loadAuth();
  } catch (error) {
    message.textContent = error.message;
  } finally {
    button.disabled = !document.getElementById('charterCheckbox').checked;
    button.textContent = appText('acceptCharter');
  }
});

document.getElementById('searchForm').addEventListener('submit', function(event) {
  event.preventDefault();
  searchQuery = searchInput.value.trim();
  selectedCity = citySelect.value;
  favoritesOnly = false;
  render();
  document.getElementById('listings').scrollIntoView({behavior:'smooth'});
});

citySelect.addEventListener('change', function() {
  selectedCity = citySelect.value;
  render();
});

document.getElementById('sortSelect').addEventListener('change', render);

document.querySelectorAll('[data-city]').forEach(button => {
  button.addEventListener('click', function() {
    selectedCity = button.dataset.city;
    citySelect.value = selectedCity;
    favoritesOnly = false;
    render();
    document.getElementById('listings').scrollIntoView({behavior:'smooth'});
  });
});

document.querySelectorAll('[data-category-key]').forEach(button => {
  button.addEventListener('click', function() {
    selectedCategory = selectedCategory === button.dataset.categoryKey ? '' : button.dataset.categoryKey;
    favoritesOnly = false;
    render();
    document.getElementById('listings').scrollIntoView({behavior:'smooth'});
  });
});

grid.addEventListener('click', function(event) {
  const favoriteButton = event.target.closest('[data-favorite]');

  if (favoriteButton) {
    event.stopPropagation();
    const key = favoriteButton.dataset.favorite;
    favorites = favorites.includes(key)
      ? favorites.filter(value => value !== key)
      : favorites.concat(key);
    saveFavorites();
    render();
    return;
  }

  const detailTarget = event.target.closest('[data-detail]');
  if (!detailTarget) return;

  const key = detailTarget.dataset.detail;
  const item = products.find(value => favoriteKey(value) === key);
  if (!item) return;

  document.getElementById('detailTitle').textContent = item.title;
  document.getElementById('detailContent').innerHTML =
    (item.image ? '<img class="detail-image" src="' + escapeHTML(item.image) +
      '" alt="' + escapeHTML(item.title) + '">' : '') +
    '<div class="detail-price">' + money(item.price) + '</div>' +
    '<div class="detail-meta">' + escapeHTML(item.city) + ' · ' +
      escapeHTML(categoryNameByStorage(item.category)) + ' · ' + escapeHTML(appText('country')) + '</div>' +
    '<p class="detail-description">' +
      escapeHTML(item.description || appText('detailDescription')) +
    '</p>';

  openModal('detailModal');
});

document.getElementById('clearFilters').addEventListener('click', function() {
  selectedCity = '';
  selectedCategory = '';
  searchQuery = '';
  favoritesOnly = false;
  searchInput.value = '';
  citySelect.value = '';
  document.getElementById('sortSelect').value = 'new';
  render();
});

document.getElementById('allCategories').addEventListener('click', function() {
  selectedCategory = '';
  favoritesOnly = false;
  render();
});

['openCreateTop','openCreateBanner','mobileCreate','mobileCreateBottom'].forEach(id => {
  const button = document.getElementById(id);
  if (button) button.addEventListener('click', openCreate);
});

['favoritesButton','favoritesNav','mobileFavorites'].forEach(id => {
  const button = document.getElementById(id);
  if (button) button.addEventListener('click', function(event) {
    event.preventDefault();
    favoritesOnly = true;
    render();
    document.getElementById('listings').scrollIntoView({behavior:'smooth'});
  });
});

document.querySelectorAll('[data-close]').forEach(button => {
  button.addEventListener('click', function() {
    closeModal(button.dataset.close);
  });
});

document.querySelectorAll('.modal-backdrop').forEach(backdrop => {
  backdrop.addEventListener('click', function(event) {
    if (event.target === backdrop && backdrop.id !== 'charterModal') {
      closeModal(backdrop.id);
    }
  });
});

document.querySelectorAll('[data-scroll]').forEach(button => {
  button.addEventListener('click', function() {
    const selector = button.dataset.scroll;
    if (selector === '#top') window.scrollTo({top:0,behavior:'smooth'});
    else document.querySelector(selector).scrollIntoView({behavior:'smooth'});
  });
});

document.getElementById('newProductForm').addEventListener('submit', async function(event) {
  event.preventDefault();

  const form = event.currentTarget;
  const submit = document.getElementById('submitAd');
  const message = document.getElementById('formMessage');
  const data = Object.fromEntries(new FormData(form).entries());

  submit.disabled = true;
  submit.textContent = appText('publishLoading');
  message.textContent = '';

  try {
    const response = await fetch(LISTINGS_URL, {
      method:'POST',
      credentials:'same-origin',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify(data)
    });

    const result = await response.json();
    if (!response.ok) {
      if (response.status === 403) await loadAuth();
      throw new Error(result.error || appText('publishError'));
    }

    message.textContent = appText('published');
    form.reset();
    await loadProducts();
    setTimeout(() => closeModal('createModal'), 900);
  } catch (error) {
    message.textContent = appText('error') + error.message;
  } finally {
    submit.disabled = false;
    submit.textContent = appText('publish');
  }
});

async function startApp() {
  await window.RyadomI18n.init();
  saveFavorites();
  loadAuth();
  loadProducts();
}

startApp();
