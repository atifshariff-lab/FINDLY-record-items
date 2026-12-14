
'use strict';

(() => {
  // ==========================================
  // 1. CONFIGURATION AND ELEMENT REFERENCES
  // ==========================================

  const STORAGE_KEY = 'findly_items_v2';
  const MAX_PHOTO_BYTES = 700 * 1024;

  const $ = (id) => document.getElementById(id);

  const elements = {
    grid: $('itemsGrid'),
    search: $('searchInput'),
    backdrop: $('modalBackdrop'),
    form: $('itemForm'),
    name: $('itemName'),
    location: $('itemLocation'),
    photo: $('photoInput'),
    preview: $('photoPreview'),
    title: $('modalTitle'),
    save: $('saveButton'),
    toast: $('toast'),
    voice: $('voiceButton')
  };

  // Check that the required HTML elements exist.
  const requiredElements = [
    'itemsGrid',
    'searchInput',
    'modalBackdrop',
    'itemForm',
    'itemName',
    'itemLocation',
    'photoInput',
    'photoPreview',
    'modalTitle',
    'saveButton',
    'toast',
    'voiceButton'
  ];

  for (const id of requiredElements) {
    if (!$(id)) {
      console.error(`FINDLY ERROR: HTML element #${id} is missing.`);
      return;
    }
  }

  // ==========================================
  // 2. APPLICATION STATE
  // ==========================================

  let items = loadItems();
  let editingId = null;
  let selectedPhoto = '';
  let currentFilter = 'all';
  let searchText = '';
  let toastTimer = null;
  let recognition = null;

  // ==========================================
  // 3. LOAD SAVED ITEMS
  // ==========================================

  function loadItems() {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);

      if (!stored) return [];

      const parsed = JSON.parse(stored);

      if (!Array.isArray(parsed)) return [];

      return parsed
        .filter(item =>
          item &&
          typeof item.id === 'string' &&
          typeof item.name === 'string' &&
          typeof item.location === 'string'
        )
        .map(item => ({
          id: item.id,
          name: item.name,
          location: item.location,
          photo: typeof item.photo === 'string'
            ? item.photo
            : '',
          date: typeof item.date === 'string'
            ? item.date
            : new Date().toISOString()
        }));

    } catch (error) {
      console.error('Error loading items:', error);
      return [];
    }
  }

  // ==========================================
  // 4. SAVE ITEMS TO LOCAL STORAGE
  // ==========================================

  function saveItems() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(items)
      );

      return true;

    } catch (error) {
      console.error('Error saving items:', error);

      notify(
        'Storage is full. Try using a smaller photo.'
      );

      return false;
    }
  }

  // ==========================================
  // 5. TOAST NOTIFICATIONS
  // ==========================================

  function notify(message) {
    elements.toast.textContent = message;

    elements.toast.classList.add('show');

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
      elements.toast.classList.remove('show');
    }, 2800);
  }

  // ==========================================
  // 6. FORMAT DATES
  // ==========================================

  function formatDate(value) {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return 'Date unavailable';
    }

    return date.toLocaleDateString(undefined, {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  }

  // ==========================================
  // 7. VALIDATE PHOTO DATA
  // ==========================================

  function safePhoto(photo) {
    if (
      typeof photo === 'string' &&
      /^data:image\/(jpeg|png|webp|gif);base64,/i.test(photo)
    ) {
      return photo;
    }

    return '';
  }

  // ==========================================
  // 8. UPDATE DASHBOARD AND DISPLAY ITEMS
  // ==========================================

  function render() {
    const photos = items.filter(item => item.photo);

    const locations = new Set(
      items
        .map(item => item.location.trim().toLowerCase())
        .filter(Boolean)
    );

    $('totalCount').textContent = items.length;
    $('photoCount').textContent = photos.length;
    $('placeCount').textContent = locations.size;

    let visible = [...items];

    // Apply filters.
    if (currentFilter === 'photos') {
      visible = visible.filter(item => item.photo);
    }

    if (currentFilter === 'recent') {
      visible.sort((a, b) =>
        new Date(b.date).getTime() -
        new Date(a.date).getTime()
      );
    }

    // Apply search.
    if (searchText) {
      visible = visible.filter(item =>
        (
          item.name + ' ' + item.location
        ).toLowerCase().includes(searchText)
      );
    }

    $('itemCountLabel').textContent =
      `${visible.length} ${visible.length === 1 ? 'item' : 'items'}`;

    elements.grid.replaceChildren();

    // Empty state.
    if (visible.length === 0) {
      const empty = document.createElement('div');

      empty.className = 'empty';

      const emoji = document.createElement('div');
      emoji.className = 'emoji';
      emoji.textContent = searchText ? '🔎' : '✨';

      const heading = document.createElement('strong');
      heading.textContent = searchText
        ? 'No matching items'
        : 'Nothing here yet';

      const paragraph = document.createElement('p');
      paragraph.textContent = searchText
        ? 'Try another search term.'
        : 'Add your first item to get started.';

      empty.append(emoji, heading, paragraph);
      elements.grid.appendChild(empty);

      return;
    }

    // Display each item.
    visible.forEach(item => {
      const card = document.createElement('article');
      card.className = 'item-card';

      const imageBox = document.createElement('div');
      imageBox.className = 'item-image';

      const photo = safePhoto(item.photo);

      if (photo) {
        const img = document.createElement('img');

        img.src = photo;
        img.alt = item.name;

        img.onerror = () => {
          img.remove();
          imageBox.textContent = '📦';
        };

        imageBox.appendChild(img);

      } else {
        imageBox.textContent = '📦';
      }

      const info = document.createElement('div');
      info.className = 'item-info';

      const heading = document.createElement('h3');
      heading.textContent = item.name;

      const location = document.createElement('div');
      location.className = 'location';
      location.textContent = '📍 ' + item.location;

      const date = document.createElement('div');
      date.className = 'item-date';
      date.textContent = 'Added ' + formatDate(item.date);

      const actions = document.createElement('div');
      actions.className = 'card-actions';

      const editButton = document.createElement('button');
      editButton.type = 'button';
      editButton.className = 'small-btn';
      editButton.textContent = '✎ Edit';

      editButton.addEventListener('click', () => {
        openEdit(item.id);
      });

      const deleteButton = document.createElement('button');
      deleteButton.type = 'button';
      deleteButton.className = 'small-btn delete';
      deleteButton.textContent = '✕ Delete';

      deleteButton.addEventListener('click', () => {
        deleteItem(item.id);
      });

      actions.append(editButton, deleteButton);

      info.append(
        heading,
        location,
        date,
        actions
      );

      card.append(imageBox, info);

      elements.grid.appendChild(card);
    });
  }

  // ==========================================
  // 9. OPEN ADD / EDIT MODAL
  // ==========================================

  function openModal(item = null) {
    editingId = item ? item.id : null;

    selectedPhoto = item
      ? safePhoto(item.photo)
      : '';

    elements.form.reset();

    elements.title.textContent = item
      ? 'Edit item'
      : 'Add an item';

    elements.save.textContent = item
      ? 'Save changes'
      : 'Save item';

    elements.name.value = item ? item.name : '';

    elements.location.value = item
      ? item.location
      : '';

    elements.preview.src = selectedPhoto;

    elements.preview.style.display =
      selectedPhoto ? 'block' : 'none';

    elements.backdrop.classList.add('show');

    setTimeout(() => elements.name.focus(), 50);
  }

  function closeModal() {
    elements.backdrop.classList.remove('show');

    editingId = null;
    selectedPhoto = '';

    elements.form.reset();

    elements.preview.removeAttribute('src');
    elements.preview.style.display = 'none';
  }

  // ==========================================
  // 10. EDIT ITEM
  // ==========================================

  function openEdit(id) {
    const item = items.find(entry => entry.id === id);

    if (item) {
      openModal(item);
    }
  }

  // ==========================================
  // 11. DELETE ITEM
  // ==========================================

  function deleteItem(id) {
    const item = items.find(entry => entry.id === id);

    if (!item) return;

    const confirmed = window.confirm(
      `Delete "${item.name}"?`
    );

    if (!confirmed) return;

    const oldItems = items;

    items = items.filter(entry => entry.id !== id);

    if (!saveItems()) {
      items = oldItems;
      return;
    }

    render();

    notify('Item deleted.');
  }

  // ==========================================
  // 12. COMPRESS AND UPLOAD PHOTO
  // ==========================================

  function compressImage(file) {
    return new Promise((resolve, reject) => {

      if (!file || !file.type.startsWith('image/')) {
        reject(new Error('Please choose a valid image.'));
        return;
      }

      const reader = new FileReader();

      reader.onerror = () => {
        reject(new Error('Could not read this photo.'));
      };

      reader.onload = () => {
        const img = new Image();

        img.onerror = () => {
          reject(new Error('This image could not be opened.'));
        };

        img.onload = () => {
          const maxDimension = 900;

          const scale = Math.min(
            1,
            maxDimension / Math.max(img.width, img.height)
          );

          const canvas = document.createElement('canvas');

          canvas.width = Math.max(
            1,
            Math.round(img.width * scale)
          );

          canvas.height = Math.max(
            1,
            Math.round(img.height * scale)
          );

          const context = canvas.getContext('2d');

          if (!context) {
            reject(new Error('Photo processing is unavailable.'));
            return;
          }

          context.drawImage(
            img,
            0,
            0,
            canvas.width,
            canvas.height
          );

          let quality = 0.75;

          let result = canvas.toDataURL(
            'image/jpeg',
            quality
          );

          while (
            result.length * 0.75 > MAX_PHOTO_BYTES &&
            quality > 0.25
          ) {
            quality -= 0.1;

            result = canvas.toDataURL(
              'image/jpeg',
              quality
            );
          }

          if (result.length * 0.75 > MAX_PHOTO_BYTES) {
            reject(
              new Error('Photo is too large. Choose a smaller image.')
            );
            return;
          }

          resolve(result);
        };

        img.src = String(reader.result);
      };

      reader.readAsDataURL(file);
    });
  }

  // Handle photo selection.
  elements.photo.addEventListener('change', async () => {
    const file = elements.photo.files &&
      elements.photo.files[0];

    if (!file) return;

    try {
      selectedPhoto = await compressImage(file);

      elements.preview.src = selectedPhoto;
      elements.preview.style.display = 'block';

      notify('Photo ready.');

    } catch (error) {
      elements.photo.value = '';

      notify(
        error.message || 'Could not process photo.'
      );
    }
  });

  // ==========================================
  // 13. ADD OR UPDATE ITEM
  // ==========================================

  elements.form.addEventListener('submit', event => {
    event.preventDefault();

    const name = elements.name.value.trim();
    const location = elements.location.value.trim();

    if (!name || !location) {
      notify('Please enter both item name and location.');
      return;
    }

    const oldItems = items;
    const wasEditing = Boolean(editingId);

    if (wasEditing) {
      items = items.map(item =>
        item.id === editingId
          ? {
              ...item,
              name,
              location,
              photo: selectedPhoto
            }
          : item
      );

    } else {
      const id = (
        window.crypto &&
        typeof window.crypto.randomUUID === 'function'
      )
        ? window.crypto.randomUUID()
        : String(Date.now()) +
          Math.random().toString(36).slice(2);

      items.unshift({
        id,
        name,
        location,
        photo: selectedPhoto,
        date: new Date().toISOString()
      });
    }

    if (!saveItems()) {
      items = oldItems;
      return;
    }

    closeModal();

    render();

    notify(
      wasEditing
        ? 'Changes saved.'
        : 'Item added successfully.'
    );
  });

  // ==========================================
  // 14. MODAL BUTTONS
  // ==========================================

  $('addButton').addEventListener('click', () => {
    openModal();
  });

  $('navAdd').addEventListener('click', () => {
    openModal();
  });

  $('closeModal').addEventListener('click', closeModal);

  $('cancelButton').addEventListener('click', closeModal);

  elements.backdrop.addEventListener('click', event => {
    if (event.target === elements.backdrop) {
      closeModal();
    }
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      closeModal();
    }
  });

  // ==========================================
  // 15. SEARCH ITEMS
  // ==========================================

  elements.search.addEventListener('input', () => {
    searchText = elements.search.value
      .trim()
      .toLowerCase();

    render();
  });

  // ==========================================
  // 16. FILTER ITEMS
  // ==========================================

  document.querySelectorAll('[data-filter]').forEach(button => {

    button.addEventListener('click', () => {
      currentFilter = button.dataset.filter;

      document.querySelectorAll('[data-filter]').forEach(btn => {
        btn.classList.toggle(
          'active',
          btn === button
        );
      });

      $('sectionTitle').textContent =
        currentFilter === 'photos'
          ? 'Items with photos'
          : currentFilter === 'recent'
            ? 'Recently added'
            : 'Your collection';

      render();
    });

  });

  // ==========================================
  // 17. SIDEBAR NAVIGATION
  // ==========================================

  function setActiveNav(id) {
    document.querySelectorAll('.nav-btn').forEach(button => {
      button.classList.toggle(
        'active',
        button.id === id
      );
    });
  }

  $('navAll').addEventListener('click', () => {
    currentFilter = 'all';

    searchText = '';
    elements.search.value = '';

    document.querySelector('[data-filter="all"]').click();

    setActiveNav('navAll');
  });

  $('navSearch').addEventListener('click', () => {
    elements.search.focus();

    setActiveNav('navSearch');
  });

  $('navPhotos').addEventListener('click', () => {
    document.querySelector('[data-filter="photos"]').click();

    setActiveNav('navPhotos');
  });

  // ==========================================
  // 18. VOICE SEARCH
  // ==========================================

  function setupVoiceSearch() {
    const SpeechRecognition =
      window.SpeechRecognition ||
      window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      elements.voice.disabled = true;

      elements.voice.title =
        'Voice search is not supported by this browser.';

      elements.voice.textContent =
        '🎙 Voice unavailable';

      return;
    }

    recognition = new SpeechRecognition();

    recognition.lang = 'en-IN';
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      elements.voice.classList.add('listening');

      elements.voice.textContent = '🔴 Listening...';

      notify('Listening. Say an item name or location.');
    };

    recognition.onresult = event => {
      const transcript =
        event.results[0][0].transcript;

      elements.search.value = transcript;

      searchText = transcript.trim().toLowerCase();

      render();

      notify('Searching for: ' + transcript);
    };

    recognition.onerror = event => {
      console.error(
        'Voice search error:',
        event.error
      );

      notify(
        event.error === 'not-allowed'
          ? 'Microphone permission was denied.'
          : 'Voice search failed. Please type your search.'
      );
    };

    recognition.onend = () => {
      elements.voice.classList.remove('listening');

      elements.voice.textContent = '🎙 Voice search';
    };
  }

  elements.voice.addEventListener('click', () => {
    if (!recognition) {
      notify(
        'Voice search is unavailable. Use typed search.'
      );

      return;
    }

    try {
      recognition.start();

    } catch (error) {
      console.warn(
        'Could not start voice recognition:',
        error
      );

      notify(
        'Voice search is already starting. Try again shortly.'
      );
    }
  });

  // ==========================================
  // 19. INITIALIZE APPLICATION
  // ==========================================

  setupVoiceSearch();

  render();

  console.log('FINDLY initialized successfully.');

})();
