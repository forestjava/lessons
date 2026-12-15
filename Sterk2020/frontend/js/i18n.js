(function () {
  'use strict';

  const STORAGE_KEY = 'ryadom-language';
  const LANGUAGES = ['me', 'ru', 'en'];
  let translations = {};
  let currentLanguage = 'me';

  function getValue(path) {
    return path.split('.').reduce(function (value, key) {
      return value && Object.prototype.hasOwnProperty.call(value, key)
        ? value[key]
        : undefined;
    }, translations);
  }

  function t(path, fallback) {
    const value = getValue(path);
    return typeof value === 'string' ? value : (fallback || path);
  }

  async function loadLanguage(language) {
    if (!LANGUAGES.includes(language)) language = 'me';

    try {
      const response = await fetch('/locales/' + language + '.json', {
        cache: 'no-store'
      });

      if (!response.ok) throw new Error('HTTP ' + response.status);

      const data = await response.json();
      translations = data;
      currentLanguage = language;

      document.documentElement.lang = language;
      localStorage.setItem(STORAGE_KEY, language);

      document.querySelectorAll('[data-i18n]').forEach(function (element) {
        element.textContent = t(element.getAttribute('data-i18n'));
      });

      document.querySelectorAll('[data-i18n-placeholder]').forEach(function (element) {
        element.setAttribute('placeholder', t(element.getAttribute('data-i18n-placeholder')));
      });

      document.querySelectorAll('[data-i18n-aria-label]').forEach(function (element) {
        element.setAttribute('aria-label', t(element.getAttribute('data-i18n-aria-label')));
      });

      document.querySelectorAll('[data-i18n-title]').forEach(function (element) {
        element.setAttribute('title', t(element.getAttribute('data-i18n-title')));
      });

      document.title = t('meta.title');

      const description = document.querySelector('meta[name="description"]');
      if (description) description.setAttribute('content', t('meta.description'));

      document.querySelectorAll('[data-language]').forEach(function (button) {
        button.classList.toggle('active', button.dataset.language === language);
        button.setAttribute('aria-pressed', String(button.dataset.language === language));
      });

      document.dispatchEvent(new CustomEvent('ryadom:languageChanged', {
        detail: { language: language }
      }));

      return true;
    } catch (error) {
      console.error('Не удалось загрузить локализацию:', error);
      return false;
    }
  }

  async function initI18n() {
    let savedLanguage = 'me';

    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (LANGUAGES.includes(saved)) savedLanguage = saved;
    } catch (_) {}

    const loaded = await loadLanguage(savedLanguage);

    if (!loaded && savedLanguage !== 'ru') {
      return loadLanguage('ru');
    }

    return loaded;
  }

  document.addEventListener('click', function (event) {
    const button = event.target.closest('[data-language]');
    if (!button) return;

    const language = button.dataset.language;
    if (LANGUAGES.includes(language) && language !== currentLanguage) {
      loadLanguage(language);
    }
  });

  window.RyadomI18n = {
    init: initI18n,
    setLanguage: loadLanguage,
    t: t,
    getLanguage: function () {
      return currentLanguage;
    }
  };
})();
